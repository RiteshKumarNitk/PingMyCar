# Development Guide

## Prerequisites

| Tool | Version used in the audit | Notes |
|---|---|---|
| Node.js | 24.22.1 (Dockerfile uses 22-alpine) | Any current LTS ≥ 22 |
| pnpm | 11.24.0 (pinned via `packageManager`) | `corepack enable` |
| Docker + Compose | — | For local Postgres 17 |
| Flutter SDK | — | Only for `mobile/` |
| Playwright browsers | — | `pnpm exec playwright install chromium` for the e2e and scan suites |

## First-time setup

```bash
pnpm install                 # also runs `prisma generate`
cp .env.example .env         # then fill in AUTH_SECRET and BETTER_AUTH_SECRET (same value)
pnpm db:up                   # Postgres on localhost:5433 (user/db per docker-compose.yml)
pnpm db:migrate              # apply migrations (dev)
pnpm dev                     # http://localhost:3100   health: /api/health
```

Generate a secret with `openssl rand -base64 32`. **Never commit `.env`.**

Optional: `pnpm db:seed` creates a local super admin (`admin@pingmycar.test`) and a demo owner (`demo@pingmycar.test`) with sample conversations. It refuses non-local databases and `NODE_ENV=production`. Passwords come from `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD`, or are generated and printed once. Sign in at `/login/staff`. Re-running never resets existing passwords.

To provision the first staff account on a real deployment, sign in with Google using the address in `INITIAL_SUPER_ADMIN_EMAIL`; it is elevated to SUPER_ADMIN on the first dashboard or admin load. Then remove the variable.

## Environment variables

| Variable | Required | Scope | Purpose |
|---|---|---|---|
| `DATABASE_URL` | yes | server | Postgres connection string |
| `AUTH_SECRET` / `BETTER_AUTH_SECRET` | yes (prod) | server | Session signing. Better Auth errors in prod with the default secret |
| `BETTER_AUTH_URL` | recommended | server | Auth base URL (falls back to the app URL) |
| `NEXT_PUBLIC_APP_URL` | **yes for `pnpm build`/prod** | public | Origin encoded into QR stickers and notification links. Build and prod throw without it |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | for owner login | server/public | Google OAuth. Redirect URI: `{APP_URL}/api/auth/callback/google` |
| `MESSAGE_MAX_CHARS` | no (500) | server | Message length cap |
| `RATE_LIMIT_VISITOR_PER_MINUTE` | no (5) | server | Public endpoint limit |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` (or `KV_REST_API_URL` / `_TOKEN`) | prod: strongly recommended | server | Shared rate limiting |
| `RESEND_API_KEY` / `ALERT_EMAIL_FROM` | no | server | Email alerts. Without a key, development logs the email; production logs only that it was skipped (S-08) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | no | server/public | Browser push (`npx web-push generate-vapid-keys`) |
| `GOOGLE_APPLICATION_CREDENTIALS_JSON` | no | server | Firebase service account JSON for FCM |
| `AWS_ENDPOINT_URL_S3` / `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION` | no | server | Object storage |
| `INITIAL_SUPER_ADMIN_EMAIL` | no | server | One-time super-admin bootstrap for a Google-verified email. Remove after use |
| `TRUSTED_PROXY_HOPS` | no (1) | server | Proxies in front of the app that append to `X-Forwarded-For`. The client IP is taken that many entries from the right (S-02). Ignored on Vercel, which is detected automatically |
| `AUTH_TRUSTED_ORIGINS` | no | server | Extra comma-separated origins allowed to call the auth API (e.g. a preview domain). The app URL is always trusted; localhost only outside production (S-07) |
| `RATE_LIMIT_VEHICLE_PER_HOUR` | no (30) | server | New conversations per vehicle per hour |
| `RATE_LIMIT_CONVERSATION_PER_10_MIN` | no (30) | server | Visitor replies per conversation per 10 minutes |
| `VAPID_SUBJECT` | recommended with push | server | Contact for push services: `mailto:` or `https:` URL (default `mailto:support@ownerping.invalid`) |
| `CRON_SECRET` | for cleanup | server | Bearer secret for `GET /api/cron/cleanup`; the route returns 503 until it is set |
| `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD` | no | local | Passwords for `pnpm db:seed` (generated when unset) |
| `POSTGRES_PASSWORD` | Compose only | local | Overrides the dev default `vehicle` for the Compose database |
| `DOCKER_BUILD=1` | Docker only | build | Enables `output: "standalone"` |
| `E2E_DATABASE_URL` | tests | test | Local throwaway DB for the e2e and integration suites (non-localhost is refused) |

Variables prefixed `NEXT_PUBLIC_` are embedded in the client bundle. Never put secrets in them.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Next dev server with Turbopack on port 3100 |
| `pnpm build` | `prisma generate && next build` (needs `NEXT_PUBLIC_APP_URL`) |
| `pnpm start` | Serve the production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test:unit` | Pure-logic Playwright tests (no DB or browser), about 5 s |
| `pnpm test:scan` | Renders stickers in Chromium and decodes the QR codes (no DB) |
| `pnpm test:e2e` | Browser flows. Starts its own dev server on `E2E_DATABASE_URL` |
| `pnpm test:integration` | Conversation privacy and authorization suite (local DB) |
| `pnpm test` | unit + e2e |
| `pnpm db:up` / `db:migrate` / `db:deploy` / `db:seed` | Postgres container / dev migrate / apply migrations / seed |
| `npx tsx scripts/test-owner-api.mjs` | Manual mobile-API end-to-end script (needs dev server + local DB) |

