"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { StickerStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field, FormMessage } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createStickerCategory,
  duplicateDesign,
  renameStickerCategory,
  setDesignStatus,
  updateStickerSettings,
  type StickerActionResult,
} from "@/lib/admin/stickerActions";
import { STATUS_LABELS, type StickerSettingsValues } from "@/lib/stickers/rules";
import { cn } from "@/lib/utils";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(action: () => Promise<StickerActionResult>, after?: (r: { id?: string }) => void) {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) return setError(result.error);
      after?.(result);
      router.refresh();
    });
  }
  return { pending, error, run, router };
}

const ErrorText = ({ children }: { children: string | null }) =>
  children && (
    <span role="alert" className="text-xs text-destructive">
      {children}
    </span>
  );

/** Hidden / Coming Soon / Active, saved on click. */
export function StatusSwitch({ id, name, status }: { id: string; name: string; status: StickerStatus }) {
  const { pending, error, run } = useAction();
  return (
    <span className="inline-flex flex-col gap-1">
      <span role="group" aria-label={`Status of ${name}`} className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
        {(Object.keys(STATUS_LABELS) as StickerStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === status}
            disabled={pending}
            onClick={() => s !== status && run(() => setDesignStatus(id, s))}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35 disabled:opacity-60",
              s !== status && "text-muted-foreground hover:text-foreground",
              s === status && (s === "ACTIVE" ? "bg-success text-white" : s === "COMING_SOON" ? "bg-warning text-white" : "bg-card text-foreground shadow-card")
            )}
          >
            {STATUS_LABELS[s]}
          </button>
        ))}
      </span>
      <ErrorText>{error}</ErrorText>
    </span>
  );
}

export function DuplicateButton({ id, name }: { id: string; name: string }) {
  const { pending, error, run, router } = useAction();
  return (
    <>
      <Button
        type="button"
        size="xs"
        variant="ghost"
        loading={pending}
        aria-label={`Copy ${name}`}
        onClick={() => run(() => duplicateDesign(id), (r) => router.push(`/admin/sticker-designs/${r.id}`))}
      >
        Copy
      </Button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** Rename a category, or add one when `id` is missing. */
export function CategoryNameForm({ id, name }: { id?: string; name: string }) {
  const { pending, error, run } = useAction();
  const [value, setValue] = useState(name);
  const field = `category-${id ?? "new"}`;
  function submit(e: FormEvent) {
    e.preventDefault();
    run(() => (id ? renameStickerCategory(id, value) : createStickerCategory(value)), () => !id && setValue(""));
  }
  return (
    <form onSubmit={submit} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <label htmlFor={field} className="sr-only">
        {id ? `Name of ${name}` : "New category"}
      </label>
      <Input id={field} value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} placeholder="New category, e.g. Buses" className="min-w-40 flex-1" required />
      <Button type="submit" size="sm" variant="outline" loading={pending} disabled={!value.trim() || value === name}>
        {id ? "Rename" : "Add"}
      </Button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

export function StickerSettingsForm({ initial }: { initial: StickerSettingsValues }) {
  const { pending, error, run } = useAction();
  const [price, setPrice] = useState(String(initial.defaultPremiumPricePaise / 100));
  const [label, setLabel] = useState(initial.comingSoonLabel);
  const [free, setFree] = useState(initial.premiumFreeForNow);
  const [saved, setSaved] = useState(false);
  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    run(
      () => updateStickerSettings({ defaultPremiumPricePaise: Math.round(Number(price) * 100), comingSoonLabel: label, premiumFreeForNow: free }),
      () => setSaved(true)
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4" onChange={() => setSaved(false)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="default-price" label="Default premium price (₹)" hint="Used by premium designs without their own price.">
          <Input id="default-price" type="number" inputMode="decimal" min={1} max={10000} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </Field>
        <Field id="soon-label" label="Label on upcoming designs">
          <Input id="soon-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={24} required />
        </Field>
      </div>
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
        <span>
          <span className="font-medium">Active premium designs are free to download for now</span>
          <span className="block text-muted-foreground">There is no payment yet. Turn this off to show them with their price but keep them locked.</span>
        </span>
      </label>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {saved && <FormMessage tone="success">Saved.</FormMessage>}
      <Button type="submit" size="sm" loading={pending}>
        Save settings
      </Button>
    </form>
  );
}
