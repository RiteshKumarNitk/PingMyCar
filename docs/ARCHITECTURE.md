# Architecture

Updated 2026-12-24 (see "Changes in the 2026-12-24 audit" at the end). For a
short, non-technical summary see [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md).

Describes the implementation as of commit `2776ba8`, updated for the 2026-12-21 implementation pass (branch `audit/improvements-2026-12`). Issue IDs (e.g. `S-02`) refer to [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md).

## 1. System overview

```text
                    ┌────────────────────────── Next.js 15 app (single deployable) ───────────────────────────┐
 Visitor browser ──►│ /v/<publicToken>  /c/<visitorToken>        → /api/public/*  (no auth, IP rate-limited)    │
 Owner browser ────►│ /dashboard/*  (RSC + client components)    → /api/*         (Better Auth cookie)          │
 Flutter app ──────►│                                             → /api/*         (Bearer session token)        │
 Guest/reviewer ───►│                                             → /api/guest/*   (Bearer guest_ token, demo)   │
 Staff browser ────►│ /admin/*  (RSC + server actions)            → lib/admin/actions.ts (RBAC + audit)         │
                    │ /api/auth/*  (Better Auth handler)                                                         │
                    └───────┬───────────────┬──────────────┬──────────────┬───────────────┬────────────────────┘
                            │               │              │              │               │
                      PostgreSQL       Upstash Redis    Resend       Web Push (VAPID)   Firebase FCM
                      (Prisma)         (rate limit,     (email)      browser push       mobile push
                                        optional)                    services
                            │
                      S3-compatible object storage (Neon) — private bucket `userprofile`
```

There is one Next.js application. It serves the marketing site, auth, owner dashboard, admin console, public visitor pages and the JSON API. There is no separate backend service, queue or worker. All side effects (notifications, analytics) run inline in the request.

Deployment targets found in the code:

- **Docker**: `Dockerfile` builds a `standalone` image when `DOCKER_BUILD=1`. `docker-compose.yml` runs `postgres`, a one-shot `migrate`, `web`, and optionally `nginx` (profile `prod`, HTTP only, with TLS expected upstream).
- **Vercel**: implied by `VERCEL_*` handling in `lib/auth/index.ts` and `lib/security/rate-limit.ts`. There is no `vercel.json`.
- **Neon**: `neon.ts` declares auth, a private `userprofile` bucket, and a placeholder function `hello.ts`.

## 2. Frontend architecture

| Concern | Implementation |
|---|---|
| Routing | App Router route groups: `(marketing)`, `(auth)`, plus `dashboard/`, `admin/`, `print/`, `v/`, `vehicle/`, `c/` |
| Rendering | Mostly React Server Components that query Prisma directly. Client components handle forms, polling, modals and navigation state |
| Data fetching | Server pages call Prisma directly (not the API). Client components call `/api/*` with `fetch` and then `router.refresh()` |
| State management | No global store. Local `useState` plus server re-render (`router.refresh()`). One-shot `sessionStorage` flag for the "message sent" banner |
| Real-time | Polling only. The visitor page polls `GET /api/public/conversations/:token` every 10 s. The owner thread calls `router.refresh()` on an interval and pauses when the tab is hidden |
| Design system | Tokens in `app/globals.css` (oklch colors, navy and electric-blue brand, semantic success/warning/danger/comm). shadcn primitives in `components/ui/`. Shared states in `components/shared/` (`EmptyState`, `ErrorState`, `ConfirmModal`, `PageHeader`, `StatCard`) |
| Error vocabulary | `lib/ui/errors.ts` maps status → user-facing copy (`friendlyError`) |
| Service worker | `public/sw.js` handles web-push display and click-through |

## 3. Backend architecture

### 3.1 Layers

```text
app/api/**/route.ts          HTTP handlers (auth check → validate → Prisma → respond)
app/**/page.tsx (RSC)        Server-rendered pages querying Prisma directly
lib/admin/actions.ts         "use server" admin mutations (guard → mutate → audit → revalidate)
lib/*                        Domain helpers: auth, security, validation, notifications, qr, storage, guest, account
lib/db                       Prisma client singleton
```

There is no service or repository layer. Route handlers and pages call Prisma directly, so ownership filters (`vehicle: { ownerId }`) appear in every handler. A thin shared layer in `lib/api/http.ts` handles the session/CSRF guard, body parsing and the error shape (A-01). Small domain helpers live in `lib/reports.ts`, `lib/vehicles/` and `lib/conversations/`.

### 3.2 Authentication

