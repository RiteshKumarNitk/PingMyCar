import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/**
 * S-06: security headers at the application level, so they apply on every
 * deployment target (Vercel, the Docker image with or without nginx), not
 * only behind the bundled nginx config.
 *
 * The CSP ships as Report-Only first: violations are reported in the browser
 * console without blocking anything. Promote it to `Content-Security-Policy`
 * once a release shows no violations.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js injects inline bootstrap scripts; dev mode also needs eval.
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  // Owner/vehicle photos are external https links (S-05); QR codes are data/SVG.
  "img-src 'self' https: data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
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
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  // Standalone output is for the Docker image. Local Windows builds cannot
  // always create the required symlinks.
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,

  // The app never uses next/image; disabling the optimizer removes the
  // /_next/image endpoint and its attack surface (S-01).
  images: { unoptimized: true },

  async headers() {
    return [
      { source: "/:path*", headers: baseHeaders },
      // Visitor URLs carry bearer tokens (/c/<visitorToken>) or identify a
      // vehicle (/v/<publicToken>): never send them as a Referer.
      { source: "/c/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/v/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/vehicle/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
