"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const LINKS = [
  { href: "/how-it-works", label: "How It Works" },
  { href: "/for-owners", label: "For Owners" },
  { href: "/stickers", label: "Stickers" },
  { href: "/privacy", label: "Privacy" },
  { href: "/faq", label: "FAQ" },
];

/**
 * Mobile menu — closes when a link is tapped, when Escape is pressed, or
 * when the backdrop is tapped. The previous native <details> version stayed
 * open after client-side navigation, covering the new page.
 */
export function MobileMenu({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open ]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className="relative z-50 flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35"
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-navy/20"
          />
          <div
            id="mobile-menu"
            className="absolute right-4 top-16 z-50 mt-2 w-52 rounded-lg border border-border bg-card p-1.5 shadow-md sm:right-6"
          >
            {LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="block rounded-md px-3 py-2 text-sm hover:bg-accent"
              >
                {label}
              </Link>
            ))}
            <div className="my-1 h-px bg-border" />
            {signedIn ? (
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className="block rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-accent"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-3 py-2 text-sm hover:bg-accent"
                >
                  Log In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-accent"
                >
                  Get Your Free QR
                </Link>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
