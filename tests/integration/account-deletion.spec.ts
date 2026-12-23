/**
 * Account deletion, end to end (web cookie + app bearer), against a local
 * database only. Proves what the privacy policy and /delete-account promise:
 * data is deleted (or anonymized while a report is open) and every device is
 * signed out.
 */
import { test, expect, type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";
import { addSessionFor, signInAsGoogleUser } from "../helpers/auth";
import { generateVisitorToken, hashVisitorToken } from "@/lib/security/tokens";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma, deleteUserById } from "../helpers/db";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const ORIGIN = E2E_BASE_URL;
const run = Date.now().toString(36);

type Devices = { userId: string; web: BrowserContext; web2: BrowserContext; app: APIRequestContext };

/** One owner on three devices: two browsers (cookies) and the app (bearer). */
async function ownerOnThreeDevices(browser: Browser, playwright: { request: { newContext: (o: object) => Promise<APIRequestContext> } }, label: string): Promise<Devices> {
  const web = await browser.newContext({ baseURL: ORIGIN });
  const { userId } = await signInAsGoogleUser(web, { name: `${label} ${run}` });
  const web2 = await browser.newContext({ baseURL: ORIGIN });
  await addSessionFor(web2, userId);
  const phone = await browser.newContext({ baseURL: ORIGIN });
  await addSessionFor(phone, userId);
  const token = (await phone.cookies()).find((c) => c.name.endsWith("session_token"))!.value;
  await phone.close();
  const app = await playwright.request.newContext({
    baseURL: ORIGIN,
    extraHTTPHeaders: { Authorization: `Bearer ${decodeURIComponent(token)}` },
  });
  return { userId, web, web2, app };
}

async function seedVehicleWithConversation(userId: string, name: string) {
  const vehicle = await prisma.vehicle.create({
    data: { ownerId: userId, name, publicToken: `del${run}${Math.random().toString(36).slice(2, 8)}`, profile: { create: {} } },
  });
  const conversation = await prisma.conversation.create({
    data: {
      vehicleId: vehicle.id,
      visitorTokenHash: hashVisitorToken(generateVisitorToken()),
      reason: "LIGHTS_ON",
      expiresAt: new Date(Date.now() + 86_400_000),
      messages: { create: { senderType: "VISITOR", reason: "LIGHTS_ON", body: `secret ${run}` } },
    },
  });
  return { vehicle, conversation };
}

const signedIn = async (req: APIRequestContext) => (await req.get("/api/vehicles")).status();

test.describe("account deletion", () => {
  test.afterAll(async () => prisma.$disconnect());

  test("deletes everything and signs out every device (web + app)", async ({ browser, playwright }) => {
    const d = await ownerOnThreeDevices(browser, playwright, "delete-me");
    await seedVehicleWithConversation(d.userId, "Car one");
    await seedVehicleWithConversation(d.userId, "Car two");
    await prisma.device.create({ data: { userId: d.userId, fcmToken: `fcm-${run}-a`, platform: "ANDROID" } });
    // Every device is signed in and has made a request (so any cookie cache is warm).
    for (const req of [d.web.request, d.web2.request, d.app]) expect(await signedIn(req)).toBe(200);
    expect(await prisma.session.count({ where: { userId: d.userId } })).toBe(3);

    const res = await d.web.request.delete("/api/account", { headers: { Origin: ORIGIN } });
    expect(res.status(), await res.text()).toBe(200);

    expect(await prisma.user.count({ where: { id: d.userId } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: d.userId } })).toBe(0);
    expect(await prisma.account.count({ where: { userId: d.userId } })).toBe(0);
    expect(await prisma.device.count({ where: { userId: d.userId } })).toBe(0);
    expect(await prisma.vehicle.count({ where: { ownerId: d.userId } })).toBe(0);
    expect(await prisma.message.count({ where: { body: `secret ${run}` } })).toBe(0);

    // Signed out everywhere: the browser that asked, the other browser, the app.
    expect(await signedIn(d.web.request)).toBe(401);
    expect(await signedIn(d.web2.request)).toBe(401);
    expect(await signedIn(d.app)).toBe(401);
    // The audit row exists and no longer points at the person.
    const audit = await prisma.auditLog.findFirst({ where: { action: "ACCOUNT_DELETED_BY_OWNER", resourceId: d.userId } });
    expect(audit?.actorId ?? null).toBeNull();

    await d.web.close();
    await d.web2.close();
    await d.app.dispose();
  });

  test("with an open report: anonymizes, keeps only the reported conversation, signs out every device", async ({ browser, playwright }) => {
    const d = await ownerOnThreeDevices(browser, playwright, "reported");
    const kept = await seedVehicleWithConversation(d.userId, "Reported car");
    const gone = await seedVehicleWithConversation(d.userId, "Other car");
    await prisma.report.create({ data: { conversationId: kept.conversation.id, reason: "abuse" } });
    for (const req of [d.web.request, d.web2.request, d.app]) expect(await signedIn(req)).toBe(200);

    const res = await d.app.delete("/api/account");
    expect(res.status(), await res.text()).toBe(200);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: d.userId } });
    expect(user.name).toBe("Deleted user");
    expect(user.email).toBe(`deleted-${d.userId}@deleted.invalid`);
    expect(user.image).toBeNull();
    expect(user.suspendedAt).not.toBeNull();
    expect(await prisma.session.count({ where: { userId: d.userId } })).toBe(0);
    expect(await prisma.account.count({ where: { userId: d.userId } })).toBe(0);

    const conv = await prisma.conversation.findUniqueOrThrow({ where: { id: kept.conversation.id } });
    expect(conv.status).toBe("BLOCKED");
    const vehicle = await prisma.vehicle.findUniqueOrThrow({ where: { id: kept.vehicle.id } });
    expect(vehicle.qrActive).toBe(false);
    expect(vehicle.name).toBe("Deleted vehicle");
    expect(await prisma.vehicle.count({ where: { id: gone.vehicle.id } })).toBe(0);

    expect(await signedIn(d.web.request)).toBe(401);
    expect(await signedIn(d.web2.request)).toBe(401);
    expect(await signedIn(d.app)).toBe(401);

    await deleteUserById(d.userId);
    await d.web.close();
    await d.web2.close();
    await d.app.dispose();
  });

  test("a cross-site request can't delete the account", async ({ browser }) => {
    const web = await browser.newContext({ baseURL: ORIGIN });
    const { userId } = await signInAsGoogleUser(web, { name: `csrf ${run}` });
    const res = await web.request.delete("/api/account", { headers: { Origin: "https://evil.example" } });
    expect(res.status()).toBe(403);
    expect(await prisma.user.count({ where: { id: userId } })).toBe(1);
    await deleteUserById(userId);
    await web.close();
  });

  test("without a session it is 401 and nothing is deleted", async ({ playwright }) => {
    const anon = await playwright.request.newContext({ baseURL: ORIGIN });
    expect((await anon.delete("/api/account", { headers: { Origin: ORIGIN } })).status()).toBe(401);
    await anon.dispose();
  });

  test("staff accounts are refused (409) and stay intact", async ({ browser }) => {
    const web = await browser.newContext({ baseURL: ORIGIN });
    const { userId } = await signInAsGoogleUser(web, { name: `staff ${run}` });
    await prisma.user.update({ where: { id: userId }, data: { adminRole: "MODERATOR" } });
    const res = await web.request.delete("/api/account", { headers: { Origin: ORIGIN } });
    expect(res.status()).toBe(409);
    expect(await prisma.user.count({ where: { id: userId } })).toBe(1);
    await deleteUserById(userId);
    await web.close();
  });
});
