import type { StickerLayoutInput } from "@/lib/stickers/layout";

/**
 * The starting sticker catalogue. The migration copies it into the database
 * (scripts/sticker-seed-sql.ts prints that SQL); from then on the database is
 * what the site reads, and admins change or add designs in
 * /admin/sticker-designs. Editing this file changes nothing on a live site.
 */

export type DefaultCategory = { id: string; name: string };
export type DefaultDesign = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  layout: StickerLayoutInput;
};

const cat = (i: number) => `57c00000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const des = (i: number) => `57d00000-0000-4000-8000-${String(i).padStart(12, "0")}`;

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { id: cat(1), name: "Cars" },
  { id: cat(2), name: "Bikes" },
  { id: cat(3), name: "Scooters" },
  { id: cat(4), name: "Other vehicles" },
  { id: cat(5), name: "Premium artistic" },
];

type Layer = StickerLayoutInput["layers"][number];

const INK = "#0d1926";

/** White die-cut edge with a thin grey cutting line around it. */
const cutline = (d: string, edge = 26): Layer[] => [
  { type: "path", d, fill: "#c5ccd6", stroke: "#c5ccd6", strokeWidth: edge + 5 },
  { type: "path", d, fill: "#ffffff", stroke: "#ffffff", strokeWidth: edge },
];
const p = (d: string, fill: string, more: Partial<Extract<Layer, { type: "path" }>> = {}): Layer => ({ type: "path", d, fill, ...more });
const line = (d: string, stroke: string, strokeWidth: number, more: Partial<Extract<Layer, { type: "path" }>> = {}): Layer => ({ type: "path", d, stroke, strokeWidth, ...more });
const dot = (cx: number, cy: number, r: number, fill: string, more: Partial<Extract<Layer, { type: "circle" }>> = {}): Layer => ({ type: "circle", cx, cy, r, fill, ...more });
const ring = (cx: number, cy: number, r: number, stroke: string, strokeWidth: number, dash?: [number, number]): Layer => ({ type: "circle", cx, cy, r, stroke, strokeWidth, dash });
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
const disc = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}Z`;

/** Spokes from the hub, as one stroked path. */
function spokes(cx: number, cy: number, from: number, to: number, count: number, turn = -90): string {
  let d = "";
  for (let i = 0; i < count; i++) {
    const a = ((turn + (360 / count) * i) * Math.PI) / 180;
    const at = (r: number) => `${Math.round(cx + Math.cos(a) * r)} ${Math.round(cy + Math.sin(a) * r)}`;
    d += `M${at(from)}L${at(to)}`;
  }
  return d;
}

/** Tyre, rim and spokes. */
const wheel = (cx: number, cy: number, r: number, count = 5, rim = "$accent"): Layer[] => [
  dot(cx, cy, r, "$ink"),
  dot(cx, cy, r * 0.68, "#ffffff"),
  line(spokes(cx, cy, 0, r * 0.6, count), "$ink", r * 0.13),
  ring(cx, cy, r * 0.62, rim, r * 0.07),
  dot(cx, cy, r * 0.17, rim),
];

const brand = (x: number, y: number, size: number, fill = "$ink"): Layer => ({ type: "text", text: "OwnerPing", x, y, size, fill });
const words = (text: string, x: number, y: number, size: number, fill = "$ink", more: Partial<Extract<Layer, { type: "text" }>> = {}): Layer => ({
  type: "text", text, x, y, size, fill, spacing: 0.06, ...more,
});

/** White plate under the vehicle, between the wheels, with the call to action. */
const caption = (cx: number, y: number, width: number, accent = "$accent"): Layer[] => [
  ...cutline(rr(cx - width / 2, y, width, 74, 12), 10),
  words("SCAN TO MESSAGE THE OWNER", cx, y + 31, 22, "$ink", { maxWidth: width - 24, spacing: 0.04 }),
  brand(cx, y + 62, 25, accent),
];

const qr = (x: number, y: number, size: number, quiet = 2.5) => ({ x, y, size, ink: "$ink", eye: "$eye", panel: "#ffffff", quiet });

/* ---------------------------------------------------------------- cars */

