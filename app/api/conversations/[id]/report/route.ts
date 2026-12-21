import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notFound, parseJson, rateLimited, requireOwner } from "@/lib/api/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { reportConversationSchema } from "@/lib/validation/report";
import { fileReport } from "@/lib/reports";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/conversations/:id/report
 *
 * Owner reports a conversation (abusive visitor, wrong vehicle, spam).
 * Reuses the existing Report model — same records the admin side already
 * reads; no new reporting system. S-11: at most one open report per
 * conversation (a repeat returns success with `alreadyReported: true`), and
 * owners are rate limited.
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  const auth = await requireOwner(request);
  if ("response" in auth) return auth.response;

  const rl = await rateLimit({ key: `owner-report:${auth.session.user.id}`, limit: 10, windowMs: 60 * 60 * 1000 });
  if (!rl.ok) return rateLimited();

  const { id } = await params;
  const conversation = await prisma.conversation.findFirst({
    where: { id, vehicle: { ownerId: auth.session.user.id } },
    select: { id: true },
  });
  if (!conversation) return notFound();

  const input = await parseJson(request, reportConversationSchema, {});
  if ("response" in input) return input.response;

  const { created } = await fileReport(conversation.id, input.data.reason);
  return NextResponse.json({ ok: true, alreadyReported: !created }, { status: created ? 201 : 200 });
}
