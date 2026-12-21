import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { generateVisitorToken, hashVisitorToken, appBaseUrl } from "@/lib/security/tokens";
import { hashedIp } from "@/lib/security/ip";
import { rateLimit, vehicleConversationLimit, visitorMessageLimit } from "@/lib/security/rate-limit";
import { startConversationSchema } from "@/lib/validation/publicMessage";
import { visibleReasons, reasonLabel, type ContactReasonId } from "@/types";
import { notifyOwner } from "@/lib/notifications";
import { apiError, notFound, parseJson, rateLimited } from "@/lib/api/http";

const CONVERSATION_TTL_DAYS = 30;

export async function POST(request: NextRequest) {
  const { limit, windowMs } = visitorMessageLimit();
  const rl = await rateLimit({ key: `public-messages:${hashedIp(request)}`, limit, windowMs });
  if (!rl.ok) return rateLimited("Too many messages. Try again in a minute.");

  const input = await parseJson(request, startConversationSchema);
  if ("response" in input) return input.response;
  const { publicToken, reason, body: messageBody } = input.data;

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

  const allowedReasonIds = new Set(visibleReasons(vehicle.profile).map((r) => r.id));
  if (!allowedReasonIds.has(reason as ContactReasonId)) {
    return apiError(400, "That reason isn't available for this vehicle", "VALIDATION");
  }

  // S-02: per-vehicle cap — independent of the (proxy-dependent) client IP.
  const perVehicle = await rateLimit({ key: `public-messages-vehicle:${vehicle.id}`, ...vehicleConversationLimit() });
  if (!perVehicle.ok) {
    return rateLimited("This vehicle has received a lot of messages recently. Please try again later.");
  }

  const visitorToken = generateVisitorToken();
  const expiresAt = new Date(Date.now() + CONVERSATION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const conversation = await prisma.conversation.create({
    data: {
      vehicleId: vehicle.id,
      visitorTokenHash: hashVisitorToken(visitorToken),
      reason: reason as ContactReasonId,
      expiresAt,
      messages: {
        create: { senderType: "VISITOR", reason: reason as ContactReasonId, body: messageBody },
      },
    },
    select: { id: true },
  });

  // PF-04: the message is saved; notifying runs after the response so the
  // visitor never waits on email / push providers. notifyOwner never throws.
  const label = reasonLabel(reason);
  after(() =>
    notifyOwner({
      // Owner comes from the database (QR token → vehicle → owner), never the visitor.
      userId: vehicle.ownerId,
      title: `New message about ${vehicle.name}`,
      body: `${label}: ${messageBody}`,
      pushBody: `${label} — someone contacted you about your vehicle.`,
      conversationId: conversation.id,
      url: `${appBaseUrl()}/dashboard/messages/${conversation.id}`,
    })
  );

  return NextResponse.json({ visitorToken }, { status: 201 });
}
