import { cn } from "@/lib/utils";

/**
 * A registration number styled like a number plate — the same chip as the
 * app's PlateChip (mobile/lib/ui/components/vehicle_card.dart): Inter
 * semibold, capitals, wide tracking, tabular digits, 6px corners, hairline
 * border. The plate is the vehicle's identity, so it looks the same on every
 * screen that shows it.
 */
export function PlateChip({
  number,
  size = "sm",
  className,
}: {
  number: string;
  /** sm: lists and headers. md: the visitor page's vehicle card. */
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[6px] border border-foreground/15 bg-surface-2 font-semibold uppercase tracking-[0.12em] text-foreground tabular-nums",
        size === "md" ? "px-2 py-0.5 text-[0.8125rem]" : "px-1.5 py-0.5 text-xs",
        className
      )}
    >
      {number}
    </span>
  );
}
