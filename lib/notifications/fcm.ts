import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getMessaging, type Messaging, type Message } from "firebase-admin/messaging";
import { prisma } from "@/lib/db";
import { appBaseUrl } from "@/lib/security/tokens";
import type { DeliveryResult } from "./push";

/**
 * FCM (HTTP v1 via firebase-admin) push for the Flutter owner app.
 *
 * Same Device table as web push — rows are separated by platform, so web
 * (WEB rows, web-push subscriptions) and mobile (ANDROID/IOS rows, raw FCM
 * tokens) never interfere. An owner may have several mobile devices; every
 * registered one is notified.
 *
 * Rule (ARCHITECTURE invariant #22): notification failure must NEVER break
 * the visitor message that triggered it. Every failure path is caught here;
 * callers use Promise.allSettled on top of that.
 *
 * Firebase credentials come from a single GOOGLE_APPLICATION_CREDENTIALS_JSON
 * env var (the full service-account JSON) — server-side only, never shipped
 * to the app. It must belong to the same Firebase project as the app's
 * google-services.json. Unset → mobile push is skipped (web push + email
 * still run).
 */

/**
 * Android channel the app creates at startup (FcmService). Must match the
 * app's channel id and its AndroidManifest default_notification_channel_id,
 * otherwise Android files the alert under a low-importance fallback channel.
 */
export const ANDROID_MESSAGE_CHANNEL_ID = "ownerping_messages";

/** The Firebase project the app's google-services.json belongs to. */
export const APP_FIREBASE_PROJECT_ID = "pingmycar-da11d";

let adminApp: App | null = null;
let messaging: Messaging | null = null;
let projectId: string | null = null;
let initError: string | null = null;

function fcmConfigured(): boolean {
  return Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON?.trim());
}

type ServiceAccount = { project_id?: string; client_email?: string; private_key?: string };

/**
 * Reads the service-account JSON from the env var, forgiving the two ways it
 * usually gets mangled when pasted into a hosting dashboard: real line breaks
 * inside the private key (invalid JSON), and a key whose line breaks are
 * still written as "\n" after parsing. Throws with a short reason (never the
 * key) when it can't be read. Pure, for unit tests.
 */
export function parseServiceAccount(raw: string): ServiceAccount {
  const text = raw.trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Everything from the key's BEGIN line up to the string's closing quote,
    // including the line break after END.
    const repaired = text.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[^"]*/g, (key) => key.replace(/\r?\n/g, "\\n"));
    try {
      parsed = JSON.parse(repaired);
    } catch {
      throw new Error("not valid JSON");
    }
  }
  if (!parsed || typeof parsed !== "object") throw new Error("not a JSON object");
  const account = parsed as ServiceAccount;
  if (!account.client_email || !account.private_key) throw new Error("client_email or private_key missing");
  if (account.private_key.includes("\\n")) account.private_key = account.private_key.replace(/\\n/g, "\n");
  return account;
}

function getMessagingClient(): Messaging | null {
  if (messaging) return messaging;
  if (!fcmConfigured()) return null;
  try {
    if (!adminApp) {
      const credentials = parseServiceAccount(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON!);
      projectId = credentials.project_id ?? null;
      adminApp =
        getApps().find((a) => a.name === "pingmycar-fcm") ??
        initializeApp({ credential: cert(credentials as Parameters<typeof cert>[0]) }, "pingmycar-fcm");
      // Project id only (never keys) — lets a deploy confirm it matches the app.
      console.log(`[FCM] Firebase Admin initialized for project ${projectId ?? "unknown"}`);
      if (projectId && projectId !== APP_FIREBASE_PROJECT_ID) {
        console.error(`[FCM] the server key is for project ${projectId}, but the app uses ${APP_FIREBASE_PROJECT_ID}: phones will not get alerts`);
      }
    }
    messaging = getMessaging(adminApp);
    initError = null;
    return messaging;
  } catch (err) {
    initError = err instanceof Error ? err.message : "unknown error";
    console.error("[FCM] init failed:", initError);
    return null;
  }
}

/**
 * Phone push status for the admin dashboard: whether the key is set, usable,
 * and for the same Firebase project as the app. No secrets.
 */
export function fcmStatus(): { configured: boolean; ready: boolean; projectId: string | null; problem: string | null } {
  if (!fcmConfigured()) {
    return { configured: false, ready: false, projectId: null, problem: "GOOGLE_APPLICATION_CREDENTIALS_JSON is not set" };
  }
  const client = getMessagingClient();
  if (!client) return { configured: true, ready: false, projectId: null, problem: `the key can't be read (${initError ?? "unknown error"})` };
  if (projectId && projectId !== APP_FIREBASE_PROJECT_ID) {
    return { configured: true, ready: false, projectId, problem: `the key is for ${projectId}; the app uses ${APP_FIREBASE_PROJECT_ID}` };
  }
  return { configured: true, ready: true, projectId, problem: null };
}

