import { z } from "@/lib/validation/zod";
import { DevicePlatform } from "@prisma/client";

/**
 * Browser push services a subscription endpoint may point at (S-04). The
 * server POSTs to this URL for every new message, so an arbitrary URL would
 * let any signed-in user make the server call internal hosts.
 */
const PUSH_SERVICE_HOSTS: RegExp[] = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Chromium), Opera, Brave, Samsung
  /^android\.googleapis\.com$/, // legacy GCM endpoints
  /(^|\.)push\.services\.mozilla\.com$/, // Firefox
  /\.notify\.windows\.com$/, // legacy Edge / Windows
  /(^|\.)push\.apple\.com$/, // Safari (web.push.apple.com)
];

export function isAllowedPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && PUSH_SERVICE_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

export const registerDeviceSchema = z.object({
  endpoint: z.string().max(2048).refine(isAllowedPushEndpoint, "Unsupported push service"),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
});

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;

/**
 * Canonical stored form of a web-push subscription (D-05): fixed key order
 * and only the fields web-push needs, so the same endpoint always produces
 * the same string.
 */
export function serializeWebPushSubscription(input: RegisterDeviceInput): string {
  return JSON.stringify({
    endpoint: input.endpoint,
    expirationTime: input.expirationTime ?? null,
    keys: { p256dh: input.keys.p256dh, auth: input.keys.auth },
  });
}

/**
 * Mobile (Flutter) FCM device registration. A device id lets the same
 * physical device replace its own token (FCM rotates tokens) without a
 * second row; other devices are never touched.
 */
export const registerFcmDeviceSchema = z.object({
  token: z.string().trim().min(32).max(4096),
  platform: z.enum([DevicePlatform.ANDROID, DevicePlatform.IOS]),
  deviceId: z.string().trim().min(8).max(255).optional(),
});

export type RegisterFcmDeviceInput = z.infer<typeof registerFcmDeviceSchema>;
