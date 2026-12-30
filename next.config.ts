import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/**
 * S-06: security headers at the application level, so they apply on every
 * deployment target (Vercel, the Docker image with or without nginx), not
 * only behind the bundled nginx config.
 *
 * The CSP is enforced (S-06). It shipped Report-Only first; every page the
 * web app serves was then checked for violations against a production build
 * (tests/e2e/csp.spec.ts). Set CSP_REPORT_ONLY=1 to fall back to report-only
 * without a code change if something external is ever blocked.
 */
const reportOnly = process.env.CSP_REPORT_ONLY === "1";
// Vercel's toolbar (preview deployments only) loads from vercel.live.
const vercelLive = process.env.VERCEL_ENV === "preview" ? " https://vercel.live" : "";
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js injects inline bootstrap scripts; dev mode also needs eval.
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}${vercelLive}`,
  "style-src 'self' 'unsafe-inline'",
  // Owner/vehicle photos are external https links (S-05); QR codes are data/SVG.
  "img-src 'self' https: data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${vercelLive}`,
  `frame-src 'self'${vercelLive}`,
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "object-src 'none'",
].join("; ");

const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", value: contentSecurityPolicy },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

/** Sticker SVGs served by our own routes: pictures only, nothing may run or load. */
const svgHeaders = [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox" }];

const nextConfig: NextConfig = {
  // Standalone output is for the Docker image. Local Windows builds cannot
  // always create the required symlinks.
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,

  // The app never uses next/image; disabling the optimizer removes the
  // /_next/image endpoint and its attack surface (S-01).
  images: { unoptimized: true },

  // A-07: ESLint runs as its own CI step (`pnpm lint`), so a lint finding is
  // reported there instead of blocking an urgent production deploy.
  eslint: { ignoreDuringBuilds: true },

  async headers() {
    return [
      { source: "/:path*", headers: baseHeaders },
      { source: "/api/stickers/designs/:id/preview", headers: svgHeaders },
      { source: "/api/vehicles/:id/designer-sticker", headers: svgHeaders },
      // Visitor URLs carry bearer tokens (/c/<visitorToken>) or identify a
      // vehicle (/v/<publicToken>): never send them as a Referer.
      { source: "/c/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/v/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/vehicle/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
