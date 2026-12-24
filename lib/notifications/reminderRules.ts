/**
 * One reminder for a visitor left waiting.
 *
 * The visitor's conversation page polls GET /api/public/conversations/<token>
 * every 10 s while it is open. When that poll finds the visitor still waiting
 * (no owner reply, the owner hasn't even opened the message) a few minutes
 * after they wrote, the owner gets one more alert over every channel. It runs
 * on the visitor's own polling, so no cron job is needed, and it can only fire
 * while someone is actually waiting on the page.
 *
 * At most one reminder per conversation: the claim is recorded as a
 * `Notification` row (type below) under a per-conversation advisory lock, so
 * two tabs polling at once still send one (lib/notifications/reminder.ts).
 *
 * This file holds the rules only and imports no database client, so tests
 * can import it freely.
 */

/** How long the visitor waits, unanswered and unseen, before the reminder. */
export const REMINDER_AFTER_MS = 3 * 60 * 1000;

/**
 * After this the visitor has probably gone: reopening an old link never
 * reminds the owner about a message from hours ago.
 */
export const REMINDER_WINDOW_MS = 60 * 60 * 1000;

export const REMINDER_NOTIFICATION_TYPE = "visitor_waiting_reminder";

type ThreadMessage = { senderType: "VISITOR" | "OWNER"; createdAt: Date; readAt: Date | null };

/** When the visitor first wrote, or null if the thread has no visitor message. */
function firstVisitorMessageAt(messages: ThreadMessage[]): Date | null {
  let first: Date | null = null;
  for (const m of messages) {
    if (m.senderType === "VISITOR" && (first === null || m.createdAt < first)) first = m.createdAt;
  }
  return first;
}

/**
 * Whether the waiting visitor's page should ask about a reminder at all: the
 * owner hasn't replied and the visitor wrote at least [REMINDER_AFTER_MS] ago.
 * Pure, for unit tests.
 */
export function reminderMayApply(messages: ThreadMessage[], now: Date): boolean {
  if (messages.some((m) => m.senderType === "OWNER")) return false;
  const first = firstVisitorMessageAt(messages);
  return first !== null && now.getTime() - first.getTime() >= REMINDER_AFTER_MS;
}

/**
 * Whether a reminder is due now: [reminderMayApply], the owner hasn't opened
 * the visitor's messages (so the first alert was probably missed), and the
 * first message is still inside [REMINDER_WINDOW_MS]. Pure, for unit tests.
 */
export function reminderDue(messages: ThreadMessage[], now: Date): boolean {
  if (!reminderMayApply(messages, now)) return false;
  if (messages.some((m) => m.senderType === "VISITOR" && m.readAt !== null)) return false;
  const first = firstVisitorMessageAt(messages)!;
  return now.getTime() - first.getTime() <= REMINDER_WINDOW_MS;
}
