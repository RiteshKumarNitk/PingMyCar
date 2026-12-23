import { createHash } from "node:crypto";

/**
 * Client IP for rate limiting and audit hashing.
 *
 * Never log or store the raw IP (per docs/ARCHITECTURE.md) — callers hash it.
 *
 * Header trust (S-02): the leftmost X-Forwarded-For entry is whatever the
 * client sent, so it is never used. Instead:
 *  - On Vercel, `x-vercel-forwarded-for` is set by the platform (a client
 *    can't forge it there; elsewhere it is ignored).
 *  - Behind your own proxies, each proxy appends the address it saw, so the
 *    real client is the entry TRUSTED_PROXY_HOPS positions from the right
 *    (default 1 = one proxy, e.g. the bundled nginx or a load balancer).
 *  - With no X-Forwarded-For, fall back to x-real-ip.
 *
 * Route handlers can't see the socket address, so a deployment that exposes
 * the app directly (no proxy) can't identify clients reliably — always run
 * behind a proxy in production. Per-vehicle / per-conversation limits back
 * this up with keys a client can't spoof.
 */
export function clientIp(headers: Headers): string | null {
  if (process.env.VERCEL) {
    const vercel = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercel) return vercel;
  }

  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      const trusted = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "1", 10);
      const n = Number.isFinite(trusted) && trusted > 0 ? trusted : 1;
      return hops[Math.max(0, hops.length - n)] ?? null;
    }
  }

  return headers.get("x-real-ip")?.trim() || null;
}

/** SHA-256 of the client IP — the only form used as a rate-limit key. */
export function hashedIp(request: { headers: Headers }): string {
  return createHash("sha256")
    .update(clientIp(request.headers) ?? "unknown")
    .digest("hex");
}
