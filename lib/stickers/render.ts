import { qrShapes, qrStyledPaths } from "@/lib/qr/style";
import { resolvePaint, type StickerLayout } from "@/lib/stickers/layout";

/**
 * Draws a designer sticker (lib/stickers/layout.ts) as a standalone SVG.
 *
 * The real QR is untouched: same link, same dot style as every other sticker,
 * on its own light panel with a clear margin. What makes it vehicle-shaped is
 * the "mosaic": decorative dots on the QR's own grid that fill the rest of
 * the body, so the code and the vehicle read as one drawing. The mosaic never
 * enters the margin. tests/scan/designer-stickers.spec.ts decodes every design.
 */

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
/** Icon side as a share of the QR; level H still reads with this covered. */
const ICON_SHARE = 0.2;

const n = (v: number) => String(Math.round(v * 100) / 100);
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Small seeded generator, so a design's dots are the same on every render. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function renderSticker(
  layout: StickerLayout,
  qrUrl: string,
  options: { artwork?: string | null } = {}
): string {
  const { w, h, palette, qr } = layout;
  const color = (p: string) => resolvePaint(palette, p);
  const level = qr.icon ? "H" : "M";
  const modules = qrShapes(qrUrl, level).size;
  const cell = qr.size / modules;
  const moat = cell * qr.quiet;
  const defs: string[] = [];

  const stroke = (l: { fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }) =>
    `fill="${l.fill ? color(l.fill) : "none"}"` +
    (l.stroke ? ` stroke="${color(l.stroke)}" stroke-width="${n(l.strokeWidth ?? 1)}" stroke-linejoin="round" stroke-linecap="round"` : "") +
    (l.opacity !== undefined ? ` opacity="${l.opacity}"` : "");

  function mosaic(d: string, main: string, accent: string | undefined): string {
    const id = `m${defs.length}`;
    defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    const random = seeded(modules * 7919 + d.length);
    let dots = "";
    let accents = "";
    const firstCol = -Math.ceil(qr.x / cell);
    const firstRow = -Math.ceil(qr.y / cell);
    for (let r = firstRow; qr.y + r * cell < h; r++) {
      for (let c = firstCol; qr.x + c * cell < w; c++) {
        const roll = random();
        // The real code and its margin stay clear.
        if (r >= -qr.quiet && r < modules + qr.quiet && c >= -qr.quiet && c < modules + qr.quiet) continue;
        if (roll > 0.5) continue;
        const dot = `M${n(qr.x + (c + 0.5) * cell)} ${n(qr.y + (r + 0.5) * cell)}h.01`;
        if (accent && roll < 0.09) accents += dot;
        else dots += dot;
      }
    }
    const line = `fill="none" stroke-width="${n(cell * 0.86)}" stroke-linecap="round"`;
    return (
      `<g clip-path="url(#${id})"><path d="${dots}" stroke="${color(main)}" ${line}/>` +
      (accents ? `<path d="${accents}" stroke="${color(accent!)}" ${line}/>` : "") +
      `</g>`
    );
  }

  function draw(l: StickerLayout["layers"][number]): string {
    switch (l.type) {
      case "path":
        return `<path d="${l.d}" ${stroke(l)}/>`;
      case "circle":
        return `<circle cx="${n(l.cx)}" cy="${n(l.cy)}" r="${n(l.r)}" ${stroke(l)}${l.dash ? ` stroke-dasharray="${n(l.dash[0])} ${n(l.dash[1])}" style="stroke-linecap:butt"` : ""}/>`;
      case "mosaic":
        return mosaic(l.d, l.color, l.accent);
      case "text": {
        // Average advance of a bold sans is about 0.62 em plus the spacing.
        const wide = l.text.length * l.size * (0.62 + l.spacing);
        const fit = l.maxWidth && wide > l.maxWidth ? ` textLength="${n(l.maxWidth)}" lengthAdjust="spacingAndGlyphs"` : "";
        return `<text x="${n(l.x)}" y="${n(l.y)}" text-anchor="${l.anchor}" font-family="${FONT}" font-size="${n(l.size)}" font-weight="${l.weight}" letter-spacing="${l.spacing}em" fill="${color(l.fill)}"${fit}>${esc(l.text)}</text>`;
      }
      case "arc": {
        const id = `a${defs.length}`;
        const sweep = l.side === "top" ? 1 : 0;
        defs.push(
          `<path id="${id}" fill="none" d="M${n(l.cx - l.r)} ${n(l.cy)}A${n(l.r)} ${n(l.r)} 0 0 ${sweep} ${n(l.cx + l.r)} ${n(l.cy)}"/>`
        );
        return `<text font-family="${FONT}" font-size="${n(l.size)}" font-weight="800" letter-spacing="${l.spacing}em" fill="${color(l.fill)}" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${esc(l.text)}</textPath></text>`;
      }
      case "artwork":
        return options.artwork
          ? `<image href="${esc(options.artwork)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none"/>`
          : `<rect width="${n(w)}" height="${n(h)}" fill="#e5e7eb"/>`;
    }
  }

  function code(): string {
    // Icon area in whole modules, centred on the code (its size is odd).
    const side = qr.icon ? Math.floor((modules * ICON_SHARE) / 2) * 2 + 1 : 0;
    const from = (modules - side) / 2;
    const covered = (r: number, c: number) => r >= from && r < from + side && c >= from && c < from + side;
    const { ink, eyes } = qrStyledPaths(qrUrl, cell, { level, skip: qr.icon ? covered : undefined });
    const box = qr.size + moat * 2;
    const scale = (side * cell) / 24;
    const icon = qr.icon
      ? `<rect x="${n(from * cell)}" y="${n(from * cell)}" width="${n(side * cell)}" height="${n(side * cell)}" fill="${color(qr.panel)}"/>` +
        `<path transform="translate(${n(from * cell)} ${n(from * cell)}) scale(${Math.round(scale * 1000) / 1000})" d="${qr.icon.d}" fill="${color(qr.icon.fill)}"/>`
      : "";
    return (
      `<rect x="${n(qr.x - moat)}" y="${n(qr.y - moat)}" width="${n(box)}" height="${n(box)}" rx="${n(cell * 1.5)}" fill="${color(qr.panel)}"/>` +
      `<g transform="translate(${n(qr.x)} ${n(qr.y)})"><path fill="${color(qr.ink)}" d="${ink}"/><path fill="${color(qr.eye)}" d="${eyes}"/>${icon}</g>`
    );
  }

  const under = layout.layers.map(draw).join("");
  const over = code() + layout.top.map(draw).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}">` +
    (defs.length ? `<defs>${defs.join("")}</defs>` : "") +
    under +
    over +
    `</svg>`
  );
}
