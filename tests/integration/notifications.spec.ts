/**
 * Owner alerts that the visitor and owner never see go wrong silently:
 *
 * - The visitor-waiting reminder: one extra alert to the owner when a visitor
 *   is still waiting (no reply, message not opened) 3 minutes after writing.
 *   It runs on the visitor page's own polling, so these tests poll.
 * - POST /api/devices/test: the owner's "Send a test notification".
 *
 * Push providers are switched off for the test server (playwright.config.ts),
 * so nothing leaves this machine; the database shows what was claimed.
 * Runs only against a localhost database, never production.
 */
import { test, expect, type APIRequestContext, type BrowserContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { generateVisitorToken, hashVisitorToken } from "@/lib/security/tokens";
import { REMINDER_NOTIFICATION_TYPE } from "@/lib/notifications/reminderRules";
import { responseStats } from "@/lib/admin/responseStats";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma, deleteUserById } from "../helpers/db";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const ORIGIN = E2E_BASE_URL;
const run = Date.now().toString(36);
const MIN = 60 * 1000;

let ownerCtx: BrowserContext;
let owner: APIRequestContext;
let ownerId: string;
let vehicleId: string;
let visitor: APIRequestContext;

/** A visitor conversation whose first message was written [minutesAgo]. */
async function seedConversation(opts: {
  minutesAgo: number;
  seen?: boolean;
  ownerReply?: boolean;
  status?: "OPEN" | "CLOSED" | "BLOCKED";
}) {
  const visitorToken = generateVisitorToken();
  const createdAt = new Date(Date.now() - opts.minutesAgo * MIN);
  const conv = await prisma.conversation.create({
    data: {
      vehicleId,
      visitorTokenHash: hashVisitorToken(visitorToken),
      reason: "MOVE_VEHICLE",
      status: opts.status ?? "OPEN",
      createdAt,
      expiresAt: new Date(Date.now() + 24 * 60 * MIN),
      messages: {
        create: [
          {
            senderType: "VISITOR",
            reason: "MOVE_VEHICLE",
            body: `still waiting ${run}`,
            createdAt,
            readAt: opts.seen ? new Date() : null,
          },
          ...(opts.ownerReply
            ? [{ senderType: "OWNER" as const, body: "Coming now", createdAt: new Date(createdAt.getTime() + MIN) }]
            : []),
        ],
      },
    },
    select: { id: true },
  });
  return { visitorToken, conversationId: conv.id };
}

const remindersFor = (conversationId: string) =>
  prisma.notification.count({ where: { userId: ownerId, type: REMINDER_NOTIFICATION_TYPE, messageId: conversationId } });

async function poll(visitorToken: string) {
  const res = await visitor.get(`/api/public/conversations/${visitorToken}`);
  expect(res.status()).toBe(200);
  return (await res.json()) as { ownerReminded: boolean; messages: unknown[] };
}