const HATCH = "M70 335C66 285 92 250 150 238L262 214C312 132 372 74 452 66L690 64C782 66 850 120 884 206C926 220 944 252 944 304L946 356C946 380 930 392 908 392L104 392C84 392 72 380 70 360Z";
const hatchback: StickerLayoutInput = {
  w: 1010, h: 540, printWidthMm: 115,
  palette: { ink: INK, eye: "#1e3a8a", accent: "#2563eb", glass: "#bfdbfe" },
  layers: [
    ...caption(510, 396, 400),
    ...cutline(HATCH), ...cutline(disc(228, 392, 76)), ...cutline(disc(792, 392, 76)),
    p(HATCH, "#ffffff", { stroke: "$ink", strokeWidth: 9 }),
    { type: "mosaic", d: HATCH, color: "$ink", accent: "$accent" },
    p("M286 216C322 158 356 118 392 100L392 216Z", "$glass", { stroke: "$ink", strokeWidth: 8 }),
    p("M690 98C764 100 812 136 842 212L690 216Z", "$glass", { stroke: "$ink", strokeWidth: 8 }),
    p("M84 288C92 266 112 258 142 254L150 282C130 292 108 296 84 298Z", "#fbbf24", { stroke: "$ink", strokeWidth: 6 }),
    p("M906 236C930 246 938 266 940 296L912 294Z", "#dc2626", { stroke: "$ink", strokeWidth: 6 }),
    ...wheel(228, 392, 70), ...wheel(792, 392, 70),
  ],
  qr: qr(413, 104, 254),
};

const SPORT = "M44 330C40 300 60 276 112 262C190 240 262 226 330 214C400 140 470 84 580 76C700 70 790 110 872 186L952 182C968 182 974 192 968 204L950 232C970 252 976 280 972 318C970 350 954 364 928 366L80 366C56 366 46 352 44 330Z";
const sportsCar: StickerLayoutInput = {
  w: 1010, h: 510, printWidthMm: 125,
  palette: { ink: "#111827", eye: "#7f1d1d", accent: "#dc2626", glass: "#1f2937" },
  layers: [
    ...caption(513, 370, 420),
    ...cutline(SPORT), ...cutline(disc(214, 362, 78)), ...cutline(disc(812, 362, 78)),
    p(SPORT, "$accent", { stroke: "$ink", strokeWidth: 8 }),
    { type: "mosaic", d: SPORT, color: "#ffffff", accent: "$ink" },
    p("M352 218C396 170 424 142 456 124L456 222Z", "$glass"),
    p("M724 112C772 124 812 150 846 188L724 206Z", "$glass"),
    p("M70 296C100 276 136 268 176 264L166 288C136 300 104 304 70 306Z", "#fde68a", { stroke: "$ink", strokeWidth: 5 }),
    p("M930 246L958 246C964 262 966 278 964 294L938 290Z", "$ink"),
    ...wheel(214, 362, 72, 10, "$accent"), ...wheel(812, 362, 72, 10, "$accent"),
  ],
  qr: qr(484, 116, 216),
};

const SUV = "M60 214C62 196 74 188 96 184L254 164L330 60C340 46 352 40 372 40L872 40C896 40 908 50 914 72L940 180C948 190 950 204 950 222L950 392C950 412 938 422 918 422L92 422C70 422 58 410 58 390Z";
const suv: StickerLayoutInput = {
  w: 1010, h: 590, printWidthMm: 110,
  palette: { ink: "#0f1f17", eye: "#14532d", accent: "#15803d", glass: "#d1fae5" },
  layers: [
    ...caption(507, 428, 380),
    ...cutline("M420 24H850V44H420Z"), ...cutline(SUV), ...cutline(disc(224, 420, 86)), ...cutline(disc(790, 420, 86)),
    line("M420 22H850M450 22V40M640 22V40M820 22V40", "$ink", 10),
    p(SUV, "#ffffff", { stroke: "$ink", strokeWidth: 9 }),
    { type: "mosaic", d: SUV, color: "$ink", accent: "$accent" },
    p("M288 164L346 82H362V164Z", "$glass", { stroke: "$ink", strokeWidth: 8 }),
    p("M716 74H872L896 168H716Z", "$glass", { stroke: "$ink", strokeWidth: 8 }),
    p("M74 214H128V258H72Z", "#fbbf24", { stroke: "$ink", strokeWidth: 7 }),
    p("M918 206H944V290H918Z", "#dc2626", { stroke: "$ink", strokeWidth: 6 }),
    p("M46 344H120V392H58C48 392 44 386 44 374Z", "$ink"),
    p("M890 344H964V374C964 386 960 392 950 392H890Z", "$ink"),
    ...wheel(224, 420, 80, 6), ...wheel(790, 420, 80, 6),
  ],
  qr: qr(394, 92, 294),
};

