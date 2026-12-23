import { NextRequest, NextResponse } from "next/server";
import { isRecordNotFound, prisma } from "@/lib/db";
import { apiError, notFound, parseJson, requireOwner } from "@/lib/api/http";
import { updateVehicleSchema } from "@/lib/validation/vehicle";
import { generateUniquePublicToken } from "@/lib/vehicles/publicToken";
import { auditContext, writeAudit } from "@/lib/admin/audit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const vehicle = await prisma.vehicle.findFirst({ where: { id, ownerId: auth.session.user.id } });
  if (!vehicle) return notFound();

  return NextResponse.json({ vehicle });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const existing = await prisma.vehicle.findFirst({ where: { id, ownerId: auth.session.user.id } });
  if (!existing) return notFound();

  const input = await parseJson(request, updateVehicleSchema);
  if ("response" in input) return input.response;

  const { regenerateToken, ...data } = input.data;

  // S-03: an admin moderation hold can only be lifted by an admin.
  if (data.qrActive === true && existing.qrDisabledByAdminAt) {
    return apiError(
      403,
      "This QR code was turned off by OwnerPing support and can't be re-activated here. Contact support.",
      "FORBIDDEN"
    );
  }

  const publicToken = regenerateToken ? await generateUniquePublicToken() : undefined;

  try {
    const vehicle = await prisma.vehicle.update({
      // BR-05: the hold check is part of the write, so a hold an admin sets
      // after the read above still wins. Ownership is re-checked the same way.
      where: { id, ownerId: auth.session.user.id, ...(data.qrActive === true ? { qrDisabledByAdminAt: null } : {}) },
      data: { ...data, ...(publicToken ? { publicToken } : {}) },
    });
    return NextResponse.json({ vehicle });
  } catch (err) {
    if (!isRecordNotFound(err)) throw err;
    const current = await prisma.vehicle.findFirst({
      where: { id, ownerId: auth.session.user.id },
      select: { id: true },
    });
    if (!current) return notFound();
    return apiError(
      403,
      "This QR code was turned off by OwnerPing support and can't be re-activated here. Contact support.",
      "FORBIDDEN"
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const existing = await prisma.vehicle.findFirst({
    where: { id, ownerId: auth.session.user.id },
    select: { id: true, _count: { select: { conversations: true } } },
  });
  if (!existing) return notFound();

  try {
    await prisma.vehicle.delete({ where: { id, ownerId: auth.session.user.id } });
  } catch (err) {
    // BR-03: a double tap sends two deletes; the second finds nothing and
    // gets the same 404 as any unknown id (it used to be a 500).
    if (isRecordNotFound(err)) return notFound();
    throw err;
  }

  // D-09: vehicle deletion was the only owner hard-delete without an audit row.
  await writeAudit({
    action: "VEHICLE_DELETED_BY_OWNER",
    category: "VEHICLE",
    actorType: "USER",
    actorId: auth.session.user.id,
    resourceType: "VEHICLE",
    resourceId: id,
    metadata: { count: existing._count.conversations },
    context: await auditContext(),
  });

  return NextResponse.json({ ok: true });
}
