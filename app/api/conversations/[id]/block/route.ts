import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notFound, requireOwner } from "@/lib/api/http";
import { auditContext, writeAudit } from "@/lib/admin/audit";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/conversations/:id/block — the owner stops all further messages
 * in this conversation. Permanent for the owner (only an admin can reopen,
 * via moderateConversation). B-10: suspension-guarded like other owner
 * actions, and audited.
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    select: { id: true, status: true },
  });
  if (!conversation) return notFound();

  if (conversation.status !== "BLOCKED") {
    await prisma.conversation.update({ where: { id }, data: { status: "BLOCKED" } });
    await writeAudit({
      action: "CONVERSATION_BLOCKED_BY_OWNER",
      category: "MESSAGE",
      actorType: "USER",
      actorId: auth.session.user.id,
      resourceType: "CONVERSATION",
      resourceId: id,
      metadata: { fromStatus: conversation.status, toStatus: "BLOCKED" },
      context: await auditContext(),
    });
  }

  return NextResponse.json({ ok: true });
}
