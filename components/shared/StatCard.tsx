import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Metric tile. With `href` the whole tile links to the list it counts.
 * `compact` stacks icon, value and label on phones so three tiles fit in one
 * row instead of three full-width cards; from `sm` up it matches the default.
 */
export function StatCard({
  icon: Icon,
  label,
  value,
  href,
  tone = "primary",
  hint,
  compact = false,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  href?: string;
  tone?: "primary" | "comm" | "success";
  hint?: string;
  compact?: boolean;
}) {
  const toneClass = {
    primary: "bg-primary-soft text-primary",
    comm: "bg-comm-bg text-comm",
    success: "bg-success-bg text-success",
  }[tone];
  const body = (
    <>
      <div className={cn("flex items-center gap-3", compact && "flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3")}>
        <span className={cn("flex size-9 items-center justify-center rounded-lg", compact && "size-8 sm:size-9", toneClass)}>
          <Icon className="size-4.5" strokeWidth={1.75} aria-hidden />
        </span>
        <p className={cn("text-sm text-muted-foreground", compact && "text-xs leading-tight sm:text-sm")}>{label}</p>
        {href && <ChevronRight className={cn("ml-auto size-4 text-muted-foreground/60", compact && "hidden sm:block")} aria-hidden />}
      </div>
      <p
        className={cn(
          "mt-3 text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums",
          compact && "mt-2 text-2xl sm:mt-3 sm:text-[1.75rem]"
        )}
      >
        {value}
      </p>
      {hint && <p className="meta mt-1.5">{hint}</p>}
    </>
  );
  const cls = cn("surface block p-4 sm:p-5", compact && "p-3");
  return href ? (
    <Link href={href} className={cn(cls, "transition-colors hover:border-primary/30")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
