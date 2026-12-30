import Link from "next/link";
import { Plus } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { StickerSvg } from "@/components/qr/StickerSvg";
import { STICKER_PRINT_MM, STICKER_VARIANTS } from "@/lib/qr/sticker";
import { demoVehicleUrl } from "@/lib/security/tokens";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EnabledToggle, MoveButtons } from "@/components/admin/templates/TemplateControls";
import { CategoryNameForm, DuplicateButton, StatusSwitch, StickerSettingsForm } from "@/components/admin/stickers/StickerControls";
import { moveDesign, moveStickerCategory, setStickerCategoryEnabled } from "@/lib/admin/stickerActions";
import { designPrice, formatRupees } from "@/lib/stickers/rules";
import { previewUrl, stickerSettings } from "@/lib/stickers/store";

export const metadata = { title: "Sticker designs — Admin" };

/** The designer sticker catalogue: status, order and price of every design, categories, and gallery settings. */
export default async function AdminStickerDesignsPage() {
  await requirePermission("STICKER_MANAGE");
  const [categories, settings] = await Promise.all([
    prisma.stickerCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        designs: {
          where: { deletedAt: null },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, status: true, pricing: true, pricePaise: true, updatedAt: true },
        },
      },
    }),
    stickerSettings(),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Stickers"
        title="Sticker designs"
        description="Coming Soon designs show in the gallery but can't be downloaded. Active ones can. Changes apply right away."
        action={
          <Button asChild>
            <Link href="/admin/sticker-designs/new">
              <Plus aria-hidden />
              New design
            </Link>
          </Button>
        }
      />

      <section aria-labelledby="standard-stickers" className="space-y-3">
        <div>
          <h2 id="standard-stickers" className="section-title">
            Standard stickers
          </h2>
          <p className="supporting mt-1">
            The five stickers owners already use on the website and in the app. They are free and always active, so they have no switch here.
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {STICKER_VARIANTS.map((v) => (
            <li key={v.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
              <span className="flex h-24 w-28 shrink-0 items-center justify-center rounded-lg bg-navy p-2">
                <StickerSvg publicUrl={demoVehicleUrl()} variant={v.id} className={v.id === "square" ? "w-12" : v.id === "wide" || v.id === "plate" ? "w-full" : "w-20"} />
              </span>
              <div className="min-w-0 space-y-1.5">
                <p className="font-medium">{v.label}</p>
                <p className="meta">{STICKER_PRINT_MM[v.id].label.split(" · ")[1]}</p>
                <span className="flex flex-wrap gap-1.5">
                  <Badge variant="success">Active</Badge>
                  <Badge variant="secondary">Free</Badge>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {categories.map((c) => (
        <section key={c.id} aria-labelledby={`cat-${c.id}`} className="space-y-3">
          <h2 id={`cat-${c.id}`} className="section-title flex items-center gap-2">
            {c.name}
            {!c.enabled && <Badge variant="secondary">Category off</Badge>}
          </h2>
          {c.designs.length === 0 ? (
            <p className="supporting">No designs yet.</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {c.designs.map((d, i) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <MoveButtons
                    label={d.name}
                    first={i === 0}
                    last={i === c.designs.length - 1}
                    moveUp={moveDesign.bind(null, d.id, "up")}
                    moveDown={moveDesign.bind(null, d.id, "down")}
                  />
                  <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-navy p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- an SVG from our own route */}
                    <img src={previewUrl(d)} alt="" loading="lazy" className="max-h-full max-w-full" />
                  </span>
                  <div className="min-w-40 flex-1">
                    <Link href={`/admin/sticker-designs/${d.id}`} className="font-medium hover:text-primary hover:underline">
                      {d.name}
                    </Link>
                    <p className="meta mt-0.5">
                      {d.pricing === "FREE" ? "Free" : `Premium · ${formatRupees(designPrice(d, settings))}${d.pricePaise === null ? " (default)" : ""}`}
                    </p>
                  </div>
                  <StatusSwitch id={d.id} name={d.name} status={d.status} />
                  <DuplicateButton id={d.id} name={d.name} />
                  <Link href={`/admin/sticker-designs/${d.id}`} className="rounded-md px-2 py-1 text-sm font-medium text-primary hover:underline">
                    Edit<span className="sr-only"> {d.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <section aria-labelledby="gallery-settings" className="rounded-xl border border-border bg-card p-5">
        <h2 id="gallery-settings" className="section-title mb-4">
          Gallery settings
        </h2>
        <StickerSettingsForm initial={settings} />
      </section>

      <section aria-labelledby="sticker-categories" className="rounded-xl border border-border bg-card p-5">
        <h2 id="sticker-categories" className="section-title">
          Vehicle categories
        </h2>
        <p className="supporting mt-1">Turning a category off hides it and its designs from the gallery.</p>
        <ul className="mt-4 space-y-3">
          {categories.map((c, i) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2">
              <MoveButtons
                label={c.name}
                first={i === 0}
                last={i === categories.length - 1}
                moveUp={moveStickerCategory.bind(null, c.id, "up")}
                moveDown={moveStickerCategory.bind(null, c.id, "down")}
              />
              <CategoryNameForm key={c.name} id={c.id} name={c.name} />
              <EnabledToggle label={c.name} enabled={c.enabled} setEnabled={setStickerCategoryEnabled.bind(null, c.id)} />
            </li>
          ))}
        </ul>
        <div className="mt-5 flex border-t border-border pt-5">
          <CategoryNameForm name="" />
        </div>
      </section>
    </div>
  );
}
