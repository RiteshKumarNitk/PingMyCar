"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, ChevronDown, ChevronUp, Lock, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { friendlyError } from "@/lib/ui/errors";
import { cn } from "@/lib/utils";
import type { PublicCategory } from "@/lib/templates/rules";

type Message = {
  senderType: "VISITOR" | "OWNER";
  body: string;
  createdAt: string | Date;
  /**
   * Whether the other side has opened this message: on the visitor view for
   * visitor messages (U-09), on the owner view for owner replies.
   */
  seen?: boolean;
};

function formatTime(value: string | Date) {
  const d = new Date(value);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/**
 * Whether this viewer hid the suggested replies. Kept for the browser
 * session, as the app keeps it until it closes: a new visit starts with the
 * suggestions shown.
 */
const SUGGESTIONS_HIDDEN_KEY = "pmc-reply-suggestions-hidden";

export function MessageThread({
  submitUrl,
  messages,
  viewerRole,
  closed,
  closedLabel = "This conversation has ended.",
  replyOptions,
  pollMs = 15000,
  onSent,
}: {
  /** Where a new reply is POSTed — the public visitor route or the owner route. */
  submitUrl: string;
  messages: Message[];
  /** Which senderType renders as "my own message" (right-aligned, primary color). */
  viewerRole: "VISITOR" | "OWNER";
  closed: boolean;
  closedLabel?: string;
  /**
   * The admin's predefined replies for this viewer. Replies are chosen,
   * never typed: only the chosen message's id is posted.
   */
  replyOptions: PublicCategory[];
  /** How often to refresh while the page is open (0 disables). */
  pollMs?: number;
  /**
   * Called after a reply is accepted. Client-fetched threads (the visitor
   * page) pass their own reload here; otherwise the server page is refreshed.
   */
  onSent?: () => void;
}) {
  const router = useRouter();
  const [messageId, setMessageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const groups = replyOptions.filter((c) => c.messages.length > 0);
  const chosen = groups.flatMap((g) => g.messages).find((m) => m.id === messageId) ?? null;
  const suggestionsId = useId();
  const [hidden, setHidden] = useState(false);
  // Only a "Show" fades the suggestions in; the first paint doesn't move.
  const [revealed, setRevealed] = useState(false);
  // Messages on screen at mount open still; ones that arrive later (a poll,
  // or this viewer's own send) rise in. Keys are indexes and messages are
  // append-only, so each one mounts — and animates — exactly once.
  const [initialCount] = useState(messages.length);
  const otherLabel = viewerRole === "OWNER" ? "Visitor" : "Owner";
  // "Seen" goes under the viewer's latest own message only, like most chat apps.
  let lastOwnIndex = -1;
  messages.forEach((m, i) => {
    if (m.senderType === viewerRole) lastOwnIndex = i;
  });

  // Light polling: picks up replies without any websocket machinery.
  // Paused while the tab is hidden — background polls are wasted requests.
  useEffect(() => {
    if (!pollMs || closed) return;
    const id = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, pollMs);
    return () => clearInterval(id);
  }, [pollMs, closed, router]);

  // Read after mount: the server render always has the suggestions shown.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SUGGESTIONS_HIDDEN_KEY) === "1") setHidden(true);
    } catch {
      // storage unavailable: the suggestions stay shown
    }
  }, []);

  function showSuggestions(show: boolean) {
    setHidden(!show);
    setRevealed(show);
    try {
      if (show) sessionStorage.removeItem(SUGGESTIONS_HIDDEN_KEY);
      else sessionStorage.setItem(SUGGESTIONS_HIDDEN_KEY, "1");
    } catch {
      // storage unavailable: the choice lasts until the page closes
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending || !messageId) return;
    setError(null);
    setSending(true);

    let res: Response;
    try {
      res = await fetch(submitUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }),
      });
    } catch {
      setSending(false);
      setError(friendlyError("network"));
      return;
    }

    setSending(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(friendlyError(res.status, data?.error));
      return;
    }

    setMessageId(null);
    if (onSent) onSent();
    else router.refresh();
  }

  return (
    <div className="space-y-5">
      <ol role="log" aria-label="Messages" className="space-y-3">
        {messages.map((m, i) => {
          const mine = m.senderType === viewerRole;
          return (
            <li
              key={i}
              className={cn("flex flex-col", mine ? "items-end" : "items-start", i >= initialCount && "animate-rise")}
            >
              {!mine && (i === 0 || messages[i - 1].senderType !== m.senderType) && (
                <span className="meta mb-1 px-1">{otherLabel}</span>
              )}
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-2.5 text-[0.9375rem] leading-relaxed",
                  mine
                    ? "rounded-br-md bg-primary text-primary-foreground"
                    : "rounded-bl-md border border-border bg-card text-foreground"
                )}
              >
                <p className="whitespace-pre-wrap wrap-break-word">{m.body}</p>
              </div>
              <time dateTime={new Date(m.createdAt).toISOString()} className="meta mt-1 px-1">
                {mine ? "You · " : ""}
                {formatTime(m.createdAt)}
                {i === lastOwnIndex && m.seen !== undefined && (
                  <span className={cn("transition-colors duration-200", m.seen && "font-medium text-success")}>
                    {m.seen ? " · Seen" : " · Delivered"}
                  </span>
                )}
              </time>
            </li>
          );
        })}
      </ol>

      {closed ? (
        <p className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-center text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" aria-hidden />
          {closedLabel}
        </p>
      ) : (
        <form onSubmit={handleSubmit} aria-label="Reply" className="surface p-3">
          {groups.length === 0 ? (
            <p className="supporting px-1 py-2 text-center">No replies are available right now. Please check back later.</p>
          ) : (
            <>
              {/* The admin's replies in one row that scrolls sideways, so a
                  long list never pushes the conversation off the screen. */}
              <div id={suggestionsId} hidden={hidden} className={cn(revealed && "animate-enter")}>
                <div className="flex items-center justify-between gap-2 pl-1">
                  <span className="text-sm font-medium text-muted-foreground">Suggested replies</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-expanded
                    aria-controls={suggestionsId}
                    aria-label="Hide suggested replies"
                    onClick={() => showSuggestions(false)}
                    className="text-muted-foreground"
                  >
                    Hide
                    <ChevronDown aria-hidden />
                  </Button>
                </div>
                <div className="-mx-3 flex gap-2 overflow-x-auto overscroll-x-contain px-3 pt-1.5 pb-3 [scrollbar-width:thin]">
                  {groups.map((g) => (
                    <fieldset key={g.id} className="flex shrink-0 items-center gap-2">
                      <legend className="sr-only">{groups.length === 1 ? "Choose a reply" : g.name}</legend>
                      {groups.length > 1 && (
                        <span aria-hidden className="meta shrink-0 pl-1">
                          {g.name}
                        </span>
                      )}
                      {g.messages.map((m) => {
                        const selected = messageId === m.id;
                        return (
                          <label
                            key={m.id}
                            title={m.text}
                            className={cn(
                              // relative: keeps the hidden radio inside its chip as the row scrolls.
                              "press relative flex max-w-[min(18rem,68vw)] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                              selected
                                ? "border-primary bg-primary-soft font-medium text-primary"
                                : "border-border bg-surface-2 text-foreground hover:border-primary hover:text-primary"
                            )}
                          >
                            <input
                              type="radio"
                              name="reply"
                              value={m.id}
                              checked={selected}
                              onChange={() => {
                                setMessageId(m.id);
                                setError(null);
                              }}
                              className="sr-only"
                            />
                            {selected && <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden />}
                            <span className="truncate">{m.text}</span>
                          </label>
                        );
                      })}
                    </fieldset>
                  ))}
                </div>
              </div>

              {/* The chosen reply in full, and Send. While the suggestions are
                  hidden, the bar brings them back. */}
              <div className="flex items-center gap-2">
                {hidden ? (
                  <button
                    type="button"
                    aria-expanded={false}
                    aria-controls={suggestionsId}
                    onClick={() => showSuggestions(true)}
                    className={cn(
                      "flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-3xl border bg-background px-4 py-2 text-left text-[0.9375rem] leading-snug press outline-none hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/35",
                      chosen ? "border-primary/55" : "border-border"
                    )}
                  >
                    <ReplyIcon chosen={!!chosen} />
                    <span className={cn("line-clamp-2 flex-1", !chosen && "text-muted-foreground")}>
                      {chosen?.text ?? "Choose a reply"}
                    </span>
                    <ChevronUp className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                ) : (
                  <div className={cn("flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-3xl border bg-background px-4 py-2 text-left text-[0.9375rem] leading-snug", chosen ? "border-primary/55" : "border-border")}>
                    <ReplyIcon chosen={!!chosen} />
                    <span className={cn("line-clamp-2 flex-1", !chosen && "text-muted-foreground")}>
                      {chosen?.text ?? "Pick a reply above"}
                    </span>
                  </div>
                )}
                <Button
                  type="submit"
                  size="icon-lg"
                  aria-label="Send reply"
                  title="Send reply"
                  disabled={!messageId}
                  loading={sending}
                  className="rounded-full disabled:bg-surface-2 disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none"
                >
                  {!sending && <Send aria-hidden />}
                </Button>
              </div>
            </>
          )}
          {error && (
            <FormMessage tone="error" className="mt-2">
              {error}
            </FormMessage>
          )}
        </form>
      )}
    </div>
  );
}

/** A tick once a reply is chosen; a speech bubble before. */
function ReplyIcon({ chosen }: { chosen: boolean }) {
  return chosen ? (
    <CheckCircle2 className="size-[18px] shrink-0 text-primary" aria-hidden />
  ) : (
    <MessageCircle className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
  );
}
