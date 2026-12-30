import type { StickerPricing, StickerStatus } from "@prisma/client";

/** Rules for designer stickers that need no database (used in tests and UI). */

export type StickerSettingsValues = {
  defaultPremiumPricePaise: number;
  comingSoonLabel: string;
  premiumFreeForNow: boolean;
};

/** Used only if the settings row is missing. */
export const FALLBACK_SETTINGS: StickerSettingsValues = {
  defaultPremiumPricePaise: 1000,
  comingSoonLabel: "Coming Soon",
  premiumFreeForNow: true,
};

export const STATUS_LABELS: Record<StickerStatus, string> = {
  HIDDEN: "Hidden",
  COMING_SOON: "Coming Soon",
  ACTIVE: "Active",
};

type Priced = { status: StickerStatus; pricing: StickerPricing; pricePaise: number | null };

/**
 * Whether an owner may download a design. The one place this is decided: the
 * download route and every page use it. There is no payment yet, so a premium
 * design is open only while the admin allows it (premiumFreeForNow). When
 * payment is added, "this owner paid for it" (checked on the server) goes here.
 */
export function designAccess(design: Priced, settings: StickerSettingsValues): "open" | "coming-soon" | "locked" {
  if (design.status !== "ACTIVE") return "coming-soon";
  if (design.pricing === "PREMIUM" && !settings.premiumFreeForNow) return "locked";
  return "open";
}

/** What the design costs, in paise (0 when free). */
export function designPrice(design: Priced, settings: StickerSettingsValues): number {
  return design.pricing === "FREE" ? 0 : (design.pricePaise ?? settings.defaultPremiumPricePaise);
}

/** "₹10" or "₹12.50". */
export function formatRupees(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2, maximumFractionDigits: 2 })}`;
}