/* --------------------------------------------------------------- bikes */

const BIKE_TANK = "M296 214C316 170 380 150 450 152C520 154 566 172 600 196L842 178C870 176 880 192 866 208C840 236 800 250 756 254L716 254V500C716 516 706 524 692 524H356C340 524 332 514 332 500V300C304 280 288 248 296 214Z";
const motorcycle: StickerLayoutInput = {
  w: 1040, h: 700, printWidthMm: 110,
  palette: { ink: "#111827", eye: "#7c2d12", accent: "#ea580c" },
  layers: [
    ...caption(520, 548, 350),
    ...cutline(disc(196, 500, 136)), ...cutline(disc(844, 500, 136)), ...cutline(BIKE_TANK),
    ...cutline("M196 500L262 150L336 96"),  ...cutline(disc(222, 206, 46)), ...cutline("M700 470L844 500L760 240Z"),
    dot(196, 500, 130, "$ink"), dot(196, 500, 96, "#ffffff"), line(spokes(196, 500, 0, 94, 9), "$ink", 7), ring(196, 500, 92, "$accent", 9), dot(196, 500, 28, "$accent"),
    dot(844, 500, 130, "$ink"), dot(844, 500, 96, "#ffffff"), line(spokes(844, 500, 0, 94, 9), "$ink", 7), ring(844, 500, 92, "$accent", 9), dot(844, 500, 28, "$accent"),
    line("M700 440L844 500M760 262L836 470", "$ink", 20),
    line("M196 500L268 176", "$ink", 24), line("M268 176L262 130L340 96", "$ink", 18),
    p("M108 396C140 356 210 346 268 372L260 398C210 378 156 382 122 412Z", "$accent"),
    dot(222, 206, 42, "$ink"), dot(214, 206, 28, "#fde68a"),
    p(BIKE_TANK, "#ffffff", { stroke: "$ink", strokeWidth: 9 }),
    { type: "mosaic", d: BIKE_TANK, color: "$ink", accent: "$accent" },
    p("M296 214C316 170 380 150 450 152C520 154 566 172 600 196L586 206C520 194 420 194 332 214C330 222 330 230 332 240L332 300C304 280 288 248 296 214Z", "$accent"),
    p("M600 196L842 178C870 176 880 192 866 208C840 220 800 224 756 224L620 222C606 220 596 206 600 196Z", "$ink"),
    line("M728 560H900", "$ink", 30), line("M880 560H920", "$accent", 30),
    line("M356 536H700", "$ink", 14),
  ],
  qr: qr(393, 232, 262),
};

const HELMET = "M120 420C110 210 250 60 470 60C700 60 850 210 856 420C858 520 840 610 800 680C790 698 776 706 756 706H470C440 706 420 694 402 670L360 612H190C160 612 144 596 140 566Z";
const helmet: StickerLayoutInput = {
  w: 960, h: 800, printWidthMm: 88,
  palette: { ink: "#111827", eye: "#312e81", accent: "#4f46e5", glass: "#1e293b" },
  layers: [
    ...cutline(HELMET),
    p(HELMET, "#ffffff", { stroke: "$ink", strokeWidth: 10 }),
    { type: "mosaic", d: HELMET, color: "$ink", accent: "$accent" },
    p("M122 390C122 330 136 280 160 236L372 262C392 266 400 276 398 294L384 430C382 446 372 454 356 454L132 458C124 440 122 414 122 390Z", "$glass", { stroke: "$ink", strokeWidth: 10 }),
    p("M168 268L330 288L318 330L150 316Z", "#ffffff", { opacity: 0.25 }),
    p("M212 170C270 104 360 66 470 64C590 64 690 104 756 170L724 184C660 140 570 114 470 114C380 114 300 138 246 184Z", "$accent"),
    line("M190 520H330M196 552H340M210 584H350", "$ink", 12),
  ],
  qr: qr(446, 244, 300),
  top: [
    p(rr(440, 600, 312, 66, 14), "$ink"),
    words("SCAN FOR RIDER", 596, 644, 30, "#ffffff"),
  ],
};

/* ------------------------------------------------------------- scooters */