- **Better Auth** (`lib/auth/index.ts`) with the Prisma adapter. Sessions last 30 days. There is **no cookie cache** (since 2026-12-24, BR-07): every request checks the session row, so deleting an account or a session signs that browser or phone out at once.
- **Owners**: Google OAuth only. Email+password is enabled **for sign-in only** (`disableSignUp: true`) so pre-provisioned staff can use `/login/staff`.
- **Mobile**: the `bearer()` plugin. The app receives the session token in `set-auth-token` and sends `Authorization: Bearer <token>`. It uses the same `Session` table.
- **Guests**: a separate mechanism (`lib/guest/session.ts`). A `guest_`-prefixed random token is stored as a SHA-256 hash in the `Verification` table with a 24 h expiry. `getSession()` never recognises it, so it only unlocks `/api/guest/*`.
- **Visitors**: no identity. A conversation is addressed by a 256-bit random `visitorToken`. Only its SHA-256 (`Conversation.visitorTokenHash`) is stored.
- `lib/auth/session.ts`: `getSession()` returns the session or null (used by APIs). `requireSession()` redirects to `/login` (used by pages).
- Post-login routing (`lib/onboarding.ts → postLoginPath`): staff → `/admin`, no real name or no vehicle → `/onboarding`, otherwise → `/dashboard`.

### 3.3 Authorization

| Subject | Rule | Where |
|---|---|---|
| Owner resources | Every query filters by `ownerId = session.user.id` (directly or via `vehicle.ownerId`). A foreign ID returns 404 | Each route handler |
| Suspended owners | `suspendedOwnerGuard()` returns 403 on vehicle CRUD, profile update and reply. It is not applied to block, report, devices or read | `lib/admin/guards.ts` |
| Admin RBAC | 7 roles (`USER < SUPPORT < MODERATOR < OPERATIONS < ANALYST < ADMIN < SUPER_ADMIN`) and 21 permissions. The role is re-read from the DB on every check. `SUPER_ADMIN` holds every permission | `lib/admin/permissions.ts`, `lib/admin/auth.ts` |
| Admin pages | The layout requires `ANALYTICS_READ`. Each page re-guards with its own permission | `app/admin/**` |
| Admin analytics | `/admin/analytics` (`ANALYTICS_READ`): counts for the last 7, 30 or 90 India days, per-day columns, conversations by category, most-picked messages and replies, plus all-time scans by sticker style, vehicles by type and alert devices. Read-only queries on existing tables; nothing new is tracked. `/admin/stickers` (`STICKER_READ`) lists print layouts with scans and QR state. There is no Orders section: OwnerPing sells nothing | `lib/admin/analytics.ts`, `app/admin/analytics/`, `components/admin/charts/` |
| Admin mutations | Server actions call `guard(permission)`, then mutate, then write an audit row | `lib/admin/actions.ts` |
| Super-admin bootstrap | A Google-verified account whose email equals `INITIAL_SUPER_ADMIN_EMAIL` is elevated once, with an audit row | `lib/admin/bootstrap.ts` |

### 3.4 Request flows

**Visitor sends first message:** `POST /api/public/messages`

Since 2026-12-24 nobody types messages. Visitors, owners and visitor follow-ups choose admin-managed predefined messages (`NotificationCategory` → `NotificationMessageTemplate`, edited in `/admin/categories`). Clients send ids; the server copies the template's text into `Message.body` and never stores text from the request. Code: `lib/templates/` (rules, store, validation, defaults, icons).

