"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { TemplatePriority } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/admin/templates/CategoryForm";
import type { TemplateActionResult } from "@/lib/admin/templateActions";
import { createTemplate, updateTemplate } from "@/lib/admin/templateActions";
import { PRIORITY_LABELS } from "@/lib/templates/rules";

/** Runs a bound server action, shows its error, and refreshes the page on success. */
function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(action: () => Promise<TemplateActionResult>, after?: () => void) {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      after?.();
      router.refresh();
    });
  }
  return { pending, error, run };
}

/** Up / down buttons for a row; the ends are disabled. */
export function MoveButtons({
  label,
  first,
  last,
  moveUp,
  moveDown,
}: {
  label: string;
  first: boolean;
  last: boolean;
  moveUp: () => Promise<TemplateActionResult>;
  moveDown: () => Promise<TemplateActionResult>;
}) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button type="button" size="icon-xs" variant="ghost" disabled={first || pending} onClick={() => run(moveUp)} aria-label={`Move ${label} up`}>
        <ArrowUp aria-hidden />
      </Button>
      <Button type="button" size="icon-xs" variant="ghost" disabled={last || pending} onClick={() => run(moveDown)} aria-label={`Move ${label} down`}>
        <ArrowDown aria-hidden />
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}

/** On / off switch for a category or message. */
export function EnabledToggle({
  label,
  enabled,
  setEnabled,
}: {
  label: string;
  enabled: boolean;
  setEnabled: (on: boolean) => Promise<TemplateActionResult>;
}) {
  const { pending, error, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        size="xs"
        variant={enabled ? "secondary" : "outline"}
        disabled={pending}
        aria-pressed={enabled}
        aria-label={`${label}: ${enabled ? "on, turn off" : "off, turn on"}`}
        onClick={() => run(() => setEnabled(!enabled))}
      >
        {enabled ? "On" : "Off"}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}

/** Delete with a second click to confirm (soft delete: history keeps the text). */
export function DeleteButton({
  label,
  confirmText,
  remove,
  redirectTo,
}: {
  label: string;
  confirmText: string;
  remove: () => Promise<TemplateActionResult>;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button type="button" size="xs" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setAsking(true)}>
        <Trash2 aria-hidden />
        {label}
      </Button>
    );
  }
  return (
    <span role="group" aria-label={label} className="inline-flex flex-wrap items-center gap-2">
      <span className="text-sm">{confirmText}</span>
      <Button
        type="button"
        size="xs"
        variant="destructive"
        disabled={pending}
        onClick={() => run(remove, () => (redirectTo ? router.push(redirectTo) : setAsking(false)))}
      >
        Yes, delete
      </Button>
      <Button type="button" size="xs" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
        Cancel
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}

export type TemplateValues = {
  text: string;
  priority: TemplatePriority | null;
  cooldownMinutes: number;
  enabled: boolean;
};

/**
 * Edit one message (or add a new one when `templateId` is missing). Priority
 * is offered only for first messages; replies never raise urgent alerts.
 */
export function TemplateForm({
  categoryId,
  templateId,
  initial,
  showPriority,
  categoryPriority,
}: {
  categoryId: string;
  templateId?: string;
  initial: TemplateValues;
  showPriority: boolean;
  categoryPriority: TemplatePriority;
}) {
  const [v, setV] = useState<TemplateValues>(initial);
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useAction();
  const isNew = !templateId;
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const key = templateId ?? `new-${categoryId}`;

  function set<K extends keyof TemplateValues>(k: K, value: TemplateValues[K]) {
    setV((prev) => ({ ...prev, [k]: value }));
    setSaved(false);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    run(
      () => (isNew ? createTemplate(categoryId, v) : updateTemplate(templateId, v)),
      () => {
        if (isNew) setV(initial);
        else setSaved(true);
      }
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label htmlFor={`${key}-text`} className="sr-only">
          Message text
        </label>
        <Input
          id={`${key}-text`}
          value={v.text}
          onChange={(e) => set("text", e.target.value)}
          maxLength={160}
          placeholder={isNew ? "New message, e.g. Please move your car." : undefined}
          required
        />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {showPriority && (
          <div className="w-44">
            <label htmlFor={`${key}-priority`} className="mb-1 block text-xs font-medium text-muted-foreground">
              Priority
            </label>
            <select
              id={`${key}-priority`}
              className={selectClass}
              value={v.priority ?? ""}
              onChange={(e) => set("priority", (e.target.value || null) as TemplatePriority | null)}
            >
              <option value="">Category&apos;s ({PRIORITY_LABELS[categoryPriority]})</option>
              {(Object.keys(PRIORITY_LABELS) as TemplatePriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="w-36">
          <label htmlFor={`${key}-cooldown`} className="mb-1 block text-xs font-medium text-muted-foreground">
            Cooldown (minutes)
          </label>
          <Input
            id={`${key}-cooldown`}
            type="number"
            inputMode="numeric"
            min={0}
            max={1440}
            value={v.cooldownMinutes}
            onChange={(e) => set("cooldownMinutes", Number(e.target.value))}
          />
        </div>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" checked={v.enabled} onChange={(e) => set("enabled", e.target.checked)} className="size-4 accent-primary" />
          Enabled
        </label>
        <Button type="submit" size="sm" loading={pending} disabled={!dirty && !isNew}>
          {isNew ? "Add message" : "Save"}
        </Button>
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {saved && !dirty && <FormMessage tone="success">Saved. New sends use this text; sent messages keep theirs.</FormMessage>}
    </form>
  );
}
