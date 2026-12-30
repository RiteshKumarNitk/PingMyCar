import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { DesignForm } from "@/components/admin/stickers/DesignForm";
import { stickerSettings } from "@/lib/stickers/store";
import { demoVehicleUrl } from "@/lib/security/tokens";

export const metadata = { title: "New sticker design — Admin" };

export default async function NewStickerDesignPage() {
  await requirePermission("STICKER_MANAGE");
  const [categories, settings] = await Promise.all([
    prisma.stickerCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    stickerSettings(),
  ]);
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin/sticker-designs">
          <ArrowLeft aria-hidden /> All designs
        </Link>
      </Button>
      <PageHeader
        eyebrow="Stickers"
        title="New sticker design"
        description="Upload a picture with empty space for the QR, then place the QR on it. It starts hidden. To recolour a design you already have, use Copy in the list."
      />
      <DesignForm categories={categories} defaultPricePaise={settings.defaultPremiumPricePaise} demoUrl={demoVehicleUrl()} />
    </div>
  );
}