### Running the DB suites without Docker

Without Docker or a local Postgres, an embedded Postgres works for the e2e and integration suites. This is how they were run during the 2026-12 audit:

```bash
# in a scratch folder outside the repo
npm i @electric-sql/pglite @electric-sql/pglite-socket
npx pglite-server -p 54329 -m 10          # in-memory, keep running
# in the repo
export E2E_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable&connection_limit=1&pgbouncer=true"
DATABASE_URL=$E2E_DATABASE_URL pnpm db:deploy
npx playwright install chromium            # once
pnpm test:e2e
```

`pgbouncer=true` is required: PGlite is a single backend session, so Prisma's named prepared statements would collide. Blank `RESEND_API_KEY` and the `AWS_*` variables in the shell first, so the test server can't reach real email or storage with your `.env` keys.

If your own dev server already holds port 3100, set `E2E_BASE_URL=http://localhost:3200`: the test server starts on the port in that URL.

### E2E database (once)

```bash
export E2E_DATABASE_URL=postgresql://vehicle:vehicle@localhost:5433/pingmycar_test
# create the database first (e.g. `createdb` or psql), then:
DATABASE_URL=$E2E_DATABASE_URL pnpm db:deploy
pnpm test:e2e
```

Tests sign owners in through `tests/helpers/auth.ts` (Better Auth `test-utils` in the test process only). The app has no test-login backdoor.

## Docker

```bash
docker compose up -d postgres                 # DB only
docker compose up --build                     # postgres + migrate + web (port 3100)
docker compose --profile prod up --build      # + nginx on :80 (HTTP only; terminate TLS upstream)
```

The Compose database port is bound to `127.0.0.1` only. Set `POSTGRES_PASSWORD` in `.env` for anything beyond local development (S-09). `NEXT_PUBLIC_*` values are passed as build args, because Next.js inlines them at build time (A-08). The `web` healthcheck uses `/api/health?deep=1`, so it fails when the database is unreachable.

### Scheduled cleanup

Call `GET /api/cron/cleanup` with `Authorization: Bearer $CRON_SECRET` once a day (Vercel Cron, a host crontab, or any scheduler). It removes expired guest sessions, verifications and sessions.

## Mobile app

```bash
cd mobile
flutter pub get
flutter run --dart-define=PINGMYCAR_API_BASE_URL=http://10.0.2.2:3100 \
            --dart-define=PINGMYCAR_GOOGLE_CLIENT_ID=<WEB_CLIENT_ID>.apps.googleusercontent.com
flutter test
```

See `mobile/README.md` for Google and Firebase setup.

- `flutter analyze` and `flutter test` were last run on Flutter **3.47.9** (2026-12-22): clean, 171/171. Set `PMC_SHOTS=<dir>` to have `test/ui_layout_test.dart` write screenshots of every screen.
- Running `pub get` on an SDK other than the one that produced `pubspec.lock` rewrites the lockfile and `analysis_options.yaml`; don't commit those changes by accident.
- The emulator address (`http://10.0.2.2:3100`) must be in `AUTH_TRUSTED_ORIGINS` for name/photo editing and sign-out: the app sends its API base URL as `Origin` on authenticated Better Auth writes.

## Development workflow

1. Branch from `main` (`feature/<topic>` or `fix/<issue-id>`).
2. Pick an item from [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md) and set its status to *In Progress*.
3. Implement it while following the existing conventions: Zod schemas in `lib/validation`, ownership scoping on every query, audit rows for privileged actions, no new dependencies without justification.
4. **API changes:** check `mobile/lib/repositories/repositories.dart` for consumers. Changes must be additive or versioned. Update [API_DOCUMENTATION.md](API_DOCUMENTATION.md).
5. **Schema changes:** `pnpm db:migrate --name <change>`, review the SQL (no destructive changes without a data plan), and update [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md).
6. Verify: `pnpm typecheck && pnpm test:unit && pnpm build` (with env). Run `pnpm test:e2e` for anything touching auth, messaging or vehicles. CI (`.github/workflows/ci.yml`) runs typecheck, unit tests, `db:deploy` on a throwaway Postgres, the E2E and integration suites against that database, build and a critical-level audit on every PR and push to `main`. On failure, Playwright traces are uploaded as the `playwright-test-results` artifact. The scan suite is not in CI (see KNOWN_ISSUES).
7. Record the change in [CHANGELOG.md](CHANGELOG.md). Set the roadmap status to *Completed*, then *Verified* once tested. Update [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `pnpm typecheck` prints the old `tsc` 1.0 help text | `node_modules` missing, so a global ancient `tsc` ran. Run `pnpm install` |
| Build fails: `NEXT_PUBLIC_APP_URL must be set in production` | Set it (the real public origin for prod builds) |
| `You are using the default secret` | Set `BETTER_AUTH_SECRET`/`AUTH_SECRET` |
| "Continue with Google" missing | Google client env vars not set |
| `[rate-limit] DEGRADED` in logs | No Upstash configured; limits are per instance |
| `prepared statement "s0" already exists` | Connecting to PGlite or PgBouncer without `pgbouncer=true` in the URL |
| `pnpm db:seed` refuses to run | The database host isn't local. Use a local DB, or `SEED_ALLOW_REMOTE=1` only for a disposable branch database |
| Windows build symlink errors | Only with `DOCKER_BUILD=1` (standalone). Build normally on Windows |
