import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, notFound, parseJson, requireOwner } from "@/lib/api/http";
import { replyMessageSchema } from "@/lib/validation/publicMessage";
import { addReplyFromTemplate, resolveTemplate } from "@/lib/templates/store";
import { duplicateSend, templateUnavailable } from "@/lib/templates/responses";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    select: { id: true, status: true, expiresAt: true, vehicleId: true },
  });
  if (!conversation) return notFound();

  if (conversation.status !== "OPEN" || conversation.expiresAt < new Date()) {
    // Status kept at 400 for existing clients; `code` distinguishes it.
    return apiError(400, "This conversation is closed", "CONVERSATION_CLOSED");
  }

  const input = await parseJson(request, replyMessageSchema);
  if ("response" in input) return input.response;

  // Owners reply with an admin-managed message; the text comes from the
  // database, never from the request.
  const template = await resolveTemplate({ use: "OWNER_REPLY", messageId: input.data.messageId });
  if (!template) return templateUnavailable();

  const sent = await addReplyFromTemplate({
    conversationId: conversation.id,
    vehicleId: conversation.vehicleId,
    senderType: "OWNER",
    template,
  });
  if (!sent.ok) return duplicateSend(sent.retryAt, "visitor");

  return NextResponse.json({ ok: true }, { status: 201 });
}
