import { Prisma, type Message } from "@prisma/client";
import { prisma } from "@/lib/db";

/**
 * PF-03: "latest message" lookups for list views.
 *
 * Prisma 6 (without the relationJoins preview) resolves a nested
 * `messages: { orderBy, take: 1 }` with one `WHERE conversationId IN (…)`
 * query that has **no LIMIT** — every message of every listed conversation is
 * loaded and trimmed in memory (verified with query logging). These helpers
 * fetch exactly one row per parent with `DISTINCT ON`, served by the
 * (conversationId, createdAt) index.
 */

export type LatestMessage = Pick<Message, "id" | "conversationId" | "senderType" | "body" | "createdAt" | "readAt">;

export async function latestMessageByConversation(conversationIds: string[]): Promise<Map<string, LatestMessage>> {
  if (conversationIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<LatestMessage[]>`
    SELECT DISTINCT ON ("conversationId")
      "id", "conversationId", "senderType"::text AS "senderType", "body", "createdAt", "readAt"
    FROM "Message"
    WHERE "conversationId" IN (${Prisma.join(conversationIds)})
    ORDER BY "conversationId", "createdAt" DESC, "id" DESC`;
  return new Map(rows.map((r) => [r.conversationId, r]));
}

/** Latest message across all of each vehicle's conversations. */
export async function latestMessageByVehicle(
  vehicleIds: string[]
): Promise<Map<string, LatestMessage & { vehicleId: string }>> {
  if (vehicleIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<(LatestMessage & { vehicleId: string })[]>`
    SELECT DISTINCT ON (c."vehicleId")
      c."vehicleId", m."id", m."conversationId", m."senderType"::text AS "senderType", m."body", m."createdAt", m."readAt"
    FROM "Message" m
    JOIN "Conversation" c ON c."id" = m."conversationId"
    WHERE c."vehicleId" IN (${Prisma.join(vehicleIds)})
    ORDER BY c."vehicleId", m."createdAt" DESC, m."id" DESC`;
  return new Map(rows.map((r) => [r.vehicleId, r]));
}

/**
 * Attaches `messages: [latest]` (or `[]`) to each conversation — the same
 * shape the old nested include produced, so callers keep `c.messages[0]`.
 */
export async function withLatestMessage<T extends { id: string }>(
  conversations: T[]
): Promise<(T & { messages: LatestMessage[] })[]> {
  const latest = await latestMessageByConversation(conversations.map((c) => c.id));
  return conversations.map((c) => {
    const m = latest.get(c.id);
    return { ...c, messages: m ? [m] : [] };
  });
}
