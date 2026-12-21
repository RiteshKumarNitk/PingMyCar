import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseJson, requireOwner } from "@/lib/api/http";
import { createVehicleSchema } from "@/lib/validation/vehicle";
import { generateUniquePublicToken } from "@/lib/vehicles/publicToken";

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const vehicles = await prisma.vehicle.findMany({
    where: { ownerId: auth.session.user.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ vehicles });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const input = await parseJson(request, createVehicleSchema);
  if ("response" in input) return input.response;
  // B-01: color was validated but never saved.
  const { name, type, registrationNumber, color } = input.data;

  const vehicle = await prisma.vehicle.create({
    data: {
      ownerId: auth.session.user.id,
      name,
      type,
      registrationNumber,
      color,
      publicToken: await generateUniquePublicToken(),
      profile: { create: {} },
    },
  });

  return NextResponse.json({ vehicle }, { status: 201 });
}
