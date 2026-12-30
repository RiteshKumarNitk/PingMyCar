import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { QrCode } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { StickerSvg } from "@/components/qr/StickerSvg";
import { AdminPager, AdminSearchForm, parseSearch } from "@/components/admin/AdminPager";
import { publicVehicleUrl } from "@/lib/qr";
import { parsePage } from "@/lib/api/pagination";

export const metadata = { title: "Stickers — Admin" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Each card renders a full sticker SVG, so pages stay small (PF-08).
const PAGE_SIZE = 24;

/** "29 Dec 2026", India time. */
function lastScan(d: Date): string {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

function QrState({ active, adminHold }: { active: boolean; adminHold: boolean }) {
  const [label, cls] = adminHold
    ? ["Turned off by admin", "bg-danger-bg text-danger"]
    : active
      ? ["QR on", "bg-success-bg text-success"]
      : ["QR off", "bg-muted text-muted-foreground"];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}

export default async function AdminStickersPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("STICKER_READ");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const page = parsePage(params.page);

  const where: Prisma.VehicleWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { owner: { name: { contains: q, mode: "insensitive" } } },
          { owner: { email: { contains: q, mode: "insensitive" } } },
        ],
      }
    : {};

  const [vehicles, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      select: {
        id: true,
        name: true,
        type: true,
        publicToken: true,
        qrActive: true,
        qrDisabledByAdminAt: true,
        scanCount: true,
        lastScanAt: true,
        owner: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.vehicle.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Stickers"
        description={`Print layouts for ${total.toLocaleString()}${q ? " matching" : ""} vehicle${total === 1 ? "" : "s"}. ${PAGE_SIZE} per page.`}
      />

      <AdminSearchForm action="/admin/stickers" q={q} placeholder="Vehicle name, owner name or email" />

      {vehicles.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-12 text-center">
          <QrCode className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {q ? "No vehicles match this search." : "No vehicles have been added yet."}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => (
            <article key={v.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/admin/vehicles/${v.id}`} className="font-medium hover:text-primary hover:underline">
                  {v.name}
                </Link>
                <QrState active={v.qrActive} adminHold={v.qrDisabledByAdminAt !== null} />
              </div>
              <p className="text-xs text-muted-foreground">
                <Link href={`/admin/users/${v.owner.id}`} className="text-primary hover:underline">
                  {v.owner.name}
                </Link>{" "}
                · {v.owner.email}
              </p>
              <div className="mt-4 flex justify-center rounded-lg bg-[#1a2330] p-4">
                <StickerSvg
                  publicUrl={publicVehicleUrl(v.publicToken)}
                  vehicleType={v.type}
                  className="w-40 max-w-none"
                />
              </div>
              <p className="meta mt-3">
                {v.scanCount.toLocaleString("en-IN")} scan{v.scanCount === 1 ? "" : "s"}
                {v.lastScanAt ? `, last on ${lastScan(v.lastScanAt)}` : ", never scanned"}
              </p>
            </article>
          ))}
        </div>
      )}

      <AdminPager basePath="/admin/stickers" page={page} totalPages={totalPages} params={{ q }} />
    </div>
  );
}
