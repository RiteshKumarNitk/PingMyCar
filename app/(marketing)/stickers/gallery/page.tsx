import type { Metadata } from "next";
import { StickerGallery } from "@/components/stickers/StickerGallery";
import { stickerGallery } from "@/lib/stickers/store";

export const metadata: Metadata = {
  title: "Designer sticker gallery",
  description: "Vehicle-shaped QR stickers for cars, bikes, scooters and more. See every OwnerPing design.",
};

// Status, prices and labels come from the database on every visit.
export const dynamic = "force-dynamic";

export default async function StickerGalleryPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const [{ category }, gallery] = await Promise.all([searchParams, stickerGallery()]);
  return (
    <>
      <section className="border-b border-border bg-muted/40">
        <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-6">
          <p className="eyebrow">Designer stickers</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">Your QR, shaped like your ride.</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Cars, bikes, scooters and more, each with a QR people can scan. The standard stickers stay free for every vehicle.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <StickerGallery {...gallery} selected={category} basePath="/stickers/gallery" />
      </section>
    </>
  );
}
