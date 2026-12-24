import { prisma } from "@/lib/db";
import { REMINDER_NOTIFICATION_TYPE } from "./reminderRules";

export { REMINDER_AFTER_MS, REMINDER_WINDOW_MS, REMINDER_NOTIFICATION_TYPE, reminderDue, reminderMayApply } from "./reminderRules";

/** Database side of the visitor-waiting reminder; the rules are in ./reminderRules. */

/** Whether this conversation's owner was already reminded. */
export async function ownerWasReminded(ownerId: string, conversationId: string): Promise<boolean> {
  const row = await prisma.notification.findFirst({
    // `messageId` holds the conversation id (see the Notification model).
    where: { userId: ownerId, type: REMINDER_NOTIFICATION_TYPE, messageId: conversationId },
    select: { id: true },
  });
  return row !== null;
}

/**
 * Records the reminder and returns true exactly once per conversation; false
 * when another request already claimed it. The caller sends the alert only on
 * true.
 */
export async function claimReminder(input: {
  ownerId: string;
  conversationId: string;
  title: string;
  body: string;
  url: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('reminder'), hashtext(${input.conversationId}))`;
    const existing = await tx.notification.findFirst({
      where: { userId: input.ownerId, type: REMINDER_NOTIFICATION_TYPE, messageId: input.conversationId },
      select: { id: true },
    });
    if (existing) return false;
    await tx.notification.create({
      data: {
        userId: input.ownerId,
        type: REMINDER_NOTIFICATION_TYPE,
        messageId: input.conversationId,
        title: input.title,
        body: input.body,
        url: input.url,
      },
    });
    return true;
  });
}
