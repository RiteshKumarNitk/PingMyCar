import type { PrismaClient } from "@prisma/client";
import { REMINDER_NOTIFICATION_TYPE } from "@/lib/notifications/reminderRules";

/**
 * Is OwnerPing doing its job? Of the conversations visitors started in the
 * last [days] days: how many owners answered, how fast, and how many needed
 * the visitor-waiting reminder. Computed from existing tables; nothing extra
 * is tracked about visitors.
 *
 * The database client is passed in (the admin page passes the app's), so
 * tests can run it against their own local database.
 */
export type ResponseStats = {
  days: number;
  /** Conversations started in the period. */
  conversations: number;
  /** Of those, conversations with at least one owner reply. */
  replied: number;
  /** Median minutes from the start to the owner's first reply; null with no replies. */
  medianReplyMinutes: number | null;
  /** Visitor-waiting reminders sent in the period. */
  reminders: number;
};

type StatsDb = Pick<PrismaClient, "$queryRaw" | "notification">;

/** [since] overrides the start of the period (Analytics starts it at an India midnight). */
export async function responseStats(db: StatsDb, days = 30, since?: Date): Promise<ResponseStats> {
  since ??= new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const [rows, reminders] = await Promise.all([
    db.$queryRaw<{ conversations: number; replied: number; median_seconds: number | null }[]>`
      WITH firsts AS (
        SELECT c."createdAt" AS started,
               MIN(m."createdAt") FILTER (WHERE m."senderType" = 'OWNER') AS first_reply
        FROM "Conversation" c
        LEFT JOIN "Message" m ON m."conversationId" = c."id"
        WHERE c."createdAt" >= ${since}
        GROUP BY c."id", c."createdAt"
      )
      SELECT COUNT(*)::int AS conversations,
             COUNT(first_reply)::int AS replied,
             (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (first_reply - started)))
               FILTER (WHERE first_reply IS NOT NULL))::float8 AS median_seconds
      FROM firsts`,
    db.notification.count({ where: { type: REMINDER_NOTIFICATION_TYPE, createdAt: { gte: since } } }),
  ]);
  const row = rows[0];
  const median = row?.median_seconds ?? null;
  return {
    days,
    conversations: row?.conversations ?? 0,
    replied: row?.replied ?? 0,
    medianReplyMinutes: median === null ? null : Math.round((median / 60) * 10) / 10,
    reminders,
  };
}

/** "under 1 min", "4 min", "2.5 h", or "—" when nobody replied yet. */
export function formatReplyTime(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return "under 1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  return `${Math.round((minutes / 60) * 10) / 10} h`;
}

/** "75%" of conversations answered, or "—" with none started. */
export function formatReplyRate(replied: number, conversations: number): string {
  if (conversations === 0) return "—";
  return `${Math.round((replied / conversations) * 100)}%`;
}