test.describe("owner alerts", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser, playwright }) => {
    ownerCtx = await browser.newContext({ baseURL: ORIGIN });
    ({ userId: ownerId } = await signInAsGoogleUser(ownerCtx, { name: `alerts-owner ${run}` }));
    owner = ownerCtx.request;
    const res = await owner.post("/api/vehicles", { headers: { Origin: ORIGIN }, data: { name: "Reminder car" } });
    expect(res.status()).toBe(201);
    vehicleId = (await res.json()).vehicle.id;
    visitor = await playwright.request.newContext({ baseURL: ORIGIN });
  });

  test.afterAll(async () => {
    await deleteUserById(ownerId);
    await ownerCtx?.close();
    await visitor?.dispose();
    await prisma.$disconnect();
  });

  test("a visitor waiting 4 minutes gets the owner exactly one reminder, even from parallel polls", async () => {
    const conv = await seedConversation({ minutesAgo: 4 });
    const results = await Promise.all([1, 2, 3, 4].map(() => poll(conv.visitorToken)));
    expect(results.map((r) => r.ownerReminded)).toEqual([true, true, true, true]);
    expect(await remindersFor(conv.conversationId)).toBe(1);

    // Later polls keep telling the visitor, and never send a second one.
    expect((await poll(conv.visitorToken)).ownerReminded).toBe(true);
    expect(await remindersFor(conv.conversationId)).toBe(1);
  });

  test("the visitor's page says the owner was reminded", async ({ browser }) => {
    const conv = await seedConversation({ minutesAgo: 5 });
    const visitorCtx = await browser.newContext({ baseURL: ORIGIN });
    try {
      const page = await visitorCtx.newPage();
      await page.goto(`/c/${conv.visitorToken}`);
      await expect(page.getByText("No reply yet, so we sent the owner a reminder.")).toBeVisible();
      expect(await remindersFor(conv.conversationId)).toBe(1);
    } finally {
      await visitorCtx.close();
    }
  });

  test("no reminder in the first 3 minutes", async () => {
    const conv = await seedConversation({ minutesAgo: 1 });
    expect((await poll(conv.visitorToken)).ownerReminded).toBe(false);
    expect(await remindersFor(conv.conversationId)).toBe(0);
  });

  test("no reminder once the owner has replied", async () => {
    const conv = await seedConversation({ minutesAgo: 6, ownerReply: true });
    expect((await poll(conv.visitorToken)).ownerReminded).toBe(false);
    expect(await remindersFor(conv.conversationId)).toBe(0);
  });

  test("no reminder when the owner already opened the message", async () => {
    const conv = await seedConversation({ minutesAgo: 6, seen: true });
    expect((await poll(conv.visitorToken)).ownerReminded).toBe(false);
    expect(await remindersFor(conv.conversationId)).toBe(0);
  });

  test("no reminder for an hours-old thread or a closed conversation", async () => {
    const old = await seedConversation({ minutesAgo: 90 });
    const closed = await seedConversation({ minutesAgo: 6, status: "CLOSED" });
    expect((await poll(old.visitorToken)).ownerReminded).toBe(false);
    expect((await poll(closed.visitorToken)).ownerReminded).toBe(false);
    expect(await remindersFor(old.conversationId)).toBe(0);
    expect(await remindersFor(closed.conversationId)).toBe(0);
  });

  test("test notification: needs a signed-in owner and refuses other sites", async () => {
    expect((await visitor.post("/api/devices/test", { headers: { Origin: ORIGIN } })).status()).toBe(401);
    expect((await owner.post("/api/devices/test", { headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  });

  test("test notification: reports each channel, then rate-limits", async () => {
    const reg = await owner.post("/api/devices/mobile", {
      headers: { Origin: ORIGIN },
      data: { token: `test-fcm-token-${run}-${"x".repeat(40)}`, platform: "ANDROID", deviceId: `device-${run}` },
    });
    expect(reg.ok()).toBe(true);

    const res = await owner.post("/api/devices/test", { headers: { Origin: ORIGIN } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    // Mobile push is switched off for the test server: the phone is counted,
    // nothing is delivered. This owner has no browser registered.
    expect(body.mobile).toEqual({ configured: false, devices: 1, delivered: 0 });
    expect(body.web.devices).toBe(0);
    expect(body.web.delivered).toBe(0);

    // 5 tests per 10 minutes: four more pass, the sixth is refused.
    for (let i = 0; i < 4; i++) {
      expect((await owner.post("/api/devices/test", { headers: { Origin: ORIGIN } })).status()).toBe(200);
    }
    expect((await owner.post("/api/devices/test", { headers: { Origin: ORIGIN } })).status()).toBe(429);
  });

  test("admin response stats count new conversations, replies and reminders", async () => {
    // Other tests share the database, so compare before and after.
    const before = await responseStats(prisma, 30);
    await seedConversation({ minutesAgo: 10, ownerReply: true });
    const waiting = await seedConversation({ minutesAgo: 4 });
    expect((await poll(waiting.visitorToken)).ownerReminded).toBe(true);

    const after = await responseStats(prisma, 30);
    expect(after.conversations - before.conversations).toBe(2);
    expect(after.replied - before.replied).toBe(1);
    expect(after.reminders - before.reminders).toBe(1);
    expect(after.medianReplyMinutes).not.toBeNull();
    expect(after.medianReplyMinutes!).toBeGreaterThanOrEqual(0);
  });
});
