import Link from "next/link";
import { Logo } from "@/components/shared/Logo";
import { NavAuthActions } from "@/components/site/NavAuthActions";

const NAV_LINKS = [
  { href: "/how-it-works", label: "How It Works" },
  { href: "/for-owners", label: "For Owners" },
  { href: "/stickers", label: "Stickers" },
  { href: "/privacy", label: "Privacy" },
  { href: "/faq", label: "FAQ" },
];

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />

        <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex" aria-label="Main">
          {NAV_LINKS.map(({ href, label }) => (
            <Link key={href} href={href} className="transition-colors hover:text-foreground">
              {label}
            </Link>
          ))}
        </nav>

        <NavAuthActions />
      </div>
    </header>
  );
}
