import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { publicVehicleUrl } from "@/lib/qr";
import { apiError, notFound, requireOwner } from "@/lib/api/http";
import { designAccess } from "@/lib/stickers/rules";
import { designSvg, stickerSettings, svgResponse, visibleDesign } from "@/lib/stickers/store";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * `?design=<id>`: a designer sticker with this vehicle's own QR, for a vehicle
 * the caller owns. This is where Coming Soon and locked designs are refused;
 * the buttons in the gallery only reflect it.
 */
export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const [vehicle, design, settings] = await Promise.all([
    prisma.vehicle.findFirst({ where: { id, ownerId: auth.session.user.id }, select: { publicToken: true } }),
    visibleDesign(request.nextUrl.searchParams.get("design") ?? ""),
    stickerSettings(),
  ]);
  if (!vehicle || !design) return notFound();

  const access = designAccess(design, settings);
  if (access === "coming-soon") return apiError(403, "This sticker isn't available yet.", "DESIGN_LOCKED");
  if (access === "locked") return apiError(403, "This is a premium sticker. Buying it isn't possible yet.", "DESIGN_LOCKED");

  const svg = await designSvg(design, publicVehicleUrl(vehicle.publicToken));
  if (!svg) return notFound();
  return svgResponse(svg, "private, no-store");
}
