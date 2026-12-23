import type { Metadata } from "next";
import { LegalPage, LegalSection, TextLink } from "@/components/site/LegalPage";
import { business, legalPaths, mailto } from "@/lib/business";

export const metadata: Metadata = {
  title: "Delete your account",
  description:
    "How to delete your OwnerPing account and data: in the app, on the website, or by email without the app. What is deleted and what is kept.",
};

/*
 * This is the "delete account" URL given to Google Play. It must explain how
 * to delete the account without installing the app. Keep it in step with
 * lib/account/deletion.ts.
 */
export default function DeleteAccountPage() {
  const { productName, contact, legal } = business;
  return (
    <LegalPage
      eyebrow="Account"
      title={`Delete your ${productName} account`}
      intro={
        <p>
          You can delete your {productName} account and its data at any time. You don&apos;t need the app to do it.
        </p>
      }
    >
      <LegalSection title="Three ways to delete it">
        <ul>
          <li>
            <strong>On the website (no app needed):</strong> go to{" "}
            <TextLink href="/login">{business.websiteUrl.replace(/^https:\/\//, "")}/login</TextLink>, continue with
            the same Google account, open <strong>Settings</strong>, then <strong>Delete account</strong>, and confirm.
          </li>
          <li>
            <strong>In the app:</strong> open <strong>Profile</strong>, then <strong>Account</strong>, then{" "}
            <strong>Delete account</strong>, and confirm.
          </li>
          <li>
            <strong>By email:</strong> if you can&apos;t sign in, email{" "}
            <TextLink href={mailto(contact.supportEmail)}>{contact.supportEmail}</TextLink> from the email address of
            your {productName} account with the subject &ldquo;Delete my account&rdquo;. We check that the request
            comes from that address and delete the account within {legal.deletionRequestDays} days, then confirm by
            email.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="What is deleted">
        <p>Deletion in the app or on the website is immediate and permanent. It removes:</p>
        <ul>
          <li>your account, its Google sign-in link, and your name, email address and photo;</li>
          <li>all your vehicles and their QR codes (printed stickers stop working);</li>
          <li>vehicle photos, conversations and messages;</li>
          <li>the notification tokens of your devices.</li>
        </ul>
        <p>
          Every device is signed out straight away, including a browser left open on another computer. Signing in
          later with the same Google account creates a new, empty account.
        </p>
      </LegalSection>

      <LegalSection title="What may be kept, and for how long">
        <p>
          If a conversation on your vehicle is under an open abuse report, that conversation and its messages are kept
          until our moderators finish the review. The account is kept only as an anonymized, disabled record with no
          name, email, photo or vehicle details; its QR code is turned off and no one can sign in to it.
        </p>
        <p>
          A security log records that a deletion happened, without your personal details. More in our{" "}
          <TextLink href={legalPaths.privacy}>Privacy Policy</TextLink>.
        </p>
      </LegalSection>

      <LegalSection title="Delete only some data">
        <p>
          You don&apos;t have to delete the whole account: you can delete a single conversation or a vehicle (with its
          conversations) from the app or the website, and hide any public detail of a vehicle.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
