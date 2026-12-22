import type { ReactNode } from "react";
import Link from "next/link";
import type { StickerLang } from "@/lib/qr/sticker-copy";
import { cn } from "@/lib/utils";

const OPTIONS: { lang: StickerLang; label: ReactNode }[] = [
  { lang: "en", label: "English" },
  { lang: "hi", label: <><span lang="hi">हिंदी</span> + English</> },
];

/**
 * Sticker language switch. Plain links (`?lang=hi`), so it works without
 * JavaScript and the choice survives a reload or a shared link. The QR is
 * the same in both languages; only the printed wording changes.
 */
export function StickerLangToggle({ lang, basePath }: { lang: StickerLang; basePath: string }) {
  return (
    <nav aria-label="Sticker language" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Sticker language:</span>
      <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
        {OPTIONS.map((o) => {
          const active = o.lang === lang;
          return (
            <Link
              key={o.lang}
              href={o.lang === "en" ? basePath : `${basePath}?lang=${o.lang}`}
              aria-current={active ? "page" : undefined}
              scroll={false}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {o.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
