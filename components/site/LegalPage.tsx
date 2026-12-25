import Link from "next/link";
import { business, effectiveDateLabel, legalPaths, mailto, postalAddress, registeredOffice, tel } from "@/lib/business";

/**
 * Shared layout for the legal pages (privacy, terms, refunds, shipping,
 * cookies, delete account). Every business detail comes from
 * config/business.json through lib/business.ts.
 */
export function LegalPage({
  title,
  eyebrow = "Legal",
  intro,
  children,
}: {
  title: string;
  eyebrow?: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-3 text-4xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">Effective {effectiveDateLabel()}</p>
      {intro ? <div className="mt-6 space-y-3 text-base leading-relaxed text-muted-foreground">{intro}</div> : null}
      <div className="mt-6">{children}</div>
      <LegalNav />
    </section>
  );
}

export function LegalSection({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-24 border-b border-border py-8 last:border-b-0">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  const className = "font-medium text-primary underline-offset-4 hover:underline";
  return href.startsWith("/") ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

/** Operator identity and contact routes, as one block. */
export function OperatorDetails() {
  return (
    <ul>
      <li>
        <strong>Operator:</strong> {business.operator.name} (CIN {business.operator.cin})
      </li>
      <li>
        <strong>Registered office:</strong> {registeredOffice()}
      </li>
      <li>
        <strong>Office and postal address:</strong> {postalAddress()}
      </li>
      <li>
        <strong>Email:</strong>{" "}
        <TextLink href={mailto(business.contact.supportEmail)}>{business.contact.supportEmail}</TextLink>
      </li>
      <li>
        <strong>Phone:</strong> <TextLink href={tel()}>{business.contact.phoneDisplay}</TextLink>
      </li>
    </ul>
  );
}

/** The Grievance Officer block required by Indian IT and data-protection rules. */
export function GrievanceOfficer() {
  const g = business.grievanceOfficer;
  return (
    <>
      <ul>
        <li>
          <strong>Grievance Officer:</strong> {g.name}
        </li>
        <li>
          <strong>Email:</strong> <TextLink href={mailto(g.email)}>{g.email}</TextLink>
        </li>
        <li>
          <strong>Phone:</strong> <TextLink href={tel()}>{g.phoneDisplay}</TextLink>
        </li>
        <li>
          <strong>Address:</strong> {postalAddress()}
        </li>
      </ul>
      <p>
        We acknowledge a complaint within {business.legal.grievanceAcknowledgeHours} hours and aim to resolve it
        within {business.legal.grievanceResolveDays} days of receiving it.
      </p>
    </>
  );
}

const NAV: { href: string; label: string }[] = [
  { href: legalPaths.privacy, label: "Privacy Policy" },
  { href: legalPaths.terms, label: "Terms & Conditions" },
  { href: legalPaths.refunds, label: "Refund & Cancellation" },
  { href: legalPaths.shipping, label: "Shipping & Delivery" },
  { href: legalPaths.cookies, label: "Cookie Policy" },
  { href: legalPaths.deleteAccount, label: "Delete your account" },
  { href: legalPaths.contact, label: "Contact us" },
];

function LegalNav() {
  return (
    <nav aria-label="Legal pages" className="mt-10 rounded-xl border border-border bg-muted/40 p-5">
      <h2 className="text-sm font-semibold">More policies</h2>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {NAV.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
