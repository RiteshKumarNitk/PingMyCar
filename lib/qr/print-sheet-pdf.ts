import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { buildSheetLayout } from "@/lib/qr/print-sheet";
import { qrStyledPaths } from "@/lib/qr/style";
import { toWinAnsi } from "@/lib/qr/a4Pdf";
import type { StickerLang } from "@/lib/qr/sticker-copy";
import { HINDI_GLYPHS, HINDI_UNITS_PER_EM } from "@/lib/qr/hindi-glyphs";

/**
 * Vector A4 PDF of the print sheet, built from the same layout the SVG
 * variant uses. Millimetres → PDF points (1 mm = 72/25.4 pt), origin flips
 * from top-left (layout space) to bottom-left (PDF space). No rasterized
 * images: QR modules are drawn as vector rectangles, so the code prints
 * crisp at any DPI.
 */
export async function stickerPrintSheetPdf(
  publicUrl: string,
  vehicleName: string,
  lang: StickerLang = "en"
): Promise<Uint8Array> {
  const s = buildSheetLayout(publicUrl, vehicleName, lang);
  const PT = 72 / 25.4;

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([s.widthMm * PT, s.heightMm * PT]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const toX = (mm: number) => mm * PT;
  const toY = (mm: number) => (s.heightMm - mm) * PT;

  // White background.
  page.drawRectangle({
    x: 0,
    y: 0,
    width: s.widthMm * PT,
    height: s.heightMm * PT,
    color: rgb(1, 1, 1),
  });

  // The QR in the modern dot style (lib/qr/style.ts), as two vector paths
  // in module units scaled to millimetres. Dots and rounded eyes are
  // separate shapes, so there are no touching edges to leave seams.
  const qr = qrStyledPaths(s.qr.url, 1);
  const qrOpts = { x: toX(s.qr.xMm), y: toY(s.qr.yMm), scale: s.qr.cellMm * PT, borderWidth: 0 };
  page.drawSvgPath(qr.ink, { ...qrOpts, color: rgb(0x0d / 255, 0x19 / 255, 0x26 / 255) });
  page.drawSvgPath(qr.eyes, { ...qrOpts, color: rgb(0x1e / 255, 0x3a / 255, 0x8a / 255) });

  // Crop marks + rules.
  for (const l of [...s.marks, ...s.lines]) {
    page.drawLine({
      start: { x: toX(l.from[0]), y: toY(l.from[1]) },
      end: { x: toX(l.to[0]), y: toY(l.to[1]) },
      thickness: 0.3,
      color: rgb(0x0d / 255, 0x19 / 255, 0x26 / 255),
    });
  }

  // Text (baseline in layout space is already the y we want).
  for (const t of s.texts) {
    const size = t.sizeMm * PT; // mm font-size → pt
    // Built-in fonts throw on characters outside WinAnsi (a Hindi or emoji
    // vehicle name would fail the whole download), so drop those.
    const text = toWinAnsi(t.text);
    const f = t.bold ? bold : font;
    page.drawText(text, {
      x: t.align === "center" ? toX(t.xMm) - (f.widthOfTextAtSize(text, size) / 2) : toX(t.xMm),
      y: toY(t.yMm),
      size,
      font: f,
      color: rgb(t.color[0], t.color[1], t.color[2]),
      opacity: t.opacity,
    });
  }

  // Hindi lines: pre-shaped outlines drawn as vector paths (the built-in
  // PDF fonts have no Devanagari, and pdf-lib cannot shape it). drawSvgPath
  // takes SVG's y-down coordinates from the given origin.
  for (const h of s.hindi) {
    const g = HINDI_GLYPHS[h.line];
    const k = h.sizeMm / HINDI_UNITS_PER_EM;
    const xMm = h.align === "center" ? h.xMm - (g.advance * k) / 2 : h.xMm;
    page.drawSvgPath(g.d, {
      x: toX(xMm),
      y: toY(h.yMm),
      scale: k * PT,
      color: rgb(h.color[0], h.color[1], h.color[2]),
      opacity: h.opacity,
      borderWidth: 0,
    });
  }

  return pdf.save();
}
