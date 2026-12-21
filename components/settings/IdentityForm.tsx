"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { FormMessage } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function IdentityForm({
  initialName,
  initialPreferredName,
  initialPhotoUrl,
}: {
  initialName: string;
  initialPreferredName: string;
  initialPhotoUrl: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [preferredName, setPreferredName] = useState(initialPreferredName);
  const [photoUrl, setPhotoUrl] = useState(initialPhotoUrl);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    setSaved(false);

    const { error: updateError } = await authClient.updateUser({
      name: name.trim(),
      // B-13: an emptied field is sent as "" so it is actually cleared
      // (undefined meant "leave unchanged", so it could never be removed).
      // Empty strings are treated as absent everywhere they're displayed.
      preferredName: preferredName.trim(),
      image: photoUrl.trim(),
    });

    setSaving(false);

    if (updateError) {
      setError(updateError.message ?? "Couldn't save your details. Try again.");
      return;
    }

    // The session cookie is cached for a few minutes — force a fresh fetch so
    // other pages (e.g. the contact profile) don't show stale identity data.
    await authClient.getSession({ query: { disableCookieCache: true } });
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="settingsName">Your name</Label>
        <Input id="settingsName" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="settingsPreferredName">Preferred name (optional)</Label>
        <Input
          id="settingsPreferredName"
          placeholder="e.g. a nickname visitors can use"
          value={preferredName}
          onChange={(e) => setPreferredName(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="settingsPhotoUrl">Photo link (optional)</Label>
        <Input
          id="settingsPhotoUrl"
          type="url"
          inputMode="url"
          pattern="https://.*"
          title="Use a full https:// link"
          placeholder="https://…"
          value={photoUrl}
          onChange={(e) => setPhotoUrl(e.target.value)}
        />
      </div>

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!name.trim()} loading={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
            <Check className="size-4" aria-hidden />
            Saved
          </span>
        )}
      </div>
    </form>
  );
}
