import { prisma } from "@/lib/db";
import { notFound } from "@/lib/api/http";
import { getAdminSession } from "@/lib/admin/auth";
import { roleHasPermission } from "@/lib/admin/permissions";
import { demoVehicleUrl } from "@/lib/security/tokens";
import { designSvg, svgResponse, visibleDesign } from "@/lib/stickers/store";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Preview picture of a designer sticker, with the demo QR (it belongs to no
 * vehicle), so a Coming Soon design can be shown without giving it away.
 * Hidden designs are drawn only for admins who manage stickers.
 */
export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  let design = await visibleDesign(id);
  const isPublic = design !== null;
  if (!design) {
    const admin = await getAdminSession();
    if (!admin || !roleHasPermission(admin.role, "STICKER_MANAGE")) return notFound();
    design = await prisma.stickerDesign.findFirst({ where: { id, deletedAt: null } });
  }
  const svg = design && (await designSvg(design, demoVehicleUrl()));
  if (!svg) return notFound();
  return svgResponse(svg, isPublic ? "public, max-age=300" : "private, no-store");
}
