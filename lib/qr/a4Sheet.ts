import type { VehicleType } from "@prisma/client";
import {
  stickerSvgMarkup,
  STICKER_PRINT_MM,
  STICKER_SOURCE_PX,
  type StickerVariant,
} from "@/lib/qr/sticker";
import type { StickerLang } from "@/lib/qr/sticker-copy";

const ALL_VARIANTS: StickerVariant[] = ["square", "wide", "plate", "round", "arrow"];

/**
 * Sticker positions on the A4 sheet, millimetres from the top-left corner.
 * Exported so the scannability test can crop each sticker's region — the
 * builder and the test can never drift apart.
 */
export const A4_SHEET_LAYOUT: { variant: StickerVariant; xMm: number; yMm: number; captionDyMm: number }[] = [
  { variant: "square", xMm: 18, yMm: 40, captionDyMm: 6 },
  { variant: "wide", xMm: 80, yMm: 44, captionDyMm: 4.5 },
  { variant: "plate", xMm: 80, yMm: 88, captionDyMm: 5.5 },
  { variant: "round", xMm: 80, yMm: 133, captionDyMm: 5.5 },
  { variant: "arrow", xMm: 140, yMm: 133, captionDyMm: 5.5 },
];

function cropMarks(x: number, y: number, w: number, h: number, len = 3): string {
  const m = 1.2;
  const lines = [
    [x, y - m, x, y - m - len],
    [x - m, y, x - m - len, y],
    [x + w, y - m, x + w, y - m - len],
    [x + w + m, y, x + w + m + len, y],
    [x, y + h + m, x, y + h + m + len],
    [x - m, y + h, x - m - len, y + h],
    [x + w, y + h + m, x + w, y + h + m + len],
    [x + w + m, y + h, x + w + m + len, y + h],
  ];
  return lines
    .map(
      ([x1, y1, x2, y2]) =>
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111" stroke-width="0.2"/>`
    )
    .join("");
}

function embedSticker(svg: string, variant: StickerVariant, x: number, y: number): string {
  const src = STICKER_SOURCE_PX[variant];
  const mm = STICKER_PRINT_MM[variant];
  const scale = mm.w / src.w;
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return `<g transform="translate(${x} ${y}) scale(${scale})">${inner}</g>${cropMarks(x, y, mm.w, mm.h)}`;
}

const FONT = "Segoe UI, Helvetica, Arial, sans-serif";

