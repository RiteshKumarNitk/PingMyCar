import { Prisma, type PrismaClient } from "@prisma/client";
import { STICKER_VARIANTS } from "@/lib/qr/sticker";
import { VEHICLE_TYPE_LABELS } from "@/lib/validation/vehicle";

/**
 * Admin → Analytics. Everything here is counted from tables the app already
 * keeps; nothing extra is tracked about visitors or owners.
 *
 * Days are India days (UTC+5:30, no daylight saving), so "today" on the page
 * matches the admin's calendar. The database client is passed in so tests can
 * run these against their own local database.
 */

export const ANALYTICS_RANGES = [7, 30, 90] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/** ?range=7|30|90; anything else falls back to 30 days. */
export function parseAnalyticsRange(value: string | string[] | undefined): AnalyticsRange {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (ANALYTICS_RANGES as readonly number[]).includes(n) ? (n as AnalyticsRange) : 30;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MINUTES = 330;
const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60 * 1000;

/**
 * The last [days] India days, today included: the UTC instant the first one
 * starts at, and each day as YYYY-MM-DD.
 */
export function rangeWindow(days: number, now: Date = new Date()): { since: Date; dayKeys: string[] } {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const todayUtcMidnight = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  const firstDay = todayUtcMidnight - (days - 1) * DAY_MS;
  const dayKeys = Array.from({ length: days }, (_, i) => new Date(firstDay + i * DAY_MS).toISOString().slice(0, 10));
  return { since: new Date(firstDay - IST_OFFSET_MS), dayKeys };
}

export type DailyPoint = { day: string; value: number };
export type RankedRow = { label: string; value: number };

type AnalyticsDb = Pick<
  PrismaClient,
  "$queryRaw" | "user" | "vehicle" | "conversation" | "message" | "report" | "device" | "notificationCategory" | "notificationHistory"
>;

// Fixed table names only: never built from input.
const DAILY_TABLES = { users: '"User"', vehicles: '"Vehicle"', conversations: '"Conversation"' } as const;

/** Rows created per India day, with a zero for days that had none. */
async function dailyCounts(
  db: AnalyticsDb,
  table: keyof typeof DAILY_TABLES,
  since: Date,
  dayKeys: string[],
): Promise<DailyPoint[]> {
  const rows = await db.$queryRaw<{ day: string; n: number }[]>(Prisma.sql`
    SELECT to_char(date_trunc('day', "createdAt" + ${Prisma.raw(`interval '${IST_OFFSET_MINUTES} minutes'`)}), 'YYYY-MM-DD') AS day,
           COUNT(*)::int AS n
    FROM ${Prisma.raw(DAILY_TABLES[table])}
    WHERE "createdAt" >= ${since}
    GROUP BY 1`);
  const byDay = new Map(rows.map((r) => [r.day, Number(r.n)]));
  return dayKeys.map((day) => ({ day, value: byDay.get(day) ?? 0 }));
}

function ranked(rows: RankedRow[]): RankedRow[] {
  return rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export type RangeAnalytics = {
  days: AnalyticsRange;
  since: Date;
  newUsers: DailyPoint[];
  newVehicles: DailyPoint[];
  conversations: DailyPoint[];
  visitorMessages: number;
  ownerMessages: number;
  vehiclesScanned: number;
  reports: number;
  /** Conversations started, by the category the visitor chose. */
  byCategory: RankedRow[];
  /** The predefined messages visitors picked most (first messages and follow-ups). */
  topVisitorMessages: RankedRow[];
  visitorPicks: number;
  /** The replies owners picked most. */
  topOwnerReplies: RankedRow[];
  ownerPicks: number;
};

const TOP_MESSAGES = 8;

export async function rangeAnalytics(db: AnalyticsDb, days: AnalyticsRange, now: Date = new Date()): Promise<RangeAnalytics> {
  const { since, dayKeys } = rangeWindow(days, now);
  const inRange = { createdAt: { gte: since } };

  const [
    newUsers,
    newVehicles,
    conversations,
    visitorMessages,
    ownerMessages,
    vehiclesScanned,
    reports,
    categoryGroups,
    visitorGroups,
    visitorPicks,
    ownerGroups,
    ownerPicks,
  ] = await Promise.all([
    dailyCounts(db, "users", since, dayKeys),
    dailyCounts(db, "vehicles", since, dayKeys),
    dailyCounts(db, "conversations", since, dayKeys),
    db.message.count({ where: { ...inRange, senderType: "VISITOR" } }),
    db.message.count({ where: { ...inRange, senderType: "OWNER" } }),
    // lastScanAt is the latest visit, so it falls in the range exactly when
    // the vehicle's page was opened at least once in it.
    db.vehicle.count({ where: { lastScanAt: { gte: since } } }),
    db.report.count({ where: inRange }),
    db.conversation.groupBy({ by: ["categoryId"], where: inRange, _count: { _all: true } }),
    db.notificationHistory.groupBy({
      by: ["messageText"],
      where: { ...inRange, senderType: "VISITOR" },
      _count: { messageText: true },
      orderBy: { _count: { messageText: "desc" } },
      take: TOP_MESSAGES,
    }),
    db.notificationHistory.count({ where: { ...inRange, senderType: "VISITOR" } }),
    db.notificationHistory.groupBy({
      by: ["messageText"],
      where: { ...inRange, senderType: "OWNER" },
      _count: { messageText: true },
      orderBy: { _count: { messageText: "desc" } },
      take: TOP_MESSAGES,
    }),
    db.notificationHistory.count({ where: { ...inRange, senderType: "OWNER" } }),
  ]);

  const categoryIds = categoryGroups.map((g) => g.categoryId).filter((id): id is string => id !== null);
  const categories = categoryIds.length
    ? await db.notificationCategory.findMany({
        where: { id: { in: categoryIds } },
        select: { id: true, name: true, deletedAt: true },
      })
    : [];
  const names = new Map(categories.map((c) => [c.id, c.deletedAt ? `${c.name} (deleted)` : c.name]));
  const byCategory = ranked(
    categoryGroups.map((g) => ({
      label: g.categoryId ? (names.get(g.categoryId) ?? "Unknown category") : "No category (older app)",
      value: g._count._all,
    })),
  );

  return {
    days,
    since,
    newUsers,
    newVehicles,
    conversations,
    visitorMessages,
    ownerMessages,
    vehiclesScanned,
    reports,
    byCategory,
    topVisitorMessages: ranked(visitorGroups.map((g) => ({ label: g.messageText, value: g._count.messageText }))),
    visitorPicks,
    topOwnerReplies: ranked(ownerGroups.map((g) => ({ label: g.messageText, value: g._count.messageText }))),
    ownerPicks,
  };
}

export type AllTimeAnalytics = {
  totalScans: number;
  /** Scans of tagged stickers, by sticker style. Bare links have no style. */
  scansByStyle: RankedRow[];
  vehiclesByType: RankedRow[];
  devicesByPlatform: RankedRow[];
};

const PLATFORM_LABELS = { ANDROID: "Android app", IOS: "iPhone app", WEB: "Web browser" } as const;

export async function allTimeAnalytics(db: AnalyticsDb): Promise<AllTimeAnalytics> {
  const [scanSum, variantRows, typeGroups, platformGroups] = await Promise.all([
    db.vehicle.aggregate({ _sum: { scanCount: true } }),
    db.$queryRaw<{ variant: string; n: number }[]>`
      SELECT v.key AS variant, SUM((v.value #>> '{}')::int)::int AS n
      FROM "Vehicle", jsonb_each(COALESCE("variantScanCounts", '{}'::jsonb)) AS v
      WHERE jsonb_typeof(v.value) = 'number'
      GROUP BY v.key`,
    db.vehicle.groupBy({ by: ["type"], _count: { _all: true } }),
    db.device.groupBy({ by: ["platform"], _count: { _all: true } }),
  ]);

  const perVariant = new Map(variantRows.map((r) => [r.variant, Number(r.n)]));
  return {
    totalScans: scanSum._sum.scanCount ?? 0,
    scansByStyle: ranked(STICKER_VARIANTS.map((v) => ({ label: v.label, value: perVariant.get(v.id) ?? 0 }))),
    vehiclesByType: ranked(
      typeGroups.map((g) => ({ label: g.type ? VEHICLE_TYPE_LABELS[g.type] : "Not set", value: g._count._all })),
    ),
    devicesByPlatform: ranked(
      platformGroups.map((g) => ({ label: PLATFORM_LABELS[g.platform], value: g._count._all })),
    ),
  };
}

export function sumPoints(points: DailyPoint[]): number {
  return points.reduce((total, p) => total + p.value, 0);
}
