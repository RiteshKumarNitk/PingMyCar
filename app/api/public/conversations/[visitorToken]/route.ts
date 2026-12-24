import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { hashVisitorToken, appBaseUrl } from "@/lib/security/tokens";
import { hashedIp } from "@/lib/security/ip";
import { conversationReplyLimit, rateLimit, visitorMessageLimit } from "@/lib/security/rate-limit";
import { replyMessageSchema } from "@/lib/validation/publicMessage";
import { notifyOwner } from "@/lib/notifications";
import { claimReminder, ownerWasReminded, reminderDue, reminderMayApply } from "@/lib/notifications/reminder";
import { apiError, notFound, parseJson, rateLimited } from "@/lib/api/http";
import { addReplyFromTemplate, listCategories, resolveTemplate } from "@/lib/templates/store";
import { duplicateSend, templateUnavailable } from "@/lib/templates/responses";

type RouteContext = { params: Promise<{ visitorToken: string }> };

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { visitorToken } = await params;
  const conversation = await prisma.conversation.findUnique({
    where: { visitorTokenHash: hashVisitorToken(visitorToken) },
    include: {
      vehicle: { select: { name: true, ownerId: true, profile: { select: { showVehicleName: true } } } },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!conversation) return notFound();

  const now = new Date();
  const expired = conversation.expiresAt < now;

  // The visitor loading their thread marks the owner's replies as seen, so the
  // owner gets "Seen" the same way the visitor does. Only written when there
  // is something unseen, so polling doesn't write on every request.
  if (conversation.messages.some((m) => m.senderType === "OWNER" && m.readAt === null)) {
    await prisma.message.updateMany({
      where: { conversationId: conversation.id, senderType: "OWNER", readAt: null },
      data: { readAt: new Date() },
    });
  }

  // A visitor still waiting a few minutes after writing (no reply, message
  // not even opened) triggers one reminder to the owner; the page then says
  // so. Queries only run once the thread is old enough and still unanswered.
  let ownerReminded = false;
  if (reminderMayApply(conversation.messages, now)) {
    const ownerId = conversation.vehicle.ownerId;
    ownerReminded = await ownerWasReminded(ownerId, conversation.id);
    if (!ownerReminded && !expired && conversation.status === "OPEN" && reminderDue(conversation.messages, now)) {
      const vehicleName = conversation.vehicle.name;
      const url = `${appBaseUrl()}/dashboard/messages/${conversation.id}`;
      const title = `Still waiting: someone messaged you about ${vehicleName}`;
      const body = `A visitor contacted you about ${vehicleName} and is still waiting for your reply.`;
      // Either this request claimed the reminder or a parallel poll just did:
      // both mean one went out, but only the claimant sends it.
      const claimed = await claimReminder({ ownerId, conversationId: conversation.id, title, body, url });
      ownerReminded = true;
      if (claimed) {
        // PF-04: after the response; notifyOwner never throws. Like every
        // alert, the lock-screen text carries none of the visitor's words.
        after(() =>
          notifyOwner({
            userId: ownerId,
            title,
            body,
            pushBody: "Someone is still waiting for your reply. Tap to open the conversation.",
            conversationId: conversation.id,
            url,
          })
        );
      }
    }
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
      // Additive: true once the owner was sent a reminder and still hasn't
      // replied, so the waiting visitor knows a second alert went out.
      ownerReminded,
      // Additive: the follow-ups the visitor can send (admin-managed). Free
      // text isn't accepted, so a closed thread gets an empty list.
      replyOptions: !expired && conversation.status === "OPEN" ? await listCategories("VISITOR_REPLY") : [],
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
    select: { id: true, status: true, expiresAt: true, vehicleId: true, vehicle: { select: { name: true, ownerId: true } } },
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

  // Only an active visitor follow-up; its text comes from the database.
  const template = await resolveTemplate({ use: "VISITOR_REPLY", messageId: input.data.messageId });
  if (!template) return templateUnavailable();

  const sent = await addReplyFromTemplate({
    conversationId: conversation.id,
    vehicleId: conversation.vehicleId,
    senderType: "VISITOR",
    template,
  });
  if (!sent.ok) return duplicateSend(sent.retryAt, "owner");

  // PF-04: notify after responding; notifyOwner never throws.
  after(() =>
    notifyOwner({
      userId: conversation.vehicle.ownerId,
      title: `New reply about ${conversation.vehicle.name}`,
      body: template.text,
      pushBody: "The visitor replied. Tap to open the conversation.",
      conversationId: conversation.id,
      url: `${appBaseUrl()}/dashboard/messages/${conversation.id}`,
    })
  );

  return NextResponse.json({ ok: true }, { status: 201 });
}
