"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS } from "@/lib/validation/vehicle";
import { friendlyError } from "@/lib/ui/errors";

type VehicleFormValues = {
  name: string;
  type: string;
  registrationNumber: string;
  color?: string;
  photoUrl?: string;
};

export function VehicleForm({
  mode,
  vehicleId,
  initialValues,
}: {
  mode: "create" | "edit";
  vehicleId?: string;
  initialValues?: VehicleFormValues;
}) {
  const router = useRouter();
  const [values, setValues] = useState<VehicleFormValues>(
    initialValues ?? { name: "", type: "", registrationNumber: "", color: "", photoUrl: "" }
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const url = mode === "create" ? "/api/vehicles" : `/api/vehicles/${vehicleId}`;
    const method = mode === "create" ? "POST" : "PATCH";

    // B-02: on edit, an emptied optional field is sent as null (= clear it);
    // on create, empty fields are simply omitted.
    const empty = mode === "edit" ? null : undefined;
    const optional = (v: string | undefined) => v?.trim() || empty;

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          type: values.type || undefined,
          registrationNumber: optional(values.registrationNumber),
          color: optional(values.color),
          ...(mode === "edit" ? { photoUrl: optional(values.photoUrl) } : {}),
        }),
      });
    } catch {
      setLoading(false);
      setError(friendlyError("network"));
      return;
    }

    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Something went wrong. Try again.");
      return;
    }

    const { vehicle } = await res.json();
    if (mode === "create") {
      router.push(`/onboarding/ready?vehicle=${vehicle.id}`);
    } else {
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="name">Vehicle nickname</Label>
        <Input
          id="name"
          placeholder="My Car"
          value={values.name}
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          required
          // Only on the "add vehicle" page: on the vehicle detail page the form
          // sits below other cards, and autofocus scrolled the page and opened
          // the phone keyboard on load.
          autoFocus={mode === "create"}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="type">Vehicle type</Label>
          <select
            id="type"
            className="h-11 w-full rounded-[10px] border border-input bg-card px-3.5 text-base shadow-card outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 md:h-10 md:text-sm"
            value={values.type}
            onChange={(e) => setValues((v) => ({ ...v, type: e.target.value }))}
          >
            <option value="">Not specified</option>
            {VEHICLE_TYPES.map((type) => (
              <option key={type} value={type}>
                {VEHICLE_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="registrationNumber">
            Registration number{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="registrationNumber"
            placeholder="RJ14XX0000"
            value={values.registrationNumber}
            onChange={(e) =>
              setValues((v) => ({
                ...v,
                registrationNumber: e.target.value.toUpperCase().replace(/\s+/g, ""),
              }))
            }
            maxLength={10}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />
          <p className="text-xs text-muted-foreground">
            Private by default — hidden from visitors unless you choose to show it on the
            vehicle&apos;s contact profile.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="color">
          Vehicle color <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="color"
          placeholder="White"
          value={values.color ?? ""}
          onChange={(e) => setValues((v) => ({ ...v, color: e.target.value }))}
        />
        <p className="text-xs text-muted-foreground">
          Helps you tell your vehicles apart. It isn&apos;t shown on your public page.
        </p>
      </div>

      {/* Photo is edit-only: the create API never stored it (it was silently dropped). */}
      {mode === "edit" && (
        <div className="space-y-2">
          <Label htmlFor="photoUrl">
            Photo link <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="photoUrl"
            type="url"
            inputMode="url"
            placeholder="https://…"
            pattern="https://.*"
            title="Use a full https:// link"
            value={values.photoUrl ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, photoUrl: e.target.value }))}
          />
          <p className="text-xs text-muted-foreground">
            A full https:// link. Shown on your public page only if you enable it in the contact profile.
            Clear the field to remove it.
          </p>
        </div>
      )}

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <Button type="submit" size="lg" className="w-full" disabled={!values.name.trim()} loading={loading}>
        {loading ? "Saving…" : mode === "create" ? "Generate My Free QR" : "Save changes"}
      </Button>
    </form>
  );
}
