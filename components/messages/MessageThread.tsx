"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Send } from "lucide-react";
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
        <form onSubmit={handleSubmit} className="surface space-y-3 p-3">
          {groups.length === 0 ? (
            <p className="supporting px-1 py-2 text-center">No replies are available right now. Please check back later.</p>
          ) : (
            groups.map((g) => (
              <fieldset key={g.id}>
                <legend className={cn("text-sm font-medium", groups.length === 1 && "sr-only")}>
                  {groups.length === 1 ? "Choose a reply" : g.name}
                </legend>
                <div className="mt-1 flex flex-wrap gap-2 px-0.5 pb-0.5">
                  {g.messages.map((m) => {
                    const selected = messageId === m.id;
                    return (
                      <label
                        key={m.id}
                        className={cn(
                          "press flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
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
                        {selected && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                        {m.text}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))
          )}
          {error && <FormMessage tone="error">{error}</FormMessage>}
          {groups.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              <span className="meta">{messageId ? "Ready to send" : "Choose a reply above"}</span>
              <Button type="submit" disabled={!messageId} loading={sending}>
                {!sending && <Send aria-hidden />}
                {sending ? "Sending…" : "Send reply"}
              </Button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
