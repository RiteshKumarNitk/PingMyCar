import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3100";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // U-10: private and utility routes are never useful in search results.
        disallow: [
          "/dashboard",
          "/admin",
          "/api",
          "/v/",
          "/c/",
          "/vehicle/",
          "/print",
          "/onboarding",
          "/post-login",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
