/**
 * Admin → Analytics counts from the real tables (local test database only),
 * and the Stickers and Analytics pages open from the admin menu. Other tests
 * share the database, so counts are compared before and after seeding.
 */
import { test, expect, type Browser, type BrowserContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma, deleteUserById } from "../helpers/db";
import { allTimeAnalytics, rangeAnalytics, rangeWindow, sumPoints } from "@/lib/admin/analytics";
import { generateVisitorToken, hashVisitorToken } from "@/lib/security/tokens";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const ORIGIN = E2E_BASE_URL;
const run = Date.now().toString(36);
const DAY = 24 * 60 * 60 * 1000;
const CATEGORY = `Analytics ${run}`;
const PICKED = `Analytics test message ${run}.`;

let ownerId: string;
let vehicleId: string;
let categoryId: string;
let adminCtx: BrowserContext | undefined;
let adminId: string | undefined;
let plainCtx: BrowserContext | undefined;
let plainId: string | undefined;

async function conversation(createdAt: Date, withCategory: boolean) {
  return prisma.conversation.create({
    data: {
      vehicleId,
      visitorTokenHash: hashVisitorToken(generateVisitorToken()),
      reason: "MOVE_VEHICLE",
      categoryId: withCategory ? categoryId : null,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 7 * DAY),
    },
  });
}

async function signUp(browser: Browser, label: string, role: "ADMIN" | "USER") {
  const ctx = await browser.newContext({ baseURL: ORIGIN });
  const { userId } = await signInAsGoogleUser(ctx, { name: `${label} ${run}` });
  if (role !== "USER") await prisma.user.update({ where: { id: userId }, data: { adminRole: role } });
  return { ctx, userId };
}

test.describe.serial("admin analytics", () => {
  test.beforeAll(async () => {
    const owner = await prisma.user.create({ data: { name: `Analytics owner ${run}`, email: `analytics-${run}@example.test` } });
    ownerId = owner.id;
    const category = await prisma.notificationCategory.create({ data: { name: CATEGORY, icon: "car", color: "#1d4ed8" } });
    categoryId = category.id;
  });

  test.afterAll(async () => {
    await prisma.notificationHistory.deleteMany({ where: { categoryId } });
    await deleteUserById(ownerId);
    await prisma.notificationCategory.deleteMany({ where: { id: categoryId } });
    await adminCtx?.close();
    await plainCtx?.close();
    await deleteUserById(adminId);
    await deleteUserById(plainId);
  });

  test("counts what was added, by India day, category, message and sticker style", async () => {
    const now = new Date();
    const { dayKeys } = rangeWindow(7, now);
    const today = dayKeys.at(-1)!;
    const before = await rangeAnalytics(prisma, 7, now);
    const beforeAll = await allTimeAnalytics(prisma);

    const vehicle = await prisma.vehicle.create({
      data: {
        ownerId,
        name: `Analytics car ${run}`,
        type: "SCOOTER",
        publicToken: `AN${run}`.toUpperCase().slice(0, 12),
        scanCount: 9,
        lastScanAt: new Date(now.getTime() - 60_000),
        // A key that isn't a sticker style and a value that isn't a number are ignored.
        variantScanCounts: { square: 3, round: 2, bogus: 4, plate: "x" },
      },
    });
    vehicleId = vehicle.id;
    const recent = new Date(now.getTime() - 60_000);
    await conversation(recent, true);
    await conversation(recent, true);
    await conversation(recent, false);
    // Outside the 7-day window: not counted.
    await conversation(new Date(now.getTime() - 10 * DAY), true);
    await prisma.notificationHistory.createMany({
      data: [1, 2, 3].map(() => ({
        vehicleId,
        categoryId,
        senderType: "VISITOR" as const,
        categoryName: CATEGORY,
        messageText: PICKED,
        priority: "NORMAL" as const,
        createdAt: recent,
      })),
    });

    const after = await rangeAnalytics(prisma, 7, now);
    const afterAll = await allTimeAnalytics(prisma);

    expect(after.conversations).toHaveLength(7);
    expect(sumPoints(after.conversations) - sumPoints(before.conversations)).toBe(3);
    const todayCount = (a: typeof after) => a.conversations.find((p) => p.day === today)!.value;
    expect(todayCount(after) - todayCount(before)).toBe(3);
    expect(sumPoints(after.newVehicles) - sumPoints(before.newVehicles)).toBe(1);
    expect(after.vehiclesScanned - before.vehiclesScanned).toBe(1);

    expect(after.byCategory.find((r) => r.label === CATEGORY)?.value).toBe(2);
    const older = (a: typeof after) => a.byCategory.find((r) => r.label === "No category (older app)")?.value ?? 0;
    expect(older(after) - older(before)).toBe(1);
    // Largest first.
    const values = after.byCategory.map((r) => r.value);
    expect(values).toEqual([...values].sort((a, b) => b - a));

    expect(after.visitorPicks - before.visitorPicks).toBe(3);
    expect(after.topVisitorMessages.find((r) => r.label === PICKED)?.value).toBe(3);

    expect(afterAll.totalScans - beforeAll.totalScans).toBe(9);
    const style = (a: typeof afterAll, label: string) => a.scansByStyle.find((r) => r.label === label)?.value ?? 0;
    expect(style(afterAll, "Window vinyl") - style(beforeAll, "Window vinyl")).toBe(3);
    expect(style(afterAll, "Round badge") - style(beforeAll, "Round badge")).toBe(2);
    expect(style(afterAll, "License-plate sticker") - style(beforeAll, "License-plate sticker")).toBe(0);
    const scooters = (a: typeof afterAll) => a.vehiclesByType.find((r) => r.label === "Scooter")?.value ?? 0;
    expect(scooters(afterAll) - scooters(beforeAll)).toBe(1);
  });

  test("an admin opens Analytics and Stickers from the menu; an owner is refused", async ({ browser }) => {
    const admin = await signUp(browser, "an-admin", "ADMIN");
    adminCtx = admin.ctx;
    adminId = admin.userId;
    const page = await adminCtx.newPage();

    await page.goto("/admin/analytics?range=7");
    await expect(page.getByRole("heading", { level: 1, name: "Analytics" })).toBeVisible();
    await expect(page.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText(CATEGORY, { exact: true }).first()).toBeVisible();
    // No menu item is shown as "soon" (a disabled span) any more.
    await expect(page.locator('[aria-disabled="true"]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Orders" })).toHaveCount(0);

    await page.getByRole("link", { name: "Stickers", exact: true }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/admin\/stickers$/);
    await expect(page.getByRole("heading", { level: 1, name: "Stickers" })).toBeVisible();
    await expect(page.getByText("9 scans", { exact: false }).first()).toBeVisible();

    const plain = await signUp(browser, "an-owner", "USER");
    plainCtx = plain.ctx;
    plainId = plain.userId;
    const ownerPage = await plainCtx.newPage();
    await ownerPage.goto("/admin/analytics");
    await expect(ownerPage.getByRole("heading", { name: "Access denied" })).toBeVisible();
    await expect(ownerPage.getByText(CATEGORY)).toHaveCount(0);
  });
});
