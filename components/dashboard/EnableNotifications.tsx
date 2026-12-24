"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { testNotificationMessage } from "@/lib/notifications/testMessage";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

type Status = "checking" | "unsupported" | "off" | "granted" | "denied" | "error";

/** Sends a test alert to all of the owner's devices and says what happened. */
function TestNotificationButton() {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function send() {
    if (sending) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch("/api/devices/test", { method: "POST" });
      if (res.status === 429) setResult("Too many tests. Try again in a few minutes.");
      else if (!res.ok) setResult("Couldn't send a test. Try again.");
      else setResult(testNotificationMessage(await res.json()));
    } catch {
      setResult("Couldn't send a test. Check your connection and try again.");
    }
    setSending(false);
  }

  return (
    <>
      <Button size="sm" variant="outline" loading={sending} onClick={send}>
        Send a test notification
      </Button>
      <p role="status" className="basis-full text-sm text-muted-foreground empty:hidden">
        {result}
      </p>
    </>
  );
}

/**
 * Browser notification status and the button to turn them on. [showTest]
 * adds "Send a test notification" once they are on (the profile page).
 */
export function EnableNotifications({ showTest = false }: { showTest?: boolean }) {
  const [status, setStatus] = useState<Status>("checking");
  const [loading, setLoading] = useState(false);

  // Re-runnable: after the owner unblocks notifications in browser settings,
  // "Check again" picks up the new permission without a reload.
  const check = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      setStatus("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }
    if (Notification.permission === "granted") {
      // Permission alone doesn't mean this browser has an active push
      // subscription — check for one before hiding the banner.
      try {
        const registration = await navigator.serviceWorker.getRegistration("/sw.js");
        const existing = await registration?.pushManager.getSubscription();
        setStatus(existing ? "granted" : "off");
      } catch {
        setStatus("off");
      }
      return;
    }
    setStatus("off");
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  async function enable() {
    setLoading(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        setLoading(false);
        return;
      }

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        setStatus("error");
        setLoading(false);
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      setStatus(res.ok ? "granted" : "error");
    } catch {
      setStatus("error");
    }
    setLoading(false);
  }

  if (status === "checking" || status === "unsupported") return null;

  if (status === "granted") {
    const on = (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <BellRing className="size-4 text-success" aria-hidden />
        Browser notifications on
      </span>
    );
    if (!showTest) return on;
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {on}
        <TestNotificationButton />
      </div>
    );
  }

  if (status === "denied") {
    return (
      <div className="rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-sm text-foreground/80">
            <BellOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            Notifications are blocked for this site, so you won&apos;t be alerted to new messages.
          </p>
          <Button size="sm" variant="outline" onClick={check} className="self-start sm:self-auto">
            Check again
          </Button>
        </div>
        <details className="group mt-2 pl-6.5 text-sm text-muted-foreground">
          <summary className="cursor-pointer font-medium text-primary hover:underline">How to turn them on</summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>
              <span className="font-medium text-foreground/80">Chrome, Edge, Android:</span> tap the icon left of the
              address bar → Site settings / Permissions → Notifications → Allow.
            </li>
            <li>
              <span className="font-medium text-foreground/80">Firefox:</span> click the icon left of the address bar
              and clear the blocked Notifications permission.
            </li>
            <li>
              <span className="font-medium text-foreground/80">Safari (Mac):</span> Safari → Settings → Websites →
              Notifications → set this site to Allow.
            </li>
            <li>
              <span className="font-medium text-foreground/80">iPhone / iPad:</span> add this site to your Home Screen
              (Share → Add to Home Screen), open it from there, then enable notifications.
            </li>
          </ul>
          <p className="mt-2">Then come back and press Check again.</p>
        </details>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-comm/25 bg-comm-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2.5 text-sm text-foreground/80">
        <Bell className="mt-0.5 size-4 shrink-0 text-comm" aria-hidden />
        {status === "error"
          ? "Couldn't enable notifications. Try again."
          : "Get notified in your browser when someone messages you."}
      </p>
      <Button size="sm" variant="outline" loading={loading} onClick={enable} className="self-start sm:self-auto">
        {loading ? "Enabling…" : "Enable notifications"}
      </Button>
    </div>
  );
}
