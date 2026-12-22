import { test, expect } from "@playwright/test";
import { inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";
import { HINDI_GLYPHS } from "../../lib/qr/hindi-glyphs";
import { hindiSvgPath, hindiWidth } from "../../lib/qr/hindi-text";
import { STICKER_COPY_HI, parseStickerLang } from "../../lib/qr/sticker-copy";
import { stickerSvgMarkup, STICKER_VARIANTS, STICKER_SOURCE_PX } from "../../lib/qr/sticker";
import { stickerPrintSheetSvg, buildSheetLayout } from "../../lib/qr/print-sheet";
import { stickerPrintSheetPdf } from "../../lib/qr/print-sheet-pdf";
import { a4StickerSheetSvg } from "../../lib/qr/a4Sheet";

const url = "https://ping-my-car.vercel.app/v/K7M3PQ9X";

test.describe("Hindi + English sticker", () => {
  test("generated outlines match the Hindi copy (regenerate after changing STICKER_COPY_HI)", () => {
    for (const [key, text] of Object.entries(STICKER_COPY_HI)) {
      const g = HINDI_GLYPHS[key as keyof typeof HINDI_GLYPHS];
      expect(g, `outline for ${key}`).toBeDefined();
      expect(g.text, `outline text for ${key}`).toBe(text);
      expect(g.advance).toBeGreaterThan(1000);
      expect(g.d).toMatch(/^M-?\d/);
    }
    expect(Object.keys(HINDI_GLYPHS).sort()).toEqual(Object.keys(STICKER_COPY_HI).sort());
  });

  test("the font license ships next to the font", () => {
    const dir = path.join(__dirname, "../../scripts/sticker-hindi");
    expect(readFileSync(path.join(dir, "OFL.txt"), "utf8")).toContain("SIL Open Font License");
    expect(readFileSync(path.join(dir, "NotoSansDevanagari-VF.ttf")).length).toBeGreaterThan(100_000);
  });

  test("parseStickerLang only accepts hi; anything else is English", () => {
    expect(parseStickerLang("hi")).toBe("hi");
    expect(parseStickerLang("en")).toBe("en");
    expect(parseStickerLang(null)).toBe("en");
    expect(parseStickerLang("HI<script>")).toBe("en");
  });

  test("hindiSvgPath anchors and shrinks to fit", () => {
    const w = hindiWidth("headline", 20);
    const mid = hindiSvgPath("headline", { x: 100, y: 50, size: 20, anchor: "middle", fill: "#000" });
    expect(mid).toContain(`translate(${Math.round((100 - w / 2) * 100) / 100} 50)`);
    expect(mid).toContain(`aria-label="${STICKER_COPY_HI.headline}"`);
    const fitted = hindiSvgPath("headline", { x: 0, y: 0, size: 100, fill: "#000", maxWidth: 50 });
    const scale = Number(fitted.match(/scale\(([\d.]+)\)/)![1]);
    expect(scale * HINDI_GLYPHS.headline.advance).toBeLessThanOrEqual(50.05);
  });

  for (const { id } of STICKER_VARIANTS) {
    test(`${id}: hi has Hindi outlines plus the English CTA; en has none; same QR`, () => {
      const en = stickerSvgMarkup(url, id, "CAR");
      const hi = stickerSvgMarkup(url, id, "CAR", "hi");
      expect(en).not.toContain("aria-label=\"");
      expect(hi).toContain('role="img"');
      expect(hi).toMatch(id === "plate" ? /Need the owner\? Scan to message\./ : /SCAN TO MESSAGE/);
      expect(hi).toContain(id === "plate" ? STICKER_COPY_HI.plateSub : STICKER_COPY_HI.headline);
      // No raw Devanagari as <text>: it would depend on the viewer's fonts.
      expect(hi.replace(/aria-label="[^"]*"/g, "")).not.toMatch(/[\u0900-\u097F]/);
      // Identical QR modules in both languages.
      const modules = (svg: string) => svg.match(/<g class="qr"[^>]*>[\s\S]*?<\/g>/)?.[0];
      expect(modules(en)).toBeTruthy();
      expect(modules(hi)).toBe(modules(en));
      expect(hi).toContain(`viewBox="0 0 ${STICKER_SOURCE_PX[id].w} ${STICKER_SOURCE_PX[id].h}"`);
    });
  }

  test("Hindi lines stay inside each sticker's canvas", () => {
    for (const { id } of STICKER_VARIANTS) {
      const svg = stickerSvgMarkup(url, id, "CAR", "hi");
      const W = STICKER_SOURCE_PX[id].w;
      for (const m of svg.matchAll(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)[^>]*aria-label|aria-label="([^"]+)" transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)"/g)) {
        const text = m[4];
        const x = Number(m[5]);
        const k = Number(m[7]);
        const g = Object.values(HINDI_GLYPHS).find((v) => v.text === text)!;
        expect(x, `${id}: "${text}" left edge`).toBeGreaterThanOrEqual(10);
        expect(x + g.advance * k, `${id}: "${text}" right edge`).toBeLessThanOrEqual(W - 10);
      }
    }
  });

  test("A4 sheet: Hindi layout in SVG and as vector paths in the PDF", async () => {
    const layout = buildSheetLayout(url, "Honda City", "hi");
    expect(layout.hindi.map((h) => h.line)).toEqual(["headline", "cta", "trust"]);
    expect(buildSheetLayout(url, "Honda City").hindi).toEqual([]);

    const svg = stickerPrintSheetSvg(url, "Honda City", "hi");
    expect(svg).toContain(STICKER_COPY_HI.cta);
    expect(svg).toContain("SCAN TO MESSAGE");
    expect(svg).toContain("NEED THE OWNER?");

    const enPdf = Buffer.from(await stickerPrintSheetPdf(url, "Honda City"));
    const hiPdf = Buffer.from(await stickerPrintSheetPdf(url, "Honda City", "hi"));
    expect(hiPdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const content = (buf: Buffer) => {
      const latin = buf.toString("latin1");
      const start = latin.indexOf("stream\n") + 7;
      return inflateSync(buf.subarray(start, latin.indexOf("endstream", start))).toString("latin1");
    };
    // Outlines arrive as Bézier curves (c/v/y ops). The round QR dots are
    // curves too, so compare: Hindi adds 100+ on top of the English sheet.
    const curves = (s: string) => (s.match(/ [cvy]\n/g) || []).length;
    expect(curves(content(hiPdf))).toBeGreaterThan(curves(content(enPdf)) + 100);
  });

  test("A4 sticker pack passes the language to every design", () => {
    const hi = a4StickerSheetSvg(url, "Honda City", "CAR", "hi");
    expect((hi.match(/aria-label="/g) || []).length).toBeGreaterThanOrEqual(5);
    expect(a4StickerSheetSvg(url, "Honda City", "CAR")).not.toContain("aria-label=\"");
  });
});
