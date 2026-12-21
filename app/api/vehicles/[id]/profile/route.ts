import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notFound, parseJson, requireOwner } from "@/lib/api/http";
import { updateVehicleProfileSchema } from "@/lib/validation/vehicleProfile";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, ownerId: auth.session.user.id },
    include: { profile: true },
  });
  if (!vehicle?.profile) return notFound();

  return NextResponse.json({ profile: vehicle.profile });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, ownerId: auth.session.user.id },
    select: { id: true, profile: { select: { id: true } } },
  });
  if (!vehicle?.profile) return notFound();

  const input = await parseJson(request, updateVehicleProfileSchema);
  if ("response" in input) return input.response;

  const profile = await prisma.vehicleProfile.update({
    where: { vehicleId: id },
    data: input.data,
  });

  return NextResponse.json({ profile });
}
