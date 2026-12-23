import { prisma } from "@/lib/db";
import { OPEN_REPORT_STATUSES } from "@/lib/account/deletion";

/**
 * Files a report on a conversation unless one is already open (S-11). An
 * open report already puts the conversation in the moderation queue, so a
 * repeat adds no information — it would only flood the queue. Once that
 * report is resolved/dismissed, a new one can be filed.
 */
export async function fileReport(conversationId: string, reason: string | undefined): Promise<{ created: boolean }> {
  // BR-02: check-then-insert must not interleave. Two taps, or the owner and
  // the visitor reporting at the same moment, could otherwise both see "no
  // open report" and both insert. A transaction-scoped advisory lock keyed on
  // the conversation serializes them; it is released at commit/rollback and
  // works through Neon's transaction-mode pooler.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('report'), hashtext(${conversationId}))`;
    const open = await tx.report.findFirst({
      where: { conversationId, status: { in: [...OPEN_REPORT_STATUSES] } },
      select: { id: true },
    });
    if (open) return { created: false };
    await tx.report.create({ data: { conversationId, reason } });
    return { created: true };
  });
}
