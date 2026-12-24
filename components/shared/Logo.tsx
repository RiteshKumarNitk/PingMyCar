import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Brand mark: the OwnerPing tile, the QR car with its teal "ping" on navy.
 * It is the same artwork as the app and its phone icon
 * (public/brand/logo-mark.png, made by scripts/generate-icons.mjs).
 * `inverse` outlines it for dark (navy) backgrounds.
 */
export function Logo({
  href = "/",
  compact = false,
  linked = true,
  inverse = false,
}: {
  href?: string;
  compact?: boolean;
  linked?: boolean;
  inverse?: boolean;
}) {
  const inner = (
    <>
      <Image
        src="/brand/logo-mark.png"
        alt=""
        width={32}
        height={32}
        loading="eager"
        className={cn("size-8 shrink-0 rounded-[7px]", inverse && "ring-1 ring-white/20")}
      />
      {!compact && (
        <span className={cn("text-[1.0625rem] font-semibold tracking-tight", inverse && "text-white")}>OwnerPing</span>
      )}
    </>
  );

  if (!linked) {
    return <span className="flex items-center gap-2">{inner}</span>;
  }

  return (
    <Link href={href} className="flex items-center gap-2 rounded-md" aria-label={compact ? "OwnerPing" : "OwnerPing home"}>
      {inner}
    </Link>
  );
}
