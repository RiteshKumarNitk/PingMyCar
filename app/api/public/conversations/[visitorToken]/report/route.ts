import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashVisitorToken } from "@/lib/security/tokens";
import { hashedIp } from "@/lib/security/ip";
import { rateLimit, visitorMessageLimit } from "@/lib/security/rate-limit";
import { reportConversationSchema } from "@/lib/validation/report";
import { notFound, parseJson, rateLimited } from "@/lib/api/http";
import { fileReport } from "@/lib/reports";

type RouteContext = { params: Promise<{ visitorToken: string }> };

/** Visitor reports a conversation. S-11: one open report per conversation. */
export async function POST(request: NextRequest, { params }: RouteContext) {
  const { visitorToken } = await params;

  const { limit, windowMs } = visitorMessageLimit();
  const rl = await rateLimit({ key: `public-report:${hashedIp(request)}`, limit, windowMs });
  if (!rl.ok) return rateLimited();

  const conversation = await prisma.conversation.findUnique({
    where: { visitorTokenHash: hashVisitorToken(visitorToken) },
    select: { id: true },
  });
  if (!conversation) return notFound();

  const input = await parseJson(request, reportConversationSchema, {});
  if ("response" in input) return input.response;

  const { created } = await fileReport(conversation.id, input.data.reason);
  return NextResponse.json({ ok: true, alreadyReported: !created }, { status: created ? 201 : 200 });
}
