import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withLatestMessage } from "@/lib/conversations/latest";
import { requireOwner } from "@/lib/api/http";
import { parseLimit } from "@/lib/api/pagination";
import { conversationTopic, TOPIC_CATEGORY_SELECT } from "@/lib/templates/topic";

export async function GET(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;

  const cursor = req.nextUrl.searchParams.get("cursor");
  const vehicleFilter = req.nextUrl.searchParams.get("vehicle");
  const limit = parseLimit(req.nextUrl.searchParams.get("limit"));

  const conversations = await prisma.conversation.findMany({
    // ownerId stays in the filter, so a foreign vehicle id just yields nothing.
    where: {
      vehicle: { ownerId: auth.session.user.id },
      ...(vehicleFilter ? { vehicleId: vehicleFilter } : {}),
    },
    include: {
      vehicle: { select: { id: true, name: true } },
      category: TOPIC_CATEGORY_SELECT,
      // PF-03: latest message is attached below (one row per conversation).
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = conversations.length > limit;
  const page = await withLatestMessage(hasMore ? conversations.slice(0, limit) : conversations);

  // One aggregate query for per-conversation unread counts (unseen VISITOR messages).
  const unreadGroups = page.length
    ? await prisma.message.groupBy({
        by: ["conversationId"],
        where: { conversationId: { in: page.map((c) => c.id) }, senderType: "VISITOR", readAt: null },
        _count: { _all: true },
      })
    : [];
  const unreadByConversation = new Map(unreadGroups.map((g) => [g.conversationId, g._count._all]));

  const now = new Date();
  return NextResponse.json({
    conversations: page.map((c) => ({
      id: c.id,
      vehicleId: c.vehicle.id,
      vehicleName: c.vehicle.name,
      reason: c.reason,
      // Additive (predefined messages): label, icon, color and priority.
      reasonLabel: conversationTopic(c).label,
      topic: conversationTopic(c),
      status: c.expiresAt < now ? "CLOSED" : c.status,
      lastMessage: c.messages[0]
        ? { body: c.messages[0].body, senderType: c.messages[0].senderType, createdAt: c.messages[0].createdAt }
        : null,
      updatedAt: c.updatedAt,
      unread: (unreadByConversation.get(c.id) ?? 0) > 0,
      unreadCount: unreadByConversation.get(c.id) ?? 0,
    })),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  });
}
