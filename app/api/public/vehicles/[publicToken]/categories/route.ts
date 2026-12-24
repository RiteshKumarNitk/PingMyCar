import { NextRequest, NextResponse } from "next/server";
import { notFound } from "@/lib/api/http";
import { contactCategoriesFor } from "@/lib/templates/publicVehicle";

type RouteContext = { params: Promise<{ publicToken: string }> };

/**
 * GET /api/public/vehicles/:publicToken/categories — what a visitor can send
 * to this vehicle: active categories with their active messages, filtered by
 * the owner's contact switches. 404 for an unknown or inactive QR.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { publicToken } = await params;
  const categories = await contactCategoriesFor(publicToken);
  if (!categories) return notFound();
  return NextResponse.json({ categories }, { headers: { "Cache-Control": "no-store" } });
}
