"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Bookmark, Check, CheckCircle2, Copy, Lock } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { ErrorState } from "@/components/shared/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/badge";
import { MessageThread } from "@/components/messages/MessageThread";
import { ReportConversationLink } from "@/components/public/ReportConversationLink";
import type { PublicCategory } from "@/lib/templates/rules";

type ConversationData = {
  vehicleName: string | null;
  status: string;
  messages: { senderType: "VISITOR" | "OWNER"; body: string; createdAt: string; seen?: boolean }[];
  /** True once the owner got a reminder and still hasn't replied. */
  ownerReminded?: boolean;
  /** The follow-ups the visitor can send (empty once the thread is closed). */
  replyOptions?: PublicCategory[];
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-auto visitor-readable flex min-h-dvh flex-col bg-background">
      <header className="bg-navy">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
          <Logo linked={false} inverse />
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/70">
            <Lock className="size-3" aria-hidden />
            Private conversation
          </span>
        </div>
      </header>
      {children}
    </div>
  );
}

/**
 * U-02: one-tap way to keep the conversation link. Copies the current URL;
 * falls back to the share sheet where the clipboard API is unavailable
 * (e.g. some in-app browsers opened from a QR scanner).
 */
function CopyLinkButton() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function handleClick() {
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setState("copied");
      } else if (navigator.share) {
        await navigator.share({ title: "My OwnerPing conversation", url });
        setState("idle");
        return;
      } else {
        setState("failed");
      }
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2500);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {state === "copied" ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Copy the address bar" : "Copy link"}
      </span>
    </button>
  );
}

/**
 * The visitor's private conversation. Client component so it can poll GET
 * /api/public/conversations/<token> for the owner's replies without any
 * websocket machinery.
 */
export function VisitorConversation({ visitorToken }: { visitorToken: string }) {
  const [data, setData] = useState<ConversationData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One-shot success state, set by the contact form right before navigating here.
  const [justSent, setJustSent] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("pmc-just-sent") === visitorToken) {
        setJustSent(true);
        sessionStorage.removeItem("pmc-just-sent");
      }
    } catch {
      // storage unavailable — skip the banner
    }
  }, [visitorToken]);

  // Polling (PF-05): every 10 s while the tab is visible, paused while it is
  // hidden (resumes with an immediate refresh), and backing off up to 60 s
  // while requests fail so a flaky connection isn't hammered.
  const mounted = useRef(true);
  const failures = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/conversations/${visitorToken}`, { cache: "no-store" });
      if (!mounted.current) return;
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (!res.ok) {
        failures.current += 1;
        setError("Couldn't load new messages. We'll keep trying.");
        return;
      }
      const next = (await res.json()) as ConversationData;
      if (!mounted.current) return;
      failures.current = 0;
      setData(next);
      setError(null);
    } catch {
      if (!mounted.current) return;
      failures.current += 1;
      setError("You appear to be offline. We'll reconnect automatically.");
    }
  }, [visitorToken]);

  useEffect(() => {
    mounted.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const delay = Math.min(10_000 * 2 ** failures.current, 60_000);
      timer = setTimeout(async () => {
        await load();
        schedule();
      }, delay);
    };

    const onVisibility = () => {
      if (document.hidden) {
        clearTimeout(timer);
      } else {
        void load().then(schedule);
      }
    };

    void load().then(schedule);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      mounted.current = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load]);

  if (notFound) {
    return (
      <Shell>
        <ErrorState
          kind={404}
          title="Conversation not found"
          description="This link may be wrong, or the conversation may have been removed."
        />
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <main className="mx-auto w-full max-w-md space-y-4 px-4 py-6" aria-busy="true" aria-label="Loading your conversation">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-7 w-52" />
          <Skeleton className="ml-auto h-16 w-3/4 rounded-2xl" />
          <Skeleton className="h-12 w-2/3 rounded-2xl" />
        </main>
      </Shell>
    );
  }

  const closed = data.status !== "OPEN";
  const reminded = Boolean(data.ownerReminded) && !closed && !data.messages.some((m) => m.senderType === "OWNER");

  return (
    <Shell>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow truncate">{data.vehicleName ?? "Private message"}</p>
            <h1 className="page-title mt-1">Your conversation</h1>
          </div>
          <StatusBadge
            status={data.status === "BLOCKED" ? "blocked" : closed ? "closed" : "open"}
            className="mt-1"
          />
        </div>

        {justSent && (
          <div role="status" className="animate-rise mt-5 flex items-start gap-3 rounded-xl bg-success-bg px-4 py-3">
            <CheckCircle2 className="check-draw mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-success">Message sent</p>
              <p className="mt-0.5 text-sm text-foreground/75">
                The owner has been notified. Your personal contact details were not shared.
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-sm text-muted-foreground">
          <Bookmark className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="flex-1">Bookmark or save this link — it&apos;s the only way back to your conversation.</p>
          <CopyLinkButton />
        </div>

        <div role="status" className="mt-3 empty:mt-0">
          {reminded && (
            <p className="animate-rise flex items-start gap-2 rounded-lg bg-comm-bg px-3 py-2.5 text-sm text-foreground/80">
              <BellRing className="mt-0.5 size-4 shrink-0 text-comm" aria-hidden />
              <span>No reply yet, so we sent the owner a reminder.</span>
            </p>
          )}
        </div>

        <div className="mt-6">
          {error && (
            <p role="status" className="meta mb-4 text-center">
              {error}
            </p>
          )}
          <MessageThread
            submitUrl={`/api/public/conversations/${visitorToken}`}
            viewerRole="VISITOR"
            messages={data.messages}
            closed={closed}
            replyOptions={data.replyOptions ?? []}
            // This page fetches its own data: reload it right after a send
            // instead of refreshing the server tree on a timer.
            pollMs={0}
            onSent={load}
          />
        </div>

        <div className="mt-10">
          <ReportConversationLink visitorToken={visitorToken} />
        </div>
      </main>
    </Shell>
  );
}
