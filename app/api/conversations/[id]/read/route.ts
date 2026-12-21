import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notFound, requireOwner } from "@/lib/api/http";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * PATCH /api/conversations/:id/read
 *
 * Marks every unread VISITOR message in this conversation as read.
 * Ownership comes from the session — the lookup joins on vehicle.ownerId,
 * so a wrong/guessed id is a plain 404 for someone else's conversation.
 * This is the same server-side read-state rule the web thread page applies
 * on open; unread state lives in the database, never only on the device.
 */
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    select: { id: true },
  });
  if (!conversation) return notFound();

  const result = await prisma.message.updateMany({
    where: { conversationId: conversation.id, senderType: "VISITOR", readAt: null },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ ok: true, markedRead: result.count });
}
