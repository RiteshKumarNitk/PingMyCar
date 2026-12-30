import Link from "next/link";
import { Clock, Crown, Download, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StickerSvg } from "@/components/qr/StickerSvg";
import { STICKER_VARIANTS } from "@/lib/qr/sticker";
import { demoVehicleUrl } from "@/lib/security/tokens";
import { designAccess, designPrice, formatRupees, type StickerSettingsValues } from "@/lib/stickers/rules";
import { previewUrl, type StickerCard } from "@/lib/stickers/store";
import { cn } from "@/lib/utils";

type Category = { id: string; name: string };

/** Free, or Premium with its price; plus the Coming Soon label from the database. */
export function DesignBadges({ design, settings }: { design: StickerCard; settings: StickerSettingsValues }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {design.pricing === "FREE" ? (
        <Badge variant="success">Free</Badge>
      ) : (
        <Badge variant="default">
          <Crown aria-hidden />
          Premium {formatRupees(designPrice(design, settings))}
        </Badge>
      )}
      {design.status === "COMING_SOON" && (
        <Badge variant="warning">
          <Clock aria-hidden />
          {settings.comingSoonLabel}
        </Badge>
      )}
    </span>
  );
}

/** ?category= value for the five standard stickers, which live in code (lib/qr/sticker.ts). */
const STANDARD = "standard";

/** The five standard stickers: free for every vehicle, downloaded from the Stickers page. */
function StandardCards() {
  return STICKER_VARIANTS.map((v) => (
    <li key={v.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex h-60 items-center justify-center bg-gradient-to-br from-navy-3 to-navy p-5">
        <StickerSvg publicUrl={demoVehicleUrl()} variant={v.id} className={v.id === "wide" || v.id === "plate" ? "w-full max-w-none" : v.id === "square" ? "w-32" : "w-48"} />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Badge variant="success">Free</Badge>
        <h2 className="font-semibold">{v.label}</h2>
        <p className="flex-1 text-sm text-muted-foreground">{v.placement}</p>
        <Button asChild className="mt-2 w-full">
          <Link href="/dashboard/stickers" aria-label={`Get ${v.label}`}>
            <Download aria-hidden />
            Get this sticker
          </Link>
        </Button>
      </div>
    </li>
  ));
}

/**
 * The standard stickers and every visible design, filtered by vehicle category. Shared by the public
 * gallery and the owner's dashboard; `selected` comes from ?category=.
 */
export function StickerGallery({
  designs,
  categories,
  settings,
  selected,
  basePath,
}: {
  designs: StickerCard[];
  categories: Category[];
  settings: StickerSettingsValues;
  selected: string | undefined;
  basePath: string;
}) {
  const current = categories.find((c) => c.id === selected);
  const standard = selected === STANDARD;
  const all = !current && !standard;
  const shown = standard ? [] : current ? designs.filter((d) => d.category.id === current.id) : designs;
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium transition-colors",
      active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
    );

  return (
    <div className="space-y-6">
      <nav aria-label="Vehicle category" className="flex flex-wrap gap-2">
        <Link href={basePath} scroll={false} aria-current={all ? "page" : undefined} className={chip(all)}>
          All
        </Link>
        <Link href={`${basePath}?category=${STANDARD}`} scroll={false} aria-current={standard ? "page" : undefined} className={chip(standard)}>
          Standard (free)
        </Link>
        {categories.map((c) => (
          <Link key={c.id} href={`${basePath}?category=${c.id}`} scroll={false} aria-current={current?.id === c.id ? "page" : undefined} className={chip(current?.id === c.id)}>
            {c.name}
          </Link>
        ))}
      </nav>

      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {(all || standard) && <StandardCards />}
        {shown.map((d) => {
          const access = designAccess(d, settings);
          return (
            <li key={d.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card">
              <div className="flex h-60 items-center justify-center bg-gradient-to-br from-navy-3 to-navy p-5">
                {/* eslint-disable-next-line @next/next/no-img-element -- an SVG from our own route */}
                <img src={previewUrl(d)} alt={`${d.name} sticker preview`} loading="lazy" className="max-h-full max-w-full" />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <DesignBadges design={d} settings={settings} />
                <h2 className="font-semibold">{d.name}</h2>
                {d.description && <p className="flex-1 text-sm text-muted-foreground">{d.description}</p>}
                <Button asChild variant={access === "open" ? "default" : "outline"} className="mt-2 w-full">
                  <Link href={`/dashboard/stickers/designs/${d.id}`} aria-label={`${access === "open" ? "Get" : "Preview"} ${d.name}`}>
                    {access === "open" ? <Download aria-hidden /> : access === "locked" ? <Lock aria-hidden /> : null}
                    {access === "open" ? "Get this sticker" : "Preview"}
                  </Link>
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
