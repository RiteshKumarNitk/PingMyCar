import { NextRequest, NextResponse } from "next/server";
import { z } from "@/lib/validation/zod";
import { rateLimited, requireOwner } from "@/lib/api/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { isStorageConfigured, presignUpload, privateObjectKey } from "@/lib/storage/s3";

const presignSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
});

/**
 * Mints a short-lived pre-signed PUT URL for the caller's own private
 * namespace. The browser uploads directly to object storage and never
 * receives (or needs) any credentials.
 */
export async function POST(request: NextRequest) {
  // BR-06: suspended owners can't upload, and each owner gets a bounded number
  // of upload URLs (a pre-signed PUT can't cap the file size by itself).
  const auth = await requireOwner(request, { blockSuspended: true });
  if ("response" in auth) return auth.response;
  const { session } = auth;
  const rl = await rateLimit({ key: `storage-presign:${session.user.id}`, limit: 30, windowMs: 60 * 60 * 1000 });
  if (!rl.ok) return rateLimited("Too many uploads. Try again later.");

  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: "Object storage is not configured on this deployment." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = presignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  }

  const { filename, contentType } = parsed.data;
  const key = privateObjectKey(session.user.id, `${Date.now()}-${filename}`);
  const uploadUrl = await presignUpload(key, contentType);
  if (!uploadUrl) {
    return NextResponse.json({ error: "Couldn't create the upload URL." }, { status: 500 });
  }

  return NextResponse.json({ uploadUrl, key, expiresIn: 300 }, { status: 201 });
}
