import { NextRequest, NextResponse } from "next/server";
import { notFound, requireOwner } from "@/lib/api/http";
import { prisma } from "@/lib/db";
import { publicVehicleUrl } from "@/lib/qr";
import { qrPngBuffer } from "@/lib/qr/png";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * GET /api/vehicles/:id/qr.png
 *
 * The vehicle's QR as a PNG download. Same publicToken → same public URL →
 * same code the web dashboard renders; the mobile app never generates or
 * re-encodes QR data itself.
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

  const png = qrPngBuffer(publicVehicleUrl(vehicle.publicToken), 12);
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="ownerping-qr-${vehicle.publicToken}.png"`,
      "Cache-Control": "no-store",
    },
  });
}
