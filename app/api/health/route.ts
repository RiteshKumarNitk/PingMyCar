import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/health          → liveness: the process is serving requests.
 * GET /api/health?deep=1   → readiness: also checks the database (B-11).
 *
 * The shallow response is unchanged for existing callers. Deep failures
 * return 503 without any error detail (no connection strings or driver
 * messages leak to an unauthenticated endpoint).
 */
export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("deep") !== "1") {
    return NextResponse.json({ ok: true, service: "pingmycar" });
  }

  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2000)),
    ]);
    return NextResponse.json({ ok: true, service: "pingmycar", database: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[health] database check failed:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { ok: false, service: "pingmycar", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
