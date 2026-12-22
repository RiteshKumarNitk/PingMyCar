import type { VehicleType } from "@prisma/client";
import { stickerSvgMarkup, type StickerVariant } from "@/lib/qr/sticker";
import type { StickerLang } from "@/lib/qr/sticker-copy";

export function StickerSvg({
  publicUrl,
  variant = "square",
  vehicleType,
  lang = "en",
  className = "w-full max-w-[320px]",
}: {
  publicUrl: string;
  variant?: StickerVariant;
  vehicleType?: VehicleType | null;
  lang?: StickerLang;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label="OwnerPing QR sticker"
      className={`${className} [&>svg]:h-auto [&>svg]:w-full drop-shadow-md`}
      dangerouslySetInnerHTML={{ __html: stickerSvgMarkup(publicUrl, variant, vehicleType, lang) }}
    />
  );
}
