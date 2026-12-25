import type { Metadata } from "next";
import { PageCta } from "@/components/site/PageCta";
import { GrievanceOfficer, LegalPage, LegalSection, OperatorDetails, TextLink } from "@/components/site/LegalPage";
import { business, legalPaths } from "@/lib/business";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The rules for using OwnerPing: accounts, acceptable use, messages, liability and disputes.",
};

export default function TermsPage() {
  const { legal, productName } = business;
  return (
    <>
      <LegalPage
        title="Terms & Conditions"
        intro={
          <p>
            These terms are an agreement between you and {business.operator.name}, who operates {productName}. By
            using the website or the app you accept them. If you don&apos;t agree, please don&apos;t use{" "}
            {productName}.
          </p>
        }
      >
        <LegalSection title="The service">
          <p>
            {productName} gives a vehicle a QR code. Anyone who scans it can send the owner a message without seeing the
            owner&apos;s phone number or email, and the owner can reply. {productName} is free to use; we don&apos;t sell
            anything in the website or the app. See our{" "}
            <TextLink href={legalPaths.refunds}>Refund & Cancellation Policy</TextLink>.
          </p>
        </LegalSection>

        <LegalSection title="Who can use it">
          <ul>
            <li>You must be {legal.minimumAge} or older to create an owner account.</li>
            <li>One person per account. You sign in with your own Google account and keep it secure.</li>
            <li>Register only vehicles you own or are allowed to manage.</li>
          </ul>
        </LegalSection>

        <LegalSection title="Your responsibilities">
          <ul>
            <li>Keep your vehicle details accurate and lawful.</li>
            <li>Place stickers where local vehicle and road-safety rules allow.</li>
            <li>You are responsible for which messages you send, and for the details you choose to make public.</li>
          </ul>
        </LegalSection>

        <LegalSection title="What is not allowed">
          <ul>
            <li>Harassing, threatening, stalking, defaming or impersonating anyone.</li>
            <li>Spam, advertising, scams, or collecting other people&apos;s personal data.</li>
            <li>Content that is illegal, obscene, hateful, or that harms children.</li>
            <li>Attaching a QR code to a vehicle that isn&apos;t yours, or copying someone else&apos;s QR code.</li>
            <li>Breaking, overloading or probing the service, or getting around its limits.</li>
          </ul>
          <p>
            We may limit, block or remove content, conversations, QR codes or accounts that break these rules, and we
            may report illegal activity to the authorities.
          </p>
        </LegalSection>

        <LegalSection title="Messages and moderation">
          <p>
            Messages can&apos;t be typed. Visitors and owners pick from a list of messages that we write. You decide
            which message to send and when, and you are responsible for that choice. Owners and visitors can block and
            report conversations. Moderators review reports and may read a reported conversation to do so. To report
            misuse, use the report option or contact the Grievance Officer below.
          </p>
        </LegalSection>

        <LegalSection title="Not an emergency service">
          <p>
            {productName} doesn&apos;t guarantee that a message or notification arrives, or how fast. Never rely on it in
            an emergency: call 112 in India, or your local emergency number.
          </p>
        </LegalSection>

        <LegalSection title="Your content and our name">
          <p>
            You keep the rights to the details you add, such as your vehicle details. You let us store and show them
            only to run the service. The{" "}
            {productName} name, logo and design belong to us; you may print your own stickers but not use our brand for
            anything else without permission.
          </p>
        </LegalSection>

        <LegalSection title="Ending your account">
          <p>
            You can delete your account at any time (
            <TextLink href={legalPaths.deleteAccount}>how account deletion works</TextLink>). We may suspend or close an
            account that breaks these terms or the law, or to protect other users; where it is safe to do so, we will
            tell you why.
          </p>
        </LegalSection>

        <LegalSection title="No warranty and limits of liability">
          <p>
            We work to keep {productName} available and safe, but it is provided &ldquo;as is&rdquo; and &ldquo;as
            available&rdquo;. To the extent the law allows, we are not liable for indirect or consequential loss, for
            messages that arrive late or not at all, or for what other users do. Nothing in these terms limits any right
            you have under Indian consumer law that cannot be limited.
          </p>
        </LegalSection>

        <LegalSection title="Changes">
          <p>
            We may update these terms. We will post the change here with a new effective date, and for a significant
            change tell you in the app or by email at least {legal.policyChangeNoticeDays} days before it applies. If you
            keep using {productName} after that, the new terms apply.
          </p>
        </LegalSection>

        <LegalSection title="Law and disputes">
          <p>
            These terms are governed by {legal.governingLaw}. Please contact us first so we can try to resolve any
            problem. Disputes that can&apos;t be resolved are subject to the exclusive jurisdiction of the courts at{" "}
            {legal.courtsCity}, {legal.courtsState}.
          </p>
        </LegalSection>

        <LegalSection title="Contact and Grievance Officer">
          <OperatorDetails />
          <GrievanceOfficer />
        </LegalSection>
      </LegalPage>
      <PageCta title="Ready to try it?" subtitle="Set up your first vehicle in minutes." />
    </>
  );
}
