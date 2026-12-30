import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/shared/PageHeader";
import { StickerGallery } from "@/components/stickers/StickerGallery";
import { stickerGallery } from "@/lib/stickers/store";

export const metadata = { title: "Designer stickers" };

export default async function DesignerStickersPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  await requireSession();
  const [{ category }, gallery] = await Promise.all([searchParams, stickerGallery()]);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stickers"
        title="Designer stickers"
        description="Your QR drawn into a vehicle. Choose a design, pick your vehicle, then download and print it."
      />
      <StickerGallery {...gallery} selected={category} basePath="/dashboard/stickers/designs" />
    </div>
  );
}
