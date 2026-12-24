import { NextRequest, NextResponse } from "next/server";
import { isRecordNotFound, prisma } from "@/lib/db";
import { apiError, notFound, requireOwner } from "@/lib/api/http";
import { auditContext, writeAudit } from "@/lib/admin/audit";
import { OPEN_REPORT_STATUSES } from "@/lib/account/deletion";
import { conversationTopic, TOPIC_CATEGORY_SELECT } from "@/lib/templates/topic";
import { listCategories } from "@/lib/templates/store";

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
      category: TOPIC_CATEGORY_SELECT,
    },
  });
  if (!conversation) return notFound();

  const status = conversation.expiresAt < new Date() ? "CLOSED" : conversation.status;
  const topic = conversationTopic(conversation);
  return NextResponse.json({
    id: conversation.id,
    vehicleId: conversation.vehicle.id,
    vehicleName: conversation.vehicle.name,
    // Additive (2026-12-23): the owner's own plate, for the thread header.
    registrationNumber: conversation.vehicle.registrationNumber,
    reason: conversation.reason,
    // Additive (predefined messages): what the conversation is about, as the
    // owner should see it (category name, or the old reason's label).
    reasonLabel: topic.label,
    topic,
    status,
    messages: conversation.messages.map((m) => ({
      senderType: m.senderType,
      body: m.body,
      createdAt: m.createdAt,
      // Additive: whether the visitor has opened this owner reply. A boolean
      // only, never the time.
      ...(m.senderType === "OWNER" ? { seen: m.readAt !== null } : {}),
    })),
    // Additive: the replies the owner can send (admin-managed). Free text
    // isn't accepted; a closed thread gets an empty list.
    replyOptions: status === "OPEN" ? await listCategories("OWNER_REPLY") : [],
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

  try {
    // BR-04: the open-report rule is part of the delete itself, so a report
    // filed after the check above still blocks it, and a second (double-tap)
    // delete finds nothing and gets a 404 instead of a 500.
    await prisma.conversation.delete({
      where: {
        id: conversation.id,
        vehicle: { ownerId: auth.session.user.id },
        reports: { none: { status: { in: [...OPEN_REPORT_STATUSES] } } },
      },
    });
  } catch (err) {
    if (!isRecordNotFound(err)) throw err;
    const stillThere = await prisma.conversation.count({ where: { id: conversation.id } });
    if (!stillThere) return notFound();
    return apiError(
      409,
      "This conversation has an open report and can't be deleted until it's reviewed.",
      "CONFLICT"
    );
  }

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
