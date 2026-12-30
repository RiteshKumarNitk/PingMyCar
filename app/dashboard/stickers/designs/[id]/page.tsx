import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Info } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { DesignBadges } from "@/components/stickers/StickerGallery";
import { DesignDownloads } from "@/components/stickers/DesignDownloads";
import { printHeightMm } from "@/lib/stickers/layout";
import { designAccess } from "@/lib/stickers/rules";
import { parseLayout, previewUrl, stickerSettings, visibleDesign } from "@/lib/stickers/store";
import { cn } from "@/lib/utils";

export const metadata = { title: "Designer sticker" };

/** One design: large preview, choose a vehicle, download. Coming Soon and locked designs show the demo QR only. */
export default async function DesignerStickerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const session = await requireSession();
  const [{ id }, { vehicle: vehicleParam }] = await Promise.all([params, searchParams]);
  const [row, settings, vehicles] = await Promise.all([
    visibleDesign(id),
    stickerSettings(),
    prisma.vehicle.findMany({
      where: { ownerId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, qrActive: true },
    }),
  ]);
  const layout = row && parseLayout(row.layout);
  if (!row || !layout) notFound();
  const category = await prisma.stickerCategory.findUniqueOrThrow({ where: { id: row.categoryId }, select: { id: true, name: true } });
  const design = { ...row, category };

  const access = designAccess(design, settings);
  const vehicle = vehicles.find((v) => v.id === vehicleParam) ?? vehicles[0];
  const mm = { w: layout.printWidthMm, h: printHeightMm(layout) };
  const own = access === "open" && vehicle ? `/api/vehicles/${vehicle.id}/designer-sticker?design=${design.id}` : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/dashboard/stickers/designs" className="inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden />
        All designs
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-h-72 items-center justify-center rounded-xl bg-gradient-to-br from-navy-3 to-navy p-6 sm:p-10">
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG from our own route */}
          <img
            src={own ? `${own}&v=${design.updatedAt.getTime()}` : previewUrl(design)}
            alt={own ? `${design.name} sticker for ${vehicle!.name}` : `${design.name} sticker preview`}
            className="max-h-[28rem] w-full object-contain"
          />
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <DesignBadges design={design} settings={settings} />
            <h1 className="page-title">{design.name}</h1>
            {design.description && <p className="supporting">{design.description}</p>}
            <p className="meta">
              {category.name} · prints at {Math.round(mm.w)} × {Math.round(mm.h)} mm
            </p>
          </div>

          {access === "coming-soon" && (
            <div className="space-y-3">
              <p className="rounded-lg bg-warning-bg px-3 py-2.5 text-sm text-warning">
                {settings.comingSoonLabel}: you can download this design once it is released. The QR in the preview is only an example.
              </p>
              <Button type="button" disabled className="w-full">
                {settings.comingSoonLabel}
              </Button>
            </div>
          )}

          {access === "locked" && (
            <div className="space-y-3">
              <p className="rounded-lg bg-warning-bg px-3 py-2.5 text-sm text-warning">
                This is a premium design. Buying it isn&apos;t possible yet. The QR in the preview is only an example.
              </p>
              <Button type="button" disabled className="w-full">
                Not on sale yet
              </Button>
            </div>
          )}

          {access === "open" && !vehicle && (
            <Button asChild className="w-full">
              <Link href="/dashboard/vehicles/new">Add a vehicle to get its sticker</Link>
            </Button>
          )}

          {access === "open" && vehicle && own && (
            <>
              {vehicles.length > 1 && (
                <nav aria-label="Vehicle" className="space-y-2">
                  <p className="text-sm font-medium">For which vehicle?</p>
                  <div className="flex flex-wrap gap-2">
                    {vehicles.map((v) => (
                      <Link
                        key={v.id}
                        href={`/dashboard/stickers/designs/${design.id}?vehicle=${v.id}`}
                        scroll={false}
                        aria-current={v.id === vehicle.id ? "page" : undefined}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-sm font-medium",
                          v.id === vehicle.id ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-accent"
                        )}
                      >
                        {v.name}
                      </Link>
                    ))}
                  </div>
                </nav>
              )}
              {design.pricing === "PREMIUM" && <p className="text-sm font-medium text-success">Free to download for now.</p>}
              {!vehicle.qrActive && (
                <p className="rounded-lg bg-warning-bg px-3 py-2.5 text-sm text-warning">
                  The QR for {vehicle.name} is turned off, so a scan can&apos;t reach you until you turn it on.
                </p>
              )}
              <DesignDownloads url={own} vehicleName={vehicle.name} designName={design.name} mm={mm} />
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                Print at 100% (actual size) and scan it with your phone before you stick it on.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
