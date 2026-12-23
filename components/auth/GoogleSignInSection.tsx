"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";

/**
 * Turns a Better Auth / fetch error into a message that says what actually
 * went wrong. The old version mapped "Invalid origin", rate limits and
 * non-JSON 5xx pages all to the same "Google sign-in failed", which made
 * real problems impossible to tell apart. Exported for tests.
 */
export function getGoogleAuthProblemMessage(error: unknown, origin?: string): string {
  const obj = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const message = typeof error === "string" ? error : typeof obj.message === "string" ? obj.message : "";
  const code = typeof obj.code === "string" ? obj.code : "";
  const status = typeof obj.status === "number" ? obj.status : null;
  const normalized = `${code} ${message}`.toLowerCase();

  if (code === "INVALID_ORIGIN" || normalized.includes("invalid origin")) {
    return `Sign-in isn't allowed from this address${origin ? ` (${origin})` : ""}. Open the main site and try again. If this address should work, add it to AUTH_TRUSTED_ORIGINS on the server.`;
  }
  if (status === 429 || normalized.includes("too many")) {
    return "Too many sign-in attempts. Wait a minute and try again.";
  }
  if (normalized.includes("cancel") || normalized.includes("closed")) {
    return "Google sign-in was cancelled.";
  }
  if (normalized.includes("failed to fetch") || normalized.includes("network")) {
    return "Network error while signing in. Check your connection and try again.";
  }
  if (normalized.includes("provider") || normalized.includes("configuration") || normalized.includes("oauth")) {
    return "Google sign-in isn’t configured correctly on this deployment.";
  }
  if (normalized.includes("unauthorized") || normalized.includes("denied")) {
    return "Your account isn’t authorized to use Google sign-in.";
  }
  if (status !== null && status >= 500) {
    return `The server had a problem (HTTP ${status}). Please try again in a moment.`;
  }
  const detail = [status, code].filter(Boolean).join(" ");
  return `Google sign-in failed${detail ? ` (${detail})` : ""}. Please try again.`;
}

/** Google's four-color "G", inline so no external image request is needed. */
function GoogleG() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.97 11.97 0 0 0 12 0 11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

/**
 * The primary auth action. Renders a configuration notice instead of a dead
 * button when Google OAuth env vars are absent on this deployment.
 */
export function GoogleSignInSection({ label = "Continue with Google" }: { label?: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

  if (!configured) {
    return (
      <div className="rounded-lg border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning">
        Google sign-in isn&apos;t configured on this deployment yet. Set{" "}
        <code className="break-all">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> and the server-side Google
        credentials to enable it.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full border-foreground/15 text-base"
        loading={loading}
        onClick={async () => {
          try {
            setError(null);
            setLoading(true);
            const res = await authClient.signIn.social({
              provider: "google",
              callbackURL: "/post-login",
              errorCallbackURL: "/login",
            });

            if (res?.error) {
              const errorPayload = {
                provider: "google",
                endpoint: "/api/auth/sign-in/social",
                errorCode: "code" in res.error && typeof res.error.code === "string" ? res.error.code : null,
                errorMessage: "message" in res.error && typeof res.error.message === "string" ? res.error.message : null,
                status: "status" in res.error && typeof res.error.status === "number" ? res.error.status : null,
              };

              console.error("[auth] Google sign-in failed", errorPayload);
              setError(getGoogleAuthProblemMessage(res.error, window.location.origin));
              setLoading(false);
            }
          } catch (err: unknown) {
            console.error("[auth] Google sign-in threw an unexpected error", {
              provider: "google",
              endpoint: "/api/auth/sign-in/social",
              name: err instanceof Error ? err.name : "UnknownError",
              message: err instanceof Error ? err.message : "Unknown error",
            });
            setError(getGoogleAuthProblemMessage(err, window.location.origin));
            setLoading(false);
          }
        }}
      >
        {!loading && <GoogleG />}
        {loading ? "Redirecting to Google…" : label}
      </Button>
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  );
}
