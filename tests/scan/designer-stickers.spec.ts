import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DEFAULT_DESIGNS } from "@/lib/stickers/defaults";
import { printHeightMm, stickerLayout } from "@/lib/stickers/layout";
import { renderSticker } from "@/lib/stickers/render";

/**
 * Every designer sticker must scan, decorative dots and all: the whole
 * sticker is drawn in Chromium at print resolution (12 px/mm, about 300 DPI)
 * and at a third of it (a phone held further away), on white paper and on a
 * dark windscreen, and decoded with jsQR.
 */

const require = createRequire(process.cwd() + "/package.json");
const JSQR_SOURCE = readFileSync(require.resolve("jsqr/dist/jsQR.js"), "utf8");
const URL_IN_QR = "https://pingmycar.test/v/SCANTOKEN";

for (const design of DEFAULT_DESIGNS) {
  test(`${design.name} decodes to the vehicle's link`, async ({ page }) => {
    const layout = stickerLayout.parse(design.layout);
    const svg = renderSticker(layout, URL_IN_QR);
    await page.goto("about:blank");
    await page.addScriptTag({ content: JSQR_SOURCE });
    for (const pxPerMm of [12, 4]) {
      for (const background of ["#ffffff", "#1a2330"]) {
        const size = { w: Math.round(layout.printWidthMm * pxPerMm), h: Math.round(printHeightMm(layout) * pxPerMm) };
        const decoded = await page.evaluate(
          async ({ svg, size, background }) => {
            const img = new Image();
            img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = size.w;
            canvas.height = size.h;
            const ctx = canvas.getContext("2d")!;
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, size.w, size.h);
            ctx.drawImage(img, 0, 0, size.w, size.h);
            const jsQR = (window as unknown as { jsQR: (d: Uint8ClampedArray, w: number, h: number) => { data: string } | null }).jsQR;
            return jsQR(ctx.getImageData(0, 0, size.w, size.h).data, size.w, size.h)?.data ?? null;
          },
          { svg, size, background }
        );
        expect(decoded, `${pxPerMm} px/mm on ${background}`).toBe(URL_IN_QR);
      }
    }
  });
}
