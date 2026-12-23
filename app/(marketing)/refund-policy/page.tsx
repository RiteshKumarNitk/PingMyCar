import type { Metadata } from "next";
import { LegalPage, LegalSection, OperatorDetails, TextLink } from "@/components/site/LegalPage";
import { business, legalPaths } from "@/lib/business";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description: "OwnerPing is free: there are no payments to refund. How to cancel (delete your account).",
};

export default function RefundPolicyPage() {
  const { productName } = business;
  return (
    <LegalPage title="Refund & Cancellation Policy">
      <LegalSection title="Payments">
        <p>
          {productName} is free. We don&apos;t charge for accounts, vehicles, QR codes, messages or sticker downloads,
          and there are no in-app purchases or subscriptions. Because we never take a payment, there is nothing to
          refund.
        </p>
        <p>
          If anyone asks you to pay for {productName}, it isn&apos;t us: please tell us at the contact details below.
        </p>
      </LegalSection>

      <LegalSection title="Cancellation">
        <p>
          You can stop using {productName} at any time. To remove your data, delete your account in the app or on the
          website (<TextLink href={legalPaths.deleteAccount}>how account deletion works</TextLink>). There is no notice
          period and no fee.
        </p>
      </LegalSection>

      <LegalSection title="Printed stickers">
        <p>
          You print stickers yourself from the files we provide, at your own cost. We don&apos;t sell or ship stickers
          (see our <TextLink href={legalPaths.shipping}>Shipping & Delivery Policy</TextLink>).
        </p>
      </LegalSection>

      <LegalSection title="If we add paid features">
        <p>
          Before we ever charge for anything, we will publish the price, a refund window and a cancellation process on
          this page, and show them to you before you pay.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <OperatorDetails />
      </LegalSection>
    </LegalPage>
  );
}
