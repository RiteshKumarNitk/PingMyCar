import type { Metadata } from "next";
import { PageCta } from "@/components/site/PageCta";
import { GrievanceOfficer, LegalPage, LegalSection, OperatorDetails, TextLink } from "@/components/site/LegalPage";
import { business, legalPaths, mailto } from "@/lib/business";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What OwnerPing collects, why, who processes it, how long it is kept, and how to reach our Grievance Officer.",
};

/*
 * Written from what the code does (2026-12 audit). If a data flow changes,
 * change this page in the same commit. Business promises (ages, response
 * times, notice periods) come from config/business.json.
 */
export default function PrivacyPolicyPage() {
  const { legal, productName } = business;
  return (
    <>
      <LegalPage
        title="Privacy Policy"
        intro={
          <p>
            This policy explains what personal data {productName} collects, why, who helps us process it, how long
            we keep it and the choices you have. It applies to the website and the {productName} app.
          </p>
        }
      >
        <LegalSection title="Who is responsible for your data">
          <p>
            {productName} is operated by {business.operator.name}, who decides how and why your personal data is
            processed (the &ldquo;data fiduciary&rdquo; under India&apos;s Digital Personal Data Protection Act, 2023).
          </p>
          <OperatorDetails />
        </LegalSection>

        <LegalSection title="What we collect">
          <ul>
            <li>
              <strong>Owner account:</strong> when you continue with Google, Google gives us your name, email address
              and profile photo. You can change the name you show in your profile.
            </li>
            <li>
              <strong>Vehicles:</strong> what you add: a nickname, type, colour, and optionally the registration
              number and a photo link. Each detail is hidden from visitors unless you switch it on.
            </li>
            <li>
              <strong>Messages:</strong> what visitors send about your vehicles, the reason they pick, and your replies.
            </li>
            <li>
              <strong>Notifications:</strong> if you allow them, the push token of your phone (Firebase Cloud Messaging)
              or the push address of your browser, so we can alert that device.
            </li>
            <li>
              <strong>QR scans:</strong> how many times each QR code was scanned and when it was last scanned. We
              don&apos;t record who scanned it.
            </li>
            <li>
              <strong>Security data:</strong> a one-way hash of the IP address (never the raw address) to limit spam,
              and for security events (sign-in by staff, account deletion, moderation) the browser or device type and
              the time.
            </li>
          </ul>
        </LegalSection>

        <LegalSection title="What visitors leave behind">
          <p>
            Visitors don&apos;t create an account and aren&apos;t asked for a name, phone number or email. We keep the
            message they choose, the reason they choose and a one-way hash of their IP address for spam limits. Their
            conversation opens only through a secret link that is not tied to who they are.
          </p>
        </LegalSection>

        <LegalSection title="What visitors never see">
          <p>
            Your phone number and email address are never shown to the person contacting you. Your name, photo,
            vehicle name, type, photo and registration number appear on a vehicle&apos;s public page only if you switch
            each one on.
          </p>
        </LegalSection>

        <LegalSection title="Why we use it">
          <ul>
            <li>To run the service you asked for: pass messages between visitors and owners, and show your vehicles.</li>
            <li>
              To alert you about new messages by push notification and email, and to remind you once if a visitor is
              still waiting for your reply after a few minutes.
            </li>
            <li>To keep the service safe: limit spam, review reported conversations and act on abuse.</li>
            <li>To meet legal obligations and answer lawful requests from authorities.</li>
          </ul>
          <p>
            We process your data with your consent, given when you create an account, and for the legitimate uses the
            law allows (such as safety and legal compliance). We don&apos;t sell personal data, and we don&apos;t use
            message content for advertising. There is no advertising or analytics tracking in the website or the app.
          </p>
        </LegalSection>

        <LegalSection title="Who can read messages">
          <p>
            You and the visitor you are talking to. Our moderators can open a conversation only to review a report or a
            safety concern; each time, they must give a reason, and the access is logged. Email alerts include the
            visitor&apos;s message so you can read it quickly. Push notifications on a lock screen show only the reason,
            never the message.
          </p>
        </LegalSection>

        <LegalSection title="Service providers">
          <p>These companies process data for us, only to provide the service:</p>
          <ul>
            <li>
              <strong>Vercel</strong>: hosting of the website and the API (servers in the United States).
            </li>
            <li>
              <strong>Neon</strong>: database and file storage (servers in Singapore).
            </li>
            <li>
              <strong>Google</strong>: sign-in with Google, and Firebase Cloud Messaging for app notifications.
            </li>
            <li>
              <strong>Resend</strong>: sending email alerts.
            </li>
            <li>
              <strong>Upstash</strong>: spam and rate limits, where enabled (stores only hashed keys and counters).
            </li>
            <li>
              <strong>Your browser&apos;s push service</strong> (for example Google, Mozilla or Apple), if you turn on
              browser notifications.
            </li>
          </ul>
          <p>
            Because some of these servers are outside India, your data may be processed abroad. We use providers that
            protect it with encryption in transit and access controls.
          </p>
        </LegalSection>

        <LegalSection title="How long we keep it">
          <ul>
            <li>
              <strong>Account and vehicles:</strong> until you delete them or your account.
            </li>
            <li>
              <strong>Conversations:</strong> a conversation stops accepting new messages 30 days after it starts. Its
              messages stay in your inbox until you delete the conversation, the vehicle or your account.
            </li>
            <li>
              <strong>Sign-in sessions:</strong> up to 30 days; expired sessions are deleted automatically.
            </li>
            <li>
              <strong>Demo (guest) sessions:</strong> 24 hours, then deleted automatically.
            </li>
            <li>
              <strong>Reported conversations:</strong> kept until moderators finish the review, even if the owner
              deletes the account (see <TextLink href={legalPaths.deleteAccount}>account deletion</TextLink>).
            </li>
            <li>
              <strong>Security log:</strong> kept to protect the service and meet legal duties. Entries about a deleted
              account no longer link to that person.
            </li>
          </ul>
        </LegalSection>

        <LegalSection title="Your rights and choices">
          <ul>
            <li>See and correct your details in your profile and vehicle settings.</li>
            <li>Hide any public detail, turn a QR code off, or get a new one, at any time.</li>
            <li>Block a conversation or delete it (unless it is under an open report).</li>
            <li>
              Delete your account in the app or on the website, or by email:{" "}
              <TextLink href={legalPaths.deleteAccount}>how account deletion works</TextLink>.
            </li>
            <li>
              Ask for a summary of your data, withdraw consent (by deleting your account), name someone to act for you,
              or raise a complaint with our Grievance Officer (below). If you are not satisfied with our answer, you can
              complain to the Data Protection Board of India.
            </li>
          </ul>
          <p>
            To make a request, email{" "}
            <TextLink href={mailto(business.contact.supportEmail)}>{business.contact.supportEmail}</TextLink> from the
            email address of your account.
          </p>
        </LegalSection>

        <LegalSection title="Children">
          <p>
            Owner accounts are for people aged {legal.minimumAge} or older. {productName} is not meant for children,
            and we don&apos;t knowingly collect personal data from children. If you believe a child has given us data,
            contact us and we will delete it.
          </p>
        </LegalSection>

        <LegalSection title="Security">
          <p>
            Data travels over encrypted connections (HTTPS). Visitor conversation links are stored only as one-way
            hashes. Staff access is limited by role, and sensitive actions are logged. No system is perfectly secure; if
            a breach affects you, we will tell you and the authorities as the law requires.
          </p>
        </LegalSection>

        <LegalSection title="Cookies">
          <p>
            We use only the cookies needed to keep you signed in. Details are in our{" "}
            <TextLink href={legalPaths.cookies}>Cookie Policy</TextLink>.
          </p>
        </LegalSection>

        <LegalSection title="Changes to this policy">
          <p>
            We will post any change on this page with a new effective date. For a significant change we will also tell
            you in the app or by email at least {legal.policyChangeNoticeDays} days before it takes effect.
          </p>
        </LegalSection>

        <LegalSection title="Grievance Officer" id="grievance-officer">
          <p>For any complaint or question about your personal data, contact:</p>
          <GrievanceOfficer />
        </LegalSection>
      </LegalPage>
      <PageCta title="Questions about your data?" subtitle="We're happy to walk you through it." />
    </>
  );
}
