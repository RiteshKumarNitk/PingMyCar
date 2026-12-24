"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { CategoryIcon } from "@/components/templates/CategoryIcon";
import { friendlyError } from "@/lib/ui/errors";
import { cn } from "@/lib/utils";
import type { PublicCategory } from "@/lib/templates/rules";

/**
 * The visitor's first message: choose what it's about, choose one of the
 * admin's predefined messages, check the preview, send. Nothing is typed:
 * only the two ids are posted and the server builds the text.
 */
export function StartConversationForm({
  publicToken,
  categories,
  demo = false,
}: {
  publicToken: string;
  /** Active categories this vehicle shows, each with its active messages. */
  categories: PublicCategory[];
  /** Demo QR: the send is simulated here — nothing is posted, no owner is notified. */
  demo?: boolean;
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [messageId, setMessageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The send went through: the button shows ✓ "Sent" while the
  // conversation page loads, so the visitor never wonders whether to resend.
  const [sent, setSent] = useState(false);
  const [demoSent, setDemoSent] = useState(false);

  const category = categories.find((c) => c.id === categoryId) ?? null;
  const message = category?.messages.find((m) => m.id === messageId) ?? null;

  if (demoSent) {
    return (
      <div role="status" className="animate-rise space-y-3 text-center">
        <span className="animate-pop mx-auto flex size-12 items-center justify-center rounded-full bg-success-bg text-success">
          <Check className="size-6" aria-hidden />
        </span>
        <p className="section-title">Demo message ready</p>
        <p className="supporting">
          This was a demo, so nothing was sent. With a real OwnerPing QR, the owner gets a private
          notification and can reply here — without either of you sharing a phone number.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDemoSent(false);
            setCategoryId(null);
            setMessageId(null);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (categories.length === 0) {
    return <p className="supporting text-center">This vehicle isn&apos;t accepting messages right now.</p>;
  }

  function chooseCategory(id: string) {
    if (id === categoryId) return;
    setCategoryId(id);
    setMessageId(null);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!category || !message || sending || sent) return;
    if (demo) {
      setDemoSent(true);
      return;
    }
    setError(null);
    setSending(true);

    let res: Response;
    try {
      res = await fetch("/api/public/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicToken, categoryId: category.id, messageId: message.id }),
      });
    } catch {
      setSending(false);
      setError(friendlyError("network"));
      return;
    }

    if (!res.ok) {
      setSending(false);
      const data = await res.json().catch(() => null);
      setError(friendlyError(res.status, data?.error));
      return;
    }

    const { visitorToken } = await res.json();
    setSent(true);
    // One-shot flag: the conversation page shows the "message sent" success
    // state exactly once, right after this navigation.
    try {
      sessionStorage.setItem("pmc-just-sent", visitorToken);
    } catch {
      // storage unavailable — the banner is cosmetic, don't block the send
    }
    router.push(`/c/${visitorToken}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <fieldset>
        <legend className="section-title">
          What is it about?
          {/* Visual progress only — kept out of the group's accessible name. */}
          {" "}<span className="font-normal whitespace-nowrap text-muted-foreground" aria-hidden>Step 1 of 3</span>
        </legend>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {categories.map((c, i) => {
            const selected = categoryId === c.id;
            const spanFull = categories.length % 2 === 1 && i === categories.length - 1;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => chooseCategory(c.id)}
                aria-pressed={selected}
                className={cn(
                  "press relative flex min-h-19 flex-col items-start gap-2 rounded-xl border p-3.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35",
                  spanFull && "col-span-2 min-h-14 flex-row items-center",
                  selected
                    ? "border-primary bg-primary-soft ring-2 ring-primary/20"
                    : "border-border bg-card hover:border-primary/40"
                )}
              >
                <CategoryIcon icon={c.icon} color={c.color} />
                <span className="min-w-0">
                  <span className="block text-[0.9375rem] font-medium leading-snug text-foreground">{c.name}</span>
                  {c.description && (
                    <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">{c.description}</span>
                  )}
                </span>
                {selected && (
                  <span className="animate-pop absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </fieldset>

      {category && (
        <fieldset key={category.id} className="animate-enter">
          <legend className="section-title">
            Choose a message
            {" "}<span className="font-normal whitespace-nowrap text-muted-foreground" aria-hidden>Step 2 of 3</span>
          </legend>
          <div className="mt-3 space-y-2">
            {category.messages.map((m) => {
              const selected = messageId === m.id;
              return (
                <label
                  key={m.id}
                  className={cn(
                    "press flex w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-[0.9375rem] leading-snug has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/35",
                    selected ? "border-primary bg-primary-soft text-foreground" : "border-border bg-card text-foreground/85 hover:border-primary/40"
                  )}
                >
                  <input
                    type="radio"
                    name="message"
                    value={m.id}
                    checked={selected}
                    onChange={() => {
                      setMessageId(m.id);
                      setError(null);
                    }}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-border"
                    )}
                  >
                    {selected && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  {m.text}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {category && message && (
        <section aria-labelledby="send-preview" className="animate-enter">
          <h2 id="send-preview" className="section-title">
            Check and send
            {" "}<span className="font-normal whitespace-nowrap text-muted-foreground" aria-hidden>Step 3 of 3</span>
          </h2>
          <div className="mt-3 flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-3.5">
            <CategoryIcon icon={category.icon} color={category.color} size="sm" className="mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">The owner gets:</p>
              <p className="mt-0.5 font-medium leading-snug text-foreground">
                {category.name}: {message.text}
              </p>
            </div>
          </div>
        </section>
      )}

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="space-y-3">
        <Button
          type="submit"
          size="lg"
          className={cn("h-14 w-full text-base", sent && "bg-success text-white hover:bg-success disabled:opacity-100")}
          disabled={!message || sent}
          loading={sending && !sent}
        >
          {sent ? (
            <Check key="sent" className="animate-pop" strokeWidth={3} aria-hidden />
          ) : (
            !sending && <Send aria-hidden />
          )}
          {sent ? "Sent" : sending ? "Sending…" : "Send Message"}
        </Button>
        {sent && <span className="sr-only" role="status">Message sent. Opening your conversation…</span>}
        {!message && (
          <p className="meta text-center">{category ? "Choose a message above to continue." : "Choose what it's about to continue."}</p>
        )}
        <p className="flex items-center justify-center gap-1.5 text-center text-[0.9375rem] text-muted-foreground">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          You don&apos;t need to share your phone number or email.
        </p>
      </div>
    </form>
  );
}
