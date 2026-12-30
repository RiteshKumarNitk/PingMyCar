import { create } from "qrcode";

/** M everywhere, except designs with an icon over the middle of the QR (H). */
export type QrLevel = "M" | "Q" | "H";

export type QrMatrix = { size: number; data: ArrayLike<number | boolean> };

/**
 * PF-06: the one place QR matrices are encoded. Encoding is the expensive
 * step, so results are memoized per URL in a small bounded cache (the same
 * vehicle URL is rendered several times per page and per print pack).
 */
const CACHE_LIMIT = 200;
const cache = new Map<string, QrMatrix>();

export function qrMatrix(text: string, level: QrLevel = "M"): QrMatrix {
  const key = `${level}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { modules } = create(text, { errorCorrectionLevel: level });
  const matrix: QrMatrix = { size: modules.size, data: modules.data };
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(key, matrix);
  return matrix;
}

// Drawing lives in lib/qr/style.ts (the modern dot style), so every surface
// renders the same look from this one matrix.
