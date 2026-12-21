import { prisma } from "@/lib/db";
import { OPEN_REPORT_STATUSES } from "@/lib/account/deletion";

/**
 * Files a report on a conversation unless one is already open (S-11). An
 * open report already puts the conversation in the moderation queue, so a
 * repeat adds no information — it would only flood the queue. Once that
 * report is resolved/dismissed, a new one can be filed.
 */
export async function fileReport(conversationId: string, reason: string | undefined): Promise<{ created: boolean }> {
  const open = await prisma.report.findFirst({
    where: { conversationId, status: { in: [...OPEN_REPORT_STATUSES] } },
    select: { id: true },
  });
  if (open) return { created: false };

  await prisma.report.create({ data: { conversationId, reason } });
  return { created: true };
}
