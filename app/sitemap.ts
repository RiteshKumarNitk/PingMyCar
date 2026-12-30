import type { MetadataRoute } from "next";
import { business } from "@/lib/business";

// The live site when NEXT_PUBLIC_APP_URL is unset, never localhost in a public sitemap.
const base = (process.env.NEXT_PUBLIC_APP_URL || business.websiteUrl).replace(/\/+$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/how-it-works",
    "/for-owners",
    "/stickers",
    "/stickers/gallery",
    "/privacy",
    "/privacy-policy",
    "/delete-account",
    "/faq",
    "/about",
    "/contact",
    "/terms",
    "/refund-policy",
    "/shipping-policy",
    "/cookie-policy",
    "/login",
    "/signup",
  ];

  return routes.map((route) => ({
    url: `${base}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.7,
  }));
}
