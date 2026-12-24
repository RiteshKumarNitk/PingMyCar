import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { generateVisitorToken, hashVisitorToken, appBaseUrl } from "@/lib/security/tokens";
import { hashedIp } from "@/lib/security/ip";
import { rateLimit, vehicleConversationLimit, visitorMessageLimit } from "@/lib/security/rate-limit";
import { startConversationSchema } from "@/lib/validation/publicMessage";
import { resolveTemplate, startConversationFromTemplate } from "@/lib/templates/store";
import { alertBody, alertTitle, effectivePriority, lockScreenBody, switchAllows } from "@/lib/templates/rules";
import { duplicateSend, templateUnavailable } from "@/lib/templates/responses";
import { notifyOwner } from "@/lib/notifications";
import { apiError, notFound, parseJson, rateLimited } from "@/lib/api/http";

const CONVERSATION_TTL_DAYS = 30;

export async function POST(request: NextRequest) {
  const { limit, windowMs } = visitorMessageLimit();
  const rl = await rateLimit({ key: `public-messages:${hashedIp(request)}`, limit, windowMs });
  if (!rl.ok) return rateLimited("Too many messages. Try again in a minute.");

  const input = await parseJson(request, startConversationSchema);
  if ("response" in input) return input.response;
  const { publicToken, categoryId, messageId } = input.data;

  const vehicle = await prisma.vehicle.findUnique({
    where: { publicToken },
    include: { profile: true, owner: { select: { suspendedAt: true } } },
  });
  if (!vehicle?.qrActive || !vehicle.profile) return notFound();

  // A suspended owner's vehicle keeps its page but stops accepting new
  // messages — the owner can't reply while suspended.
  if (vehicle.owner.suspendedAt || !vehicle.profile.allowMessages) {
    return apiError(403, "This vehicle isn't accepting messages", "FORBIDDEN");
  }

  // The text comes from the database, never from the request: an unknown,
  // disabled or deleted message, or one from another category, is refused.
  const template = await resolveTemplate({ use: "CONTACT", categoryId, messageId });
  if (!template) return templateUnavailable();
  // The owner's per-vehicle switches hide categories; a hidden one can't be sent.
  if (!switchAllows(template.category.ownerSwitch, vehicle.profile)) {
    return apiError(400, "The owner doesn't accept this kind of message", "VALIDATION");
  }

  // S-02: per-vehicle cap — independent of the (proxy-dependent) client IP.
  const perVehicle = await rateLimit({ key: `public-messages-vehicle:${vehicle.id}`, ...vehicleConversationLimit() });
  if (!perVehicle.ok) {
    return rateLimited("This vehicle has received a lot of messages recently. Please try again later.");
  }

  const visitorToken = generateVisitorToken();
  const expiresAt = new Date(Date.now() + CONVERSATION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const sent = await startConversationFromTemplate({
    vehicleId: vehicle.id,
    visitorTokenHash: hashVisitorToken(visitorToken),
    expiresAt,
    template,
  });
  if (!sent.ok) return duplicateSend(sent.retryAt, "owner");

  // PF-04: the message is saved; notifying runs after the response so the
  // visitor never waits on email / push providers. notifyOwner never throws.
  const priority = effectivePriority(template, template.category);
  const body = alertBody(template.category.name, template.text);
  after(() =>
    notifyOwner({
      // Owner comes from the database (QR token → vehicle → owner), never the visitor.
      userId: vehicle.ownerId,
      title: alertTitle(priority, vehicle.name),
      body,
      // S-08: the lock screen names the category, never the message.
      pushBody: lockScreenBody(template.category.name),
      conversationId: sent.conversationId,
      url: `${appBaseUrl()}/dashboard/messages/${sent.conversationId}`,
    })
  );

  return NextResponse.json({ visitorToken }, { status: 201 });
}
