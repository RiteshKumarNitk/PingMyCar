/**
 * /admin/categories: an ADMIN creates a category and its messages in the
 * browser, visitors see them at once, and turning a message off hides it.
 * Roles without TEMPLATE_MANAGE are refused, in the UI and in the server
 * action. Every change is audited.
 */
import { test, expect, type Browser, type BrowserContext } from "@playwright/test";
import { signInAsGoogleUser } from "../helpers/auth";
import { E2E_BASE_URL, isLocalDatabaseUrl, E2E_DATABASE_URL, testDb as prisma } from "../helpers/db";

test.skip(!isLocalDatabaseUrl(E2E_DATABASE_URL), "Set E2E_DATABASE_URL to a localhost database (refusing to touch any other DB).");

const ORIGIN = E2E_BASE_URL;
const run = Date.now().toString(36);
const NAME = `Fuel ${run}`;
const TEXT = `Your fuel cap is open ${run}.`;

type Actor = { ctx: BrowserContext; userId: string };

async function signUp(browser: Browser, label: string, role: "ADMIN" | "SUPPORT" | "USER"): Promise<Actor> {
  const ctx = await browser.newContext({ baseURL: ORIGIN });
  const { userId } = await signInAsGoogleUser(ctx, { name: `${label} ${run}` });
  if (role !== "USER") await prisma.user.update({ where: { id: userId }, data: { adminRole: role } });
  return { ctx, userId };
}

let admin: Actor, support: Actor, owner: Actor;
let categoryId: string | undefined;

test.describe.serial("admin categories", () => {
  test.beforeAll(async ({ browser }) => {
    admin = await signUp(browser, "cat-admin", "ADMIN");
    support = await signUp(browser, "cat-support", "SUPPORT");
    owner = await signUp(browser, "cat-owner", "USER");
  });

  test.afterAll(async () => {
    if (categoryId) {
      await prisma.notificationHistory.deleteMany({ where: { categoryId } });
      await prisma.conversation.updateMany({ where: { categoryId }, data: { categoryId: null } });
      await prisma.notificationMessageTemplate.deleteMany({ where: { categoryId } });
      await prisma.notificationCategory.deleteMany({ where: { id: categoryId } });
    }
    for (const a of [admin, support, owner]) await a?.ctx.close();
    await prisma.$disconnect();
  });

  test("an admin creates a category and a message; the QR page shows them", async () => {
    const page = await admin.ctx.newPage();
    await page.goto("/admin/categories");
    await expect(page.getByRole("heading", { name: "Categories", level: 1 })).toBeVisible();
    // The starting categories are listed, grouped by where they are used.
    await expect(page.getByRole("link", { name: "Emergency", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Owner replies" })).toBeVisible();

    const form = page.locator("section", { has: page.getByRole("heading", { name: "New category" }) });
    await form.getByLabel("Name").fill(NAME);
    await form.getByLabel("Description").fill("Something on the vehicle was left open");
    // A color too light for a white icon is refused before saving.
    await form.getByLabel("Color code").fill("#FDE68A");
    await expect(form.getByRole("button", { name: "Create category" })).toBeDisabled();
    await form.getByLabel("Color code").fill("#15803D");
    await form.getByRole("button", { name: "Create category" }).click();
    await page.waitForURL(/\/admin\/categories\/[0-9a-f-]{36}$/);
    categoryId = page.url().split("/").pop()!;

    const add = page.locator("section", { has: page.getByRole("heading", { name: "Messages" }) });
    await add.getByPlaceholder(/New message/).fill(TEXT);
    await add.getByRole("button", { name: "Add message" }).click();
    await expect(page.getByLabel("Message text").first()).toHaveValue(TEXT);
    // The phone preview shows it as visitors will see it.
    await expect(page.getByRole("figure").filter({ hasText: "Visitor's QR page" })).toContainText(TEXT);

    const row = await prisma.notificationCategory.findUniqueOrThrow({ where: { id: categoryId }, include: { templates: true } });
    expect(row).toMatchObject({ name: NAME, use: "CONTACT", color: "#15803D", enabled: true });
    expect(row.templates.map((t) => t.text)).toEqual([TEXT]);

    const audit = await prisma.auditLog.findMany({ where: { actorId: admin.userId, action: { startsWith: "template." } } });
    expect(audit.map((a) => a.action).sort()).toEqual(["template.category.create", "template.message.create"]);

    // A visitor sees it on a vehicle's QR page right away.
    const vehicle = await owner.ctx.request.post("/api/vehicles", { headers: { Origin: ORIGIN }, data: { name: "Admin test car" } });
    const { publicToken } = (await vehicle.json()).vehicle;
    const visitorPage = await (await owner.ctx.browser()!.newContext({ baseURL: ORIGIN })).newPage();
    await visitorPage.goto(`/v/${publicToken}`);
    await visitorPage.getByRole("button", { name: new RegExp(NAME) }).click();
    await expect(visitorPage.getByRole("radio", { name: TEXT })).toBeVisible();
    await visitorPage.context().close();
  });

  test("turning the message off hides the whole category from visitors", async () => {
    const page = await admin.ctx.newPage();
    await page.goto(`/admin/categories/${categoryId}`);
    await page.getByRole("button", { name: /Message 1: on, turn off/ }).click();
    await expect(page.getByRole("button", { name: /Message 1: off, turn on/ })).toBeVisible();

    const vehicle = await prisma.vehicle.findFirstOrThrow({ where: { ownerId: owner.userId }, select: { publicToken: true } });
    const res = await owner.ctx.request.get(`/api/public/vehicles/${vehicle.publicToken}/categories`);
    const ids = (await res.json()).categories.map((c: { id: string }) => c.id);
    expect(ids).not.toContain(categoryId);
  });

  test("SUPPORT and owners can't open or change categories", async () => {
    for (const actor of [support, owner]) {
      const page = await actor.ctx.newPage();
      await page.goto("/admin/categories");
      await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
      await expect(page.getByText(NAME)).toHaveCount(0);
    }

    // Replay the admin's real server-action request with SUPPORT's session.
    const adminPage = await admin.ctx.newPage();
    await adminPage.goto(`/admin/categories/${categoryId}`);
    const [actionReq] = await Promise.all([
      adminPage.waitForRequest((r) => r.method() === "POST" && Boolean(r.headers()["next-action"])),
      adminPage.getByRole("button", { name: /Message 1: off, turn on/ }).click(),
    ]);
    await expect(adminPage.getByRole("button", { name: /Message 1: on, turn off/ })).toBeVisible();
    await prisma.notificationMessageTemplate.updateMany({ where: { categoryId }, data: { enabled: false } });

    const replay = await support.ctx.request.post(actionReq.url(), {
      headers: {
        "Next-Action": actionReq.headers()["next-action"],
        "Content-Type": actionReq.headers()["content-type"] ?? "text/plain;charset=UTF-8",
        Accept: "text/x-component",
        Origin: ORIGIN,
      },
      data: actionReq.postData() ?? "",
    });
    expect(await replay.text()).toContain("Forbidden");
    const t = await prisma.notificationMessageTemplate.findFirstOrThrow({ where: { categoryId } });
    expect(t.enabled).toBe(false);
  });
});
