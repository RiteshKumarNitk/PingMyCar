import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/admin/templates/TemplateControls";
import { StatusSwitch } from "@/components/admin/stickers/StickerControls";
import { DesignForm } from "@/components/admin/stickers/DesignForm";
import { deleteDesign } from "@/lib/admin/stickerActions";
import { parseLayout, stickerSettings } from "@/lib/stickers/store";
import { demoVehicleUrl } from "@/lib/security/tokens";

export const metadata = { title: "Sticker design — Admin" };

export default async function StickerDesignPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("STICKER_MANAGE");
  const { id } = await params;
  const [design, categories, settings] = await Promise.all([
    prisma.stickerDesign.findFirst({ where: { id, deletedAt: null } }),
    prisma.stickerCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    stickerSettings(),
  ]);
  if (!design) notFound();

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin/sticker-designs">
          <ArrowLeft aria-hidden /> All designs
        </Link>
      </Button>
      <PageHeader
        eyebrow="Sticker design"
        title={design.name}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <StatusSwitch id={design.id} name={design.name} status={design.status} />
            <DeleteButton
              label="Delete"
              confirmText="Delete this design? Stickers already printed keep working."
              remove={deleteDesign.bind(null, design.id)}
              redirectTo="/admin/sticker-designs"
            />
          </div>
        }
      />
      <DesignForm
        key={design.id}
        designId={design.id}
        categories={categories}
        defaultPricePaise={settings.defaultPremiumPricePaise}
        demoUrl={demoVehicleUrl()}
        initial={{
          categoryId: design.categoryId,
          name: design.name,
          description: design.description ?? "",
          pricing: design.pricing,
          pricePaise: design.pricePaise,
          layout: parseLayout(design.layout),
        }}
      />
    </div>
  );
}