const SCOOTER = "M420 566C420 540 430 520 440 500V214C440 196 450 186 468 186H846C880 186 904 204 916 236L952 380C958 408 946 426 918 430L892 566Z";
const SCOOTER_FRONT = "M250 150C270 140 296 146 304 168L352 470C360 510 384 530 424 532H470V582H330C300 582 280 566 272 538L262 470C220 470 180 480 150 510C136 440 170 392 236 376Z";
const scooter: StickerLayoutInput = {
  w: 1040, h: 780, printWidthMm: 100,
  palette: { ink: "#0f172a", eye: "#134e4a", accent: "#0d9488" },
  layers: [
    ...caption(515, 598, 390),
    ...cutline(disc(200, 610, 92)), ...cutline(disc(830, 610, 92)), ...cutline(SCOOTER), ...cutline(SCOOTER_FRONT),
    ...cutline("M190 118L300 96L352 84V130L300 160Z"), ...cutline("M430 146H880V190H430Z"),
    ...wheel(200, 610, 88, 5),
    p(SCOOTER_FRONT, "$accent", { stroke: "$ink", strokeWidth: 9 }),
    p("M120 520C146 470 206 452 262 470L268 506C222 494 176 508 150 540Z", "$accent", { stroke: "$ink", strokeWidth: 8 }),
    line("M282 150L262 96M196 110L262 96L350 82", "$ink", 20),
    p("M204 178C214 150 240 138 268 146L282 204C250 216 218 208 204 178Z", "#fde68a", { stroke: "$ink", strokeWidth: 8 }),
    p(SCOOTER, "#ffffff", { stroke: "$ink", strokeWidth: 9 }),
    { type: "mosaic", d: SCOOTER, color: "$ink", accent: "$accent" },
    p("M424 170C424 146 440 136 466 138C540 146 590 150 640 142C720 130 800 132 856 150C880 158 886 188 862 190H444C430 190 424 184 424 170Z", "$ink"),
    p("M926 270L950 366L910 372L900 274Z", "#dc2626", { stroke: "$ink", strokeWidth: 6 }),
    p("M446 566H890V590H446Z", "$ink"),
    ...wheel(830, 610, 88, 5),
  ],
  qr: qr(486, 208, 290),
};

/* ------------------------------------------------------- other vehicles */

const BOX = rr(300, 50, 670, 440, 22);
const CAB = "M44 330C44 316 50 306 62 300L110 180C118 160 130 152 150 152H282V490H64C50 490 44 482 44 470Z";
const truck: StickerLayoutInput = {
  w: 1010, h: 640, printWidthMm: 115,
  palette: { ink: "#1c1917", eye: "#78350f", accent: "#d97706", glass: "#fef3c7" },
  layers: [
    ...caption(408, 512, 300),
    ...cutline(BOX), ...cutline(CAB), ...cutline(disc(176, 500, 74)), ...cutline(disc(640, 500, 74)), ...cutline(disc(812, 500, 74)),
    p("M270 470H960V506H270Z", "$ink"),
    p(CAB, "$accent", { stroke: "$ink", strokeWidth: 9 }),
    p("M96 296L136 194C140 186 146 184 154 184H244V296Z", "$glass", { stroke: "$ink", strokeWidth: 8 }),
    p("M50 392H92V430H50Z", "#fde68a", { stroke: "$ink", strokeWidth: 6 }),
    line("M214 340H244", "$ink", 10),
    p(BOX, "#ffffff", { stroke: "$ink", strokeWidth: 10 }),
    { type: "mosaic", d: BOX, color: "$ink", accent: "$accent" },
    ...wheel(176, 500, 68, 6), ...wheel(640, 500, 68, 6), ...wheel(812, 500, 68, 6),
  ],
  qr: qr(475, 80, 318),
};

