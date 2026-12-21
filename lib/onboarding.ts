import { prisma } from "@/lib/db";
import { hasRealName } from "@/lib/auth/identity";
import type { AdminRole } from "@prisma/client";

export { hasRealName };

export function isStaffRole(role: AdminRole | null | undefined): boolean {
  return Boolean(role && role !== "USER");
}

/**
 * Pure onboarding rule: staff never onboard; owners need a real name and at
 * least one vehicle. Callers that already loaded these facts use this
 * directly instead of re-querying (PF-01).
 */
export function onboardingRequired(input: {
  adminRole: AdminRole | null | undefined;
  name: string;
  phoneNumber?: string | null;
  vehicleCount: number;
}): boolean {
  if (isStaffRole(input.adminRole)) return false;
  if (!hasRealName(input.name, input.phoneNumber)) return true;
  return input.vehicleCount === 0;
}

export async function needsOnboarding(user: {
  id: string;
  name: string;
  phoneNumber?: string | null;
}): Promise<boolean> {
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { adminRole: true, _count: { select: { vehicles: true } } },
  });
  return onboardingRequired({
    adminRole: row?.adminRole,
    name: user.name,
    phoneNumber: user.phoneNumber,
    vehicleCount: row?._count.vehicles ?? 0,
  });
}

export async function postLoginPath(userId: string): Promise<string> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { adminRole: true, name: true, phoneNumber: true, _count: { select: { vehicles: true } } },
  });
  if (!row) return "/login";
  if (isStaffRole(row.adminRole)) return "/admin";
  if (
    onboardingRequired({
      adminRole: row.adminRole,
      name: row.name,
      phoneNumber: row.phoneNumber,
      vehicleCount: row._count.vehicles,
    })
  ) {
    return "/onboarding";
  }
  return "/dashboard";
}
