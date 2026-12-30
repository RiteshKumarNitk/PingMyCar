import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, crossOriginRejection } from "@/lib/api/http";
import { requirePermissionApi } from "@/lib/admin/auth";
import { auditContext, writeAudit } from "@/lib/admin/audit";
import { MAX_ARTWORK_BYTES, readImageInfo } from "@/lib/stickers/artwork";

/**
 * Stores artwork for a designer sticker. The body is the picture itself
 * (PNG or JPEG); type and size are read from its bytes, not from headers.
 */
export async function POST(request: Request) {
  const rejected = crossOriginRejection(request);
  if (rejected) return rejected;
  const access = await requirePermissionApi("STICKER_MANAGE");
  if (access instanceof Response) return access;

  if (Number(request.headers.get("content-length") ?? 0) > MAX_ARTWORK_BYTES) {
    return apiError(413, "The picture is too big. Use one under 3 MB.", "VALIDATION");
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_ARTWORK_BYTES) return apiError(413, "The picture is too big. Use one under 3 MB.", "VALIDATION");
  const info = readImageInfo(bytes);
  if (!info) return apiError(400, "Use a PNG or JPEG picture.", "VALIDATION");
  if (Math.min(info.width, info.height) < 300 || Math.max(info.width, info.height) > 5000) {
    return apiError(400, "The picture must be between 300 and 5000 pixels on each side.", "VALIDATION");
  }

  const saved = await prisma.stickerArtwork.create({ data: { ...info, bytes }, select: { id: true, width: true, height: true } });
  await writeAudit({
    action: "sticker.artwork.upload",
    category: "SYSTEM",
    actorType: "ADMIN",
    actorId: access.admin.user.id,
    resourceType: "StickerArtwork",
    resourceId: saved.id,
    metadata: { actorRole: access.admin.role },
    context: await auditContext(),
  });
  return NextResponse.json(saved, { status: 201 });
}
