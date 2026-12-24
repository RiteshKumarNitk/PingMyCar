import type { CategoryUse, TemplatePriority } from "@prisma/client";
import { Bell, Check } from "lucide-react";
import { CategoryIcon } from "@/components/templates/CategoryIcon";
import { alertTitle, lockScreenBody } from "@/lib/templates/rules";
import { cn } from "@/lib/utils";

type PreviewCategory = { name: string; description: string | null; icon: string; color: string; priority: TemplatePriority };
type PreviewMessage = { id: string; text: string; priority: TemplatePriority };

function Phone({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <figure className="w-full max-w-[18rem]">
      <div className="overflow-hidden rounded-[1.75rem] border-[6px] border-navy bg-background shadow-raised">
        <div className="space-y-3 p-3.5">{children}</div>
      </div>
      <figcaption className="meta mt-2 text-center">{caption}</figcaption>
    </figure>
  );
}

/**
 * How the active messages of a category look on a phone: the visitor's QR
 * page and the owner's alert for first messages, the chat for replies. Only
 * enabled messages are shown — the same ones people see.
 */
export function MessagePreview({
  use,
  category,
  messages,
}: {
  use: CategoryUse;
  category: PreviewCategory;
  messages: PreviewMessage[];
}) {
  if (messages.length === 0) {
    return <p className="supporting">Turn on at least one message to see a preview. Until then this category isn&apos;t shown.</p>;
  }
  const first = messages[0]!;

  if (use !== "CONTACT") {
    const owner = use === "OWNER_REPLY";
    return (
      <div className="flex flex-wrap gap-6">
        <Phone caption={owner ? "Owner's reply box (website and app)" : "Visitor's follow-up box"}>
          <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-card px-3 py-2 text-sm">
            {owner ? "Parking: Your car is blocking my vehicle." : "On my way, 2 minutes."}
          </div>
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-sm text-primary-foreground">
            {first.text}
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
            {messages.map((m, i) => (
              <span
                key={m.id}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs",
                  i === 0 ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface-2"
                )}
              >
                {i === 0 && <Check className="size-3" strokeWidth={3} aria-hidden />}
                {m.text}
              </span>
            ))}
          </div>
        </Phone>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-6">
      <Phone caption="Visitor's QR page">
        <p className="text-sm font-semibold">What is it about?</p>
        <div className="flex items-center gap-2.5 rounded-xl border border-primary bg-primary-soft p-2.5">
          <CategoryIcon icon={category.icon} color={category.color} />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{category.name}</span>
            {category.description && <span className="block text-xs text-muted-foreground">{category.description}</span>}
          </span>
        </div>
        <p className="text-sm font-semibold">Choose a message</p>
        <ul className="space-y-1.5">
          {messages.map((m, i) => (
            <li
              key={m.id}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs",
                i === 0 ? "border-primary bg-primary-soft" : "border-border bg-card"
              )}
            >
              <span
                aria-hidden
                className={cn("size-3.5 shrink-0 rounded-full border-2", i === 0 ? "border-primary bg-primary" : "border-border")}
              />
              {m.text}
            </li>
          ))}
        </ul>
      </Phone>

      <Phone caption="Owner's phone alert">
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted-foreground">
            <Bell className="size-3" aria-hidden />
            OwnerPing · now
          </p>
          <p className="mt-1 text-sm font-semibold">{alertTitle(first.priority, "Honda City")}</p>
          <p className="mt-0.5 text-sm text-foreground/80">{lockScreenBody(category.name)}</p>
        </div>
        <p className="meta">
          The lock screen shows the category, never the message (privacy policy). Email shows both.{" "}
          {first.priority !== "NORMAL" && "Urgent alerts name the priority first."}
        </p>
      </Phone>
    </div>
  );
}
