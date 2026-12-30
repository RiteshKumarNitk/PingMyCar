import { NextResponse } from "next/server";
import { z, type ZodError, type ZodType } from "@/lib/validation/zod";
import { getSession, type AuthSession } from "@/lib/auth/session";
import { suspendedOwnerGuard } from "@/lib/admin/guards";

/**
 * Shared building blocks for route handlers (A-01 / A-02 / S-12).
 *
 * Response contract (backward compatible): every error is
 * `{ error: string, code: ApiErrorCode, ...extra }`. `error` keeps the exact
 * human text clients already show; `code` is new and machine-readable.
 * Status codes are unchanged from the original handlers — the Flutter app
 * maps them (mobile/lib/core/api_error.dart).
 */

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "SUSPENDED"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "CONVERSATION_CLOSED"
  /** 400: the chosen predefined message is disabled, deleted or doesn't exist. */
  | "TEMPLATE_UNAVAILABLE"
  /** 409: the same predefined message was sent moments ago (cooldown). */
  | "DUPLICATE"
  /** 403: a designer sticker that is Coming Soon or locked. */
  | "DESIGN_LOCKED"
  | "RATE_LIMITED"
  | "CROSS_ORIGIN"
  | "UNAVAILABLE"
  | "INTERNAL";

export function apiError(
  status: number,
  error: string,
  code: ApiErrorCode,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json({ error, code, ...extra }, { status });
}

export const unauthorized = () => apiError(401, "Unauthorized", "UNAUTHORIZED");
export const notFound = () => apiError(404, "Not found", "NOT_FOUND");
export const rateLimited = (message = "Too many requests. Try again in a minute.") =>
  apiError(429, message, "RATE_LIMITED");

/** 400 with the first human-readable issue plus per-field messages. */
export function validationError(error: ZodError): NextResponse {
  const fieldErrors = z.flattenError(error).fieldErrors;
  return apiError(400, error.issues[0]?.message ?? "Invalid input", "VALIDATION", { fieldErrors });
}

/**
 * Reads and validates a JSON body. A missing/invalid body is treated as
 * `fallback` (null by default, `{}` for endpoints whose fields are optional).
 */
export async function parseJson<S extends ZodType>(
  request: Request,
  schema: S,
  fallback: unknown = null
): Promise<{ data: z.infer<S> } | { response: NextResponse }> {
  const body = await request.json().catch(() => fallback);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { response: validationError(parsed.error) };
  return { data: parsed.data };
}

/**
 * CSRF defence in depth for cookie-authenticated, state-changing requests.
 * Browsers send `Origin` on cross-site POST/PATCH/DELETE; a mismatch with the
 * request's host is refused. Bearer-token callers (the mobile app) carry no
 * ambient credentials, so they are not subject to CSRF and are skipped. The
 * session cookie's SameSite=Lax remains the primary control.
 */
export function crossOriginRejection(request: Request): NextResponse | null {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return null;
  if (request.headers.get("authorization")?.startsWith("Bearer ")) return null;
  const origin = request.headers.get("origin");
  if (!origin) return null;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    if (host && new URL(origin).host === host) return null;
  } catch {
    // malformed Origin → refuse below
  }
  return apiError(403, "Cross-origin request refused", "CROSS_ORIGIN");
}

/**
 * Owner guard for route handlers: CSRF check → session → optional
 * suspension check. Usage:
 *
 *   const auth = await requireOwner(request, { blockSuspended: true });
 *   if ("response" in auth) return auth.response;
 *   const { session } = auth;
 */
export async function requireOwner(
  request: Request,
  options: { blockSuspended?: boolean } = {}
): Promise<{ session: AuthSession } | { response: NextResponse }> {
  const rejected = crossOriginRejection(request);
  if (rejected) return { response: rejected };

  const session = await getSession();
  if (!session) return { response: unauthorized() };

  if (options.blockSuspended) {
    const suspended = await suspendedOwnerGuard(session.user.id);
    if (suspended) {
      return { response: apiError(403, "Account suspended. Contact support.", "SUSPENDED") };
    }
  }
  return { session };
}
