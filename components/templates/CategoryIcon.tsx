import {
  Bell,
  CarFront,
  Check,
  Clock,
  DoorOpen,
  Hand,
  Info,
  KeyRound,
  Lightbulb,
  MessageCircle,
  ShieldAlert,
  Siren,
  SquareParking,
  ThumbsUp,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { IconKey } from "@/lib/templates/icons";
import { cn } from "@/lib/utils";

export const CATEGORY_ICONS: Record<IconKey, LucideIcon> = {
  siren: Siren,
  parking: SquareParking,
  lightbulb: Lightbulb,
  wrench: Wrench,
  alert: TriangleAlert,
  shield: ShieldAlert,
  message: MessageCircle,
  car: CarFront,
  door: DoorOpen,
  key: KeyRound,
  clock: Clock,
  bell: Bell,
  hand: Hand,
  info: Info,
  "thumbs-up": ThumbsUp,
  check: Check,
};

/**
 * A category's icon on a chip of its color. The icon is white on the solid
 * color (colors are checked for 3:1 contrast with white when saved), so it
 * reads the same in light and dark themes.
 */
export function CategoryIcon({
  icon,
  color,
  size = "md",
  className,
}: {
  icon: string | null;
  color: string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const Icon = (icon && CATEGORY_ICONS[icon as IconKey]) || MessageCircle;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg text-white",
        size === "sm" ? "size-6" : "size-9",
        !color && "bg-muted-foreground",
        className
      )}
      style={color ? { backgroundColor: color } : undefined}
    >
      <Icon className={size === "sm" ? "size-3.5" : "size-5"} strokeWidth={2} />
    </span>
  );
}
