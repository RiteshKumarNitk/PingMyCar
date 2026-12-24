import { Siren, TriangleAlert } from "lucide-react";
import type { TemplatePriority } from "@prisma/client";
import { cn } from "@/lib/utils";

/** "Emergency" / "Urgent" label next to a conversation's topic; nothing for normal ones. */
export function PriorityBadge({ priority, className }: { priority: TemplatePriority; className?: string }) {
  if (priority === "NORMAL") return null;
  const emergency = priority === "EMERGENCY";
  const Icon = emergency ? Siren : TriangleAlert;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        emergency ? "bg-destructive/12 text-destructive" : "bg-warning-bg text-warning",
        className
      )}
    >
      <Icon className="size-3" aria-hidden />
      {emergency ? "Emergency" : "Urgent"}
    </span>
  );
}
