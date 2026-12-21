import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/admin/audit";
import type { AdminRole } from "@prisma/client";

/**
 * Secure super-admin bootstrap.
 *
 * INITIAL_SUPER_ADMIN_EMAIL (server-only env var) names the Google account
 * that may elevate itself to SUPER_ADMIN on first login. The grant happens
 * server-side after session authentication — never from client-supplied
 * data — and is audited.
 *
 * Hardening notes:
 * - The account's email must be verified (emailVerified), not just match.
 * - The grant runs at most once per email (the audit event is the marker).
 * - The env var is not read into any client bundle (no NEXT_PUBLIC_ prefix).
 * - Once elevated, remove the env var; future logins keep the stored role.
 */

const BOOTSTRAP_ACTION = "ADMIN_ROLE_CHANGED";

/**
 * @param user identity of the authenticated user. For the bootstrap account
 *   the current role is always re-read from the database here, so the audit
 *   row records the true pre-grant role — `adminRole` is only used to skip a
 *   query for everyone else.
 */
export async function bootstrapSuperAdmin(user: {
  id: string;
  email: string;
  /** The caller's freshly read DB role, when it has one — saves a query (PF-01). */
  adminRole?: AdminRole;
}): Promise<{ elevated: boolean; role: AdminRole }> {
  const email = process.env.INITIAL_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const normalized = user.email.trim().toLowerCase();

  // Not the bootstrap account (the common case): nothing to grant.
  if (!email || normalized !== email) {
    if (user.adminRole) return { elevated: false, role: user.adminRole };
    const current = await prisma.user.findUnique({
      where: { id: user.id },
      select: { adminRole: true },
    });
    return { elevated: false, role: current?.adminRole ?? "USER" };
  }

  // Read the DB role so the audit row always records the true pre-grant role.
  const current = await prisma.user.findUnique({
    where: { id: user.id },
    select: { adminRole: true, emailVerified: true },
  });
  if (!current) return { elevated: false, role: "USER" };

  // A matching email string is not proof of ownership: email/password sign-up
  // and changeEmail both let anyone claim an address unverified. Only an
  // address the provider (Google) verified may be elevated.
  if (!current.emailVerified) return { elevated: false, role: current.adminRole };

  // Never downgrade an existing higher role; SUPER_ADMIN is already final.
  if (current.adminRole === "SUPER_ADMIN") {
    return { elevated: false, role: current.adminRole };
  }

  // Idempotence marker: if this account was already bootstrapped, do not
  // write again.
  const alreadyBootstrapped = await prisma.auditLog.findFirst({
    where: {
      action: BOOTSTRAP_ACTION,
      actorId: user.id,
      metadata: { path: ["reasonCategory"], equals: "bootstrap" },
    },
    select: { id: true },
  });
  if (alreadyBootstrapped) {
    return { elevated: false, role: current.adminRole };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { adminRole: "SUPER_ADMIN" },
  });

  await writeAudit({
    action: BOOTSTRAP_ACTION,
    category: "ADMIN",
    actorType: "ADMIN",
    actorId: user.id,
    severity: "WARNING",
    result: "SUCCESS",
    resourceType: "USER",
    resourceId: user.id,
    // True DB role captured before the update — never a caller-supplied guess.
    metadata: { oldRole: current.adminRole, newRole: "SUPER_ADMIN", reasonCategory: "bootstrap" },
  });

  return { elevated: true, role: "SUPER_ADMIN" };
}
