import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, notFound, parseJson, requireOwner } from "@/lib/api/http";
import { replyMessageSchema } from "@/lib/validation/publicMessage";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    select: { id: true, status: true, expiresAt: true },
  });
  if (!conversation) return notFound();

  if (conversation.status !== "OPEN" || conversation.expiresAt < new Date()) {
    // Status kept at 400 for existing clients; `code` distinguishes it.
    return apiError(400, "This conversation is closed", "CONVERSATION_CLOSED");
  }

  const input = await parseJson(request, replyMessageSchema);
  if ("response" in input) return input.response;

  // B-06: one statement — the message and the inbox-ordering bump commit together.
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      updatedAt: new Date(),
      messages: { create: { senderType: "OWNER", body: input.data.body } },
    },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
