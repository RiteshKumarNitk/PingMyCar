import type { Metadata } from "next";
import { LegalPage, LegalSection, OperatorDetails, TextLink } from "@/components/site/LegalPage";
import { business, legalPaths } from "@/lib/business";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "OwnerPing uses only the cookies needed to keep you signed in. No advertising or analytics cookies.",
};

const COOKIES: { name: string; purpose: string; lasts: string }[] = [
  {
    name: "better-auth.session_token",
    purpose: "Keeps you signed in to your owner account.",
    lasts: "Up to 30 days, or until you sign out",
  },
  {
    name: "better-auth.dont_remember",
    purpose: "Set only when a sign-in should end when you close the browser.",
    lasts: "Until you close the browser",
  },
  {
    name: "Sign-in safety cookies",
    purpose: "Protect the “Continue with Google” step against forged sign-in requests.",
    lasts: "A few minutes, during sign-in only",
  },
];

export default function CookiePolicyPage() {
  const { productName } = business;
  return (
    <LegalPage title="Cookie Policy">
      <LegalSection title="Only necessary cookies">
        <p>
          {productName} uses cookies only to sign you in and keep you signed in. We don&apos;t use advertising,
          analytics or tracking cookies, and we don&apos;t let other companies set cookies through our site. Because
          these cookies are needed for the service to work, there is no cookie banner to accept or refuse them.
        </p>
        <p>
          Visitors who send a message without an account get no cookies from us. In the {productName} app, your sign-in
          is kept in the phone&apos;s secure storage instead of cookies.
        </p>
      </LegalSection>

      <LegalSection title="The cookies we use">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-foreground">
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Cookie
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  What it does
                </th>
                <th scope="col" className="py-2 font-semibold">
                  How long it lasts
                </th>
              </tr>
            </thead>
            <tbody>
              {COOKIES.map((c) => (
                <tr key={c.name} className="border-b border-border/60 align-top last:border-b-0">
                  <td className="py-2 pr-4 font-mono text-xs text-foreground">{c.name}</td>
                  <td className="py-2 pr-4">{c.purpose}</td>
                  <td className="py-2">{c.lasts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>On the live site these names start with &ldquo;__Secure-&rdquo;, which means they are only sent over HTTPS.</p>
      </LegalSection>

      <LegalSection title="Other browser storage">
        <p>
          After a visitor sends a message, the page briefly remembers it in the browser tab (session storage) to show a
          &ldquo;sent&rdquo; confirmation, then removes it. Nothing else is stored in your browser.
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can delete cookies in your browser settings at any time; you will be signed out. Blocking these cookies
          stops owner sign-in from working, but visitors can still send messages. More about your data is in our{" "}
          <TextLink href={legalPaths.privacy}>Privacy Policy</TextLink>.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <OperatorDetails />
      </LegalSection>
    </LegalPage>
  );
}
