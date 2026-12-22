import { after } from "next/server";
import { prisma } from "@/lib/db";
import { purgeExpiredGuestSessions } from "@/lib/guest/session";
import { writeAudit } from "@/lib/admin/audit";
import { cleanupDue } from "@/lib/maintenance/throttle";

/**
 * Expired-data cleanup without a cron job (D-04, S-14, PF-13).
 *
 * What it removes is only data that is already dead and refused everywhere:
 * expired guest sessions, expired Better Auth verification tokens and
 * expired Better Auth sessions. Conversations are never touched (no
 * retention period has been decided; see docs/KNOWN_ISSUES.md).
 *
 * Instead of a scheduler, everyday traffic triggers it: `scheduleCleanup()`
 * is called from the owner dashboard (web and app) and from guest-session
 * creation. It runs after the response has been sent (`after()`), at most
 * once every CLEANUP_EVERY_MS (lib/maintenance/throttle.ts) per server instance, so it never slows a page
 * and costs nothing on the hot path but a timestamp check.
 */
let lastRunAt = 0;

/** Deletes expired guest sessions, verifications and sessions. */
export async function purgeExpiredRows(now = new Date()) {
  const guestSessions = await purgeExpiredGuestSessions(now);
  const verifications = await prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } });
  const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  const removed = { guestSessions, verifications: verifications.count, sessions: sessions.count };
  const total = guestSessions + verifications.count + sessions.count;
  if (total > 0) {
    await writeAudit({
      action: "SYSTEM_CLEANUP",
      category: "SYSTEM",
      actorType: "SYSTEM",
      severity: "INFO",
      metadata: { count: total },
    });
  }
  return removed;
}

/**
 * Call from a request (route handler, server component, server action).
 * Schedules one background cleanup if one is due on this instance. Never
 * throws: cleanup failing must not affect the request that triggered it.
 */
export function scheduleCleanup(): void {
  const now = Date.now();
  if (!cleanupDue(lastRunAt, now)) return;
  lastRunAt = now;
  try {
    after(() => purgeExpiredRows().catch((err) => {
      console.error("[cleanup] failed:", err instanceof Error ? err.message : err);
    }));
  } catch {
    // Outside a request scope (e.g. a script): skip rather than fail.
  }
}