1. Rate limit per hashed IP (`RATE_LIMIT_VISITOR_PER_MINUTE`, default 5/min).
2. Zod validation (`publicToken`, `categoryId`, `messageId`; anything else is dropped).
3. Vehicle lookup by `publicToken`. Checks `qrActive`, owner not suspended, `allowMessages`.
4. `resolveTemplate`: the message must exist, be enabled and not deleted, and belong to an enabled `CONTACT` category with that id. Then the category's `ownerSwitch` must be allowed by the vehicle's profile.
5. Per-vehicle rate limit (`RATE_LIMIT_VEHICLE_PER_HOUR`, default 30/h).
6. One transaction holding `pg_advisory_xact_lock(hashtext('template-send'), hashtext(vehicleId))`: refuse with 409 if `NotificationHistory` has the same message for this vehicle within its cooldown (at least a minute); else create `Conversation` (expires in 30 days, `reason` = the category's `reasonCode`, `categoryId`), its first `Message` (`templateId`) and a `NotificationHistory` row (snapshot of category name, text, priority).
7. `after(() => notifyOwner())`: web push, FCM and email in parallel via `Promise.allSettled`, **after** the response is sent (PF-04). Title by priority ("Emergency: …", "Urgent: …", "New message about …").
8. Return `{ visitorToken }`. The client navigates to `/c/<visitorToken>`.

**Owner replies:** `POST /api/conversations/:id/reply` with `{ messageId }` (an `OWNER_REPLY` template). Session + origin check → suspension guard → ownership → open and not expired → template check → one transaction with a per-conversation advisory lock: duplicate/cooldown check, message + `updatedAt`, history row. The visitor is not notified; they see the reply on their next poll. Visitor follow-ups work the same way with `VISITOR_REPLY` templates.

**Public page view:** `/v/<publicToken>` → `PublicVehicleScreen`. Demo tokens render static data. Otherwise: vehicle + profile + owner → inactive screen, or `buildPublicVehicleView()` (the privacy boundary). A fire-and-forget `scanCount++` runs, plus a per-variant JSONB increment when `?s=<variant>` is present. Bots, link previews and the owner's own visits are not counted (B-07).

### 3.5 Notifications

`lib/notifications/index.ts → notifyOwner()` fans out to:

- `push.ts`: web push to `Device` rows with `platform=WEB`. The subscription JSON is stored in `fcmToken`. Rows are pruned on 404/410.
- `fcm.ts`: FCM HTTP v1 via `firebase-admin` to `ANDROID`/`IOS` rows. The lock-screen text is privacy-safe. Dead tokens are pruned.
- `email.ts`: Resend. Without `RESEND_API_KEY`, development logs the email and production logs only that it was skipped (S-08). Web push uses the short, privacy-safe `pushBody`.

Failures never fail the visitor's request.

The senders return how many devices accepted the message; only the test route (`POST /api/devices/test`) uses that. Since 2026-12-24 the visitor's poll (`GET /api/public/conversations/:visitorToken`) can send **one reminder** per conversation when the owner hasn't replied or opened the message within 3 minutes (up to 60 minutes after the first message). The reminder is recorded as a `Notification` row and sent with `notifyOwner()` after the response; the rules live in `lib/notifications/reminderRules.ts` and are free of database code so they can be unit-tested. No cron is involved: the reminder rides on the visitor's own polling, so a visitor who closes the page before 3 minutes gets no reminder sent. The admin dashboard shows reply rate, median time to first reply and reminders sent for the last 30 days (`lib/admin/responseStats.ts`).

### 3.6 Storage

`lib/storage/s3.ts` is a singleton S3 client and a no-op when `AWS_*` is unset. It mints pre-signed PUT URLs (5 min; at most 30 per owner per hour, never for suspended owners) and GET URLs (60 s) under `userprofile/<userId>/…`. No web or app screen uploads through it today. Account deletion removes that prefix. The sticker-asset route also writes inside it (B-04 fixed).

### 3.7 Rate limiting

`lib/security/rate-limit.ts` uses a fixed-window counter in Upstash Redis (pipeline `INCR`, `PEXPIRE NX`, `PTTL`, 1.5 s timeout). It falls back to a per-process `Map` and reports `degraded: true`. IP keys are a SHA-256 of the client IP from `lib/security/ip.ts`: `x-vercel-forwarded-for` on Vercel, otherwise the X-Forwarded-For entry `TRUSTED_PROXY_HOPS` from the right (S-02). Public posting is also keyed per vehicle and per conversation, which a client can't rotate.

### 3.8 Background work

`after()` (from `next/server`) runs owner notifications and expired-data cleanup after the response. There is no cron: `scheduleCleanup()` (`lib/maintenance/cleanup.ts`) is called from the dashboard and guest-session creation and runs at most once every 6 hours per server instance.

### 3.8 Logging and audit

- Logs use `console.*` only. There is no structured logger, log levels or request IDs, except inside audit rows.
- `AuditLog` (`lib/admin/audit.ts`): best-effort writes, a metadata key allowlist, IP stored as SHA-256, user agent truncated to 300 characters, and a per-write `requestId` (random, not correlated with any log line).

## 4. Database

PostgreSQL via Prisma, with 11 models and 10 migrations. See [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md).

```text
User 1─* Session, Account, Device, Notification, Vehicle, AuditLog(actor), Report(assignee)
Vehicle 1─1 VehicleProfile
Vehicle 1─* Conversation 1─* Message
                          1─* Report
Verification (Better Auth tokens + guest sessions)
```

## 5. Integrations

| Integration | Purpose | Config | Behaviour when unset |
|---|---|---|---|
| Google OAuth | Owner sign-in | `GOOGLE_CLIENT_ID/SECRET` | Button hidden; warns in production |
| Resend | Email alerts | `RESEND_API_KEY`, `ALERT_EMAIL_FROM` | Logs email to stdout |
| Web Push | Browser alerts | `VAPID_*`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Skipped |
| Firebase Admin | Mobile push | `GOOGLE_APPLICATION_CREDENTIALS_JSON` | Skipped |
| Upstash Redis | Shared rate limit | `UPSTASH_REDIS_REST_*` or `KV_REST_API_*` | Per-instance memory limiter |
| S3 storage | Uploads / sticker assets | `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | Presign returns 503; sticker SVG streams inline |

## 6. Mobile client (consumer of the API)

`mobile/` is a Flutter app. `mobile/lib/repositories/repositories.dart` is the single API consumer. Endpoints it uses: `auth/get-session`, `auth/sign-in/social`, `auth/sign-out`, `guest/session`, `guest/*`, `account`, `dashboard/summary`, `vehicles` (+ `:id`, `qr.png`, `sticker-a4` (print screen without a design; the single-design print is built on the device)), `messages`, `conversations/:id` (+ `read`, `report`, `reply`, `block`, DELETE), `devices/mobile`. **Any contract change to these endpoints must stay backward compatible with released app builds.**

## 7. Architecture assessment

**Strengths**

- Clear privacy boundary (`buildPublicVehicleView`). Visitor tokens are hashed at rest. Mobile push text is privacy-safe.
- Consistent ownership scoping. Foreign IDs return 404, never 403, so they don't leak existence.
- Well-designed RBAC: the role is read from the DB on every check, permissions are least-privilege, content access requires a reason and is audited, and there is a last-admin safeguard.
- Thoughtful degradation: every external integration is optional and non-fatal.
- Good test coverage of pure logic (96 unit tests), and e2e/integration suites that refuse non-local databases. CI runs typecheck, unit tests, migrations and the build.

**Weaknesses**

- Status codes stay inconsistent for compatibility (e.g. closed conversation → 400); the additive `code` field disambiguates (A-01, A-02).
- Expired-data cleanup needs some traffic to run (no scheduler), and conversation retention is undecided (D-04).
- Rate limits still need Upstash in production to be shared across instances (PF-09). The CSP is Report-Only (S-06).
- Dead or legacy artifacts: phone-login fields, `keptAt`, unused permissions, stray scripts (A-04, A-05, D-03). The `Notification` table is used since 2026-12-24, for owner reminders.
- The original MVP plan is kept as a historical design document in [MVP_PLAN.md](MVP_PLAN.md).

## 8. Changes in the 2026-12-24 audit

| Area | Change |
|---|---|
| Business details | One source, [`config/business.json`](../config/business.json): read by `lib/business.ts` (website: policy pages, footer, contact, sign-in consent, sitemap/robots fallback, web manifest) and generated into `mobile/lib/core/business.dart` by `scripts/sync-business-details.mjs` (app: Settings, sign-in consent). Tests fail if the two drift. |
| Legal pages | `/privacy-policy`, `/terms`, `/refund-policy`, `/shipping-policy`, `/cookie-policy`, `/contact`, `/delete-account`, all on the shared `components/site/LegalPage.tsx`. |
| Sessions | Cookie cache off (BR-07). Cost: one indexed query per web request. |
| Races | Report filing serialized per conversation with `pg_advisory_xact_lock`; vehicle and conversation deletes and QR activation are conditional writes (`isRecordNotFound` in `lib/db`). |
| Icons | `scripts/generate-icons.mjs` builds Android (legacy, adaptive, monochrome), iOS, Play and web icons from `mobile/assets/icon.png`. |
| Hosting (measured) | Requests enter Vercel at Mumbai (`bom1`), functions run in Washington DC (`iad1`), the database is in Singapore. Moving functions to `sin1` is proposed (BR-10). |

### Route map (pages)

- Public: `/`, `/how-it-works`, `/for-owners`, `/stickers`, `/faq`, `/about`,
  `/privacy` (explainer), the legal pages above, `/login`, `/signup`,
  `/login/staff`.
- Visitor: `/v/[publicToken]` (vehicle page), `/vehicle/[qrCode]` (old alias),
  `/c/[visitorToken]` (private conversation).
- Owner (Google session): `/onboarding`, `/dashboard`, `/dashboard/vehicles/*`,
  `/dashboard/messages/*`, `/dashboard/stickers`, `/dashboard/profile`,
  `/dashboard/settings`, `/print/[id]`.
- Staff (role from the database): `/admin/*`.

API routes are listed in [API_DOCUMENTATION.md](API_DOCUMENTATION.md);
environment variables in [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).
There are no payments, webhooks or cron jobs.
