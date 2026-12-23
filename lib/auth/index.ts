import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { bearer } from "better-auth/plugins/bearer";
import { prisma } from "../db";
import { isTempEmail } from "./tempEmail";
import { sendEmail } from "@/lib/notifications/email";
import { APIError } from "better-auth/api";
import { isHttpsUrl } from "@/lib/validation/vehicle";

const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

/**
 * Owner authentication is Google-only. There is no phone/OTP login, no
 * email OTP or magic link, and no public email/password sign-up (see
 * emailAndPassword below). Guests are unauthenticated visitors using the
 * public QR/visitor-token flow and never get an account.
 */

/**
 * Auth base URL. S-07: no hard-coded production domain — it comes from env
 * (BETTER_AUTH_URL, then the Vercel production/preview URL, then
 * NEXT_PUBLIC_APP_URL). If none is set in production, Better Auth infers the
 * origin from each request.
 */
const appUrl =
  process.env.BETTER_AUTH_URL ||
  (isProd && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined) ||
  (isProd && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ||
  (process.env.NEXT_PUBLIC_APP_URL && (!isProd || !process.env.NEXT_PUBLIC_APP_URL.includes("localhost"))
    ? process.env.NEXT_PUBLIC_APP_URL
    : undefined) ||
  (isProd ? undefined : "http://localhost:3100");

if (isProd && !appUrl) {
  console.warn("[auth] No BETTER_AUTH_URL / NEXT_PUBLIC_APP_URL set — the auth base URL will be inferred per request.");
}

if (isProd && (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)) {
  console.warn("[auth] Google OAuth is not fully configured for production. Social sign-in will fail until GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.");
}

/**
 * S-07: only origins this deployment is configured for. Extra domains (e.g.
 * a custom domain alias) go in AUTH_TRUSTED_ORIGINS, comma-separated.
 * Localhost origins are trusted only outside production.
 */
const extraOrigins = (process.env.AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const trustedOrigins = [
  ...(isProd
    ? []
    : [
        "http://localhost:3100",
        "http://127.0.0.1:3100",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        // The Android emulator reaches the host's dev server at 10.0.2.2; the
        // app sends it as Origin on Better Auth writes (name/photo, sign-out).
        "http://10.0.2.2:3100",
      ]),
  ...extraOrigins,
  ...(process.env.NEXT_PUBLIC_APP_URL ? [process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")] : []),
  ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL.replace(/\/+$/, "")] : []),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : []),
];

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET,
  baseURL: appUrl,
  trustedOrigins: Array.from(new Set(trustedOrigins.filter(Boolean))),
  // OAuth failures land on /login (which explains ?error=…) instead of
  // Better Auth's bare /api/auth/error page.
  onAPIError: { errorURL: "/login" },
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  databaseHooks: {
    user: {
      update: {
        // S-05: the owner photo can be shown to visitors, so only https links
        // are accepted (no http:, data:, javascript: …). Google avatars are https.
        before: async (data) => {
          const image = (data as { image?: unknown }).image;
          if (typeof image === "string" && image !== "" && !isHttpsUrl(image)) {
            throw new APIError("BAD_REQUEST", { message: "Photo link must be a full https:// address." });
          }
          return { data };
        },
      },
    },
  },
  // Sign-in only, for pre-provisioned staff accounts on /login/staff. Public
  // sign-up is disabled: owners can only be created through Google.
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    // BR-07: no cookie cache. With it, a browser kept using a signed copy of
    // the session for up to 5 minutes after the session was deleted, so
    // "delete account" (and any revocation) didn't sign out other browsers
    // at once. Every check now reads the session row (one indexed query,
    // joined with the user). The app's bearer tokens never used the cache.
    cookieCache: {
      enabled: false,
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  // S-13: Better Auth's limiter is on in production; the staff password
  // sign-in gets a much tighter budget than the default. Storage stays the
  // default (per instance) — see docs/SECURITY_AUDIT.md S-13 for the shared
  // storage follow-up.
  rateLimit: {
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  // changeEmail's "no verification needed for an unverified current email"
  // fast path still requires this base capability to be configured, even
  // though we never trigger it automatically (sendOnSignUp/sendOnSignIn: false).
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      if (isTempEmail(user.email)) return;
      await sendEmail({
        to: user.email,
        subject: "Verify your OwnerPing email",
        text: `Confirm this email address: ${url}`,
      });
    },
    sendOnSignUp: false,
    sendOnSignIn: false,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    },
  },
  user: {
    additionalFields: {
      preferredName: {
        type: "string",
        required: false,
      },
      // Legacy data from the removed phone login. Read-only (input: false):
      // kept so older accounts' names/profiles still resolve; never settable.
      phoneNumber: {
        type: "string",
        required: false,
        input: false,
      },
    },
    changeEmail: {
      enabled: true,
      // Phone-signup accounts have a temp, never-verified email — apply the
      // change immediately instead of requiring a click-through on the new one.
      updateEmailWithoutVerification: true,
      // The temp placeholder email (phone-only signups) was never verified,
      // so there's nothing meaningful to notify — skip it silently.
      sendChangeEmailConfirmation: async ({ user, newEmail }) => {
        if (isTempEmail(user.email)) return;
        await sendEmail({
          to: user.email,
          subject: "Your OwnerPing email was changed",
          text: `Your account email was changed to ${newEmail}. If this wasn't you, contact support immediately.`,
        });
      },
    },
  },
  plugins: [
    // Lets the Flutter owner app authenticate with the SAME session system:
    // the mobile sign-in response carries the session token in a
    // `set-auth-token` response header, which the app echoes back as
    // `Authorization: Bearer <token>` on every API call. Same User/Session
    // tables, same 30-day expiry — no second auth mechanism.
    bearer(),
    // Must stay last: it forwards cookies set by earlier plugins' after-hooks
    // to Next's cookie store (Better Auth warns at startup otherwise).
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
