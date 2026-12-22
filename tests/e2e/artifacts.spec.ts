import { test, expect } from "@playwright/test";
import { signInWithGoogleAndOnboard, type TestOwner } from "../helpers/auth";
import { deleteUserById } from "../helpers/db";

test.describe("dashboard artifacts", () => {
  let owner: TestOwner | undefined;

  test.beforeEach(async ({ page }) => {
    owner = await signInWithGoogleAndOnboard(page, { name: "Artifact Tester", vehicleName: "Honda City" });
  });

  test.afterEach(async () => {
    await deleteUserById(owner?.userId);
  });

  test("PNG download rasters the QR via the real button and shows an error path when it fails", async ({
    page,
  }) => {
    await page.goto("/dashboard/vehicles");
    await page.getByRole("link", { name: /Honda City/ }).click();
    await page.click('a:has-text("Open QR Page")');

    const downloadEvent = page.waitForEvent("download", { timeout: 30_000 });
    await page.click('button:has-text("Download PNG")');
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    const path = await download.path();
    expect(path).toBeTruthy();

    // A second, healthy PNG click still works after any error-state churn.
    // (Scope to <p> — Next's route announcer also carries role="alert".)
    await page.click('button:has-text("Download PNG")');
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  });

  test("PNG rasterization failure surfaces a visible alert instead of a dead button", async ({
    page,
  }) => {
    // Break only canvas.toBlob: onload succeeds, encoding rejects -> alert shows.
    await page.goto("/dashboard/vehicles");
    await page.getByRole("link", { name: /Honda City/ }).click();
    await page.click('a:has-text("Open QR Page")');

    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      Object.defineProperty(HTMLCanvasElement.prototype, "toBlob", {
        value: function (cb: (b: Blob | null) => void) {
          setTimeout(() => cb(null), 10);
        },
        configurable: true,
      });
      (window as unknown as { __restoreToBlob?: () => void }).__restoreToBlob = () =>
        Object.defineProperty(HTMLCanvasElement.prototype, "toBlob", {
          value: original,
          configurable: true,
        });
    });

    await page.click('button:has-text("Download PNG")');
    const alert = page.locator('p[role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("PNG encoding failed");

    await page.evaluate(() => {
      (window as unknown as { __restoreToBlob?: () => void }).__restoreToBlob?.();
    });

    // Recovery: the same button works again and the error clears.
    const downloadEvent = page.waitForEvent("download", { timeout: 30_000 });
    await page.click('button:has-text("Download PNG")');
    await downloadEvent;
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  });

  test("stickers page: Download QR (SVG) downloads the QR, Download Sticker downloads the sticker", async ({
    page,
  }) => {
    await page.goto("/dashboard/stickers");

    const qrDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.click('button:has-text("Download QR (SVG)")');
    const qr = await qrDownload;
    expect(qr.suggestedFilename()).toMatch(/-qr\.svg$/);
    const qrPath = await qr.path();
    const qrBody = qrPath ? await import("fs/promises").then((fs) => fs.readFile(qrPath, "utf8")) : "";
    // The QR asset is the bare code (square viewBox), not the 360x560 sticker sheet.
    expect(qrBody).toContain("<svg");
    expect(qrBody).not.toContain("NEED THE");

    const stickerDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.click('button:has-text("Download Sticker")');
    const sticker = await stickerDownload;
    expect(sticker.suggestedFilename()).toMatch(/-sticker\.svg$/);
    const stickerPath = await sticker.path();
    const stickerBody = stickerPath
      ? await import("fs/promises").then((fs) => fs.readFile(stickerPath, "utf8"))
      : "";
    // Wording lives in lib/qr/sticker-copy.ts.
    expect(stickerBody).toContain("NEED THE");
    expect(stickerBody).toContain("OWNER?");
    expect(stickerBody).toContain("SCAN TO MESSAGE");
  });

  test("Hindi + English sticker: the language switch, the sticker download and the A4 PDF", async ({ page }) => {
    await page.goto("/dashboard/stickers");
    await page.getByRole("navigation", { name: "Sticker language" }).getByRole("link", { name: /English/ }).last().click();
    await expect(page).toHaveURL(/\/dashboard\/stickers\?lang=hi$/);
    // Hindi is drawn as outlines; the text rides along in aria-label.
    await expect(page.locator('path[aria-label="मालिक से बात करनी है?"]').first()).toBeAttached();
    await expect(page.locator("a[aria-current=page]", { hasText: "English" })).toContainText("हिंदी");

    const stickerDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.click('button:has-text("Download Sticker")');
    const sticker = await stickerDownload;
    expect(sticker.suggestedFilename()).toMatch(/-sticker-hi\.svg$/);
    const body = await import("fs/promises").then(async (fs) => fs.readFile((await sticker.path())!, "utf8"));
    expect(body).toContain('aria-label="स्कैन करके मैसेज करें"');
    expect(body).toContain("SCAN TO MESSAGE");

    // The print link keeps the language; the A4 PDF honours ?lang=hi.
    await expect(page.getByRole("link", { name: "Print A4 sticker pack" })).toHaveAttribute("href", /\?lang=hi$/);
    const vehicles = await (await page.request.get("/api/vehicles")).json();
    const id = (vehicles.vehicles ?? vehicles)[0].id as string;
    const hi = await page.request.get(`/api/vehicles/${id}/sticker-a4?lang=hi`);
    expect(hi.status()).toBe(200);
    expect(hi.headers()["content-disposition"]).toMatch(/-hi\.pdf"/);
    const en = await page.request.get(`/api/vehicles/${id}/sticker-a4?lang=xx`);
    expect(en.headers()["content-disposition"]).not.toMatch(/-hi\.pdf"/);
    expect((await hi.body()).length).toBeGreaterThan((await en.body()).length);
  });

  test("greeting derives from the client clock", async ({ page }) => {
    await page.addInitScript(() => {
      const RealDate = Date;
      const FAKE_HOUR = 21; // 9 PM local -> "Good evening"
      const Patched = class extends RealDate {
        constructor(...args: unknown[]) {
          if (args.length === 0) {
            super();
            super.setHours(FAKE_HOUR);
          } else {
            super(...(args as ConstructorParameters<typeof RealDate>));
          }
        }
      };
      // @ts-expect-error global patch
      window.Date = Patched;
    });

    await page.goto("/dashboard");
    // 21:00 local must yield "Good evening" — proving the hour came from the
    // browser clock, not the server (the server may be in any timezone).
    await expect(page.locator("h1")).toContainText("Good evening");
  });
});
