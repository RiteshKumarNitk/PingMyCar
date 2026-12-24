/**
 * The icons an admin can give a category. Only these keys are stored; the
 * website maps them to Lucide icons (components/templates/CategoryIcon.tsx).
 * The API also sends the key to the app, which today shows the category's
 * name and an urgent badge but no icon. Unknown keys fall back to a speech
 * bubble.
 */
export const ICON_KEYS = [
  "siren",
  "parking",
  "lightbulb",
  "wrench",
  "alert",
  "shield",
  "message",
  "car",
  "door",
  "key",
  "clock",
  "bell",
  "hand",
  "info",
  "thumbs-up",
  "check",
] as const;

export type IconKey = (typeof ICON_KEYS)[number];

export const ICON_LABELS: Record<IconKey, string> = {
  siren: "Siren",
  parking: "Parking",
  lightbulb: "Light",
  wrench: "Wrench",
  alert: "Warning",
  shield: "Shield",
  message: "Speech bubble",
  car: "Car",
  door: "Door",
  key: "Key",
  clock: "Clock",
  bell: "Bell",
  hand: "Hand",
  info: "Info",
  "thumbs-up": "Thumbs up",
  check: "Check",
};

export function isIconKey(value: string): value is IconKey {
  return (ICON_KEYS as readonly string[]).includes(value);
}

/** Colors offered in the admin form; any #RRGGBB that passes contrast is allowed. */
export const COLOR_SWATCHES = [
  "#DC2626",
  "#C2410C",
  "#B45309",
  "#15803D",
  "#0E7490",
  "#2563EB",
  "#7C3AED",
  "#BE185D",
  "#475569",
] as const;

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG contrast ratio of a #RRGGBB color against white. */
export function contrastOnWhite(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return 0;
  const [r, g, b] = m.slice(1).map((x) => channel(parseInt(x, 16)));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05);
}

/**
 * Category colors tint an icon and its chip, so they need the 3:1 contrast
 * WCAG asks of graphics. Lighter colors are refused when saved.
 */
export const MIN_ICON_CONTRAST = 3;
