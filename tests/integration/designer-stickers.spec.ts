/**
 * Designer stickers end to end: Coming Soon can't be downloaded (by button or
 * by request), an admin makes a design Active, then its owner downloads it.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test, expect, type Browser, type BrowserContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { E2E_BASE_URL, E2E_DATABASE_URL, deleteUserById, isLocalDatabaseUrl, testDb as prisma } from "../helpers/db";
import { DEFAULT_DESIGNS } from "@/lib/stickers/defaults";
import { stickerLayout } from "@/lib/stickers/layout";
import { qrPngBuffer } from "@/lib/qr/png";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const run = Date.now().toString(36);
const NAME = `Test hatch ${run}`;
const CATEGORY = `Test cars ${run}`;
const LABEL = `Soon ${run}`.slice(0, 24);

let owner: { ctx: BrowserContext; userId: string };
let other: { ctx: BrowserContext; userId: string };
let admin: { ctx: BrowserContext; userId: string };
let categoryId: string;
let designId: string;
let vehicleId: string;
let settingsBefore: Awaited<ReturnType<typeof prisma.stickerSettings.findUnique>>;

async function signUp(browser: Browser, label: string, role: "USER" | "ADMIN" = "USER") {
  const ctx = await browser.newContext({ baseURL: E2E_BASE_URL });
  const { userId } = await signInAsGoogleUser(ctx, { name: `${label} ${run}` });
  if (role !== "USER") await prisma.user.update({ where: { id: userId }, data: { adminRole: role } });
  return { ctx, userId };
}
const addVehicle = (ownerId: string, name: string) =>
  prisma.vehicle.create({ data: { ownerId, name, type: "CAR", publicToken: randomUUID().slice(0, 8).toUpperCase(), profile: { create: {} } } });
const stickerPath = (vehicle: string) => `/api/vehicles/${vehicle}/designer-sticker?design=${designId}`;

test.describe.serial("designer stickers", () => {
  test.beforeAll(async ({ browser }) => {
    settingsBefore = await prisma.stickerSettings.findUnique({ where: { id: "default" } });
    await prisma.stickerSettings.update({ where: { id: "default" }, data: { comingSoonLabel: LABEL, premiumFreeForNow: true } });
    categoryId = (await prisma.stickerCategory.create({ data: { name: CATEGORY, sortOrder: 1 } })).id;
    designId = (
      await prisma.stickerDesign.create({
        data: { categoryId, name: NAME, status: "COMING_SOON", pricing: "PREMIUM", layout: stickerLayout.parse(DEFAULT_DESIGNS[0]!.layout) },
      })
    ).id;
    [owner, other, admin] = await Promise.all([signUp(browser, "ds-owner"), signUp(browser, "ds-other"), signUp(browser, "ds-admin", "ADMIN")]);
    vehicleId = (await addVehicle(owner.userId, "Family car")).id;
  });

  test.afterAll(async () => {
    await prisma.stickerDesign.deleteMany({ where: { categoryId } });
    await prisma.stickerCategory.deleteMany({ where: { id: categoryId } });
    if (settingsBefore) await prisma.stickerSettings.update({ where: { id: "default" }, data: settingsBefore });
    for (const u of [owner, other, admin]) {
      await u?.ctx.close();
      await deleteUserById(u?.userId);
    }
  });

  test("anyone sees a Coming Soon design with the label from the database", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: E2E_BASE_URL });
    const page = await ctx.newPage();
    await page.goto(`/stickers/gallery?category=${categoryId}`);
    const card = page.getByRole("listitem").filter({ hasText: NAME });
    await expect(card.getByText(LABEL)).toBeVisible();
    await expect(card.getByText("Premium ₹10")).toBeVisible();
    // The five standard stickers are in the gallery too, as Free.
    await page.goto("/stickers/gallery");
    await page.getByRole("link", { name: "Standard (free)" }).click();
    await expect(page).toHaveURL(/category=standard/);
    await expect(page.getByRole("listitem").getByRole("link", { name: /^Get / })).toHaveCount(5);
    await expect(page.getByRole("listitem").filter({ hasText: "Window vinyl" }).getByText("Free", { exact: true })).toBeVisible();
    const preview = await ctx.request.get(`/api/stickers/designs/${designId}/preview`);
    expect(preview.headers()["content-type"]).toContain("image/svg+xml");
    expect(preview.headers()["content-security-policy"]).toContain("default-src 'none'");
    expect((await ctx.request.get(stickerPath(vehicleId))).status()).toBe(401);
    await ctx.close();
  });

  test("a Coming Soon design can't be downloaded, not even by calling the server", async () => {
    const page = await owner.ctx.newPage();
    await page.goto(`/dashboard/stickers/designs/${designId}`);
    await expect(page.getByRole("button", { name: LABEL })).toBeDisabled();
    await expect(page.getByRole("button", { name: /PDF|PNG|SVG/ })).toHaveCount(0);
    const direct = await owner.ctx.request.get(stickerPath(vehicleId));
    expect(direct.status()).toBe(403);
    expect((await direct.json()).code).toBe("DESIGN_LOCKED");
    await page.close();
  });

  test("an owner can't open the admin page or upload artwork", async () => {
    const page = await owner.ctx.newPage();
    await page.goto("/admin/sticker-designs");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
    expect((await owner.ctx.request.post("/api/admin/sticker-artwork", { data: qrPngBuffer("x", 12) })).status()).toBe(403);
    await page.close();
  });

  test("an admin makes it Active, and the owner downloads the sticker for their own vehicle only", async () => {
    const adminPage = await admin.ctx.newPage();
    await adminPage.goto("/admin/sticker-designs");
    await expect(adminPage.getByRole("region", { name: "Standard stickers" }).getByRole("listitem")).toHaveCount(5);
    const status = adminPage.getByRole("group", { name: `Status of ${NAME}` });
    await status.getByRole("button", { name: "Active" }).click();
    await expect(status.getByRole("button", { name: "Active" })).toHaveAttribute("aria-pressed", "true");
    const audit = await prisma.auditLog.findFirst({ where: { resourceId: designId, action: "sticker.design.status" } });
    expect(audit?.metadata).toMatchObject({ fromStatus: "COMING_SOON", toStatus: "ACTIVE" });

    const page = await owner.ctx.newPage();
    await page.goto(`/dashboard/stickers/designs/${designId}`);
    for (const [button, file] of [["Download A4 PDF to print", /\.pdf$/], ["PNG image", /\.png$/], ["SVG for print shops", /\.svg$/]] as const) {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: button }).click();
      const saved = await download;
      expect(saved.suggestedFilename()).toMatch(file);
      expect(readFileSync((await saved.path())!).length).toBeGreaterThan(5000);
    }
    const otherVehicle = await other.ctx.request.get(stickerPath(vehicleId));
    expect(otherVehicle.status()).toBe(404);

    // The admin can lock premium designs until payment exists.
    await prisma.stickerSettings.update({ where: { id: "default" }, data: { premiumFreeForNow: false } });
    expect((await owner.ctx.request.get(stickerPath(vehicleId))).status()).toBe(403);
    await prisma.stickerSettings.update({ where: { id: "default" }, data: { premiumFreeForNow: true } });

    // Hidden: gone for owners, still previewed for the admin.
    await status.getByRole("button", { name: "Hidden" }).click();
    await expect(status.getByRole("button", { name: "Hidden" })).toHaveAttribute("aria-pressed", "true");
    expect((await owner.ctx.request.get(stickerPath(vehicleId))).status()).toBe(404);
    expect((await owner.ctx.request.get(`/api/stickers/designs/${designId}/preview`)).status()).toBe(404);
    expect((await admin.ctx.request.get(`/api/stickers/designs/${designId}/preview`)).status()).toBe(200);
  });

  test("an admin adds a design from uploaded artwork, without any code change", async () => {
    const page = await admin.ctx.newPage();
    await page.goto("/admin/sticker-designs/new");
    const name = `Uploaded ${run}`;
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Category").selectOption(categoryId);
    await page.getByLabel("Price (₹)").fill("25");
    await page.getByLabel("Artwork").setInputFiles({ name: "art.png", mimeType: "image/png", buffer: qrPngBuffer("artwork", 20) });
    await expect(page.getByRole("img", { name: "Sticker preview with an example QR" }).locator("svg image")).toHaveCount(1);
    await page.getByRole("button", { name: "Create design" }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    const row = await prisma.stickerDesign.findFirstOrThrow({ where: { name } });
    expect(row).toMatchObject({ status: "HIDDEN", pricing: "PREMIUM", pricePaise: 2500, categoryId });
    expect(row.artworkId).not.toBeNull();
    const svg = await (await admin.ctx.request.get(`/api/stickers/designs/${row.id}/preview`)).text();
    expect(svg).toMatch(/<image href="data:image\/(png|jpeg);base64,/);
  });
});
