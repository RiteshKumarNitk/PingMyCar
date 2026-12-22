/**
 * The Flutter app's contract: bearer token only, no cookies. App routes take
 * no Origin; Better Auth's own endpoints (update-user, sign-out) need a
 * trusted Origin once a bearer token is present, so the app sends its API
 * base URL there (mobile/lib/core/api_client.dart, authOriginFor).
 *
 * Covers the endpoints the app started using in the 2026-12 mobile update:
 * name/photo (Better Auth update-user), the contact profile ("What visitors
 * see"), scan counts on the vehicle, and server sign-out. ("Seen" on owner
 * replies is covered in conversations.spec.ts.)
 *
 * Setup (never production): see playwright.integration.config.ts.
 */
import { test, expect, type APIRequestContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma } from "../helpers/db";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const run = Date.now().toString(36);
let app: APIRequestContext;
let userId: string;
let vehicleId: string;

test.describe.serial("mobile app API (bearer token)", () => {
  test.beforeAll(async ({ browser, playwright }) => {
    const ctx = await browser.newContext({ baseURL: E2E_BASE_URL });
    ({ userId } = await signInAsGoogleUser(ctx, { name: `Mobile ${run}` }));
    const cookie = (await ctx.cookies()).find((c) => c.name.endsWith("session_token"));
    expect(cookie, "session cookie").toBeTruthy();
    await ctx.close();

    // What the app holds after Google sign-in: the session token, sent as a
    // bearer header. No cookies, no Origin.
    app = await playwright.request.newContext({
      baseURL: E2E_BASE_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${decodeURIComponent(cookie!.value)}` },
    });
    const created = await app.post("/api/vehicles", { data: { name: "Mobile car", registrationNumber: "MH12 AB 1234" } });
    expect(created.status(), await created.text()).toBe(201);
    vehicleId = (await created.json()).vehicle.id;
  });

  test.afterAll(async () => {
    await app?.dispose();
    await prisma.$disconnect();
  });

  test("updates name, preferred name and photo through update-user", async () => {
    // Without an Origin Better Auth refuses the bearer call: this is why the
    // app adds one on /api/auth/* writes.
    const bare = await app.post("/api/auth/update-user", { data: { preferredName: "x" } });
    expect(bare.status()).toBe(403);

    const res = await app.post("/api/auth/update-user", {
      headers: { Origin: E2E_BASE_URL },
      data: { name: "Asha Verma", preferredName: "Asha", image: "https://example.com/a.png" },
    });
    expect(res.status(), await res.text()).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user).toMatchObject({ name: "Asha Verma", preferredName: "Asha", image: "https://example.com/a.png" });

    // The session the app re-reads afterwards carries the new values.
    const session = await (await app.get("/api/auth/get-session")).json();
    expect(session.user.preferredName).toBe("Asha");

    // Empty strings clear the optional fields; non-https photos are refused.
    const auth = { Origin: E2E_BASE_URL };
    expect((await app.post("/api/auth/update-user", { headers: auth, data: { preferredName: "", image: "" } })).status()).toBe(200);
    const bad = await app.post("/api/auth/update-user", { headers: auth, data: { image: "http://example.com/a.png" } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).message).toMatch(/https/);
  });

  test("reads and saves the contact profile", async () => {
    const got = await app.get(`/api/vehicles/${vehicleId}/profile`);
    expect(got.status()).toBe(200);
    expect(typeof (await got.json()).profile.allowMessages).toBe("boolean");

    const saved = await app.patch(`/api/vehicles/${vehicleId}/profile`, {
      data: { showRegistrationNumber: true, allowDamageReports: false },
    });
    expect(saved.status(), await saved.text()).toBe(200);
    expect((await saved.json()).profile).toMatchObject({ showRegistrationNumber: true, allowDamageReports: false });
  });

  test("vehicle carries scan counts for the app's status card", async () => {
    const v = (await (await app.get(`/api/vehicles/${vehicleId}`)).json()).vehicle;
    expect(v.scanCount).toBe(0);
    expect(v).toHaveProperty("variantScanCounts");
    expect(v).toHaveProperty("lastScanAt");
  });

  test("sign-out with the app's Origin ends the server session", async () => {
    const res = await app.post("/api/auth/sign-out", { headers: { Origin: E2E_BASE_URL } });
    expect(res.status(), await res.text()).toBe(200);
    expect((await app.get("/api/vehicles")).status()).toBe(401);
  });
});
