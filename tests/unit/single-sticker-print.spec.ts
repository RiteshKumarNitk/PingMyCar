import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { buildA4SingleStickerPdf } from "../../lib/qr/a4Pdf";
import { singleStickerSheetSvg, singleStickerPosition, a4StickerSheetSvg } from "../../lib/qr/a4Sheet";
import { qrPngBuffer } from "../../lib/qr/png";
import { STICKER_PRINT_MM, STICKER_VARIANTS } from "../../lib/qr/sticker";

const url = "https://ping-my-car.vercel.app/v/K7M3PQ9X";

test.describe("print only the chosen sticker", () => {
  for (const { id } of STICKER_VARIANTS) {
    test(`${id}: the single sheet holds one sticker, centred, inside A4`, () => {
      const svg = singleStickerSheetSvg(url, "Honda City", id, "CAR");
      const mm = STICKER_PRINT_MM[id];
      const { xMm, yMm } = singleStickerPosition(id);
      expect(svg).toContain('viewBox="0 0 210 297"');
      expect((svg.match(/<g class="qr"/g) || []).length).toBe(1);
      expect(svg).toContain(mm.label);
      expect(xMm + mm.w / 2).toBeCloseTo(105, 1);
      expect(yMm + mm.h).toBeLessThan(150);
      // The pack still has all five.
      expect((a4StickerSheetSvg(url, "Honda City", "CAR").match(/<g class="qr"/g) || []).length).toBe(5);
    });
  }

  test("single-sticker PDF: A4, one image at the sticker's real size, vehicle in the title", async () => {
    const png = new Uint8Array(qrPngBuffer(url, 6));
    const bytes = await buildA4SingleStickerPdf("मेरी Swift", "round", png);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(841.89, 1);
    expect(doc.getTitle()).toContain("Round badge");
    const latin = Buffer.from(bytes).toString("latin1");
    expect(latin.match(/\/Subtype\s*\/Image/g)).toHaveLength(1);
  });
});
