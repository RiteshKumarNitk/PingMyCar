/**
 * Double submits and races (BUG_REPORT.md BR-02, BR-03, BR-04, BR-05).
 *
 * Fires the same request twice at once, the way a double tap or a retry
 * does, and checks the database ends up in one consistent state with no 500s.
 * Runs only against a localhost database (see playwright.config.ts), never
 * production.
 */
import { test, expect, type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { generateVisitorToken, hashVisitorToken } from "@/lib/security/tokens";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma, deleteUserById } from "../helpers/db";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const ORIGIN = E2E_BASE_URL;
const run = Date.now().toString(36);
type Owner = { ctx: BrowserContext; req: APIRequestContext; userId: string };

async function signUp(browser: Browser, label: string): Promise<Owner> {
  const ctx = await browser.newContext({ baseURL: ORIGIN });
  const { userId } = await signInAsGoogleUser(ctx, { name: `${label} ${run}` });
  return { ctx, req: ctx.request, userId };
}

async function newVehicle(owner: Owner, name: string) {
  const res = await owner.req.post("/api/vehicles", { headers: { Origin: ORIGIN }, data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()).vehicle as { id: string; publicToken: string };
}

/**
 * Seeds a visitor conversation straight into the test database. The races
 * under test are on the owner/report endpoints, so this keeps the suite off
 * the per-IP visitor message limit that other suites rely on.
 */
async function newConversation(vehicleId: string) {
  const visitorToken = generateVisitorToken();
  const conv = await prisma.conversation.create({
    data: {
      vehicleId,
      visitorTokenHash: hashVisitorToken(visitorToken),
      reason: "LIGHTS_ON",
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      messages: { create: { senderType: "VISITOR", reason: "LIGHTS_ON", body: `race ${run}` } },
    },
    select: { id: true },
  });
  return { visitorToken, conversationId: conv.id };
}

const statuses = (rs: { status(): number }[]) => rs.map((r) => r.status()).sort((a, b) => a - b);

let owner: Owner;
let visitor: APIRequestContext;

test.describe("double submits and races", () => {
  test.beforeAll(async ({ browser, playwright }) => {
    owner = await signUp(browser, "race-owner");
    visitor = await playwright.request.newContext({ baseURL: ORIGIN });
  });

  test.afterAll(async () => {
    await deleteUserById(owner?.userId);
    await owner?.ctx.close();
    await visitor?.dispose();
    await prisma.$disconnect();
  });

  test("BR-02: two reports filed at once leave exactly one open report", async () => {
    const v = await newVehicle(owner, "Report race");
    const conv = await newConversation(v.id);
    const ownerReport = () =>
      owner.req.post(`/api/conversations/${conv.conversationId}/report`, { headers: { Origin: ORIGIN }, data: { reason: "spam" } });
    const visitorReport = () =>
      visitor.post(`/api/public/conversations/${conv.visitorToken}/report`, { headers: { Origin: ORIGIN }, data: { reason: "abuse" } });
    const rs = await Promise.all([ownerReport(), visitorReport(), ownerReport(), visitorReport(), ownerReport(), ownerReport()]);
    expect(statuses(rs)).toEqual([200, 200, 200, 200, 200, 201]);
    const open = await prisma.report.count({
      where: { conversationId: conv.conversationId, status: { in: ["NEW", "INVESTIGATING"] } },
    });
    expect(open).toBe(1);
  });

  test("BR-03: deleting the same vehicle twice at once is 200 + 404, never 500", async () => {
    const v = await newVehicle(owner, "Delete race");
    const rs = await Promise.all([
      owner.req.delete(`/api/vehicles/${v.id}`, { headers: { Origin: ORIGIN } }),
      owner.req.delete(`/api/vehicles/${v.id}`, { headers: { Origin: ORIGIN } }),
    ]);
    expect(statuses(rs)).toEqual([200, 404]);
    expect(await prisma.vehicle.count({ where: { id: v.id } })).toBe(0);
    // Exactly one audit row for the one real deletion.
    expect(await prisma.auditLog.count({ where: { action: "VEHICLE_DELETED_BY_OWNER", resourceId: v.id } })).toBe(1);
  });

  test("BR-04: deleting the same conversation twice at once is 200 + 404, never 500", async () => {
    const v = await newVehicle(owner, "Conversation delete race");
    const conv = await newConversation(v.id);
    const rs = await Promise.all([
      owner.req.delete(`/api/conversations/${conv.conversationId}`, { headers: { Origin: ORIGIN } }),
      owner.req.delete(`/api/conversations/${conv.conversationId}`, { headers: { Origin: ORIGIN } }),
    ]);
    expect(statuses(rs)).toEqual([200, 404]);
    expect(await prisma.conversation.count({ where: { id: conv.conversationId } })).toBe(0);
  });

  test("BR-04: a conversation with an open report still can't be deleted", async () => {
    const v = await newVehicle(owner, "Reported conversation");
    const conv = await newConversation(v.id);
    await prisma.report.create({ data: { conversationId: conv.conversationId, reason: "test" } });
    const res = await owner.req.delete(`/api/conversations/${conv.conversationId}`, { headers: { Origin: ORIGIN } });
    expect(res.status()).toBe(409);
    expect(await prisma.conversation.count({ where: { id: conv.conversationId } })).toBe(1);
  });

  test("BR-05: an admin hold can't be lifted by the owner, even mid-request", async () => {
    const v = await newVehicle(owner, "Held QR");
    await prisma.vehicle.update({ where: { id: v.id }, data: { qrActive: false, qrDisabledByAdminAt: new Date() } });
    const rs = await Promise.all([
      owner.req.patch(`/api/vehicles/${v.id}`, { headers: { Origin: ORIGIN }, data: { qrActive: true } }),
      owner.req.patch(`/api/vehicles/${v.id}`, { headers: { Origin: ORIGIN }, data: { qrActive: true } }),
    ]);
    expect(statuses(rs)).toEqual([403, 403]);
    const after = await prisma.vehicle.findUniqueOrThrow({ where: { id: v.id }, select: { qrActive: true } });
    expect(after.qrActive).toBe(false);
  });

  test("double-tapped vehicle rename stays consistent", async () => {
    const v = await newVehicle(owner, "Rename race");
    const rs = await Promise.all([
      owner.req.patch(`/api/vehicles/${v.id}`, { headers: { Origin: ORIGIN }, data: { name: "Renamed" } }),
      owner.req.patch(`/api/vehicles/${v.id}`, { headers: { Origin: ORIGIN }, data: { name: "Renamed" } }),
    ]);
    expect(statuses(rs)).toEqual([200, 200]);
    const after = await prisma.vehicle.findUniqueOrThrow({ where: { id: v.id }, select: { name: true } });
    expect(after.name).toBe("Renamed");
  });
});
