import webpush from "web-push";
import { prisma } from "@/lib/db";

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;

// VAPID "subject" identifies the sender to push services (A-06): configurable
// instead of a hard-coded third-party address.
const vapidSubject = process.env.VAPID_SUBJECT || "mailto:support@ownerping.invalid";

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
}

function statusCodeOf(err: unknown): number | undefined {
  if (err && typeof err === "object" && "statusCode" in err) {
    return (err as { statusCode?: number }).statusCode;
  }
  return undefined;
}

/**
 * What one send did: whether the channel is set up, devices tried and devices
 * reached. Devices aren't looked up (0) when the channel isn't set up.
 * [error] names why nothing (or not everything) went out, when known:
 * "credentials" (the server's key can't be used), "sender-mismatch" (the key
 * belongs to another Firebase project than the app), "token-expired" (a
 * device's registration is gone) or "other". Codes only, never details.
 */
export type DeliveryResult = { configured: boolean; devices: number; delivered: number; error?: string };

/** Sends a web push notification to every browser the owner has enabled notifications on. */
export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; url?: string; type?: string }
): Promise<DeliveryResult> {
  if (!vapidPublicKey || !vapidPrivateKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[dev push] title="${payload.title}" (no VAPID keys configured, skipping)`);
    }
    return { configured: false, devices: 0, delivered: 0 };
  }

  const devices = await prisma.device.findMany({ where: { userId, platform: "WEB" } });
  let delivered = 0;

  await Promise.all(
    devices.map(async (device) => {
      try {
        const subscription = JSON.parse(device.fcmToken);
        await webpush.sendNotification(subscription, JSON.stringify(payload));
        delivered++;
      } catch (err) {
        const statusCode = statusCodeOf(err);
        if (statusCode === 404 || statusCode === 410) {
          // Subscription is gone (permission revoked, browser data cleared, etc).
          await prisma.device.delete({ where: { id: device.id } }).catch(() => {});
        } else {
          console.error("[push] send failed:", err instanceof Error ? err.message : err);
        }
      }
    })
  );
  return { configured: true, devices: devices.length, delivered };
}
