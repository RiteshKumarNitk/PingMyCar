import { z } from "@/lib/validation/zod";
import { line } from "@/lib/templates/validation";
import { stickerLayout } from "@/lib/stickers/layout";

/** What an admin may save for designer stickers. Server actions parse every argument with these. */

const paise = (message: string) =>
  z.number({ error: message }).int(message).min(100, "The price must be at least ₹1.").max(1_000_000, "The price can be at most ₹10,000.");

export const stickerStatus = z.enum(["HIDDEN", "COMING_SOON", "ACTIVE"]);

export const designInput = z.object({
  categoryId: z.uuid({ error: "Choose a category." }),
  name: line(2, 40, "The name"),
  description: z.union([z.literal("").transform(() => null), line(2, 120, "The description")]),
  pricing: z.enum(["FREE", "PREMIUM"]),
  /** null: the default premium price. */
  pricePaise: paise("Enter a price in rupees.").nullable(),
  layout: stickerLayout,
});

export const categoryName = line(2, 40, "The category name");

export const settingsInput = z.object({
  defaultPremiumPricePaise: paise("Enter the default price in rupees."),
  comingSoonLabel: line(2, 24, "The label"),
  premiumFreeForNow: z.boolean(),
});

export type DesignInput = z.input<typeof designInput>;
export type SettingsInput = z.input<typeof settingsInput>;
