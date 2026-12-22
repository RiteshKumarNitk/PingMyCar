import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { hashVisitorToken, appBaseUrl } from "@/lib/security/tokens";
import { hashedIp } from "@/lib/security/ip";
import { conversationReplyLimit, rateLimit, visitorMessageLimit } from "@/lib/security/rate-limit";
import { replyMessageSchema } from "@/lib/validation/publicMessage";
import { notifyOwner } from "@/lib/notifications";
import { apiError, notFound, parseJson, rateLimited } from "@/lib/api/http";

type RouteContext = { params: Promise<{ visitorToken: string }> };

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { visitorToken } = await params;
  const conversation = await prisma.conversation.findUnique({
    where: { visitorTokenHash: hashVisitorToken(visitorToken) },
    include: {
      vehicle: { select: { name: true, profile: { select: { showVehicleName: true } } } },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!conversation) return notFound();

  const expired = conversation.expiresAt < new Date();

  // The visitor loading their thread marks the owner's replies as seen, so the
  // owner gets "Seen" the same way the visitor does. Only written when there
  // is something unseen, so polling doesn't write on every request.
  if (conversation.messages.some((m) => m.senderType === "OWNER" && m.readAt === null)) {
    await prisma.message.updateMany({
      where: { conversationId: conversation.id, senderType: "OWNER", readAt: null },
      data: { readAt: new Date() },
    });
  }

  return NextResponse.json(
    {
      // Same privacy toggle as the public QR page: a hidden vehicle name stays
      // hidden from the visitor here too.
      vehicleName: conversation.vehicle.profile?.showVehicleName ? conversation.vehicle.name : null,
      status: expired ? "CLOSED" : conversation.status,
      messages: conversation.messages.map((m) => ({
        senderType: m.senderType,
        body: m.body,
        createdAt: m.createdAt,
        // U-09 (additive): whether the owner has opened this visitor message.
        // A boolean only — never the time, so the owner's habits stay private.
        ...(m.senderType === "VISITOR" ? { seen: m.readAt !== null } : {}),
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { visitorToken } = await params;

  const { limit, windowMs } = visitorMessageLimit();
  const rl = await rateLimit({ key: `public-reply:${hashedIp(request)}`, limit, windowMs });
  if (!rl.ok) return rateLimited("Too many messages. Try again in a minute.");

  const conversation = await prisma.conversation.findUnique({
    where: { visitorTokenHash: hashVisitorToken(visitorToken) },
    select: { id: true, status: true, expiresAt: true, vehicle: { select: { name: true, ownerId: true } } },
  });
  if (!conversation) return notFound();

  if (conversation.status !== "OPEN" || conversation.expiresAt < new Date()) {
    return apiError(400, "This conversation is closed", "CONVERSATION_CLOSED");
  }

  // S-02: per-conversation cap a client can't spoof by rotating IPs.
  const perConversation = await rateLimit({ key: `public-reply-conv:${conversation.id}`, ...conversationReplyLimit() });
  if (!perConversation.ok) return rateLimited("Too many messages. Try again in a few minutes.");

  const input = await parseJson(request, replyMessageSchema);
  if ("response" in input) return input.response;

  // B-06: the message and the inbox-ordering bump commit together.
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      updatedAt: new Date(),
      messages: { create: { senderType: "VISITOR", body: input.data.body } },
    },
  });

  // PF-04: notify after responding; notifyOwner never throws.
  after(() =>
    notifyOwner({
      userId: conversation.vehicle.ownerId,
      title: `New reply about ${conversation.vehicle.name}`,
      body: input.data.body,
      pushBody: "The visitor replied. Tap to open the conversation.",
      conversationId: conversation.id,
      url: `${appBaseUrl()}/dashboard/messages/${conversation.id}`,
    })
  );

  return NextResponse.json({ ok: true }, { status: 201 });
}
