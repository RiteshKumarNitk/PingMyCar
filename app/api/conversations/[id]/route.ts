import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, notFound, requireOwner } from "@/lib/api/http";
import { auditContext, writeAudit } from "@/lib/admin/audit";
import { OPEN_REPORT_STATUSES } from "@/lib/account/deletion";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    include: {
      vehicle: { select: { id: true, name: true, registrationNumber: true } },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!conversation) return notFound();

  return NextResponse.json({
    id: conversation.id,
    vehicleId: conversation.vehicle.id,
    vehicleName: conversation.vehicle.name,
    // Additive (2026-12-23): the owner's own plate, for the thread header.
    registrationNumber: conversation.vehicle.registrationNumber,
    reason: conversation.reason,
    status: conversation.expiresAt < new Date() ? "CLOSED" : conversation.status,
    messages: conversation.messages.map((m) => ({
      senderType: m.senderType,
      body: m.body,
      createdAt: m.createdAt,
      // Additive: whether the visitor has opened this owner reply. A boolean
      // only, never the time.
      ...(m.senderType === "OWNER" ? { seen: m.readAt !== null } : {}),
    })),
  });
}

/**
 * DELETE /api/conversations/:id — the owner permanently deletes their own
 * conversation (messages cascade). Ownership is enforced by joining on
 * vehicle.ownerId; another owner's id is a plain 404. While a report on the
 * conversation is still open it can't be deleted, so a reported party can't
 * erase the evidence before an admin reviews it.
 */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    select: {
      id: true,
      _count: { select: { messages: true, reports: { where: { status: { in: [...OPEN_REPORT_STATUSES] } } } } },
    },
  });
  if (!conversation) return notFound();
  if (conversation._count.reports > 0) {
    return apiError(
      409,
      "This conversation has an open report and can't be deleted until it's reviewed.",
      "CONFLICT"
    );
  }

  await prisma.conversation.delete({ where: { id: conversation.id } });

  await writeAudit({
    action: "CONVERSATION_DELETED_BY_OWNER",
    category: "MESSAGE",
    actorType: "USER",
    actorId: auth.session.user.id,
    resourceType: "CONVERSATION",
    resourceId: conversation.id,
    metadata: { count: conversation._count.messages },
    context: await auditContext(),
  });

  return NextResponse.json({ ok: true });
}
