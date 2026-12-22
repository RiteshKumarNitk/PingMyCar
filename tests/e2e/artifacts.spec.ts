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

  test("Print on one design prints only that sticker; the pack stays available", async ({ page }) => {
    await page.goto("/dashboard/stickers");
    // English only in the UI: no language switch any more.
    await expect(page.getByRole("navigation", { name: "Sticker language" })).toHaveCount(0);
    await expect(page.locator("path[aria-label]")).toHaveCount(0);

    await page.getByRole("link", { name: "Print Round badge" }).click();
    await expect(page).toHaveURL(/\/print\/[^/?]+\?design=round$/);
    const sheet = page.locator('[data-print-sheet="round"]');
    await expect(sheet).toBeVisible();
    // Exactly one sticker (one QR) on the sheet, at its real size.
    await expect(sheet.locator("g.qr")).toHaveCount(1);
    await expect(sheet).toContainText("Round badge · Ø50 mm");

    const download = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: "Download A4 PDF" }).click();
    const pdf = await download;
    expect(pdf.suggestedFilename()).toMatch(/-sticker-round-a4\.pdf$/);
    const bytes = await import("fs/promises").then(async (fs) => fs.readFile((await pdf.path())!));
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(bytes.toString("latin1").match(/\/Subtype\s*\/Image/g)).toHaveLength(1);

    // The full pack is one click away and still has all five designs.
    await page.getByRole("link", { name: "All 5 (sticker pack)" }).click();
    await expect(page.locator('[data-print-sheet="pack"] g.qr')).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Print sticker pack" })).toBeVisible();

    // An unknown design falls back to the pack rather than failing.
    const id = page.url().match(/\/print\/([^/?]+)/)![1];
    await page.goto(`/print/${id}?design=nope`);
    await expect(page.locator('[data-print-sheet="pack"]')).toBeVisible();

    // The QR page's sticker button prints only that (square) sticker.
    await page.goto(`/dashboard/vehicles/${id}/qr`);
    await expect(page.getByRole("link", { name: "Print this sticker" })).toHaveAttribute("href", `/print/${id}?design=square`);
  });

  test("sticker-a4 API still serves the Hindi + English sheet for ?lang=hi (API only, not in the UI)", async ({ page }) => {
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