const AUTO = "M150 470C120 460 104 436 108 404C114 352 150 316 210 296L262 118C274 82 300 62 340 60H760C826 60 866 92 876 150L900 330V470C900 492 888 504 868 504H200C176 504 158 492 150 470Z";
const autoRickshaw: StickerLayoutInput = {
  w: 1000, h: 690, printWidthMm: 100,
  palette: { ink: "#14210f", eye: "#14532d", accent: "#15803d", body: "#facc15", glass: "#e0f2fe" },
  layers: [
    ...caption(513, 512, 390),
    ...cutline(AUTO), ...cutline(disc(226, 520, 74)), ...cutline(disc(800, 520, 74)),
    p(AUTO, "$body", { stroke: "$ink", strokeWidth: 9 }),
    { type: "mosaic", d: AUTO, color: "$ink", accent: "$accent" },
    p("M262 118C274 82 300 62 340 60H760C826 60 866 92 876 150L880 172H246Z", "$accent", { stroke: "$ink", strokeWidth: 9 }),
    p("M252 196H372V318H216Z", "$glass", { stroke: "$ink", strokeWidth: 9 }),
    p("M786 200H856L872 318H786Z", "$glass", { stroke: "$ink", strokeWidth: 9 }),
    dot(150, 392, 26, "#ffffff", { stroke: "$ink", strokeWidth: 9 }),
    p("M870 380H900V430H870Z", "#dc2626", { stroke: "$ink", strokeWidth: 6 }),
    ...wheel(226, 520, 68, 6), ...wheel(800, 520, 68, 6),
    words("SCAN ME", 556, 136, 48, "#ffffff"),
  ],
  qr: qr(412, 198, 288),
};

/* ----------------------------------------------------- premium artistic */

const alloyWheel: StickerLayoutInput = {
  w: 1000, h: 1000, printWidthMm: 80,
  palette: { ink: "#0f172a", eye: "#1e3a8a", accent: "#2563eb", rim: "#cbd5e1" },
  layers: [
    dot(500, 500, 492, "#c5ccd6"), dot(500, 500, 488, "#ffffff"),
    dot(500, 500, 470, "$ink"), ring(500, 500, 460, "#475569", 20, [26, 18]),
    dot(500, 500, 372, "$rim"), ring(500, 500, 366, "$accent", 12),
    line(spokes(500, 500, 300, 352, 10, -72), "$ink", 34),
    dot(500, 500, 326, "#ffffff", { stroke: "$ink", strokeWidth: 10 }),
    { type: "mosaic", d: disc(500, 500, 316), color: "$ink", accent: "$accent" },
    { type: "arc", text: "SCAN TO MESSAGE THE OWNER", cx: 500, cy: 500, r: 396, side: "top", size: 40, fill: "#ffffff", spacing: 0.1 },
    { type: "arc", text: "OWNERPING", cx: 500, cy: 500, r: 426, side: "bottom", size: 40, fill: "#ffffff", spacing: 0.2 },
  ],
  qr: qr(312, 312, 376, 2.5),
};

const CAR_ICON = "M5.2 5.6C5.6 4.6 6.4 4 7.4 4H16.6C17.6 4 18.4 4.6 18.8 5.6L20.4 10C21.4 10.4 22 11.2 22 12.2V18.4C22 19.3 21.4 20 20.6 20H19.4C18.6 20 18 19.3 18 18.5V17.6H6V18.5C6 19.3 5.4 20 4.6 20H3.4C2.6 20 2 19.3 2 18.4V12.2C2 11.2 2.6 10.4 3.6 10ZM6 10H18L16.8 6.4H7.2ZM5 12.4V14.6H8.4V13.4ZM19 12.4L15.6 13.4V14.6H19Z";

const contactCard: StickerLayoutInput = {
  w: 1000, h: 500, printWidthMm: 110,
  palette: { ink: INK, eye: "#1e3a8a", accent: "#2563eb", alert: "#b91c1c" },
  layers: [
    p(rr(2, 2, 996, 496, 40), "#c5ccd6"), p(rr(6, 6, 988, 488, 36), "#ffffff"),
    p("M540 6H958A36 36 0 0 1 994 42V458A36 36 0 0 1 958 494H540Z", "$accent"),
    p("M6 374H540V494H42A36 36 0 0 1 6 458Z", "$alert"),
    { type: "text", text: "OwnerPing", x: 273, y: 70, size: 34, fill: "$accent" },
    { type: "text", text: "Scan to contact", x: 273, y: 142, size: 58, fill: "$ink", maxWidth: 480 },
    { type: "text", text: "vehicle owner", x: 273, y: 208, size: 58, fill: "$ink", maxWidth: 480 },
    p(rr(36, 242, 474, 100, 18), "$ink"),
    { type: "text", text: "No app. No phone number shown.", x: 273, y: 284, size: 25, fill: "#ffffff", weight: 600, maxWidth: 440 },
    { type: "text", text: "Your message goes to the owner.", x: 273, y: 320, size: 25, fill: "#fcd34d", weight: 600, maxWidth: 440 },
    { type: "text", text: "Wrong parking or", x: 273, y: 424, size: 34, fill: "#ffffff", weight: 700 },
    { type: "text", text: "vehicle problem?", x: 273, y: 466, size: 34, fill: "#ffffff", weight: 700 },
    { type: "text", text: "Use your phone camera", x: 767, y: 466, size: 30, fill: "#ffffff", weight: 700, maxWidth: 400 },
  ],
  qr: { ...qr(602, 60, 330, 3), icon: { d: CAR_ICON, fill: "$accent" } },
};

