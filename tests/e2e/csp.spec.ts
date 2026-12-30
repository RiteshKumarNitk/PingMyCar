import { test, expect, type Page } from "@playwright/test";
import { signInWithGoogleAndOnboard, type TestOwner } from "../helpers/auth";
import { deleteUserById } from "../helpers/db";

/**
 * S-06: the Content-Security-Policy is enforced. Every page the web app
 * serves must load without a single violation, or something on it is
 * silently broken for real users. Also run against a production build
 * (`next build && next start`, E2E_REUSE_SERVER=1), where there is no eval.
 */

async function watchCsp(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(msg.text())) violations.push(msg.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`Content Security Policy violation: ${e.violatedDirective} blocked ${e.blockedURI} on ${location.pathname} (${e.sourceFile}:${e.lineNumber}:${e.columnNumber})`);
    });
  });
  return violations;
}

test.describe("content security policy", () => {
  let owner: TestOwner | undefined;

  test.afterEach(async () => {
    await deleteUserById(owner?.userId);
    owner = undefined;
  });

  test("is enforced, not report-only", async ({ request }) => {
    const res = await request.get("/");
    const csp = res.headers()["content-security-policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers()["content-security-policy-report-only"]).toBeUndefined();
  });

  test("public pages load without violations", async ({ page }) => {
    const violations = await watchCsp(page);
    for (const path of ["/", "/how-it-works", "/stickers", "/stickers/gallery", "/faq", "/privacy-policy", "/login", "/login/staff"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }
    expect(violations).toEqual([]);
  });

  test("owner pages, the visitor page and the print pack load without violations", async ({ page }) => {
    owner = await signInWithGoogleAndOnboard(page, { name: "CSP Tester", vehicleName: "Honda City" });
    const violations = await watchCsp(page);
    const { vehicles } = await (await page.request.get("/api/vehicles")).json();
    const v = vehicles[0] as { id: string; publicToken: string };

    for (const path of [
      "/dashboard",
      "/dashboard/vehicles",
      `/dashboard/vehicles/${v.id}`,
      `/dashboard/vehicles/${v.id}/qr`,
      `/dashboard/vehicles/${v.id}/profile`,
      "/dashboard/stickers",
      "/dashboard/stickers/designs",
      "/dashboard/messages",
      "/dashboard/profile",
      "/dashboard/settings",
      `/print/${v.id}`,
      `/print/${v.id}?design=plate`,
      `/v/${v.publicToken}`,
    ]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }

    // The print pack rasterises the stickers in a canvas and builds the PDF
    // with a lazily loaded pdf-lib: blob: URLs and a dynamic chunk.
    await page.goto(`/print/${v.id}`);
    const download = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: /PDF/i }).first().click();
    expect((await download).suggestedFilename()).toMatch(/a4-sticker-pack\.pdf$/);

    expect(violations).toEqual([]);
  });
});
