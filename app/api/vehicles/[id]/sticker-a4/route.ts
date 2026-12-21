import { NextRequest, NextResponse } from "next/server";
import { notFound, requireOwner } from "@/lib/api/http";
import { prisma } from "@/lib/db";
import { publicVehicleUrl } from "@/lib/qr";
import { stickerPrintSheetPdf } from "@/lib/qr/print-sheet-pdf";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * GET /api/vehicles/:id/sticker-a4
 *
 * Print-ready A4 sheet (210×297 mm) for this vehicle's sticker:
 *  - real vehicle QR (same publicToken as every other surface)
 *  - crop marks, physical sticker size, "print at 100%" instruction,
 *    placement guide — per the sticker spec
 *
 * Returns a vector PDF: the QR is drawn as vector rectangles (no
 * rasterization), so it prints crisp at any DPI.
 */
export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;
  const { session } = auth;

  const { id } = await params;
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, ownerId: session.user.id },
    select: { publicToken: true, name: true },
  });
  if (!vehicle) return notFound();

  const pdfBytes = await stickerPrintSheetPdf(publicVehicleUrl(vehicle.publicToken), vehicle.name);

  return new NextResponse(new Uint8Array(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="ownerping-sticker-a4-${vehicle.publicToken}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
