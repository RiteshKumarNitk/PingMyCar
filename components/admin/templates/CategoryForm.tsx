"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import type { CategoryUse, ContactReason, OwnerContactSwitch, TemplatePriority } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field, FormMessage } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CategoryIcon, CATEGORY_ICONS } from "@/components/templates/CategoryIcon";
import { createCategory, updateCategory } from "@/lib/admin/templateActions";
import { COLOR_SWATCHES, ICON_KEYS, ICON_LABELS, MIN_ICON_CONTRAST, contrastOnWhite, type IconKey } from "@/lib/templates/icons";
import { PRIORITY_LABELS, SWITCH_LABELS, USE_LABELS } from "@/lib/templates/rules";
import { CONTACT_REASONS } from "@/types";
import { cn } from "@/lib/utils";

export type CategoryFormValues = {
  use: CategoryUse;
  name: string;
  description: string;
  icon: IconKey;
  color: string;
  priority: TemplatePriority;
  ownerSwitch: OwnerContactSwitch;
  reasonCode: ContactReason;
  enabled: boolean;
};

export const EMPTY_CATEGORY: CategoryFormValues = {
  use: "CONTACT",
  name: "",
  description: "",
  icon: "message",
  color: "#2563EB",
  priority: "NORMAL",
  ownerSwitch: "ALWAYS",
  reasonCode: "OTHER",
  enabled: true,
};

export const selectClass =
  "h-11 w-full rounded-[10px] border border-input bg-card px-3 text-base shadow-card outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 md:h-10 md:text-sm";

/**
 * Create or edit a category. On create, `use` (where its messages are
 * offered) is chosen once; it can't change later.
 */
export function CategoryForm({ categoryId, initial }: { categoryId?: string; initial: CategoryFormValues }) {
  const router = useRouter();
  const [v, setV] = useState<CategoryFormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const isNew = !categoryId;
  const contact = v.use === "CONTACT";
  const colorOk = /^#[0-9a-f]{6}$/i.test(v.color) && contrastOnWhite(v.color) >= MIN_ICON_CONTRAST;

  function set<K extends keyof CategoryFormValues>(key: K, value: CategoryFormValues[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const { use, ...rest } = v;
    const result = isNew ? await createCategory({ ...rest, use }) : await updateCategory(categoryId, rest);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (isNew && result.id) {
      router.push(`/admin/categories/${result.id}`);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  const id = (name: string) => `${categoryId ?? "new"}-${name}`;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {isNew && (
        <Field id={id("use")} label="Where its messages are offered">
          <select id={id("use")} className={selectClass} value={v.use} onChange={(e) => set("use", e.target.value as CategoryUse)}>
            {(Object.keys(USE_LABELS) as CategoryUse[]).map((u) => (
              <option key={u} value={u}>
                {USE_LABELS[u]}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={id("name")} label="Name" hint="Shown on the button, e.g. Parking.">
          <Input id={id("name")} value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={40} required />
        </Field>
        <Field id={id("description")} label="Description" optional hint="One short line under the name.">
          <Input id={id("description")} value={v.description} onChange={(e) => set("description", e.target.value)} maxLength={80} />
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">Icon</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {ICON_KEYS.map((key) => {
            const Icon = CATEGORY_ICONS[key];
            const selected = v.icon === key;
            return (
              <label
                key={key}
                title={ICON_LABELS[key]}
                className={cn(
                  "flex size-10 cursor-pointer items-center justify-center rounded-lg border has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/35",
                  selected ? "border-primary bg-primary-soft text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <input type="radio" name={id("icon")} value={key} checked={selected} onChange={() => set("icon", key)} className="sr-only" />
                <Icon className="size-5" aria-hidden />
                <span className="sr-only">{ICON_LABELS[key]}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">Color</legend>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {COLOR_SWATCHES.map((c) => {
            const selected = v.color.toUpperCase() === c;
            return (
              <label
                key={c}
                title={c}
                className="flex size-9 cursor-pointer items-center justify-center rounded-full text-white ring-offset-2 ring-offset-card has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
                style={{ backgroundColor: c }}
              >
                <input type="radio" name={id("color")} value={c} checked={selected} onChange={() => set("color", c)} className="sr-only" />
                {selected && <Check className="size-4" strokeWidth={3} aria-hidden />}
                <span className="sr-only">{c}</span>
              </label>
            );
          })}
          <label htmlFor={id("hex")} className="sr-only">
            Color code
          </label>
          <Input
            id={id("hex")}
            value={v.color}
            onChange={(e) => set("color", e.target.value.trim())}
            className="w-28 font-mono"
            maxLength={7}
            aria-invalid={!colorOk}
            aria-describedby={id("hex-help")}
          />
          <CategoryIcon icon={v.icon} color={colorOk ? v.color : null} />
        </div>
        <p id={id("hex-help")} className={cn("mt-1.5 text-xs", colorOk ? "text-muted-foreground" : "text-destructive")}>
          {colorOk
            ? "The icon is white on this color, on the QR page and in the app."
            : "Use a color code like #2563EB that is dark enough for a white icon."}
        </p>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id={id("priority")}
          label="Priority"
          hint={contact ? "High and Emergency alerts say \"Urgent\" or \"Emergency\" first, and the owner sees a badge." : "Replies are always normal."}
        >
          <select
            id={id("priority")}
            className={selectClass}
            value={contact ? v.priority : "NORMAL"}
            disabled={!contact}
            onChange={(e) => set("priority", e.target.value as TemplatePriority)}
          >
            {(Object.keys(PRIORITY_LABELS) as TemplatePriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </Field>
        {contact && (
          <Field id={id("switch")} label="Owner can turn it off with" hint="The owner's contact settings for each vehicle.">
            <select id={id("switch")} className={selectClass} value={v.ownerSwitch} onChange={(e) => set("ownerSwitch", e.target.value as OwnerContactSwitch)}>
              {(Object.keys(SWITCH_LABELS) as OwnerContactSwitch[]).map((s) => (
                <option key={s} value={s}>
                  {SWITCH_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {contact && (
        <Field
          id={id("reason")}
          label="Reason stored for older app versions"
          hint="Conversations keep a fixed reason too, so app versions from before categories still show something sensible."
        >
          <select id={id("reason")} className={selectClass} value={v.reasonCode} onChange={(e) => set("reasonCode", e.target.value as ContactReason)}>
            {CONTACT_REASONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <label className="flex items-center gap-2.5 text-sm font-medium">
        <input type="checkbox" checked={v.enabled} onChange={(e) => set("enabled", e.target.checked)} className="size-4 accent-primary" />
        Enabled (shown to people)
      </label>

      {error && <FormMessage tone="error">{error}</FormMessage>}
      {saved && <FormMessage tone="success">Saved.</FormMessage>}

      <Button type="submit" loading={pending} disabled={!colorOk}>
        {isNew ? "Create category" : "Save category"}
      </Button>
    </form>
  );
}