export function a4StickerSheetSvg(
  publicUrl: string,
  vehicleName: string,
  vehicleType?: VehicleType | null,
  lang: StickerLang = "en"
): string {
  const svgs = new Map(
    ALL_VARIANTS.map((v) => [v, stickerSvgMarkup(publicUrl, v, vehicleType, lang)] as const)
  );

  const stickers = A4_SHEET_LAYOUT.map(({ variant, xMm, yMm, captionDyMm }) => {
    const mm = STICKER_PRINT_MM[variant];
    const captionSuffix =
      variant === "square"
        ? " · rear windshield"
        : variant === "wide"
          ? " · bumper"
          : variant === "plate"
            ? " · plate style"
            : variant === "round"
              ? " · side window"
              : " · scan arrow";
    return `  ${embedSticker(svgs.get(variant)!, variant, xMm, yMm)}
  <text x="${xMm}" y="${yMm + mm.h + captionDyMm}" font-family="${FONT}" font-size="2.8" fill="#333">${mm.label}${captionSuffix}</text>`;
  }).join("\n\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
  <rect width="210" height="297" fill="#ffffff"/>
  <text x="15" y="16" font-family="${FONT}" font-size="5.5" font-weight="800" fill="#0d1926">OwnerPing sticker pack</text>
  <text x="15" y="23" font-family="${FONT}" font-size="3.4" fill="#0d1926">${escapeXml(vehicleName)}</text>
  <text x="15" y="29" font-family="${FONT}" font-size="3.2" font-weight="700" fill="#2563eb">PRINT AT 100% / ACTUAL SIZE. Do not “fit to page”.</text>
  <text x="15" y="35" font-family="${FONT}" font-size="3" fill="#555">Cut on the dashed vinyl edge. Crop marks show the finished size.</text>

${stickers}

  <line x1="15" y1="196" x2="195" y2="196" stroke="#ddd" stroke-width="0.3"/>
  <text x="15" y="204" font-family="${FONT}" font-size="4" font-weight="800" fill="#0d1926">Place it here</text>
  <text x="15" y="212" font-family="${FONT}" font-size="3" fill="#333">1. Rear windshield — window vinyl, facing outward, unobstructed by wipers.</text>
  <text x="15" y="218" font-family="${FONT}" font-size="3" fill="#333">2. Bumper or plate surround — strip or plate-style sticker, readable from behind.</text>
  <text x="15" y="224" font-family="${FONT}" font-size="3" fill="#333">3. Side window or helmet — round or arrow badge, scannable from the next space.</text>
  <text x="15" y="232" font-family="${FONT}" font-size="3" fill="#555">Someone standing outside should be able to scan without opening a door.</text>
  <text x="15" y="240" font-family="${FONT}" font-size="3" fill="#555">Follow local vehicle and road-safety rules. Do not cover lights, plates, or sensors.</text>

  <rect x="15" y="248" width="180" height="40" rx="3" fill="#f4f6fa" stroke="#d5dbe6" stroke-width="0.3"/>
  <text x="21" y="258" font-family="${FONT}" font-size="3.4" font-weight="700" fill="#0d1926">How a scan works</text>
  <text x="21" y="266" font-family="${FONT}" font-size="3" fill="#333">A visitor opens the QR in their phone browser. No app. No phone number is shown.</text>
  <text x="21" y="272" font-family="${FONT}" font-size="3" fill="#333">They pick a reason and send a private message. You reply from OwnerPing.</text>
  <text x="21" y="278" font-family="${FONT}" font-size="3" fill="#333">If you regenerate this QR, reprint the pack — old stickers will stop working.</text>
  <text x="21" y="284" font-family="${FONT}" font-size="2.8" fill="#666">This is not an emergency service. For a genuine emergency, call local emergency numbers.</text>
</svg>`;
}

/** Where each design goes and how to apply it (single-sticker sheet). */
export const STICKER_PLACEMENT_TIPS: Record<StickerVariant, string[]> = {
  square: [
    "Rear windshield, inside the glass, facing outward.",
    "Keep it clear of the wiper sweep and tinted bands.",
  ],
  wide: [
    "Rear bumper or boot lid, readable from behind the vehicle.",
    "Clean and dry the surface first; press out air bubbles from the centre.",
  ],
  plate: [
    "Plate surround or bumper next to the plate, never on the plate itself.",
    "Clean and dry the surface first; press out air bubbles from the centre.",
  ],
  round: [
    "Side window, helmet or scooter body, scannable from the next space.",
    "Curved surfaces: apply from the centre outward.",
  ],
  arrow: [
    "Side window or near the door handle, pointing at where people stand.",
    "Curved surfaces: apply from the centre outward.",
  ],
};

/**
 * Top-left of the sticker on the single-sticker sheet (mm). Centred
 * horizontally; exported so the scannability test crops the same spot.
 */
export function singleStickerPosition(variant: StickerVariant): { xMm: number; yMm: number } {
  const mm = STICKER_PRINT_MM[variant];
  return { xMm: Math.round(((210 - mm.w) / 2) * 100) / 100, yMm: 52 };
}

/**
 * A4 sheet with ONE sticker design at its real print size: what "Print"
 * on a single design produces (the 5-design pack stays available as
 * a4StickerSheetSvg).
 */
export function singleStickerSheetSvg(
  publicUrl: string,
  vehicleName: string,
  variant: StickerVariant,
  vehicleType?: VehicleType | null,
  lang: StickerLang = "en"
): string {
  const mm = STICKER_PRINT_MM[variant];
  const { xMm, yMm } = singleStickerPosition(variant);
  const sticker = embedSticker(stickerSvgMarkup(publicUrl, variant, vehicleType, lang), variant, xMm, yMm);
  const below = yMm + mm.h + 10;
  const tips = STICKER_PLACEMENT_TIPS[variant]
    .map((t, i) => `<text x="15" y="${below + 18 + i * 6}" font-family="${FONT}" font-size="3" fill="#333">${i + 1}. ${escapeXml(t)}</text>`)
    .join("\n  ");
  const box = below + 36;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
  <rect width="210" height="297" fill="#ffffff"/>
  <text x="15" y="16" font-family="${FONT}" font-size="5.5" font-weight="800" fill="#0d1926">OwnerPing sticker</text>
  <text x="15" y="23" font-family="${FONT}" font-size="3.4" fill="#0d1926">${escapeXml(vehicleName)} · ${escapeXml(mm.label)}</text>
  <text x="15" y="29" font-family="${FONT}" font-size="3.2" font-weight="700" fill="#2563eb">PRINT AT 100% / ACTUAL SIZE. Do not “fit to page”.</text>
  <text x="15" y="35" font-family="${FONT}" font-size="3" fill="#555">Cut on the dashed vinyl edge. Crop marks show the finished size: ${mm.w} × ${mm.h} mm.</text>

  ${sticker}

  <line x1="15" y1="${below}" x2="195" y2="${below}" stroke="#ddd" stroke-width="0.3"/>
  <text x="15" y="${below + 9}" font-family="${FONT}" font-size="4" font-weight="800" fill="#0d1926">Place it here</text>
  ${tips}
  <text x="15" y="${below + 30}" font-family="${FONT}" font-size="3" fill="#555">Follow local vehicle and road-safety rules. Do not cover lights, plates, or sensors.</text>

  <rect x="15" y="${box}" width="180" height="34" rx="3" fill="#f4f6fa" stroke="#d5dbe6" stroke-width="0.3"/>
  <text x="21" y="${box + 9}" font-family="${FONT}" font-size="3.4" font-weight="700" fill="#0d1926">How a scan works</text>
  <text x="21" y="${box + 16}" font-family="${FONT}" font-size="3" fill="#333">A visitor opens the QR in their phone browser. No app. No phone number is shown.</text>
  <text x="21" y="${box + 22}" font-family="${FONT}" font-size="3" fill="#333">They pick a reason and send a private message. You reply from OwnerPing.</text>
  <text x="21" y="${box + 28}" font-family="${FONT}" font-size="2.8" fill="#666">If you regenerate this QR, reprint your stickers. Not an emergency service.</text>
</svg>`;
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
