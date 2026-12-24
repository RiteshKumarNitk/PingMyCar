# Performance report

## 2026-12-24 (after the deploy): functions now in Singapore

Same method as below, 5 requests each, after `vercel.json` moved functions to
Singapore. Every function response now reads `x-vercel-id: bom1::sin1::…`.

| Request | Before (iad1) median | After (sin1) median | After min / max |
|---|---|---|---|
| `/` (static, cached) | 0.27 s | 0.20 s | 0.16 / 1.07 s |
| `/api/health` (no database) | 0.50 s | 0.26 s | 0.18 / 0.69 s |
| `/api/health?deep=1` (one `SELECT 1`) | 0.56 s | 0.22 s | 0.18 / 0.68 s |
| `/v/<unknown token>` (one lookup, 404) | 0.74 s | 0.34 s | 0.22 / 0.85 s |
| `/api/vehicles` without a session (401) | 0.45 s | 0.42 s | 0.19 / 0.49 s |

Requests that touch the database are now 2 to 2.5 times faster, and a deep
health check costs about the same as one without the database: the database
round trip is no longer visible from India. The unauthenticated
`/api/vehicles` barely changed; it does no database work, so the region was
never its cost. Logged-in pages (3 to 5 database round trips each) gain the
most; not measured, because that needs a real owner session. The occasional
0.7 to 1 s request is a cold function, not the database.

## 2026-12-24: measured on the live site

Read-only requests from a client in India to `https://ping-my-car.vercel.app`,
5 to 6 requests each, time to first byte. No data was changed.

| Request | What it does | Median | Min | Max |
|---|---|---|---|---|
| `/` | Static page, served from the Vercel cache (`x-vercel-cache: HIT`) | 0.27 s | 0.10 s | 0.59 s |
| `/privacy-policy` | Static page | 0.30 s | 0.27 s | 0.56 s |
| `/api/health` | Function, no database | 0.50 s | 0.32 s | 1.47 s (cold function) |
| `/api/vehicles` without a session | Function, session check only | 0.45 s | 0.33 s | 0.76 s |
| `/api/health?deep=1` | Function + one `SELECT 1` | 0.56 s | 0.54 s | 0.80 s |
| `/v/<unknown token>` | Function + one vehicle lookup (404) | 0.74 s | 0.57 s | 3.44 s (database waking up) |

**What the numbers show**

1. **Region mismatch (BR-10, High).** Every function response carries
   `x-vercel-id: bom1::iad1::…`: the request enters Vercel in Mumbai but the
   function runs in Washington DC (`iad1`), while the database is in Singapore.
   A request with no database work already costs about 0.5 s from India; each
   database round trip adds roughly 0.2 to 0.25 s on top (iad1 ↔ Singapore).
   A dashboard load needs 3 to 5 sequential round trips.
   **Proposed fix (owner approval needed, infrastructure):** Vercel → Settings
   → Functions → Function Region → Singapore (`sin1`), then redeploy. Expected
   (NOT VERIFIED until done): database round trips drop to a few
   milliseconds and India ↔ function latency to about 60 ms, so most API calls
   should fall well under 0.3 s.
2. **Cold starts (BR-13).** After an idle period the first deep health check
   returned 503 (2 s timeout) and the next took 2.2 s: the Neon compute was
   waking up. A paid Neon plan can keep the production compute awake.
3. **Session check cost (BR-07).** The session cookie cache is now off for
   security, so each web request does one more indexed query (session joined
   with user). In the current region setup that is one more 0.2 to 0.25 s round
   trip per web request; after the region move it is about 1 to 3 ms. The
   mobile app is unaffected (bearer tokens never used the cache). Not measured
   on production yet, because the change is not deployed: re-run the table
   above after deploying.

**How to re-measure:** `curl -s -o /dev/null -w '%{http_code} %{time_starttransfer}\n' <url>`,
five times per URL, and read `x-vercel-id` from `curl -D -` to see the
function region.

## 2026-12-21 audit


Baseline: commit `2776ba8`. Findings come from code review and the production build output (`pnpm build`, run with placeholder env). **No load testing or runtime profiling was performed.** Query counts are derived from the code, not from query logs. Items marked *verify* should be confirmed with Prisma query logging (`new PrismaClient({ log: ["query"] })`) before optimizing.

