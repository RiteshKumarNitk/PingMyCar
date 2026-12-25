# Production readiness

Status on 2026-12-24. **Verdict: not ready for a public launch yet.** The code
and tests are in good shape, but three blockers are open (rotation of leaked
credentials, lawyer review, operator name versus the Play organization), and
several operational items are NOT VERIFIED. Each item says how it was checked.

## Go-live blockers

| # | Blocker | Owner action | Status |
|---|---|---|---|
| 1 | Production database password and storage keys are in the public git history (S-15 / BR-01) | Rotate both, update Vercel, redeploy ([SECURITY_AUDIT.md](SECURITY_AUDIT.md#s-15--production-credentials-in-the-public-repository-critical)) | **Open** |
| 2 | Policy pages and business promises written by an engineer, not a lawyer | Have the pages and the promises below reviewed | **Open** |
| 3 | Policies named Ritesh Kumar as operator; the Play organization account shows the organization's legal name and address | Done 2026-12-25: operator is InnovateX Technology Private Limited (CIN U62013RJ2023PTC091046, from the certificate of incorporation), with its registered office. Check that Play shows the same name | **Closed** (check Play) |

Not needed: the 12-tester closed test (it applies to personal developer
accounts; this is an organization account, see [RELEASE.md](RELEASE.md) §5).

Done: Vercel functions now run in Singapore next to the database (BR-10,
verified after deploy, [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md)).

Strongly recommended before launch: an internal test on a few real phones,
including "Send a test notification" in the app, and a look at `/admin` →
Alerts to confirm phone alerts say "working" (BR-15).

## Business promises chosen in this audit (for review)

All in [`config/business.json`](../config/business.json); change them there.

| Promise | Value | Where it appears |
|---|---|---|
| Support email reply time | 1 business day | Contact page, app Settings |
| Grievance acknowledgement | within 24 hours | Privacy, Terms, Contact |
| Grievance resolution | within 15 days | Privacy, Terms, Contact |
| Deletion by email request | within 7 days | Delete-account page, RELEASE.md |
| Minimum age for owner accounts | 18 | Sign-in (web and app), Terms, Privacy |
| Notice before significant policy or terms changes | 7 days, in the app or by email | Privacy, Terms |
| Refunds | Nothing to refund: the service is free, no payments exist in the code | Refund & Cancellation page |
| Shipping | Nothing shipped: stickers are downloads | Shipping & Delivery page |
| Courts and law | Laws of India; courts at Jaipur, Rajasthan | Terms |
| Operator | InnovateX Technology Private Limited, CIN U62013RJ2023PTC091046; registered office Plot No. 31-D, Radha Swami Nagar, Mansarovar, Jaipur 302020; office and postal address Kartarpura Rd, Jaipur 302006. Grievance Officer: Ritesh Kumar | Every policy page, footer, contact page, app Settings |

Facts the policies state, taken from the code: conversations close after 30
days but are kept until the owner deletes them; sessions last 30 days; guest
sessions 24 hours; IPs are stored only as one-way hashes; push notifications
never show the message text; moderators must give a reason to read a
conversation and the access is logged.

## Environment variables (names only)

Set in Vercel → Settings → Environment Variables. Values never go in the repo.

| Variable | Needed for | Required in production |
|---|---|---|
| `DATABASE_URL` | Postgres (Neon, pooled) | Yes |
| `BETTER_AUTH_SECRET` (or `AUTH_SECRET`) | Signing sessions | Yes |
| `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` | Base URL for auth and links | Yes |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in (web client) | Yes |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google sign-in button | Yes |
| `AUTH_TRUSTED_ORIGINS` | Extra domains (custom domain) | Only with a custom domain |
| `GOOGLE_APPLICATION_CREDENTIALS_JSON` | Firebase Cloud Messaging (app push) | For app notifications |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | Browser push | For web push |
| `RESEND_API_KEY`, `ALERT_EMAIL_FROM` | Email alerts | For email alerts |
| `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | Neon object storage | For uploads / sticker copies |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`, `KV_REST_API_TOKEN`) | Shared rate limits across instances | Recommended (falls back to per-instance memory) |
| `TRUSTED_PROXY_HOPS` | Reading the client IP behind proxies | Optional |
| `INITIAL_SUPER_ADMIN_EMAIL` | First super admin | Optional, once |
| `RATE_LIMIT_VISITOR_PER_MINUTE`, `RATE_LIMIT_VEHICLE_PER_HOUR`, `RATE_LIMIT_CONVERSATION_PER_10_MIN` | Tuning | Optional (safe defaults) |
| `CSP_REPORT_ONLY` | Emergency switch: CSP report-only | Optional |

Which of these are actually set in Vercel: **NOT VERIFIED** from here (no
Vercel access was used). The live site works for sign-in-free pages and the
API answers, so the core ones are present.

## Database migrations

- **Status:** production reported "Database schema is up to date" (11
  migrations) on 2026-12-23 after B-20 was fixed. This audit adds **no
  migration**: no schema change, so nothing has to be applied before this
  push.
- **Vercel never runs migrations.** Before (or with) a push that adds one:
  1. Check what is pending: `prisma migrate status` with `DATABASE_URL`
     pointing at production (from a shell where you have checked it is
     production, not your local `.env` database).
  2. Apply: `prisma migrate deploy`.
  3. Confirm: `migrate status` says up to date; `/api/health?deep=1` is 200;
     `/v/<unknown>` is 404 (500 means schema drift).
- Never use `db push`, `migrate dev`, `migrate reset` or the seed script on
  production. Migrations are forward-only; never edit an applied one.

## Backups and restore

- Neon keeps a restore window (point-in-time restore) whose length depends on
  the plan. **NOT VERIFIED:** the plan and the window length for this project.
  Check Neon console → project → Settings → (history / restore window).
- No other backup exists. Recommended: a periodic `pg_dump` to private storage
  if the plan's window is short.
- Restore was **never tested**. Test once on a branch before launch.

## Scheduled jobs

None. Expired sessions, verifications and guest sessions are cleaned up after
normal requests (`lib/maintenance/cleanup.ts`), so no cron secret is needed.

## Health checks

- `GET /api/health`: process is up (no database).
- `GET /api/health?deep=1`: also runs `SELECT 1` with a 2 s timeout; 503 when
  the database is unreachable or waking up. Checked 2026-12-24: 200 (one 503
  during a cold start, BR-13).

## Logging and monitoring

- Logs: Vercel function logs (no message content or tokens are logged).
- Audit log: `AuditLog` table, viewable in `/admin/activity`.
- **Uptime check (added 2026-12-24):** `.github/workflows/uptime.yml` checks
  the home page and `/api/health` every 30 minutes, and every 6 hours also the
  database (`/api/health?deep=1`) and a sticker-link lookup (an unknown
  sticker must return 404; a missing migration would give 500, as in B-20).
  Each check is retried 3 times, 20 s apart, so a database cold start
  (BR-13) doesn't raise a false alarm. A failed run makes GitHub email the
  repository owner. The check script was run against production on
  2026-12-24 (all passed; the deep check needed one retry during a cold
  start); the first scheduled run on GitHub is NOT VERIFIED yet.
- **App crashes:** Play Console Android vitals (no SDK needed), see
  [RELEASE.md](RELEASE.md) §6.
- **Server error tracking (Sentry or similar): not set up.** Errors are only
  in the Vercel function logs. Needs an account and a decision to add its
  SDK.

## Rollback

- Code: Vercel → Deployments → pick the previous deployment → "Promote to
  Production" (instant). Or `git revert` and push.
- Database: migrations are forward-only. A bad migration is fixed by a new
  migration or a Neon restore to a branch.
- This audit's changes need no migration, so a code rollback is enough.

## Security settings to confirm (NOT VERIFIED here)

- Vercel deployment protection for preview URLs.
- Google OAuth consent screen published, with the privacy policy URL.
- The `neondb_owner` role is used by the app; a least-privilege role for the
  app would limit damage from a future leak.

## Mobile release

Signing via `mobile/android/key.properties` (git-ignored, present on the build
machine). Store checklist, Data safety answers and permissions:
[RELEASE.md](RELEASE.md).
