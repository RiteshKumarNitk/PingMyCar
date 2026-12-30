import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { stickerLayout, type StickerLayout } from "@/lib/stickers/layout";
import { renderSticker } from "@/lib/stickers/render";
import { FALLBACK_SETTINGS, type StickerSettingsValues } from "@/lib/stickers/rules";

/** Database side of designer stickers. */

/** What visitors and owners may see: not hidden, not deleted, category on. */
const VISIBLE = {
  deletedAt: null,
  status: { in: ["COMING_SOON", "ACTIVE"] },
  category: { enabled: true },
} satisfies Prisma.StickerDesignWhereInput;

export async function stickerSettings(): Promise<StickerSettingsValues> {
  return (await prisma.stickerSettings.findUnique({ where: { id: "default" } })) ?? FALLBACK_SETTINGS;
}

const CARD = {
  id: true,
  name: true,
  description: true,
  status: true,
  pricing: true,
  pricePaise: true,
  updatedAt: true,
  category: { select: { id: true, name: true } },
} satisfies Prisma.StickerDesignSelect;

export type StickerCard = Prisma.StickerDesignGetPayload<{ select: typeof CARD }>;

/** The gallery in admin order, and the categories that have something in it. */
export async function stickerGallery() {
  const [settings, designs] = await Promise.all([
    stickerSettings(),
    prisma.stickerDesign.findMany({
      where: VISIBLE,
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
      select: CARD,
    }),
  ]);
  const categories = [...new Map(designs.map((d) => [d.category.id, d.category])).values()];
  return { settings, designs, categories };
}

export function visibleDesign(id: string) {
  return prisma.stickerDesign.findFirst({ where: { id, ...VISIBLE } });
}

/** Stored layouts are checked again when read: a bad row can't break a page. */
export function parseLayout(value: Prisma.JsonValue): StickerLayout | null {
  const parsed = stickerLayout.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The design as SVG with [qrUrl] in it; uploaded artwork is embedded. Null if the stored layout is broken. */
export async function designSvg(design: { layout: Prisma.JsonValue; artworkId: string | null }, qrUrl: string): Promise<string | null> {
  const layout = parseLayout(design.layout);
  if (!layout) return null;
  let artwork: string | null = null;
  if (design.artworkId) {
    const file = await prisma.stickerArtwork.findUnique({ where: { id: design.artworkId }, select: { contentType: true, bytes: true } });
    if (file) artwork = `data:${file.contentType};base64,${Buffer.from(file.bytes).toString("base64")}`;
  }
  return renderSticker(layout, qrUrl, { artwork });
}

/** Where a design's preview picture is; changes whenever the design does. */
export function previewUrl(design: { id: string; updatedAt: Date }): string {
  return `/api/stickers/designs/${design.id}/preview?v=${design.updatedAt.getTime()}`;
}

/** An SVG response. next.config.ts gives these routes a policy that lets nothing run or load. */
export function svgResponse(svg: string, cacheControl: string): Response {
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": cacheControl,
    },
  });
}