### Build output (2026-12-21)

- 53 app routes. Shared first-load JS is **103 kB**.
- Most dashboard and marketing pages: **184–211 kB** first load.
- **`/print/[id]`: 189 kB page JS, 395 kB first load.** This is the outlier (PF-07).
- `/v/[publicToken]` (the visitor's first screen, usually opened on mobile data right after a scan): **199 kB**.

### Build output after the 2026-12 changes

Same command and placeholder env:
- Marketing pages (`/`, `/about`, `/faq`, `/for-owners`, `/how-it-works`, `/privacy`, `/privacy-policy`, `/stickers`, `/terms`, `/contact`, `/delete-account`) are now **static** (`○`), at 185 kB first load (+1 kB for the auth island).
- `/print/[id]`: **2.88 kB page JS, 197 kB first load** (was 189 kB / 395 kB).
- `/admin/users`, `/admin/stickers`: 185 kB. They now share the Button/Link chunk the other admin list pages already used.

### Findings

| ID | Area | Finding | Recommendation | Expected benefit | Priority | Status (2026-12) |
|---|---|---|---|---|---|---|
| PF-01 | Server rendering | `app/dashboard/layout.tsx` runs on every dashboard navigation **and on every owner-thread poll** (`router.refresh()`). It runs sequentially: session lookup, `bootstrapSuperAdmin` (1–3 queries; even with the env var unset it does a `findUnique`), `user.findUnique(adminRole)`, `needsOnboarding` (another `findUnique` + a `vehicle.count`), and an unread `message.count` with a 3-table join. That is about **6–7 sequential round-trips** before the page's own queries | Return early in `bootstrapSuperAdmin` when the env var is unset, without a query. Fetch `adminRole` once and pass it to `needsOnboarding`. Run independent queries with `Promise.all`. Wrap per-request lookups in React `cache()` | Fewer round-trips per navigation, roughly 50–70% less layout DB time (estimate) | P2 | Completed: one user query (role + vehicle count) per layout render; bootstrap skips its query for everyone but the bootstrap email; `getSession` memoized with React `cache()` |
| PF-02 | Over-fetching | `app/dashboard/page.tsx` and `GET /api/dashboard/summary` load **all messages** of the recent conversations (`messages: { orderBy: asc }` with no `take`) just to show the last message and an unread flag | `messages: { orderBy: { createdAt: "desc" }, take: 1 }` plus a `groupBy` unread count (the pattern `/api/messages` already uses) | Bounded payload no matter how long threads get | P2 | Completed: `Promise.all`, unread via `groupBy`, latest message via PF-03 helper |
| PF-03 | ORM | Nested `include` with `take: 1` per parent (inbox, vehicles page). Without the `relationJoins` preview, Prisma resolves nested relations with separate `IN (…)` queries. Whether the per-parent `take` is pushed down depends on the Prisma version (*verify*) | Check with query logging. If the children are fetched unbounded, enable `previewFeatures = ["relationJoins"]` or denormalize `lastMessageAt`/preview onto `Conversation` | Avoids loading full message histories for list views | P2 (verify) | **Confirmed and fixed.** Query logging showed Prisma 6.19 sends no LIMIT for nested `take: 1` (all messages loaded). Replaced in 6 places by `DISTINCT ON` helpers (`lib/conversations/latest.ts`), checked against the old results on a local DB |
| PF-04 | Request latency | `POST /api/public/messages` and the visitor reply **await** `notifyOwner()`. The visitor waits for email (Resend API), web push and FCM to finish | Use `after(() => notifyOwner(...))` from `next/server` (Next ≥ 15.1) so the response returns once the message is saved. On Vercel `after` uses `waitUntil`; in standalone Node it runs after the response | Visitor send latency becomes DB-bound. A notification provider outage no longer slows visitors | P2 | Completed: `after()` in both public posting routes |
| PF-05 | Polling | `VisitorConversation` polls every 10 s even when the tab is hidden. `MessageThread` (owner) pauses but uses `router.refresh()`, which re-renders layout + page (see PF-01) | Pause visitor polling on `document.hidden`, back off (10 s → 30 s → 60 s) when idle, and refresh immediately on `visibilitychange`. For the owner thread, fetch `/api/conversations/:id` JSON instead of a full RSC refresh | Fewer requests and DB queries per open tab | P3 | Completed: visitor polling pauses while hidden, refreshes on return, backs off to 60 s on errors, and reloads right after sending |
| PF-06 | CPU | `qrSvgMarkup` computes the QR matrix twice (`create()` is called in both `qrSvgMarkup` and `qrRects`). The vehicles list renders a QR per vehicle per request | Compute once and pass the matrix through. Optionally memoize by URL | Small CPU saving | P3 | Completed: one memoized `qrMatrix()`. The print sheet re-encoded the QR **once per module** (~1,000× per sheet); now once |
| PF-07 | Bundle | `/print/[id]` ships 189 kB of page JS, most likely `pdf-lib` pulled in by `PrintPackActions` (client) | `await import("pdf-lib")` inside the click handler, or generate on the server via the existing `/api/vehicles/:id/sticker-a4` route | About 150 kB less first-load JS on the print page | P3 | Verified in build output: `/print/[id]` first load 395 kB → **197 kB** (pdf-lib loaded on click) |
| PF-08 | Scalability | Admin lists have hard caps without pagination: users 200, reports 100, stickers 100. Admin `users` has no search | Cursor or offset pagination + search (the vehicles and messages admin pages already paginate; reuse that pattern) | Admin views stay usable and complete past those counts | P2 | Completed: users/reports/stickers paginated (50/50/24 per page) with search on users and stickers |
| PF-09 | Rate limiting | Without Upstash, the limiter is per process. On serverless this is ineffective and memory grows to 10 k buckets before pruning | Configure Upstash in production. The code already supports it | Correct limits across instances | P2 | Deferred (ops): set Upstash env in production |
| PF-10 | Side effects on GET | `/api/vehicles/:id/sticker-asset` uploads to S3 on every GET | Make it idempotent (skip when the object exists, or key by token) or remove it (no consumers) | Removes needless storage writes | P3 | Partly addressed: deterministic per-token key under the owner prefix (B-04); still written on GET |
| PF-11 | Caching | Every marketing page (`/`, `/faq`, `/about`, …) is dynamic (`ƒ` in the build output). Verified cause: `components/site/Navbar.tsx` calls `getSession()` (reads headers) to switch between "Log in" and "Dashboard". Each anonymous visit to the marketing site therefore runs a session lookup | Render the Navbar's auth-dependent button in a small client component (`authClient.useSession()`) or a streamed Suspense island, so the marketing pages become static | CDN-cacheable marketing pages, and no DB hit per anonymous page view | P3 | Verified in build output: marketing pages are now `○ Static` (auth buttons are a client island) |
| PF-12 | Images | No `next/image`. Avatars and vehicle photos are raw `<img>` from arbitrary hosts, without width, height or lazy loading | Add `loading="lazy"`, explicit sizes and `decoding="async"`. If S-05 restricts hosts, `next/image` with `remotePatterns` becomes viable (after the S-01 upgrade) | Better CLS/LCP | P3 | Completed: width/height, lazy, async decoding, `no-referrer` |
| PF-13 | Background work | None exists. Retention cleanup, guest-session purge and notification retries have nowhere to run | Add a single cron entry point (Vercel Cron or a compose cron container) calling an authenticated `/api/cron/*` route | Enables D-04 and S-14 | P3 | Completed: traffic-triggered cleanup in `lib/maintenance/cleanup.ts` (no scheduler needed; the cron route was removed on 2026-12-22) |

### Things that are already efficient

- Unread counts per page use one `groupBy`, not per-row counts (no N+1 in the inbox).
- Composite indexes match the inbox (`vehicleId, updatedAt`) and unread (`conversationId, senderType, readAt`) access paths.
- Scan counters use atomic increments and are fire-and-forget on the visitor path.
- QR, PNG and PDF are generated as vectors without canvas or headless browsers.
- The Upstash limiter uses a single pipelined request with a 1.5 s timeout and a non-blocking fallback.
