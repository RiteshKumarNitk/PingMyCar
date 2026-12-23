import type { Metadata } from "next";
import { LegalPage, LegalSection, OperatorDetails, TextLink } from "@/components/site/LegalPage";
import { business, legalPaths } from "@/lib/business";

export const metadata: Metadata = {
  title: "Shipping & Delivery Policy",
  description: "OwnerPing ships nothing physical: QR stickers are instant downloads you print yourself.",
};

export default function ShippingPolicyPage() {
  const { productName } = business;
  return (
    <LegalPage title="Shipping & Delivery Policy">
      <LegalSection title="Nothing is shipped">
        <p>
          {productName} is an online service. We don&apos;t sell or ship physical products, so there are no shipping
          charges, couriers or delivery times.
        </p>
      </LegalSection>

      <LegalSection title="How you get your QR sticker">
        <p>
          As soon as you add a vehicle, its QR code is ready. You can download it straight away from the website or the
          app as a PNG image, an SVG file or an A4 PDF sticker sheet, and print it yourself at home or at any print shop.
          Downloads are free and you can repeat them at any time.
        </p>
      </LegalSection>

      <LegalSection title="Messages and notifications">
        <p>
          Messages are delivered through {productName} itself, usually within seconds, with alerts by push notification
          and email. Delivery depends on networks and devices we don&apos;t control, so we can&apos;t guarantee it; see
          our <TextLink href={legalPaths.terms}>Terms & Conditions</TextLink>.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <OperatorDetails />
      </LegalSection>
    </LegalPage>
  );
}
