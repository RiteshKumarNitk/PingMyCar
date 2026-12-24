import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { rateLimited, requireOwner } from "@/lib/api/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { appBaseUrl } from "@/lib/security/tokens";
import { sendPushToUser } from "@/lib/notifications/push";
import { sendFcmToUser } from "@/lib/notifications/fcm";

/**
 * POST /api/devices/test
 *
 * Sends a test notification to every browser and phone the signed-in owner
 * has turned notifications on for, so they can check that alerts really
 * arrive (battery savers on many Android phones silently block them). Same
 * channels and Android notification category as a real message alert, and no
 * conversation data.
 *
 * Response 200:
 *   { web: Delivery, mobile: Delivery }
 *   Delivery = { configured: boolean, devices: number, delivered: number, error?: string }
 *   configured: the server can send on that channel at all
 *   devices:    registered devices of this owner on that channel
 *   delivered:  devices the push service accepted the message for
 *   error:      why not, when known (see DeliveryResult in push.ts)
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;
  const userId = auth.session.user.id;

  const rl = await rateLimit({ key: `push-test:${userId}`, limit: 5, windowMs: 10 * 60 * 1000 });
  if (!rl.ok) return rateLimited("Too many test notifications. Try again in a few minutes.");

  const byPlatform = await prisma.device.groupBy({ by: ["platform"], where: { userId }, _count: { _all: true } });
  const webDevices = byPlatform.find((row) => row.platform === "WEB")?._count._all ?? 0;
  const mobileDevices = byPlatform
    .filter((row) => row.platform !== "WEB")
    .reduce((sum, row) => sum + row._count._all, 0);

  const title = "Test notification";
  const body = "Notifications work. This is how OwnerPing alerts you when someone messages you about your vehicle.";
  const url = `${appBaseUrl()}/dashboard/profile`;
  const [web, mobile] = await Promise.all([
    sendPushToUser(userId, { title, body, url, type: "test" }),
    sendFcmToUser(userId, { title, body, pushBody: body, url, type: "test" }),
  ]);

  return NextResponse.json(
    {
      web: { configured: web.configured, devices: webDevices, delivered: web.delivered, ...(web.error ? { error: web.error } : {}) },
      mobile: {
        configured: mobile.configured,
        devices: mobileDevices,
        delivered: mobile.delivered,
        ...(mobile.error ? { error: mobile.error } : {}),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
