import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, requireOwner } from "@/lib/api/http";
import { registerDeviceSchema, serializeWebPushSubscription } from "@/lib/validation/device";

/** A PushSubscription is well under 1 KB; anything far larger is abuse. */
const MAX_BODY_BYTES = 4096;

/**
 * POST /api/devices — register this browser's web-push subscription.
 *
 * S-04: only known browser push services are accepted (the server later
 * POSTs to the endpoint), and the request body is size-capped.
 * D-05: the stored value is the canonical {endpoint, expirationTime, keys}
 * JSON, and any older row for the same endpoint is replaced, so one browser
 * never holds duplicate rows.
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;
  const userId = auth.session.user.id;

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) {
    return apiError(413, "Subscription too large", "VALIDATION");
  }

  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) {
    return apiError(413, "Subscription too large", "VALIDATION");
  }
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  const parsed = registerDeviceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid subscription", "VALIDATION");
  }

  const fcmToken = serializeWebPushSubscription(parsed.data);
  const endpointFragment = `"endpoint":${JSON.stringify(parsed.data.endpoint)}`;

  await prisma.$transaction([
    // Rows stored before canonicalisation (or under another account) for the
    // same endpoint — an endpoint belongs to exactly one browser profile.
    prisma.device.deleteMany({
      where: { platform: "WEB", fcmToken: { contains: endpointFragment, not: fcmToken } },
    }),
    prisma.device.upsert({
      where: { fcmToken },
      update: { userId, platform: "WEB" },
      create: { userId, fcmToken, platform: "WEB" },
    }),
  ]);

  return NextResponse.json({ ok: true }, { status: 201 });
}
