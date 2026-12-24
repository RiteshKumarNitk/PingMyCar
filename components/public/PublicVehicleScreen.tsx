import { notFound } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { isLikelyBot } from "@/lib/qr/scanAnalytics";
import { buildPublicVehicleView } from "@/lib/publicVehicleView";
import { parseVariantScanParam, recordVariantScan } from "@/lib/qr/scanAnalytics";
import { Lock, QrCode, TriangleAlert } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { VehiclePublicCard } from "@/components/vehicles/VehiclePublicCard";
import { StartConversationForm } from "@/components/public/StartConversationForm";
import type { VehicleType } from "@prisma/client";
import { demoPublicView, DEMO_INACTIVE_TOKEN, isDemoPublicToken } from "@/lib/guest/demo";
import type { ContactFlags } from "@/types";
import { listCategories } from "@/lib/templates/store";
import { defaultCategories } from "@/lib/templates/defaults";
import type { PublicCategory } from "@/lib/templates/rules";

export async function PublicVehicleScreen({
  token,
  variantParam,
}: {
  token: string;
  variantParam?: string | string[];
}) {
  // Demo QR codes (website demos, Play reviewer) never touch the database or
  // reach a real owner: the page renders static demo data and the send is
  // simulated in the browser.
  if (isDemoPublicToken(token)) {
    return token === DEMO_INACTIVE_TOKEN ? (
      <InactiveQr />
    ) : (
      <VehicleContactPage view={demoPublicView()} token={token} categories={defaultCategories("CONTACT")} demo />
    );
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { publicToken: token },
    include: {
      profile: true,
      owner: { select: { name: true, preferredName: true, image: true, phoneNumber: true, suspendedAt: true } },
    },
  });

  if (!vehicle || !vehicle.profile) notFound();

  if (!vehicle.qrActive) return <InactiveQr />;

  // B-07: count real scans only — not the owner previewing their own page,
  // and not crawlers/link unfurlers. Best-effort, never blocks the visitor.
  if (await shouldCountScan(vehicle.ownerId)) {
    prisma.vehicle
      .update({ where: { id: vehicle.id }, data: { scanCount: { increment: 1 }, lastScanAt: new Date() } })
      .catch(() => {});

    // Per-sticker analytics: only visits that arrived from a sticker's tagged
    // QR (?s=<variant>) count here — bare scans stay anonymous.
    const variant = parseVariantScanParam(Array.isArray(variantParam) ? variantParam[0] : variantParam);
    if (variant) {
      recordVariantScan(vehicle.id, variant).catch(() => {});
    }
  }

  const view = buildPublicVehicleView(vehicle, vehicle.profile, vehicle.owner);
  // Admin-managed categories the owner's switches allow. A suspended owner
  // can't reply, so their vehicle offers none (the send is refused anyway).
  const categories = vehicle.owner.suspendedAt ? [] : await listCategories("CONTACT", vehicle.profile);

  return <VehicleContactPage view={view} token={token} categories={categories} />;
}

async function shouldCountScan(ownerId: string): Promise<boolean> {
  const h = await headers();
  if (isLikelyBot(h.get("user-agent"))) return false;
  // Only look up a session when an auth cookie is present — anonymous
  // visitors (almost every scan) skip the lookup entirely.
  if (!h.get("cookie")?.includes("session_token")) return true;
  const session = await getSession().catch(() => null);
  return session?.user.id !== ownerId;
}

function InactiveQr() {
  return (
      <div className="theme-auto visitor-readable flex min-h-dvh flex-col bg-background">
        <header className="bg-navy px-4 py-5">
          <div className="mx-auto flex max-w-md justify-center">
            <Logo linked={false} inverse />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-surface-2 text-muted-foreground">
            <QrCode className="size-7" strokeWidth={1.75} aria-hidden />
          </span>
          <h1 className="page-title mt-5">This QR is no longer active.</h1>
          <p className="supporting mt-2 max-w-xs">
            The owner has turned off contact for this vehicle, so messages can&apos;t be sent from this code.
          </p>
          <p className="supporting mt-1 max-w-xs">
            If you just scanned it, check you&apos;re looking at the right vehicle — or ask the owner for a
            new code.
          </p>
          <Button asChild className="mt-6">
            <Link href="/">Go to OwnerPing</Link>
          </Button>
        </main>
      </div>
  );
}

type ContactView = {
  vehicleName: string | null;
  vehicleType: string | null;
  vehiclePhotoUrl: string | null;
  registrationNumber: string | null;
  ownerName: string | null;
  ownerPhotoUrl: string | null;
  contact: ContactFlags;
};

function VehicleContactPage({
  view,
  token,
  categories,
  demo = false,
}: {
  view: ContactView;
  token: string;
  categories: PublicCategory[];
  demo?: boolean;
}) {
  return (
    <div className="theme-auto visitor-readable min-h-dvh bg-background">
      <header className="bg-navy text-white">
        <div className="mx-auto max-w-md px-4 pb-20 pt-5">
          <div className="flex items-center justify-between">
            <Logo linked={false} inverse />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/80">
              <Lock className="size-3" aria-hidden />
              Private contact
            </span>
          </div>
          <h1 className="mt-8 text-[1.625rem] font-semibold leading-tight tracking-tight">
            Connect with the vehicle owner
          </h1>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/70">
            Send a private message. Your phone number and email stay hidden, and no app or login is needed.
          </p>
        </div>
      </header>

      <main className="mx-auto -mt-14 max-w-md px-4 pb-10">
        {demo && (
          <div role="note" className="mb-3 rounded-xl border border-primary/30 bg-primary-soft px-4 py-3 text-sm text-foreground">
            <span className="font-semibold">Demo QR.</span> This is OwnerPing&apos;s sample vehicle — messages
            sent here are simulated and never reach a real owner.
          </div>
        )}
        <VehiclePublicCard
          vehicleName={view.vehicleName}
          vehicleType={view.vehicleType as VehicleType | null}
          vehiclePhotoUrl={view.vehiclePhotoUrl}
          registrationNumber={view.registrationNumber}
          ownerDisplayName={view.ownerName}
          ownerPhotoUrl={view.ownerPhotoUrl}
          contactFlags={view.contact}
          contactSection={
            <StartConversationForm publicToken={token} categories={categories} demo={demo} />
          }
        />

        <div role="note" className="mt-4 flex gap-3 rounded-xl bg-warning-bg px-4 py-3 text-sm text-warning">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="leading-snug">
            <span className="font-semibold">Not an emergency service.</span> If someone is hurt or in danger,
            call your local emergency number now.
          </p>
        </div>

        <p className="meta mt-6 text-center">Messages are delivered privately through OwnerPing.</p>
      </main>
    </div>
  );
}
