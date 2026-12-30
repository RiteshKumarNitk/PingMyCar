import { qrMatrix, type QrLevel } from "@/lib/qr/matrix";

/**
 * The modern OwnerPing QR look, defined once in module units and drawn by
 * every renderer (SVG, PDF, PNG; the Flutter app ports the same numbers in
 * mobile/lib/qr/qr_style.dart):
 *
 *  - data modules are round dots,
 *  - the three finder patterns ("eyes") have softly rounded corners, with
 *    a dark-blue centre,
 *  - alignment patterns stay square modules (rounding them cost scans).
 *
 * The code itself is unchanged (same matrix, error correction M), so every
 * printed sticker keeps working. Scannability is pinned by the scan suite
 * (tests/scan) at print resolution for every sticker design.
 */

/** Dot radius as a fraction of the module size (0.5 = touching). */
export const QR_DOT_RADIUS = 0.45;

/**
 * Eye corner radii in modules. Chosen by measurement, not taste: every
 * sticker design was put through 24 camera-like conditions (size, blur,
 * tilt, noise) with OpenCV, OpenCV-Aruco and ZXing. Very round eyes
 * (radius 2) failed OpenCV almost always; rounded alignment rings and a
 * bright-blue eye centre also cost scans. This combination scores better
 * than the old square QR on all three decoders (docs/CHANGELOG.md,
 * 2026-12-22). Re-run that comparison before changing any of these.
 */
export const QR_EYE_RADII = { frame: 0.35, hole: 0.2, centre: 0.2 } as const;

export type QrShapes = {
  size: number;
  /** Top-left module of each 7×7 finder pattern. */
  finders: [number, number][];
  /** Centre module of each 5×5 alignment pattern. */
  alignments: [number, number][];
  /** Dark data modules outside finder and alignment patterns. */
  dots: [number, number][];
  /** `dots` as a size×size lookup (1 = dot). */
  dotGrid: Uint8Array;
};

/** Alignment-pattern centres (ISO/IEC 18004, same as the `qrcode` package). */
function alignmentCentres(size: number): [number, number][] {
  const version = (size - 17) / 4;
  if (version < 2) return [];
  const count = Math.floor(version / 7) + 2;
  const step = size === 145 ? 26 : Math.ceil((size - 13) / (2 * count - 2)) * 2;
  const coords = [size - 7];
  for (let i = 1; i < count - 1; i++) coords[i] = coords[i - 1]! - step;
  coords.push(6);
  coords.reverse();
  const out: [number, number][] = [];
  for (const r of coords) {
    for (const c of coords) {
      const onFinder = (r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6);
      if (!onFinder) out.push([r, c]);
    }
  }
  return out;
}

const cache = new Map<string, QrShapes>();

export function qrShapes(text: string, level: QrLevel = "M"): QrShapes {
  const key = `${level}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { size, data } = qrMatrix(text, level);
  const finders: [number, number][] = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  const alignments = alignmentCentres(size);
  const inFinder = (r: number, c: number) => finders.some(([fr, fc]) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7);
  const inAlignment = (r: number, c: number) => alignments.some(([ar, ac]) => Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2);
  const dots: [number, number][] = [];
  const dotGrid = new Uint8Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (data[r * size + c] && !inFinder(r, c) && !inAlignment(r, c)) {
        dots.push([r, c]);
        dotGrid[r * size + c] = 1;
      }
    }
  }
  const shapes = { size, finders, alignments, dots, dotGrid };
  if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  cache.set(key, shapes);
  return shapes;
}

const f = (n: number) => String(Math.round(n * 1000) / 1000);

/** Rounded-rectangle subpath (clockwise), for SVG and pdf-lib alike. */
function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  return (
    `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}` +
    `V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}` +
    `H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}` +
    `V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`
  );
}

/** Counter-clockwise rounded rectangle: a hole under the nonzero rule. */
function roundRectHole(x: number, y: number, w: number, h: number, r: number): string {
  return (
    `M${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 0 0 ${f(x)} ${f(y + r)}` +
    `V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 0 ${f(x + r)} ${f(y + h)}` +
    `H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 0 ${f(x + w)} ${f(y + h - r)}` +
    `V${f(y + r)}A${f(r)} ${f(r)} 0 0 0 ${f(x + w - r)} ${f(y)}Z`
  );
}

/** Plain rectangle subpath; `hole` winds counter-clockwise (cut-out). */
function rect(x: number, y: number, w: number, h: number, hole = false): string {
  return hole
    ? `M${f(x)} ${f(y)}V${f(y + h)}H${f(x + w)}V${f(y)}Z`
    : `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
}

