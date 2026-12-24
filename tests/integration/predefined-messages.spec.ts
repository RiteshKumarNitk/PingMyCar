/**
 * Predefined messages: visitors, owners and follow-ups choose admin-managed
 * messages; the server builds every text from the database and refuses
 * anything else. Runs against the real app and a local test database.
 *
 * Categories this file changes are its own (created here, removed after), so
 * the starting ones other tests use are never disabled.
 */
import { test, expect, type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma } from "../helpers/db";
import { CONTACT, CONTACT_2, EMERGENCY, OWNER_REPLY, OWNER_REPLY_2, VISITOR_REPLY } from "../helpers/templates";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const ORIGIN = E2E_BASE_URL;
const run = Date.now().toString(36);

type Actor = { ctx: BrowserContext; req: APIRequestContext; userId: string };

async function signUp(browser: Browser, label: string): Promise<Actor> {
  const ctx = await browser.newContext({ baseURL: ORIGIN });
  const { userId } = await signInAsGoogleUser(ctx, { name: `${label} ${run}` });
  return { ctx, req: ctx.request, userId };
}

async function createVehicle(owner: Actor, name: string): Promise<{ id: string; publicToken: string }> {
  const res = await owner.req.post("/api/vehicles", { headers: { Origin: ORIGIN }, data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()).vehicle;
}

// Each send looks like a different visitor, so the per-IP limit (5 a minute)
// doesn't decide these tests.
let ipCounter = 1;
const visitorHeaders = () => ({ Origin: ORIGIN, "X-Forwarded-For": `203.0.113.${ipCounter++ % 250}` });

async function send(req: APIRequestContext, data: Record<string, unknown>) {
  return req.post("/api/public/messages", { headers: visitorHeaders(), data });
}

let owner: Actor;
let visitor: APIRequestContext;
let extraCategoryId: string;
let extraMessageId: string;
let disabledMessageId: string;

test.describe.serial("predefined messages", () => {
  test.beforeAll(async ({ browser, playwright }) => {
    owner = await signUp(browser, "templates-owner");
    visitor = await playwright.request.newContext({ baseURL: ORIGIN });
    const category = await prisma.notificationCategory.create({
      data: {
        name: `Test category ${run}`,
        icon: "info",
        color: "#475569",
        ownerSwitch: "ALWAYS",
        sortOrder: 9000,
        templates: {
          create: [
            { text: `Test message ${run}`, sortOrder: 10 },
            { text: `Disabled message ${run}`, sortOrder: 20, enabled: false },
          ],
        },
      },
      include: { templates: { orderBy: { sortOrder: "asc" } } },
    });
    extraCategoryId = category.id;
    extraMessageId = category.templates[0]!.id;
    disabledMessageId = category.templates[1]!.id;
  });

  test.afterAll(async () => {
    await prisma.notificationHistory.deleteMany({ where: { categoryId: extraCategoryId } });
    await prisma.notificationMessageTemplate.deleteMany({ where: { categoryId: extraCategoryId } });
    await prisma.notificationCategory.deleteMany({ where: { id: extraCategoryId } });
    await owner?.ctx.close();
    await visitor?.dispose();
    await prisma.$disconnect();
  });

  test("the QR page's categories follow the owner's switches", async () => {
    const v = await createVehicle(owner, "Switch car");
    const list = async () =>
      (await (await visitor.get(`/api/public/vehicles/${v.publicToken}/categories`)).json()).categories as {
        id: string;
        name: string;
        messages: { id: string; text: string }[];
      }[];

    const all = await list();
    expect(all.map((c) => c.id)).toEqual(expect.arrayContaining([CONTACT.categoryId, EMERGENCY.categoryId, extraCategoryId]));
    // Disabled messages never reach visitors.
    expect(all.find((c) => c.id === extraCategoryId)!.messages.map((m) => m.id)).toEqual([extraMessageId]);
    // Reply categories are not first-message categories.
    expect(all.some((c) => c.name === "Owner replies")).toBe(false);

    const messages = await visitor.get(`/api/public/vehicles/${v.publicToken}/categories/${EMERGENCY.categoryId}/messages`);
    expect(messages.status()).toBe(200);
    expect((await messages.json()).messages.map((m: { text: string }) => m.text)).toContain(EMERGENCY.text);

    // The owner turns emergency alerts off: the category disappears and can't be sent.
    await prisma.vehicleProfile.update({ where: { vehicleId: v.id }, data: { allowEmergencyAlerts: false } });
    expect((await list()).map((c) => c.id)).not.toContain(EMERGENCY.categoryId);
    expect((await visitor.get(`/api/public/vehicles/${v.publicToken}/categories/${EMERGENCY.categoryId}/messages`)).status()).toBe(404);
    const hidden = await send(visitor, { publicToken: v.publicToken, categoryId: EMERGENCY.categoryId, messageId: EMERGENCY.messageId });
    expect(hidden.status()).toBe(400);

    expect((await visitor.get(`/api/public/vehicles/NOTAREALTOKEN/categories`)).status()).toBe(404);
  });

  test("the text is built from the database; typed text is ignored and the old format is refused", async () => {
    const v = await createVehicle(owner, "Text car");
    const res = await send(visitor, {
      publicToken: v.publicToken,
      categoryId: EMERGENCY.categoryId,
      messageId: EMERGENCY.messageId,
      body: "call me on 98xxxxxx",
      reason: "OTHER",
    });
    expect(res.status(), await res.text()).toBe(201);

    const conv = await prisma.conversation.findFirstOrThrow({ where: { vehicleId: v.id }, include: { messages: true } });
    expect(conv.messages.map((m) => m.body)).toEqual([EMERGENCY.text]);
    expect(conv.messages[0]!.templateId).toBe(EMERGENCY.messageId);
    expect(conv.categoryId).toBe(EMERGENCY.categoryId);
    expect(conv.reason).toBe("URGENT"); // the category's reasonCode, for older clients

    const history = await prisma.notificationHistory.findFirstOrThrow({ where: { conversationId: conv.id } });
    expect(history).toMatchObject({
      vehicleId: v.id,
      templateId: EMERGENCY.messageId,
      senderType: "VISITOR",
      categoryName: EMERGENCY.categoryName,
      messageText: EMERGENCY.text,
      priority: "EMERGENCY",
    });

    // The owner's inbox labels it with the category and its priority.
    const inbox = (await (await owner.req.get("/api/messages")).json()).conversations as { id: string; reasonLabel: string; topic: { priority: string } }[];
    const row = inbox.find((c) => c.id === conv.id)!;
    expect(row.reasonLabel).toBe(EMERGENCY.categoryName);
    expect(row.topic.priority).toBe("EMERGENCY");

    const old = await send(visitor, { publicToken: v.publicToken, reason: "LIGHTS_ON", body: "Your lights are on" });
    expect(old.status()).toBe(400);
  });

  test("unknown, disabled, deleted and mismatched messages are refused", async () => {
    const v = await createVehicle(owner, "Refuse car");
    const base = { publicToken: v.publicToken };
    const codes = async (data: Record<string, unknown>) => {
      const r = await send(visitor, { ...base, ...data });
      return [r.status(), (await r.json()).code];
    };

    expect(await codes({ categoryId: CONTACT.categoryId, messageId: "00000000-0000-4000-8000-000000000000" })).toEqual([400, "TEMPLATE_UNAVAILABLE"]);
    expect(await codes({ categoryId: extraCategoryId, messageId: disabledMessageId })).toEqual([400, "TEMPLATE_UNAVAILABLE"]);
    // A real message, but claimed for another category.
    expect(await codes({ categoryId: CONTACT.categoryId, messageId: extraMessageId })).toEqual([400, "TEMPLATE_UNAVAILABLE"]);
    // A reply is not a first message.
    expect(await codes({ categoryId: CONTACT.categoryId, messageId: OWNER_REPLY.messageId })).toEqual([400, "TEMPLATE_UNAVAILABLE"]);
    expect(await codes({ categoryId: "not-a-uuid", messageId: "x" })).toEqual([400, "VALIDATION"]);

    // Disabling the category hides all its messages.
    await prisma.notificationCategory.update({ where: { id: extraCategoryId }, data: { enabled: false } });
    expect(await codes({ categoryId: extraCategoryId, messageId: extraMessageId })).toEqual([400, "TEMPLATE_UNAVAILABLE"]);
    await prisma.notificationCategory.update({ where: { id: extraCategoryId }, data: { enabled: true } });
    expect((await codes({ categoryId: extraCategoryId, messageId: extraMessageId }))[0]).toBe(201);

    // A soft-deleted message can't be sent either.
    await prisma.notificationMessageTemplate.update({ where: { id: extraMessageId }, data: { deletedAt: new Date() } });
    const v2 = await createVehicle(owner, "Refuse car 2");
    const r = await send(visitor, { publicToken: v2.publicToken, categoryId: extraCategoryId, messageId: extraMessageId });
    expect(r.status()).toBe(400);
    await prisma.notificationMessageTemplate.update({ where: { id: extraMessageId }, data: { deletedAt: null } });
  });

  test("the same message to the same vehicle waits for its cooldown; another message doesn't", async () => {
    const v = await createVehicle(owner, "Cooldown car");
    const first = await send(visitor, { publicToken: v.publicToken, ...CONTACT });
    expect(first.status()).toBe(201);

    const again = await send(visitor, { publicToken: v.publicToken, ...CONTACT });
    expect(again.status()).toBe(409);
    const body = await again.json();
    expect(body.code).toBe("DUPLICATE");
    expect(body.retryAfterSeconds).toBeGreaterThan(60);
    expect(body.error).toContain("The owner already got this message");

    const other = await send(visitor, { publicToken: v.publicToken, ...CONTACT_2 });
    expect(other.status()).toBe(201);
    // Only the two accepted sends were stored.
    expect(await prisma.conversation.count({ where: { vehicleId: v.id } })).toBe(2);
  });

  test("two sends of the same message at once: exactly one gets through", async () => {
    const v = await createVehicle(owner, "Race car");
    const results = await Promise.all([
      send(visitor, { publicToken: v.publicToken, ...CONTACT }),
      send(visitor, { publicToken: v.publicToken, ...CONTACT }),
      send(visitor, { publicToken: v.publicToken, ...CONTACT }),
    ]);
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409, 409]);
    expect(await prisma.conversation.count({ where: { vehicleId: v.id } })).toBe(1);
    expect(await prisma.notificationHistory.count({ where: { vehicleId: v.id } })).toBe(1);
  });

  test("replies are predefined too, for the owner and the visitor", async () => {
    const v = await createVehicle(owner, "Reply car");
    const started = await send(visitor, { publicToken: v.publicToken, ...CONTACT });
    const { visitorToken } = await started.json();
    const conv = await prisma.conversation.findFirstOrThrow({ where: { vehicleId: v.id } });
    const ownerReply = (data: Record<string, unknown>) =>
      owner.req.post(`/api/conversations/${conv.id}/reply`, { headers: { Origin: ORIGIN }, data });
    const visitorReply = (data: Record<string, unknown>) =>
      visitor.post(`/api/public/conversations/${visitorToken}`, { headers: visitorHeaders(), data });

    // Free text (the old app's format) is refused, with a hint to update.
    const typed = await ownerReply({ body: "call me" });
    expect(typed.status()).toBe(400);
    expect((await typed.json()).error).toContain("update the OwnerPing app");
    // A visitor follow-up isn't an owner reply, and the reverse.
    expect((await ownerReply({ messageId: VISITOR_REPLY.messageId })).status()).toBe(400);
    expect((await visitorReply({ messageId: OWNER_REPLY.messageId })).status()).toBe(400);
    expect((await visitorReply({ body: "hello" })).status()).toBe(400);

    // The thread offers each side its own options.
    const detail = await (await owner.req.get(`/api/conversations/${conv.id}`)).json();
    const ownerOptions = detail.replyOptions.flatMap((g: { messages: { id: string }[] }) => g.messages.map((m) => m.id));
    expect(ownerOptions).toContain(OWNER_REPLY.messageId);
    const visitorView = await (await visitor.get(`/api/public/conversations/${visitorToken}`)).json();
    const visitorOptions = visitorView.replyOptions.flatMap((g: { messages: { id: string }[] }) => g.messages.map((m) => m.id));
    expect(visitorOptions).toContain(VISITOR_REPLY.messageId);
    expect(visitorOptions).not.toContain(OWNER_REPLY.messageId);

    expect((await ownerReply({ messageId: OWNER_REPLY.messageId, body: "ignored" })).status()).toBe(201);
    // The same reply again right away is a duplicate; a different one is fine.
    expect((await ownerReply({ messageId: OWNER_REPLY.messageId })).status()).toBe(409);
    expect((await ownerReply({ messageId: OWNER_REPLY_2.messageId })).status()).toBe(201);
    expect((await visitorReply({ messageId: VISITOR_REPLY.messageId })).status()).toBe(201);

    const bodies = (await prisma.message.findMany({ where: { conversationId: conv.id }, orderBy: { createdAt: "asc" } })).map((m) => m.body);
    expect(bodies).toEqual([CONTACT.text, OWNER_REPLY.text, OWNER_REPLY_2.text, VISITOR_REPLY.text]);
  });

  test("editing a message later never rewrites what was already sent", async () => {
    const v = await createVehicle(owner, "History car");
    expect((await send(visitor, { publicToken: v.publicToken, categoryId: extraCategoryId, messageId: extraMessageId })).status()).toBe(201);
    const original = `Test message ${run}`;
    await prisma.notificationMessageTemplate.update({ where: { id: extraMessageId }, data: { text: `Edited ${run}` } });

    const conv = await prisma.conversation.findFirstOrThrow({ where: { vehicleId: v.id }, include: { messages: true } });
    expect(conv.messages[0]!.body).toBe(original);
    const history = await prisma.notificationHistory.findFirstOrThrow({ where: { conversationId: conv.id } });
    expect(history.messageText).toBe(original);

    // Deleting the category keeps the conversation's label (soft delete).
    await prisma.notificationCategory.update({ where: { id: extraCategoryId }, data: { deletedAt: new Date() } });
    const detail = await (await owner.req.get(`/api/conversations/${conv.id}`)).json();
    expect(detail.reasonLabel).toBe(`Test category ${run}`);
    await prisma.notificationCategory.update({ where: { id: extraCategoryId }, data: { deletedAt: null } });
    await prisma.notificationMessageTemplate.update({ where: { id: extraMessageId }, data: { text: original } });
  });
});
