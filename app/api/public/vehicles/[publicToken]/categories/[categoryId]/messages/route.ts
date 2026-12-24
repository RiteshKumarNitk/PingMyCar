import { NextRequest, NextResponse } from "next/server";
import { notFound } from "@/lib/api/http";
import { contactCategoriesFor } from "@/lib/templates/publicVehicle";

type RouteContext = { params: Promise<{ publicToken: string; categoryId: string }> };

/**
 * GET /api/public/vehicles/:publicToken/categories/:categoryId/messages —
 * the active messages of one category, if this vehicle shows it. 404 when
 * the QR or the category isn't available.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { publicToken, categoryId } = await params;
  const categories = await contactCategoriesFor(publicToken);
  const category = categories?.find((c) => c.id === categoryId);
  if (!category) return notFound();
  return NextResponse.json(
    { category: { id: category.id, name: category.name, priority: category.priority }, messages: category.messages },
    { headers: { "Cache-Control": "no-store" } }
  );
}
