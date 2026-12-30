import Link from "next/link";
import type { ReactNode } from "react";
import {
  Car,
  Clock,
  Flag,
  MessageSquare,
  MessageSquareReply,
  MessagesSquare,
  ScanLine,
  UserPlus,
} from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { DailyColumns } from "@/components/admin/charts/DailyColumns";
import { RankedBars } from "@/components/admin/charts/RankedBars";
import {
  ANALYTICS_RANGES,
  allTimeAnalytics,
  parseAnalyticsRange,
  rangeAnalytics,
  sumPoints,
  type AnalyticsRange,
} from "@/lib/admin/analytics";
import { formatReplyRate, formatReplyTime, responseStats } from "@/lib/admin/responseStats";
import { cn } from "@/lib/utils";

export const metadata = { title: "Analytics — Admin" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const n = (v: number) => v.toLocaleString("en-IN");

function RangeSwitch({ current }: { current: AnalyticsRange }) {
  return (
    <nav aria-label="Period" className="inline-flex rounded-lg border border-border bg-card p-1">
      {ANALYTICS_RANGES.map((days) => (
        <Link
          key={days}
          href={days === 30 ? "/admin/analytics" : `/admin/analytics?range=${days}`}
          aria-current={days === current ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            days === current ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {days} days
        </Link>
      ))}
    </nav>
  );
}

function ChartCard({ title, figure, note, children }: { title: string; figure?: string; note?: string; children: ReactNode }) {
  return (
    <section className="surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-semibold">{title}</h3>
        {figure && <p className="text-sm text-muted-foreground">{figure}</p>}
      </div>
      {note && <p className="meta mt-1">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("ANALYTICS_READ");
  const days = parseAnalyticsRange((await searchParams).range);

  const range = await rangeAnalytics(prisma, days);
  const [responses, allTime] = await Promise.all([responseStats(prisma, days, range.since), allTimeAnalytics(prisma)]);

  const conversations = sumPoints(range.conversations);
  const newUsers = sumPoints(range.newUsers);
  const newVehicles = sumPoints(range.newVehicles);
  const inPeriod = `in ${days} days`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Platform"
        title="Analytics"
        description={`Growth and use over the last ${days} days, today included, counted from what OwnerPing already stores. Days follow India time.`}
        action={<RangeSwitch current={days} />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={UserPlus} label="New users" value={n(newUsers)} />
        <StatCard icon={Car} label="Vehicles added" value={n(newVehicles)} />
        <StatCard icon={MessageSquare} label="Conversations started" value={n(conversations)} />
        <StatCard
          icon={MessagesSquare}
          label="Messages sent"
          value={n(range.visitorMessages + range.ownerMessages)}
          hint={`${n(range.visitorMessages)} by visitors, ${n(range.ownerMessages)} by owners`}
        />
        <StatCard
          icon={MessageSquareReply}
          label="Answered by the owner"
          value={formatReplyRate(responses.replied, responses.conversations)}
          hint={`${n(responses.replied)} of ${n(responses.conversations)} conversations`}
        />
        <StatCard icon={Clock} label="Median time to first reply" value={formatReplyTime(responses.medianReplyMinutes)} />
        <StatCard icon={ScanLine} label="Vehicles scanned" value={n(range.vehiclesScanned)} hint="Page opened at least once" />
        <StatCard icon={Flag} label="Reports filed" value={n(range.reports)} />
      </div>

      <section aria-labelledby="per-day" className="space-y-4">
        <h2 id="per-day" className="section-title">
          Per day
        </h2>
        <ChartCard title="Conversations started" figure={`${n(conversations)} ${inPeriod}`}>
          <DailyColumns points={range.conversations} unit="conversation" unitPlural="conversations" />
        </ChartCard>
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="New users" figure={`${n(newUsers)} ${inPeriod}`}>
            <DailyColumns points={range.newUsers} unit="user" unitPlural="users" />
          </ChartCard>
          <ChartCard title="Vehicles added" figure={`${n(newVehicles)} ${inPeriod}`}>
            <DailyColumns points={range.newVehicles} unit="vehicle" unitPlural="vehicles" />
          </ChartCard>
        </div>
      </section>

      <section aria-labelledby="what-sent" className="space-y-4">
        <h2 id="what-sent" className="section-title">
          What people send
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="Conversations by category" figure={`${n(conversations)} ${inPeriod}`}>
            <RankedBars
              rows={range.byCategory}
              total={conversations}
              countLabel="Conversations"
              empty={`No conversations started in the last ${days} days.`}
            />
          </ChartCard>
          <ChartCard
            title="Messages visitors picked most"
            figure={`${n(range.visitorPicks)} picks`}
            note="First messages and follow-ups. Top 8."
          >
            <RankedBars
              rows={range.topVisitorMessages}
              total={range.visitorPicks}
              countLabel="Times picked"
              empty={`Visitors sent no messages in the last ${days} days.`}
            />
          </ChartCard>
          <ChartCard title="Replies owners picked most" figure={`${n(range.ownerPicks)} picks`} note="Top 8.">
            <RankedBars
              rows={range.topOwnerReplies}
              total={range.ownerPicks}
              countLabel="Times picked"
              empty={`Owners sent no replies in the last ${days} days.`}
            />
          </ChartCard>
        </div>
      </section>

      <section aria-labelledby="all-time" className="space-y-4">
        <div>
          <h2 id="all-time" className="section-title">
            All time
          </h2>
          <p className="supporting mt-1">Scans are only kept as running totals, so these don&apos;t follow the period above.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard
            title="Scans by sticker style"
            figure={`${n(allTime.totalScans)} scans in all`}
            note="Only scans of a printed sticker carry its style. Opening the plain link isn't counted here."
          >
            <RankedBars rows={allTime.scansByStyle} countLabel="Scans" empty="No sticker has been scanned yet." />
          </ChartCard>
          <ChartCard title="Vehicles by type">
            <RankedBars rows={allTime.vehiclesByType} countLabel="Vehicles" empty="No vehicles have been added yet." />
          </ChartCard>
          <ChartCard title="Devices that get alerts" note="Phones and browsers registered for push alerts.">
            <RankedBars rows={allTime.devicesByPlatform} countLabel="Devices" empty="No device is registered for alerts yet." />
          </ChartCard>
        </div>
      </section>
    </div>
  );
}
