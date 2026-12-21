import { z } from "zod";

export const VEHICLE_TYPES = ["CAR", "BIKE", "SCOOTER", "TRUCK", "VAN", "OTHER"] as const;

export const VEHICLE_TYPE_LABELS: Record<(typeof VEHICLE_TYPES)[number], string> = {
  CAR: "Car",
  BIKE: "Motorcycle",
  SCOOTER: "Scooter",
  TRUCK: "Truck",
  VAN: "Van",
  OTHER: "Other",
};

const vehicleType = z.enum(VEHICLE_TYPES, {
  errorMap: () => ({ message: "Choose a valid vehicle type." }),
});

const name = z
  .string({ required_error: "Name is required", invalid_type_error: "Name is required" })
  .trim()
  .min(1, "Name is required")
  .max(80, "Name must be 80 characters or fewer.");

/** True for an absolute https:// URL (S-05: no http:, data:, javascript: …). */
export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const REG_MESSAGE = "Registration number must be 20 characters or fewer.";
const COLOR_MESSAGE = "Color must be 30 characters or fewer.";
const PHOTO_MESSAGE = "Photo link must be a full https:// address.";

/* -------------------------------------------------------------- create */

/** Create: empty → omitted. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((v) => (v ? v : undefined));

export const createVehicleSchema = z.object({
  name,
  type: vehicleType.optional(),
  registrationNumber: optionalText(20, REG_MESSAGE),
  color: optionalText(30, COLOR_MESSAGE),
});

/* -------------------------------------------------------------- update */

/**
 * Update semantics for optional fields (B-02):
 *   omitted        → unchanged (undefined)
 *   null or ""     → cleared   (null)
 *   non-empty text → set
 * Older clients that send "" to mean "clear" (the Flutter app) now get the
 * behaviour they intended; clients that omit a field are unaffected.
 */
const clearableText = (max: number, message: string) =>
  z
    .union([z.string().trim().max(max, message), z.null()])
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? v : null));

const clearablePhotoUrl = z
  .union([
    z
      .string()
      .trim()
      .max(2048, PHOTO_MESSAGE)
      .refine((v) => v === "" || isHttpsUrl(v), PHOTO_MESSAGE),
    z.null(),
  ])
  .optional()
  .transform((v) => (v === undefined ? undefined : v ? v : null));

export const updateVehicleSchema = z.object({
  name: name.optional(),
  type: vehicleType.optional(),
  registrationNumber: clearableText(20, REG_MESSAGE),
  color: clearableText(30, COLOR_MESSAGE),
  photoUrl: clearablePhotoUrl,
  qrActive: z.boolean().optional(),
  /** Rotates publicToken; old sticker URLs 404 afterward. */
  regenerateToken: z.boolean().optional(),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