function circle(cx: number, cy: number, r: number): string {
  return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
}

/**
 * The QR as two path strings in a `cell`-sized grid starting at 0,0:
 * `ink` (dots, eye frames, alignment patterns) and `eyes` (the three eye
 * centres, drawn in the accent colour). Both use the nonzero fill rule, so
 * they work unchanged in SVG and in pdf-lib's drawSvgPath. `skip` leaves out
 * dots that an icon covers (use level H then).
 */
export function qrStyledPaths(
  text: string,
  cell: number,
  options: { level?: QrLevel; skip?: (row: number, col: number) => boolean } = {}
): { ink: string; eyes: string; size: number } {
  const { size, finders, alignments, dots } = qrShapes(text, options.level);
  let ink = "";
  let eyes = "";
  for (const [r, c] of finders) {
    const x = c * cell;
    const y = r * cell;
    ink +=
      roundRect(x, y, 7 * cell, 7 * cell, QR_EYE_RADII.frame * cell) +
      roundRectHole(x + cell, y + cell, 5 * cell, 5 * cell, QR_EYE_RADII.hole * cell);
    eyes += roundRect(x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, QR_EYE_RADII.centre * cell);
  }
  // Alignment patterns: the standard square modules (outer ring + centre).
  for (const [r, c] of alignments) {
    ink +=
      rect((c - 2) * cell, (r - 2) * cell, 5 * cell, 5 * cell) +
      rect((c - 1) * cell, (r - 1) * cell, 3 * cell, 3 * cell, true) +
      rect(c * cell, r * cell, cell, cell);
  }
  const dr = QR_DOT_RADIUS * cell;
  for (const [r, c] of dots) if (!options.skip?.(r, c)) ink += circle((c + 0.5) * cell, (r + 0.5) * cell, dr);
  return { ink, eyes, size };
}

/** SVG elements for the styled QR (no background), `cell` px per module. */
export function qrStyledSvg(text: string, cell: number, colors: { ink: string; eye?: string }): string {
  const { ink, eyes } = qrStyledPaths(text, cell);
  return `<path fill="${colors.ink}" d="${ink}"/><path fill="${colors.eye ?? colors.ink}" d="${eyes}"/>`;
}

export const QR_INK = "#0d1926";
/** Eye centres: dark brand blue (blue-900). Bright #2563eb cost scans. */
export const QR_EYE = "#1e3a8a";

/**
 * A QR code as a standalone SVG string: white square, no extra quiet zone
 * (containers add their own padding). width/height="100%" so it scales to
 * whatever container it is dropped into.
 */
export function qrSvgMarkup(text: string, cellPx = 8): string {
  const px = qrShapes(text).size * cellPx;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${px} ${px}" width="100%" height="100%"><rect width="${px}" height="${px}" fill="#ffffff"/>${qrStyledSvg(text, cellPx, { ink: QR_INK, eye: QR_EYE })}</svg>`;
}

/**
 * Point-in-shape test in module units, for raster renderers (PNG). Returns
 * 0 (light), 1 (ink) or 2 (eye centre).
 */
export function qrStyledHit(shapes: QrShapes, x: number, y: number): 0 | 1 | 2 {
  const inRound = (rx: number, ry: number, w: number, h: number, rad: number) => {
    if (x < rx || y < ry || x > rx + w || y > ry + h) return false;
    const cx = Math.min(Math.max(x, rx + rad), rx + w - rad);
    const cy = Math.min(Math.max(y, ry + rad), ry + h - rad);
    return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
  };
  const r = Math.floor(y);
  const c = Math.floor(x);
  for (const [fr, fc] of shapes.finders) {
    if (r >= fr && r < fr + 7 && c >= fc && c < fc + 7) {
      if (inRound(fc + 2, fr + 2, 3, 3, QR_EYE_RADII.centre)) return 2;
      return inRound(fc, fr, 7, 7, QR_EYE_RADII.frame) && !inRound(fc + 1, fr + 1, 5, 5, QR_EYE_RADII.hole) ? 1 : 0;
    }
  }
  for (const [ar, ac] of shapes.alignments) {
    if (Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2) {
      const ring = Math.max(Math.abs(r - ar), Math.abs(c - ac));
      return ring === 1 ? 0 : 1;
    }
  }
  if (r < 0 || c < 0 || r >= shapes.size || c >= shapes.size || !shapes.dotGrid[r * shapes.size + c]) return 0;
  return (x - c - 0.5) ** 2 + (y - r - 0.5) ** 2 <= QR_DOT_RADIUS * QR_DOT_RADIUS ? 1 : 0;
}
