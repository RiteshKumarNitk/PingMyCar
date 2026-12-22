import { notFound } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { a4StickerSheetSvg, singleStickerSheetSvg } from "@/lib/qr/a4Sheet";
import {
  stickerSvgMarkup,
  STICKER_PRINT_MM,
  STICKER_VARIANTS,
  type StickerVariant,
} from "@/lib/qr/sticker";
import { publicVehicleUrl } from "@/lib/qr";
import { PrintPackActions } from "@/components/qr/PrintPackActions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const metadata = { title: "Print stickers" };

/** `?design=<variant>` prints one sticker; anything else is the full pack. */
function parseDesign(value: string | undefined): StickerVariant | null {
  return STICKER_VARIANTS.find((v) => v.id === value)?.id ?? null;
}

export default async function PrintStickerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ design?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const design = parseDesign((await searchParams).design);
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, ownerId: session.user.id },
  });
  if (!vehicle) notFound();

  const publicUrl = publicVehicleUrl(vehicle.publicToken);
  const sheetSvg = design
    ? singleStickerSheetSvg(publicUrl, vehicle.name, design, vehicle.type)
    : a4StickerSheetSvg(publicUrl, vehicle.name, vehicle.type);
  const stickerSvgs = STICKER_VARIANTS.filter((v) => !design || v.id === design).map((v) => ({
    variant: v.id,
    svg: stickerSvgMarkup(publicUrl, v.id, vehicle.type),
  }));
  const designLabel = design ? STICKER_VARIANTS.find((v) => v.id === design)!.label : null;

  return (
    <div className="min-h-dvh bg-white text-foreground">
      <div className="no-print mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{vehicle.name}</p>
            <p className="text-sm text-muted-foreground">
              {design
                ? STICKER_PRINT_MM[design].label
                : STICKER_VARIANTS.map((v) => STICKER_PRINT_MM[v.id].label).join(" · ")}
            </p>
            <p className="text-xs text-muted-foreground">
              Paper: A4 (210 × 297 mm) · Print scale: 100% ·{" "}
              {design ? `only the ${designLabel}` : "all 5 stickers on one sheet"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <PrintPackActions vehicleName={vehicle.name} stickerSvgs={stickerSvgs} design={design ?? undefined} />
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/stickers">Back to stickers</Link>
            </Button>
          </div>
        </div>

        <nav aria-label="Choose what to print" className="flex flex-wrap gap-2">
          {STICKER_VARIANTS.map((v) => (
            <Link
              key={v.id}
              href={`/print/${vehicle.id}?design=${v.id}`}
              aria-current={design === v.id ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                design === v.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:bg-muted"
              )}
            >
              {v.label}
            </Link>
          ))}
          <Link
            href={`/print/${vehicle.id}`}
            aria-current={design ? undefined : "page"}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              design
                ? "border-border text-muted-foreground hover:bg-muted"
                : "border-primary bg-primary text-primary-foreground"
            )}
          >
            All 5 (sticker pack)
          </Link>
        </nav>

        <Card className="border-warning/25 bg-warning-bg shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-warning">Print at 100% / Actual Size</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-foreground/80">
            <p>Do not select Fit to Page, Shrink to Fit, or similar scaling options.</p>
            <p>Check the printed size with a ruler before cutting — scaling changes the QR dimensions.</p>
          </CardContent>
        </Card>

        <p className="text-xs text-muted-foreground">
          Placement guide: rear windshield (window vinyl) · bumper or plate surround (bumper strip or
          license-plate sticker) · side window or helmet (round or arrow badge). Keep it visible and
          scannable without obstructing the driver&apos;s view, lights, or license plate — follow local
          vehicle regulations.
        </p>
      </div>

      <div
        className="mx-auto w-[210mm] max-w-full shadow-sm print:shadow-none"
        data-print-sheet={design ?? "pack"}
        dangerouslySetInnerHTML={{ __html: sheetSvg }}
      />
    </div>
  );
}
