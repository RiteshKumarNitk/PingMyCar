import { prisma } from "@/lib/db";
import { isDemoPublicToken, DEMO_INACTIVE_TOKEN } from "@/lib/guest/demo";
import { defaultCategories } from "@/lib/templates/defaults";
import { listCategories } from "@/lib/templates/store";
import type { PublicCategory } from "@/lib/templates/rules";

/**
 * The categories a visitor can choose on one vehicle's QR page: active ones
 * the owner's switches allow. Null when the QR is unknown or inactive. An
 * owner who is suspended or doesn't accept messages gets an empty list. The
 * demo QR shows the defaults without reading the database.
 */
export async function contactCategoriesFor(publicToken: string): Promise<PublicCategory[] | null> {
  if (isDemoPublicToken(publicToken)) {
    return publicToken === DEMO_INACTIVE_TOKEN ? null : defaultCategories("CONTACT");
  }
  const vehicle = await prisma.vehicle.findUnique({
    where: { publicToken },
    select: { qrActive: true, profile: true, owner: { select: { suspendedAt: true } } },
  });
  if (!vehicle?.qrActive || !vehicle.profile) return null;
  if (vehicle.owner.suspendedAt) return [];
  return listCategories("CONTACT", vehicle.profile);
}
