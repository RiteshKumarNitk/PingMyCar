import type { Metadata } from "next";
import { Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { business, legalPaths, mailto, postalAddress, registeredOffice, tel } from "@/lib/business";
import { TextLink } from "@/components/site/LegalPage";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get help with OwnerPing: email, phone, postal address and the Grievance Officer.",
};

const linkButton =
  "inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function ContactPage() {
  const { contact, legal, grievanceOfficer } = business;
  return (
    <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      <div className="text-center">
        <p className="eyebrow">Contact</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight">Need help?</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Questions about your account, your QR code, or a message you received: we&apos;re here.
        </p>
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4 text-primary" aria-hidden />
              Email support
            </CardTitle>
            <CardDescription>
              We reply within {legal.supportReplyBusinessDays} business day.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <a href={mailto(contact.supportEmail)} className={`${linkButton} break-all`}>
              {contact.supportEmail}
            </a>
          </CardContent>
        </Card>

        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Phone className="h-4 w-4 text-primary" aria-hidden />
              Call us
            </CardTitle>
            <CardDescription>For urgent account problems.</CardDescription>
          </CardHeader>
          <CardContent>
            <a href={tel()} className={linkButton}>
              {contact.phoneDisplay}
            </a>
          </CardContent>
        </Card>

        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-primary" aria-hidden />
              Postal address
            </CardTitle>
            <CardDescription>{business.operator.name}</CardDescription>
          </CardHeader>
          <CardContent>
            <address className="text-sm not-italic leading-relaxed text-muted-foreground">{postalAddress()}</address>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Registered office: {registeredOffice()}. CIN {business.operator.cin}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
              Grievance Officer
            </CardTitle>
            <CardDescription>
              {grievanceOfficer.name}. Acknowledged within {legal.grievanceAcknowledgeHours} hours, resolved within{" "}
              {legal.grievanceResolveDays} days.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <TextLink href={mailto(grievanceOfficer.email)}>{grievanceOfficer.email}</TextLink>
          </CardContent>
        </Card>
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Business and partnership enquiries:{" "}
        <TextLink href={mailto(contact.salesEmail)}>{contact.salesEmail}</TextLink>. Want to delete your account?{" "}
        <TextLink href={legalPaths.deleteAccount}>Here&apos;s how</TextLink>.
      </p>
    </section>
  );
}
