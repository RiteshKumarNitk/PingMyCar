import { HINDI_GLYPHS, HINDI_UNITS_PER_EM, type HindiLine } from "@/lib/qr/hindi-glyphs";

/** Width of a Hindi line at a font size, in the same units as `size`. */
export function hindiWidth(line: HindiLine, size: number): number {
  return (HINDI_GLYPHS[line].advance * size) / HINDI_UNITS_PER_EM;
}

/**
 * A Hindi sticker line as one SVG <path>, placed like <text>: `x`/`y` is
 * the baseline anchor, `size` the font size. `maxWidth` shrinks the line to
 * fit instead of overflowing. The text itself rides along in aria-label so
 * screen readers and text searches still find it.
 */
export function hindiSvgPath(
  line: HindiLine,
  opts: {
    x: number;
    y: number;
    size: number;
    anchor?: "start" | "middle" | "end";
    fill: string;
    opacity?: number;
    maxWidth?: number;
  }
): string {
  const g = HINDI_GLYPHS[line];
  let size = opts.size;
  if (opts.maxWidth && hindiWidth(line, size) > opts.maxWidth) {
    size = (opts.maxWidth * HINDI_UNITS_PER_EM) / g.advance;
  }
  const k = size / HINDI_UNITS_PER_EM;
  const w = g.advance * k;
  const anchor = opts.anchor ?? "start";
  const x0 = anchor === "middle" ? opts.x - w / 2 : anchor === "end" ? opts.x - w : opts.x;
  const op = opts.opacity !== undefined && opts.opacity < 1 ? ` fill-opacity="${opts.opacity}"` : "";
  return `<path role="img" aria-label="${g.text}" transform="translate(${r(x0)} ${r(opts.y)}) scale(${k.toFixed(5)})" fill="${opts.fill}"${op} d="${g.d}"/>`;
}

const r = (n: number) => Math.round(n * 100) / 100;
