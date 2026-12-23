import type { MetadataRoute } from "next";
import { business } from "@/lib/business";

const base = (process.env.NEXT_PUBLIC_APP_URL || business.websiteUrl).replace(/\/+$/, "");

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
