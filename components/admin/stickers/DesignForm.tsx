"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { StickerPricing } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field, FormMessage } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/admin/templates/CategoryForm";
import { createDesign, updateDesign } from "@/lib/admin/stickerActions";
import { MAX_ARTWORK_BYTES } from "@/lib/stickers/artwork";
import { artworkId, artworkLayout, layoutTexts, printHeightMm, stickerLayout, withTexts, type StickerLayout } from "@/lib/stickers/layout";
import { formatRupees } from "@/lib/stickers/rules";
import { renderSticker } from "@/lib/stickers/render";

export type DesignValues = {
  categoryId: string;
  name: string;
  description: string;
  pricing: StickerPricing;
  pricePaise: number | null;
  /** Null until artwork is uploaded (or when the stored drawing is broken). */
  layout: StickerLayout | null;
};

const COLOR_NAMES: Record<string, string> = { ink: "Outline and QR dots", eye: "QR corner squares", accent: "Main color", glass: "Windows", body: "Body", rim: "Rim", alert: "Alert band" };
const MAX_SIDE = 1400;

/**
 * Shrinks a picture to print size and re-encodes it: PNG when it has
 * see-through parts, JPEG otherwise. Keeps every preview light.
 */
async function prepareArtwork(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("This file isn't a picture the browser can open."));
      img.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't read the picture in this browser.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let seeThrough = false;
    for (let i = 3; i < data.length && !seeThrough; i += 4) seeThrough = data[i]! < 250;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, seeThrough ? "image/png" : "image/jpeg", 0.9));
    if (!blob) throw new Error("Couldn't read the picture in this browser.");
    if (blob.size > MAX_ARTWORK_BYTES) throw new Error("The picture is too detailed. Use one without transparency, or a simpler one.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Create or edit a design, with a live preview drawn by the same code that makes the printed sticker. */
export function DesignForm({
  designId,
  categories,
  defaultPricePaise,
  demoUrl,
  initial,
}: {
  designId?: string;
  categories: { id: string; name: string }[];
  defaultPricePaise: number;
  demoUrl: string;
  initial?: DesignValues;
}) {
  const router = useRouter();
  const [v, setV] = useState<DesignValues>(
    initial ?? { categoryId: categories[0]?.id ?? "", name: "", description: "", pricing: "PREMIUM", pricePaise: null, layout: null }
  );
  const [price, setPrice] = useState(v.pricePaise === null ? "" : String(v.pricePaise / 100));
  const [busy, setBusy] = useState<"save" | "upload" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const { layout } = v;
  const checked = useMemo(() => (layout ? stickerLayout.safeParse(layout) : null), [layout]);
  const problem = checked && !checked.success ? checked.error.issues[0]!.message : null;
  const art = layout && artworkId(layout);
  const preview = useMemo(
    () => (checked?.success ? renderSticker(checked.data, demoUrl, { artwork: art ? `/api/admin/sticker-artwork/${art}` : null }) : null),
    [checked, demoUrl, art]
  );

  function set(patch: Partial<DesignValues>) {
    setV((prev) => ({ ...prev, ...patch }));
    setSaved(false);
  }
  const setLayout = (patch: Partial<StickerLayout>) => layout && set({ layout: { ...layout, ...patch } });

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setBusy("upload");
    try {
      const response = await fetch("/api/admin/sticker-artwork", { method: "POST", body: await prepareArtwork(file) });
      const body = (await response.json().catch(() => null)) as { id: string; width: number; height: number; error?: string } | null;
      if (!response.ok || !body) throw new Error(body?.error ?? "The upload failed. Try again.");
      set({ layout: stickerLayout.parse(artworkLayout(body.id, body.width, body.height)) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The upload failed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!layout) return setError("Upload the artwork first.");
    setError(null);
    setBusy("save");
    const input = { ...v, layout, pricePaise: v.pricing === "PREMIUM" && price.trim() ? Math.round(Number(price) * 100) : null };
    const result = designId ? await updateDesign(designId, input) : await createDesign(input);
    setBusy(null);
    if (!result.ok) return setError(result.error);
    if (!designId && result.id) return router.push(`/admin/sticker-designs/${result.id}`);
    setSaved(true);
    router.refresh();
  }

  const slider = (id: string, label: string, value: number, max: number, onChange: (n: number) => void, min = 0) => (
    <div key={id}>
      <label htmlFor={id} className="mb-1 flex justify-between text-sm font-medium">
        {label}
      </label>
      <input id={id} type="range" min={min} max={Math.round(max)} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-primary" />
    </div>
  );

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <Field id="design-name" label="Name">
            <Input id="design-name" value={v.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} required />
          </Field>
          <Field id="design-description" label="Description" optional>
            <Input id="design-description" value={v.description} onChange={(e) => set({ description: e.target.value })} maxLength={120} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="design-category" label="Category">
              <select id="design-category" className={selectClass} value={v.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="design-pricing" label="Type">
              <select id="design-pricing" className={selectClass} value={v.pricing} onChange={(e) => set({ pricing: e.target.value as StickerPricing })}>
                <option value="FREE">Free</option>
                <option value="PREMIUM">Premium</option>
              </select>
            </Field>
            {v.pricing === "PREMIUM" && (
              <Field id="design-price" label="Price (₹)" optional>
                <Input
                  id="design-price"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={10000}
                  step="0.01"
                  value={price}
                  placeholder={`Default ${formatRupees(defaultPricePaise)}`}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    setSaved(false);
                  }}
                />
              </Field>
            )}
          </div>
        </section>

        {(!layout || art) && (
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <Field id="design-artwork" label={art ? "Replace the artwork" : "Artwork"} hint="PNG or JPEG. Leave empty space for the QR: the site draws the real QR on top.">
              <input
                id="design-artwork"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={upload}
                disabled={busy !== null}
                className="block w-full text-sm file:mr-3 file:rounded-[10px] file:border file:border-solid file:border-input file:bg-card file:px-4 file:py-2 file:text-sm file:font-medium"
              />
            </Field>
            {busy === "upload" && <p className="supporting">Uploading…</p>}
          </section>
        )}

        {layout && (
          <section className="space-y-4 rounded-xl border border-border bg-card p-5">
            {layoutTexts(layout).map((text, i, all) => (
              <Field key={i} id={`text-${i}`} label={`Text ${i + 1}`}>
                <Input
                  id={`text-${i}`}
                  value={text}
                  maxLength={60}
                  onChange={(e) => set({ layout: withTexts(layout, all.map((t, j) => (j === i ? e.target.value : t))) })}
                />
              </Field>
            ))}
            <div className="flex flex-wrap gap-4">
              {Object.entries(layout.palette).map(([key, value]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input
                    type="color"
                    value={value}
                    onChange={(e) => setLayout({ palette: { ...layout.palette, [key]: e.target.value } })}
                    className="size-9 cursor-pointer rounded-md border border-input bg-card p-0.5"
                  />
                  {COLOR_NAMES[key] ?? key}
                </label>
              ))}
            </div>
            {art && (
              <div className="grid gap-4 sm:grid-cols-3">
                {slider("qr-x", "QR left / right", layout.qr.x, layout.w - layout.qr.size, (x) => setLayout({ qr: { ...layout.qr, x } }))}
                {slider("qr-y", "QR up / down", layout.qr.y, layout.h - layout.qr.size, (y) => setLayout({ qr: { ...layout.qr, y } }))}
                {slider("qr-size", "QR size", layout.qr.size, Math.min(layout.w, layout.h), (size) => setLayout({ qr: { ...layout.qr, size } }), 100)}
              </div>
            )}
            <Field id="print-width" label="Printed width (mm)" hint={`Prints at ${layout.printWidthMm} × ${printHeightMm(layout)} mm. The QR is ${Math.round((layout.qr.size / layout.w) * layout.printWidthMm)} mm wide.`}>
              <Input
                id="print-width"
                type="number"
                inputMode="numeric"
                min={40}
                max={180}
                value={layout.printWidthMm}
                onChange={(e) => setLayout({ printWidthMm: Number(e.target.value) })}
                className="w-32"
              />
            </Field>
          </section>
        )}

        {error && <FormMessage tone="error">{error}</FormMessage>}
        {saved && <FormMessage tone="success">Saved.</FormMessage>}
        <Button type="submit" loading={busy === "save"} disabled={busy !== null || !layout || problem !== null}>
          {designId ? "Save design" : "Create design"}
        </Button>
      </div>

      <div className="space-y-3 lg:sticky lg:top-24 lg:self-start">
        <div
          role="img"
          aria-label="Sticker preview with an example QR"
          className="flex min-h-72 items-center justify-center rounded-xl bg-gradient-to-br from-navy-3 to-navy p-6 [&>svg]:h-auto [&>svg]:max-h-[32rem] [&>svg]:w-full"
          {...(preview ? { dangerouslySetInnerHTML: { __html: preview } } : { children: <p className="text-sm text-white/70">{problem ? "Fix the problem below to see the preview." : "The preview appears here."}</p> })}
        />
        {problem && <FormMessage tone="error">{problem}</FormMessage>}
        <p className="meta">Before you make a design Active, scan this preview with your phone. The example QR opens a &quot;not found&quot; page.</p>
      </div>
    </form>
  );
}
