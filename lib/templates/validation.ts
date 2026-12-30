import { z } from "@/lib/validation/zod";
import { ICON_KEYS, MIN_ICON_CONTRAST, contrastOnWhite } from "@/lib/templates/icons";

/**
 * What an admin may save for categories and predefined messages. Server
 * actions parse every argument with these (S-10): types don't exist at
 * runtime, and the text ends up on visitors' and owners' screens.
 */

const priority = z.enum(["NORMAL", "HIGH", "EMERGENCY"]);
const ownerSwitch = z.enum(["PARKING", "VEHICLE_ISSUES", "DAMAGE", "EMERGENCY", "ALWAYS"]);
const reasonCode = z.enum(["LIGHTS_ON", "MOVE_VEHICLE", "DOOR_OPEN", "VEHICLE_ISSUE", "DAMAGE", "SECURITY", "URGENT", "OTHER"]);
export const categoryUse = z.enum(["CONTACT", "OWNER_REPLY", "VISITOR_REPLY"]);

/** One line of plain text: no line breaks or control characters, spaces collapsed. */
export const line = (min: number, max: number, what: string) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(min, `${what} needs at least ${min} characters.`)
        .max(max, `${what} can be at most ${max} characters.`)
        .refine((s) => !/[\u0000-\u001f\u007f<>]/.test(s), `${what} can't contain < > or control characters.`)
    );

const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Choose a color like #2563EB.")
  .transform((s) => s.toUpperCase())
  .refine((s) => contrastOnWhite(s) >= MIN_ICON_CONTRAST, "That color is too light: the white icon on it would be hard to see. Choose a darker one.");

export const categoryInput = z.object({
  name: line(2, 40, "The name"),
  description: z
    .string()
    .optional()
    .transform((s) => (s ?? "").replace(/\s+/g, " ").trim())
    .pipe(z.string().max(80, "The description can be at most 80 characters."))
    .refine((s) => !/[<>]/.test(s), "The description can't contain < or >.")
    .transform((s) => s || null),
  icon: z.enum(ICON_KEYS, { error: "Choose an icon from the list." }),
  color,
  priority,
  ownerSwitch,
  reasonCode,
  enabled: z.boolean(),
});

export const newCategoryInput = categoryInput.extend({ use: categoryUse });

export const templateInput = z.object({
  text: line(2, 160, "The message"),
  /** null: use the category's priority. */
  priority: priority.nullable(),
  cooldownMinutes: z.coerce
    .number({ error: "Cooldown must be a number of minutes." })
    .int("Cooldown must be whole minutes.")
    .min(0, "Cooldown can't be negative.")
    .max(1440, "Cooldown can be at most 1440 minutes (a day)."),
  enabled: z.boolean(),
});

export const entityId = z.uuid({ error: "Unknown item." });
export const direction = z.enum(["up", "down"]);

export type CategoryInput = z.input<typeof categoryInput>;
export type NewCategoryInput = z.input<typeof newCategoryInput>;
export type TemplateInput = z.input<typeof templateInput>;

/**
 * Reply categories are never filtered by the owner's contact switches, never
 * start a conversation and raise no urgent alert, so those fields are fixed.
 */
export function normalizeForUse<T extends { ownerSwitch: string; reasonCode: string; priority: string }>(
  use: "CONTACT" | "OWNER_REPLY" | "VISITOR_REPLY",
  data: T
): T {
  return use === "CONTACT" ? data : { ...data, ownerSwitch: "ALWAYS", reasonCode: "OTHER", priority: "NORMAL" };
}
