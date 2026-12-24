import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withLatestMessage } from "@/lib/conversations/latest";
import { requireOwner } from "@/lib/api/http";
import { conversationTopic, TOPIC_CATEGORY_SELECT } from "@/lib/templates/topic";
import { scheduleCleanup } from "@/lib/maintenance/cleanup";

/**
 * GET /api/dashboard/summary
 *
 * Aggregates for the mobile Home screen. Every query is scoped to the
 * session owner — the ownerId always comes from the session, never the
 * request. Unread counts reuse the (conversationId, senderType, readAt)
 * index; recent conversations mirror the web dashboard's Home list.
 *
 * PF-02: recent conversations load only their latest message, and unread
 * flags come from one groupBy — never whole message histories.
 */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;
  const ownerId = auth.session.user.id;
  // Expired-data cleanup rides on app traffic too (no cron).
  scheduleCleanup();

  const [vehicleCount, activeQrCount, unreadMessageCount, totalMessageCount, recentRows] =
    await Promise.all([
      prisma.vehicle.count({ where: { ownerId } }),
      prisma.vehicle.count({ where: { ownerId, qrActive: true } }),
      prisma.message.count({
        where: { conversation: { vehicle: { ownerId } }, senderType: "VISITOR", readAt: null },
      }),
      prisma.message.count({ where: { conversation: { vehicle: { ownerId } } } }),
      prisma.conversation.findMany({
        where: { vehicle: { ownerId } },
        include: {
          vehicle: { select: { id: true, name: true } },
          category: TOPIC_CATEGORY_SELECT,
          // PF-03: latest message is attached below (one row per conversation).
        },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: 4,
      }),
    ]);

  const recentConversations = await withLatestMessage(recentRows);
  const unreadGroups = recentConversations.length
    ? await prisma.message.groupBy({
        by: ["conversationId"],
        where: { conversationId: { in: recentConversations.map((c) => c.id) }, senderType: "VISITOR", readAt: null },
        _count: { _all: true },
      })
    : [];
  const unreadIds = new Set(unreadGroups.filter((g) => g._count._all > 0).map((g) => g.conversationId));

  const now = new Date();
  return NextResponse.json({
    vehicleCount,
    activeQrCount,
    unreadMessageCount,
    totalMessageCount,
    recentConversations: recentConversations.map((c) => {
      const last = c.messages[0] ?? null;
      return {
        id: c.id,
        vehicleId: c.vehicle.id,
        vehicleName: c.vehicle.name,
        reason: c.reason,
        reasonLabel: conversationTopic(c).label,
        // Additive (predefined messages): icon, color and priority.
        topic: conversationTopic(c),
        status: c.expiresAt < now ? "CLOSED" : c.status,
        unread: unreadIds.has(c.id),
        lastMessageBody: last?.body ?? null,
        lastMessageAt: last?.createdAt ?? c.updatedAt,
      };
    }),
  });
}
