import type { Metadata } from "next";
import { PublicVehicleScreen } from "@/components/public/PublicVehicleScreen";

export const metadata: Metadata = {
  title: "Contact This Vehicle",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

/** Legacy QR path — same screen as /v/<token>, including sticker-variant analytics (B-07). */
export default async function VehicleQrCodePage({
  params,
  searchParams,
}: {
  params: Promise<{ qrCode: string }>;
  searchParams: Promise<{ s?: string | string[] }>;
}) {
  const { qrCode } = await params;
  const { s } = await searchParams;
  return <PublicVehicleScreen token={qrCode} variantParam={s} />;
}
