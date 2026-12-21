import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { purgeExpiredGuestSessions } from "@/lib/guest/session";
import { writeAudit } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/cleanup — scheduled maintenance (PF-13, S-14, D-04).
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>` (the header Vercel Cron sends
 * automatically when CRON_SECRET is set). Without CRON_SECRET configured the
 * endpoint is disabled (503), so it is never open by accident.
 *
 * What it removes — only data that is already dead:
 *  - expired guest sessions
 *  - expired Better Auth verification tokens
 *  - expired Better Auth sessions
 *
 * Conversation retention is deliberately NOT here: no retention period has
 * been decided or published in the privacy policy (see docs/KNOWN_ISSUES.md).
 */
function authorized(request: NextRequest): boolean | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(request: NextRequest) {
  const auth = authorized(request);
  if (auth === null) return NextResponse.json({ error: "Cron is not configured", code: "UNAVAILABLE" }, { status: 503 });
  if (!auth) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });

  const now = new Date();
  const guestSessions = await purgeExpiredGuestSessions(now);
  const verifications = await prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } });
  const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });

  const removed = { guestSessions, verifications: verifications.count, sessions: sessions.count };

  await writeAudit({
    action: "SYSTEM_CLEANUP",
    category: "SYSTEM",
    actorType: "SYSTEM",
    severity: "INFO",
    metadata: { count: guestSessions + verifications.count + sessions.count },
  });

  return NextResponse.json({ ok: true, removed });
}
