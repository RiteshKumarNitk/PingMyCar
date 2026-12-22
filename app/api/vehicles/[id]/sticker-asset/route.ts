import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publicVehicleUrl } from "@/lib/qr";
import { stickerSvgMarkup } from "@/lib/qr/sticker";
import { parseStickerLang } from "@/lib/qr/sticker-copy";
import { isStorageConfigured, PRIVATE_BUCKET, privateObjectKey, s3Client, presignDownload } from "@/lib/storage/s3";
import { notFound, requireOwner } from "@/lib/api/http";
import { PutObjectCommand } from "@aws-sdk/client-s3";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Print-ready sticker asset for a vehicle the caller owns.
 *
 * With object storage configured, the SVG is pushed to the private bucket and
 * the response hands over a short-lived signed download URL (credentials stay
 * server-side). Without storage, the SVG streams directly — same UX, no
 * storage dependency.
 *
 * B-04: the object lives under the owner's own prefix
 * (`userprofile/<ownerId>/stickers/…`) so account deletion removes it, and
 * its key is derived from the token, so repeat downloads overwrite one
 * object instead of accumulating.
 *
 * `?lang=hi` gives the Hindi + English sticker (stored under its own key).
 */
export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, ownerId: auth.session.user.id },
  });
  if (!vehicle) return notFound();

  const lang = parseStickerLang(request.nextUrl.searchParams.get("lang"));
  const suffix = lang === "hi" ? "-hi" : "";
  const svg = stickerSvgMarkup(publicVehicleUrl(vehicle.publicToken), "square", vehicle.type, lang);

  if (isStorageConfigured()) {
    const key = privateObjectKey(auth.session.user.id, `sticker-${vehicle.id}-${vehicle.publicToken}${suffix}.svg`);
    await s3Client().send(
      new PutObjectCommand({
        Bucket: PRIVATE_BUCKET,
        Key: key,
        Body: svg,
        ContentType: "image/svg+xml",
      })
    );
    const url = await presignDownload(key, 300);
    if (url) {
      return NextResponse.json({ mode: "signed-url", url, expiresIn: 300 });
    }
  }

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Content-Disposition": `attachment; filename="ownerping-sticker-${vehicle.publicToken}${suffix}.svg"`,
      "Cache-Control": "no-store",
    },
  });
}
