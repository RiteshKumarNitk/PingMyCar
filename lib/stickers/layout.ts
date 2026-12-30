import { z } from "@/lib/validation/zod";

/**
 * A designer sticker as data. The whole drawing (vehicle shape, colours,
 * words, where the QR goes) is one JSON value on StickerDesign.layout, so a
 * new design is a database row, not a code change. lib/stickers/render.ts
 * turns it into SVG.
 *
 * Everything that reaches the SVG is checked here: colours are #RRGGBB or a
 * palette name, paths hold only path characters, and text is escaped when
 * drawn. Admin input is parsed with this schema before it is stored.
 */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a color like #2563EB.");
/** A fixed colour, or "$name" for a palette colour the admin can change. */
const paint = z.union([hex, z.string().regex(/^\$[a-z]{1,20}$/)]);
const unit = z.number().min(-2000).max(4000);
const length = z.number().min(0).max(4000);
const path = z.string().min(2).max(6000).regex(/^[MmLlHhVvCcSsQqTtAaZz0-9 ,.\-]+$/, "Invalid shape.");
const label = z
  .string()
  .trim()
  .min(1, "Sticker text can't be empty.")
  .max(60, "Sticker text can be at most 60 characters.")
  .refine((s) => !/[\u0000-\u001f\u007f<>]/.test(s), "Sticker text can't contain < or >.");
const strokeFields = { fill: paint.optional(), stroke: paint.optional(), strokeWidth: length.optional(), opacity: z.number().min(0).max(1).optional() };

const layer = z.discriminatedUnion("type", [
  z.object({ type: z.literal("path"), d: path, ...strokeFields }),
  z.object({ type: z.literal("circle"), cx: unit, cy: unit, r: length, dash: z.tuple([length, length]).optional(), ...strokeFields }),
  /** Decorative QR-like dots inside a shape, on the same grid as the real QR. */
  z.object({ type: z.literal("mosaic"), d: path, color: paint, accent: paint.optional() }),
  z.object({
    type: z.literal("text"),
    text: label,
    x: unit,
    y: unit,
    size: z.number().min(6).max(200),
    fill: paint,
    anchor: z.enum(["start", "middle", "end"]).default("middle"),
    weight: z.number().int().min(400).max(900).default(800),
    spacing: z.number().min(0).max(0.5).default(0),
    /** Squeezes the words to this width when they would be longer. */
    maxWidth: length.optional(),
  }),
  /** Text along a circle: `top` reads clockwise over it, `bottom` under it. */
  z.object({
    type: z.literal("arc"),
    text: label,
    cx: unit,
    cy: unit,
    r: length,
    side: z.enum(["top", "bottom"]),
    size: z.number().min(6).max(200),
    fill: paint,
    spacing: z.number().min(0).max(0.5).default(0.08),
  }),
  /** Uploaded artwork (StickerArtwork), stretched over the whole sticker. */
  z.object({ type: z.literal("artwork"), id: z.uuid() }),
]);

export const stickerLayout = z
  .object({
    w: z.number().min(100).max(2000),
    h: z.number().min(100).max(2000),
    /** Printed width in millimetres; the height follows the drawing. */
    printWidthMm: z.number().min(40, "The sticker must be at least 40 mm wide.").max(180, "The sticker can be at most 180 mm wide (A4)."),
    palette: z.record(z.string().regex(/^[a-z]{1,20}$/), hex),
    layers: z.array(layer).min(1).max(80),
    qr: z.object({
      x: length,
      y: length,
      size: z.number().min(20).max(2000),
      ink: paint,
      eye: paint,
      panel: paint,
      /** White margin around the code, in QR modules. */
      quiet: z.number().min(2).max(6),
      /** Small drawing over the middle, on a 24 × 24 grid. */
      icon: z.object({ d: path, fill: paint }).optional(),
    }),
    /** Layers drawn after the QR (they must stay clear of it). */
    top: z.array(layer).max(40).default([]),
  })
  .superRefine((l, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const q = l.qr;
    const moat = (q.size / 25) * q.quiet;
    if (q.x - moat < 0 || q.y - moat < 0 || q.x + q.size + moat > l.w || q.y + q.size + moat > l.h) {
      return fail("The QR and its white margin must be inside the sticker.");
    }
    if (printHeightMm(l) > 250) fail("The sticker is too tall for an A4 page. Make it narrower.");
    if ((q.size / l.w) * l.printWidthMm < MIN_QR_MM) {
      fail(`The printed QR would be smaller than ${MIN_QR_MM} mm and hard to scan. Make the QR or the sticker bigger.`);
    }
    const used = [q.ink, q.eye, q.panel, q.icon?.fill, ...[...l.layers, ...l.top].flatMap((x) => ["fill" in x && x.fill, "stroke" in x && x.stroke, "color" in x && x.color, "accent" in x && x.accent])];
    for (const c of used) if (c && c.startsWith("$") && !l.palette[c.slice(1)]) return fail(`Unknown color ${c}.`);
    const panel = luminance(resolvePaint(l.palette, q.panel));
    for (const c of [q.ink, q.eye]) {
      if (contrast(panel, luminance(resolvePaint(l.palette, c))) < MIN_QR_CONTRAST || panel < 0.5) {
        return fail("The QR needs dark dots on a light background, or phones can't read it. Choose a darker QR color.");
      }
    }
  });

export type StickerLayout = z.output<typeof stickerLayout>;
export type StickerLayoutInput = z.input<typeof stickerLayout>;

/** Smallest printed QR side: below this, scanning at arm's length is unreliable. */
export const MIN_QR_MM = 25;
export const MIN_QR_CONTRAST = 7;

export function printHeightMm(l: { w: number; h: number; printWidthMm: number }): number {
  return Math.round(((l.h / l.w) * l.printWidthMm) * 10) / 10;
}

export function resolvePaint(palette: Record<string, string>, p: string): string {
  return p.startsWith("$") ? (palette[p.slice(1)] ?? "#000000") : p;
}

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The words on a sticker, in drawing order, for the admin form. */
export function layoutTexts(l: StickerLayout): string[] {
  return [...l.layers, ...l.top].flatMap((x) => (x.type === "text" || x.type === "arc" ? [x.text] : []));
}

/** The same layout with its words replaced (same order as layoutTexts). */
export function withTexts(l: StickerLayout, texts: string[]): StickerLayout {
  let i = 0;
  const swap = (x: StickerLayout["layers"][number]) =>
    x.type === "text" || x.type === "arc" ? { ...x, text: texts[i++] ?? x.text } : x;
  return { ...l, layers: l.layers.map(swap), top: l.top.map(swap) };
}

export function artworkId(l: StickerLayout): string | null {
  for (const x of l.layers) if (x.type === "artwork") return x.id;
  return null;
}

/** Starting layout for uploaded artwork: the picture, with the QR in the middle. */
export function artworkLayout(id: string, widthPx: number, heightPx: number): StickerLayoutInput {
  const w = 1000;
  const h = Math.min(2000, Math.max(300, Math.round((heightPx / widthPx) * w)));
  const size = Math.round(Math.min(w, h) * 0.45);
  return {
    w,
    h,
    printWidthMm: h > w ? 80 : 100,
    palette: { ink: "#0d1926", eye: "#1e3a8a" },
    layers: [{ type: "artwork", id }],
    qr: { x: Math.round((w - size) / 2), y: Math.round((h - size) / 2), size, ink: "$ink", eye: "$eye", panel: "#ffffff", quiet: 3 },
  };
}
