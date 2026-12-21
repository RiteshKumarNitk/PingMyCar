"use client";

import { useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";

/**
 * Confirmation dialog for destructive or important owner actions.
 *
 * Built on Radix Dialog (already a dependency via `radix-ui`) so focus is
 * trapped inside, page scroll is locked, Escape/overlay close, and focus
 * returns to the triggering control on close (U-01). The public props are
 * unchanged from the previous hand-rolled version.
 */
export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  pendingLabel,
  busy = false,
  destructive = true,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel?: string;
  busy?: boolean;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        // Don't let Escape/overlay dismiss the dialog mid-request.
        if (!next && !busy) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/50 backdrop-blur-[2px]" />
        <Dialog.Content
          className="animate-enter fixed inset-x-4 bottom-4 z-50 mx-auto w-auto max-w-sm rounded-2xl border border-border bg-card p-5 shadow-raised focus:outline-none sm:inset-x-0 sm:top-1/2 sm:bottom-auto sm:w-full sm:-translate-y-1/2 sm:p-6"
          onOpenAutoFocus={(e) => {
            // Safest default for a destructive prompt: focus Cancel, not Confirm.
            e.preventDefault();
            cancelRef.current?.focus();
          }}
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning-bg text-warning">
              <AlertTriangle className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <Dialog.Title className="section-title">{title}</Dialog.Title>
              <Dialog.Description className="supporting mt-1">{description}</Dialog.Description>
            </div>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button ref={cancelRef} type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={destructive ? "destructive" : "default"}
              loading={busy}
              onClick={onConfirm}
            >
              {busy ? (pendingLabel ?? "Working…") : confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