const ringBadge: StickerLayoutInput = {
  w: 1000, h: 1000, printWidthMm: 75,
  palette: { ink: INK, eye: "#1e3a8a", accent: "#2563eb" },
  layers: [
    dot(500, 500, 496, "#c5ccd6"), dot(500, 500, 490, "#ffffff"),
    ring(500, 500, 462, "$ink", 10), ring(500, 500, 322, "$accent", 8, [4, 16]),
    { type: "arc", text: "BLOCKED IN? SCAN ME", cx: 500, cy: 500, r: 366, side: "top", size: 70, fill: "$ink", spacing: 0.08 },
    { type: "arc", text: "MESSAGE THE OWNER", cx: 500, cy: 500, r: 418, side: "bottom", size: 70, fill: "$accent", spacing: 0.08 },
  ],
  qr: { ...qr(290, 290, 420, 2), icon: { d: CAR_ICON, fill: "$accent" } },
};

const pixelCar: StickerLayoutInput = {
  w: 1000, h: 1150, printWidthMm: 65,
  palette: { ink: "#111827", eye: "#111827", accent: "#111827" },
  layers: [
    p(rr(2, 2, 996, 1146, 110), "#c5ccd6"), p(rr(8, 8, 984, 1134, 104), "#ffffff"),
    { type: "text", text: "SCAN TO MESSAGE THE OWNER", x: 500, y: 1030, size: 46, fill: "$ink", spacing: 0.05, maxWidth: 840 },
    { type: "text", text: "OwnerPing", x: 500, y: 1092, size: 40, fill: "$accent" },
  ],
  qr: {
    ...qr(100, 100, 800, 2.5),
    // A car made of whole pixels.
    icon: {
      d: "M8 5H18V7H20V9H21V11H23V17H21V19H17V17H8V19H4V17H1V11H3V9H6V7H8ZM10 7V11H13V7ZM15 7V11H18V9H17V7Z",
      fill: "$accent",
    },
  },
};

export const DEFAULT_DESIGNS: DefaultDesign[] = [
  { id: des(1), categoryId: cat(1), name: "City hatchback", description: "The QR is the door of a hatchback, and its dots fill the whole body.", layout: hatchback },
  { id: des(2), categoryId: cat(1), name: "Sports car", description: "A low red coupe with the QR in the cabin.", layout: sportsCar },
  { id: des(3), categoryId: cat(1), name: "Off-road SUV", description: "A tall SUV with roof rails and a large, easy-to-scan QR.", layout: suv },
  { id: des(4), categoryId: cat(2), name: "Street motorcycle", description: "The QR sits where the engine is, between two spoked wheels.", layout: motorcycle },
  { id: des(5), categoryId: cat(2), name: "Rider helmet", description: "A full-face helmet for the tank, tail or your own helmet.", layout: helmet },
  { id: des(6), categoryId: cat(3), name: "City scooter", description: "The QR fills the side panel under the seat.", layout: scooter },
  { id: des(7), categoryId: cat(4), name: "Cargo truck", description: "The truck's cargo box is the QR code.", layout: truck },
  { id: des(8), categoryId: cat(4), name: "Auto rickshaw", description: "The green and yellow auto, with the QR as its side.", layout: autoRickshaw },
  { id: des(9), categoryId: cat(5), name: "Alloy wheel", description: "A tyre and rim with the QR at the hub.", layout: alloyWheel },
  { id: des(10), categoryId: cat(5), name: "Contact card", description: "A wide card for the windscreen that says what the QR is for.", layout: contactCard },
  { id: des(11), categoryId: cat(5), name: "Ring badge", description: "A round badge with your words running around the QR.", layout: ringBadge },
  { id: des(12), categoryId: cat(5), name: "Pixel car", description: "A clean dot QR with a small pixel car in the middle.", layout: pixelCar },
];
