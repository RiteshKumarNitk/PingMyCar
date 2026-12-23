import Link from "next/link";
import { Logo } from "@/components/shared/Logo";
import { business, legalPaths, mailto, postalAddress, tel } from "@/lib/business";

export function Footer() {
  return (
    <footer className="bg-navy text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
        <div>
          <div className="[&_span]:text-white">
            <Logo />
          </div>
          <p className="mt-3 max-w-xs text-sm text-slate-400">
            Private communication for vehicles.
          </p>
        </div>

        <nav aria-label="Product">
          <h3 className="text-sm font-semibold text-white">Product</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/how-it-works" className="hover:text-white">
                How It Works
              </Link>
            </li>
            <li>
              <Link href="/for-owners" className="hover:text-white">
                For Owners
              </Link>
            </li>
            <li>
              <Link href="/stickers" className="hover:text-white">
                Stickers
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-white">
                FAQ
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Privacy and legal">
          <h3 className="text-sm font-semibold text-white">Legal</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              // U-07: the explainer, distinct from the legal policy below.
              { href: "/privacy", label: "How privacy works" },
              { href: legalPaths.privacy, label: "Privacy Policy" },
              { href: legalPaths.terms, label: "Terms & Conditions" },
              { href: legalPaths.refunds, label: "Refund & Cancellation" },
              { href: legalPaths.shipping, label: "Shipping & Delivery" },
              { href: legalPaths.cookies, label: "Cookie Policy" },
              { href: legalPaths.deleteAccount, label: "Delete account" },
            ].map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Support">
          <h3 className="text-sm font-semibold text-white">Support</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href={legalPaths.contact} className="hover:text-white">
                Contact us
              </Link>
            </li>
            <li>
              <a href={mailto(business.contact.supportEmail)} className="break-all hover:text-white">
                {business.contact.supportEmail}
              </a>
            </li>
            <li>
              <a href={tel()} className="hover:text-white">
                {business.contact.phoneDisplay}
              </a>
            </li>
            <li>
              <Link href={`${legalPaths.privacy}#grievance-officer`} className="hover:text-white">
                Grievance Officer
              </Link>
            </li>
          </ul>
          <address className="mt-4 max-w-xs text-xs not-italic leading-relaxed text-slate-400">
            {business.operator.name}, {postalAddress()}
          </address>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-sm text-slate-400 sm:px-6">
          <span>
            © {new Date().getFullYear()} {business.productName}. Operated by {business.operator.name}. Developed by{" "}
            <a
              href={business.operator.developerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-white"
            >
              {business.operator.developerBrand}
            </a>
          </span>
          {/* Deliberately subtle: staff entry point, not a public CTA. The
              /admin routes remain fully protected server-side. */}
          <Link href="/admin" className="text-xs text-slate-500 transition-colors hover:text-slate-300">
            Admin Login
          </Link>
        </div>
      </div>
    </footer>
  );
}
