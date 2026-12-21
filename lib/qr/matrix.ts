import { create } from "qrcode";

export type QrMatrix = { size: number; data: ArrayLike<number | boolean> };

/**
 * PF-06: the one place QR matrices are encoded. Encoding is the expensive
 * step, so results are memoized per URL in a small bounded cache (the same
 * vehicle URL is rendered several times per page and per print pack).
 */
const CACHE_LIMIT = 200;
const cache = new Map<string, QrMatrix>();

export function qrMatrix(text: string): QrMatrix {
  const hit = cache.get(text);
  if (hit) return hit;
  const { modules } = create(text, { errorCorrectionLevel: "M" });
  const matrix: QrMatrix = { size: modules.size, data: modules.data };
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(text, matrix);
  return matrix;
}

/**
 * Single owner of QR-matrix→SVG-rect rendering: one loop builds the `<rect>`
 * grid, both SVG shapes (bare code and full sticker) reuse it.
 */
function qrRects(text: string, cell: number, rx = 0): string {
  const { size, data } = qrMatrix(text);
  const corner = rx > 0 ? ` rx="${(cell * rx).toFixed(2)}"` : "";
  let rects = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (data[r * size + c]) {
        rects += `<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}"${corner}/>`;
      }
    }
  }
  return rects;
}

/** Renders a QR code as a standalone SVG string — no canvas, no client-side dependency. */
export function qrSvgMarkup(text: string, cellPx = 8): string {
  const px = qrMatrix(text).size * cellPx;
  const rects = qrRects(text, cellPx);

  // width/height="100%" (not fixed px) so the SVG scales to fit whatever
  // container it's dropped into via dangerouslySetInnerHTML.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${px} ${px}" width="100%" height="100%" shape-rendering="crispEdges"><rect width="${px}" height="${px}" fill="#ffffff"/><g fill="#16222c">${rects}</g></svg>`;
}

/** Bare QR modules grid (no background frame) for embedding in other SVGs. */
export function qrModuleRects(text: string, cell: number, rx: number): string {
  return qrRects(text, cell, rx);
}