export type FcmPayload = {
  title: string;
  /** Web/email body. Mobile pushes use [pushBody] instead (see below). */
  body: string;
  url?: string;
  /** Privacy-safe lock-screen text (no visitor message content). */
  pushBody?: string;
  conversationId?: string;
  /** `data.type` for the app: "new_message" (default) or "test". */
  type?: "new_message" | "test";
};

/**
 * The exact FCM message for one device. Kept pure for unit tests.
 *
 * Lock-screen text never carries the visitor's words or any contact
 * details: title + a generic line; the full message is only readable in the
 * app after an authenticated fetch. The data payload holds just the type,
 * the conversation id and the app route — the app re-verifies ownership when
 * it opens the conversation.
 */
export function buildFcmMessage(token: string, payload: FcmPayload, appUrl: string): Message {
  const route = payload.url?.startsWith(appUrl) ? payload.url.slice(appUrl.length) : undefined; // /dashboard/messages/<id>
  const data: Record<string, string> = { type: payload.type ?? "new_message" };
  if (payload.conversationId) data.conversationId = payload.conversationId;
  if (route) data.route = route;

  return {
    token,
    notification: {
      title: payload.title,
      body: payload.pushBody ?? "Someone contacted you about your vehicle. Tap to open.",
    },
    data,
    android: {
      priority: "high",
      notification: {
        channelId: ANDROID_MESSAGE_CHANNEL_ID,
        sound: "default",
        defaultVibrateTimings: true,
        // Icon: the app manifest's default_notification_icon (monochrome).
      },
    },
    apns: { payload: { aps: { sound: "default" } } },
  };
}

/** The token itself is gone (app uninstalled or data cleared): drop the row. */
const DEAD_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/unregistered",
]);

/**
 * The server's key and the token belong to different Firebase projects. That
 * is a server setup problem, not a dead phone: the row is kept (deleting it
 * would wipe every owner's registration until their app re-registers).
 */
const SENDER_MISMATCH_CODES = new Set(["messaging/mismatched-credential", "messaging/sender-id-mismatch"]);

/** The server's key was refused by Google (revoked, deleted or wrong). */
const CREDENTIAL_CODES = new Set(["app/invalid-credential", "messaging/authentication-error", "messaging/third-party-auth-error"]);

/** Short reason code for a failed send (see DeliveryResult.error). */
export function fcmErrorKind(code: string | undefined): "token-expired" | "sender-mismatch" | "credentials" | "other" {
  if (code && DEAD_TOKEN_CODES.has(code)) return "token-expired";
  if (code && SENDER_MISMATCH_CODES.has(code)) return "sender-mismatch";
  if (code && CREDENTIAL_CODES.has(code)) return "credentials";
  return "other";
}

/** Sends a push notification to every Android/iOS device registered to the owner. */
export async function sendFcmToUser(userId: string, payload: FcmPayload): Promise<DeliveryResult> {
  if (!fcmConfigured()) return { configured: false, devices: 0, delivered: 0 };

  const devices = await prisma.device.findMany({
    where: { userId, platform: { in: ["ANDROID", "IOS"] as const } },
  });
  const client = getMessagingClient();
  if (!client) {
    // The key is set but unusable: say so instead of "not set up".
    if (devices.length > 0) console.error(`[FCM] ${devices.length} device(s) not notified: the server key can't be read`);
    return { configured: true, devices: devices.length, delivered: 0, error: "credentials" };
  }
  if (devices.length === 0) return { configured: true, devices: 0, delivered: 0 };

  const appUrl = appBaseUrl();
  let sent = 0;
  let error: string | undefined;
  await Promise.all(
    devices.map(async (device) => {
      try {
        await client.send(buildFcmMessage(device.fcmToken, payload, appUrl));
        sent++;
      } catch (err) {
        const code = (err as { code?: string }).code;
        const kind = fcmErrorKind(code);
        // The most telling reason wins: a server problem over a dead phone.
        if (kind !== "token-expired" || !error) error = kind;
        if (kind === "token-expired") {
          // The app re-registers its current token on its next start.
          console.warn(`[FCM] removing dead token (${code})`);
          await prisma.device.delete({ where: { id: device.id } }).catch(() => {});
        } else {
          console.error(`[FCM] send failed (${kind}):`, code ?? (err instanceof Error ? err.message : err));
        }
      }
    })
  );
  if (sent < devices.length) {
    console.warn(`[FCM] delivered to ${sent}/${devices.length} devices`);
  }
  return { configured: true, devices: devices.length, delivered: sent, ...(error ? { error } : {}) };
}
