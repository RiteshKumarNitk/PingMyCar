"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { FormMessage } from "@/components/ui/field";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { friendlyError } from "@/lib/ui/errors";

/**
 * QR status controls. A regenerate rotates publicToken on the server — we
 * router.refresh() so every server-rendered QR/SVG on the page picks up the
 * new code.
 *
 * Single owner of QR state: the server. The badge/description/buttons render
 * from the `qrActive` prop (server truth via router.refresh()) — never from a
 * mirrored local copy that can drift from the database while a PATCH is in
 * flight. Optimistic UI is limited to button labels and the pending spinner,
 * which resolve when the refreshed render replaces this component's output.
 */
export function QrManagement({
  vehicleId,
  qrActive,
  adminHold = false,
}: {
  vehicleId: string;
  qrActive: boolean;
  /** S-03: OwnerPing support turned this QR off; only support can re-enable it. */
  adminHold?: boolean;
}) {
  const router = useRouter();
  const [togglePending, setTogglePending] = useState(false);
  const [confirmingToggle, setConfirmingToggle] = useState(false);
  const [confirmingRegen, setConfirmingRegen] = useState(false);
  const [regenPending, setRegenPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** null on success, otherwise the message to show (server text when it has one). */
  async function patch(body: object, fallback: string): Promise<string | null> {
    try {
      const res = await fetch(`/api/vehicles/${vehicleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) return null;
      const data = await res.json().catch(() => null);
      return typeof data?.error === "string" ? data.error : fallback;
    } catch {
      return friendlyError("network");
    }
  }

  async function toggleActive() {
    setTogglePending(true);
    setError(null);
    const failure = await patch({ qrActive: !qrActive }, "Couldn't update the QR status. Try again.");
    setTogglePending(false);
    setConfirmingToggle(false);
    if (failure) {
      setError(failure);
      return;
    }
    // No local flip: the refreshed server render carries the new state.
    router.refresh();
  }

  async function regenerate() {
    setRegenPending(true);
    setError(null);
    const failure = await patch({ regenerateToken: true }, "Couldn't regenerate the QR code. Try again.");
    setRegenPending(false);
    setConfirmingRegen(false);
    if (failure) {
      setError(failure);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={qrActive ? "active" : "inactive"} />
        <p className="text-sm text-muted-foreground">
          {qrActive
            ? "Anyone scanning this QR can contact you."
            : adminHold
              ? "OwnerPing support turned this QR off. Contact support to have it reviewed."
              : "This QR no longer accepts new messages."}
        </p>
      </div>

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex flex-wrap gap-2">
        {qrActive ? (
          <Button
            type="button"
            variant="outline"
            loading={togglePending}
            onClick={() => setConfirmingToggle(true)}
          >
            {togglePending ? "Deactivating…" : "Deactivate QR"}
          </Button>
        ) : adminHold ? null : (
          <Button type="button" variant="success" loading={togglePending} onClick={toggleActive}>
            {togglePending ? "Activating…" : "Activate QR"}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => setConfirmingRegen(true)}>
          Regenerate QR
        </Button>
      </div>

      <ConfirmModal
        open={confirmingToggle}
        title="Deactivate this QR?"
        description="New conversations will be stopped immediately — anyone scanning the sticker will see that it's inactive. You can reactivate it at any time."
        confirmLabel="Deactivate"
        pendingLabel="Deactivating…"
        busy={togglePending}
        onConfirm={toggleActive}
        onClose={() => setConfirmingToggle(false)}
      />

      <ConfirmModal
        open={confirmingRegen}
        title="Regenerate this QR?"
        description="Regenerating this QR will invalidate the previous QR code. Stickers already printed will stop working — print a new one after this."
        confirmLabel="Regenerate"
        pendingLabel="Regenerating…"
        busy={regenPending}
        onConfirm={regenerate}
        onClose={() => setConfirmingRegen(false)}
      />
    </div>
  );
}
