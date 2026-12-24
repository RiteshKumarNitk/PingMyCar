import { test, expect, type Page } from "@playwright/test";
import { signInWithGoogleAndOnboard, type TestOwner } from "../helpers/auth";
import { deleteUserById, testDb } from "../helpers/db";
import { OWNER_REPLY, VISITOR_REPLY } from "../helpers/templates";

/**
 * Picks a predefined message the way a person does: by tapping its row. The
 * radio inside is visually hidden, so clicking it directly would hit the row's
 * drawn circle instead. The check afterwards proves the choice reached the
 * radio that screen readers and the form use.
 */
async function pick(page: Page, text: string) {
  await page.locator("label").filter({ hasText: text }).click();
  await expect(page.getByRole("radio", { name: text })).toBeChecked();
}

/** The visitor's first message: a category, then one of its predefined messages. */
async function chooseLightsOn(page: Page) {
  await page.getByRole("button", { name: /Lights and doors/ }).click();
  await pick(page, "Your vehicle's lights are on.");
}

test.describe("messaging", () => {
  let owner: TestOwner | undefined;
  let publicToken: string;

  test.beforeEach(async ({ page }) => {
    owner = await signInWithGoogleAndOnboard(page, { name: "Owner Tester", vehicleName: "Honda City" });
    const vehicle = await testDb.vehicle.findFirst({ where: { ownerId: owner!.userId } });
    publicToken = vehicle!.publicToken;
  });

  test.afterEach(async () => {
    await deleteUserById(owner?.userId);
  });

  test("visitor messages the vehicle, owner sees and replies, visitor sees the reply", async ({ page, browser }) => {
    // `page` here is the owner's context, already signed in via beforeEach.
    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    await visitorPage.goto(`/v/${publicToken}`);
    await chooseLightsOn(visitorPage);
    // The preview shows exactly what the owner gets; nothing can be typed.
    await expect(visitorPage.getByText("Lights and doors: Your vehicle's lights are on.")).toBeVisible();
    await expect(visitorPage.locator("textarea")).toHaveCount(0);
    await Promise.all([
      visitorPage.waitForResponse((r) => r.url().includes("/api/public/messages") && r.request().method() === "POST"),
      visitorPage.click('button:has-text("Send message")'),
    ]);
    await visitorPage.waitForURL(/\/c\/[A-Za-z0-9_-]+$/);
    const visitorToken = visitorPage.url().split("/").pop()!;

    await page.goto("/dashboard/messages");
    await expect(page.locator("body")).toContainText("Your vehicle's lights are on.");
    await page.click('a:has-text("Lights and doors")');
    await page.waitForURL(/\/dashboard\/messages\/[a-f0-9-]+$/);

    // The owner replies by choosing; there is no reply text box.
    await expect(page.locator("textarea")).toHaveCount(0);
    await pick(page, OWNER_REPLY.text);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/conversations/") && r.request().method() === "POST"),
      page.getByRole("button", { name: "Send reply" }).click(),
    ]);

    await visitorPage.goto(`/c/${visitorToken}`);
    await expect(visitorPage.locator("body")).toContainText(OWNER_REPLY.text);

    // The visitor's follow-up is chosen too.
    await pick(visitorPage, VISITOR_REPLY.text);
    await Promise.all([
      visitorPage.waitForResponse((r) => r.url().includes(`/api/public/conversations/${visitorToken}`) && r.request().method() === "POST"),
      visitorPage.getByRole("button", { name: "Send reply" }).click(),
    ]);
    await page.reload();
    await expect(page.locator("body")).toContainText(VISITOR_REPLY.text);

    await visitorContext.close();
  });

  test("suggested replies sit in one row, can be hidden, and the reply bar brings them back", async ({ browser }) => {
    // A phone-sized visitor: the replies scroll sideways inside the reply
    // box, never the page.
    const visitorContext = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const visitorPage = await visitorContext.newPage();
    await visitorPage.goto(`/v/${publicToken}`);
    await chooseLightsOn(visitorPage);
    await Promise.all([
      visitorPage.waitForResponse((r) => r.url().includes("/api/public/messages")),
      visitorPage.click('button:has-text("Send message")'),
    ]);
    await visitorPage.waitForURL(/\/c\/[A-Za-z0-9_-]+$/);

    const chips = visitorPage.locator("label").filter({ has: visitorPage.locator('input[name="reply"]') });
    await expect(chips.first()).toBeVisible();
    const tops = await chips.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(tops.length).toBeGreaterThan(1);
    expect(new Set(tops).size).toBe(1);
    expect(await visitorPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Choose, then hide: the bar keeps the choice, and it still sends.
    await pick(visitorPage, VISITOR_REPLY.text);
    await visitorPage.getByRole("button", { name: "Hide suggested replies" }).click();
    await expect(visitorPage.getByRole("radio", { name: VISITOR_REPLY.text })).toBeHidden();
    await expect(visitorPage.getByRole("button", { name: VISITOR_REPLY.text, exact: true })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    await Promise.all([
      visitorPage.waitForResponse(
        (r) => r.url().includes("/api/public/conversations/") && r.request().method() === "POST" && r.ok()
      ),
      visitorPage.getByRole("button", { name: "Send reply" }).click(),
    ]);
    await expect(visitorPage.getByRole("log", { name: "Messages" })).toContainText(VISITOR_REPLY.text);

    // Hidden stays hidden for the visit; the bar shows the replies again.
    await visitorPage.reload();
    await visitorPage.getByRole("button", { name: "Choose a reply" }).click();
    await expect(visitorPage.locator("label").filter({ hasText: VISITOR_REPLY.text })).toBeVisible();
    await expect(visitorPage.getByRole("button", { name: "Hide suggested replies" })).toHaveAttribute("aria-expanded", "true");

    await visitorContext.close();
  });

  test("unknown tokens 404 generically on both public routes", async ({ page }) => {
    const vRes = await page.goto("/v/TOTALLYBOGUS1");
    expect(vRes?.status()).toBe(404);
    const cRes = await page.goto("/c/totally-bogus-visitor-token");
    expect(cRes?.status()).toBe(404);
  });

  test("deactivating the QR shows the inactive state, but an existing thread stays reachable", async ({
    page,
    browser,
  }) => {
    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    await visitorPage.goto(`/v/${publicToken}`);
    await chooseLightsOn(visitorPage);
    await Promise.all([
      visitorPage.waitForResponse((r) => r.url().includes("/api/public/messages")),
      visitorPage.click('button:has-text("Send message")'),
    ]);
    await visitorPage.waitForURL(/\/c\/[A-Za-z0-9_-]+$/);
    const visitorToken = visitorPage.url().split("/").pop()!;

    await page.goto("/dashboard/vehicles");
    await page.getByRole("link", { name: /Honda City/ }).click();
    await page.click('a:has-text("Open QR Page")');
    await page.click('button:has-text("Deactivate QR")');
    await page.getByRole("dialog").locator('button:has-text("Deactivate")').click();
    // The badge now renders from refreshed server state, so seeing "Activate
    // QR" means the PATCH has committed — no DB poll needed.
    await page.waitForSelector('button:has-text("Activate QR")');
    await expect(page.locator("text=Inactive")).toBeVisible();

    const resp = await visitorPage.goto(`/v/${publicToken}`);
    expect(resp?.status()).toBe(200);
    await expect(visitorPage.locator("body")).toContainText("no longer active");

    await visitorPage.goto(`/c/${visitorToken}`);
    await expect(visitorPage.locator("label").filter({ hasText: VISITOR_REPLY.text })).toBeVisible();

    await visitorContext.close();
  });

  test("visitor can report a conversation, owner can block it, closing it for both sides", async ({
    page,
    browser,
  }) => {
    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    await visitorPage.goto(`/v/${publicToken}`);
    await chooseLightsOn(visitorPage);
    await Promise.all([
      visitorPage.waitForResponse((r) => r.url().includes("/api/public/messages")),
      visitorPage.click('button:has-text("Send message")'),
    ]);
    await visitorPage.waitForURL(/\/c\/[A-Za-z0-9_-]+$/);
    const visitorToken = visitorPage.url().split("/").pop()!;

    await visitorPage.click('button:has-text("Report it")');
    await Promise.all([
      visitorPage.waitForResponse((r) => r.url().includes("/report")),
      visitorPage.click('button:has-text("Submit report")'),
    ]);
    await expect(visitorPage.locator("text=Reported. Thank you")).toBeVisible();

    const conversation = await testDb.conversation.findFirst({ where: { vehicle: { publicToken } } });
    const reportCount = await testDb.report.count({ where: { conversationId: conversation!.id } });
    expect(reportCount).toBe(1);

    await page.goto(`/dashboard/messages/${conversation!.id}`);
    await page.click('button:has-text("Block this conversation")');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/block")),
      page.click('button:has-text("Yes, block")'),
    ]);
    await page.reload();
    await expect(page.locator("body")).toContainText("blocked");

    const replyAfterBlock = await visitorPage.request.post(`/api/public/conversations/${visitorToken}`, {
      data: { messageId: VISITOR_REPLY.messageId },
    });
    expect(replyAfterBlock.status()).toBe(400);

    await visitorContext.close();
  });
});
