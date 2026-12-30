import { prisma } from "@/lib/db";
import { notFound } from "@/lib/api/http";
import { requirePermissionApi } from "@/lib/admin/auth";

type RouteContext = { params: Promise<{ id: string }> };

/** Uploaded artwork, for the live preview in the admin's design form. */
export async function GET(_request: Request, { params }: RouteContext) {
  const access = await requirePermissionApi("STICKER_MANAGE");
  if (access instanceof Response) return access;
  const { id } = await params;
  const file = await prisma.stickerArtwork.findUnique({ where: { id } });
  if (!file) return notFound();
  return new Response(new Uint8Array(file.bytes), {
    headers: { "Content-Type": file.contentType, "Cache-Control": "private, max-age=3600" },
  });
}
