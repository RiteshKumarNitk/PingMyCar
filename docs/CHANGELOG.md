# Changelog

All notable changes, newest first. Each entry references roadmap IDs from [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md) and states how it was verified.

Format: `## YYYY-MM-DD — summary`, then **Changed / Fixed / Security / Docs**, then **Verification**.

---

## 2026-12-21 — Quick UX fixes and fuller CI

**Changed**
- Mobile dashboard: the three stat tiles sit in one row (`StatCard compact`) instead of three full-width cards, so recent conversations are on the first screen; "View Messages" / "View QR" are hidden on phones, where the bottom nav and tiles already link there. The vehicle detail page uses the same compact tiles (it had 3 tiles in a 2-column grid).
- Blocked-notifications banner: explains the consequence, has per-browser "How to turn them on" steps (Chrome/Edge/Android, Firefox, Safari, iPhone/iPad home-screen app) and a "Check again" button that re-reads the permission without a reload.
- Visitor page: subtitle no longer repeats the "Connect with…" heading; "Step 1 of 2" / "Step 2 of 2" never break mid-label and start flush left when they wrap.

**Fixed**
- Vehicle detail page opened scrolled down with the keyboard up on phones: the edit form autofocused the nickname field. Autofocus now only on "Add vehicle".
- Stale e2e assertion: the downloadable sticker says "CONNECT WITH" since `097ebc6`; the test expected "NEED TO CONTACT". Noted the remaining wording mismatch on the A4 sheet as U-15 in KNOWN_ISSUES.

**CI**
- `.github/workflows/ci.yml` now installs Chromium and runs the E2E and integration suites against the job's Postgres service, uploading Playwright traces on failure. New script `pnpm test:integration`.

**Verification**
- Typecheck; unit 96/96; E2E 23/23 (first fully green run); integration 8/8, on PGlite.
- Screenshots at 390 px and 1366 px of the dashboard, vehicle page, notification help and visitor form; no page errors. On the vehicle page `scrollY` is 0 and nothing is focused; on "Add vehicle" the nickname field is focused.
- The new CI steps had not run on GitHub at the time of writing.

---

## 2026-12-21 — Fixes from a full-app walkthrough

A scripted walkthrough (visitor on mobile, owner on desktop and mobile, super admin) visited every page on a local seeded database and checked HTTP status, console and page errors, failed requests, mobile horizontal overflow and basic accessibility. It found:

**Fixed**
- B-14: signed-in non-admins opening any `/admin` URL hit an infinite redirect (`/admin/forbidden` was behind the guard that redirected to it). The admin layout now renders the "Access denied" state in place via `requireAdminLayout` in `lib/admin/auth.ts`; unauthenticated users still go to `/login`. Pre-existing.
- B-15: `nextCookies()` moved to the end of the Better Auth plugin list, as Better Auth requires.
- U-14: `data-scroll-behavior="smooth"` on `<html>` (Next.js deprecation warning).

**Verification**
- Typecheck; unit 96/96; e2e access + auth 9/9 (includes a new test for B-14); integration 8/8, on PGlite.
- As an owner, the HTML and RSC responses of all nine admin pages contain no admin data.
- First GitHub Actions CI run on `main` (`0081af1`) passed.

---

## 2026-12-21 — Implementation of the audit roadmap

Branch `audit/improvements-2026-12`, based on `main` at `2776ba8`; merged to `main` as `0081af1`. Statuses per item are in [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md).

**Security**
- S-01: `next` 15.5.25 → 15.5.31, `better-auth` 1.7.5 → 1.7.31. Transitive overrides in `pnpm-workspace.yaml` (postcss, source-map-js, cross-spawn, effect, websocket-driver; scoped `@google-cloud/storage>fast-xml-parser`, `jsonwebtoken>semver`). `images.unoptimized: true` (the app uses no `next/image`).
- S-02: trusted-proxy-aware client IP (`TRUSTED_PROXY_HOPS`; Vercel header only on Vercel). Per-vehicle and per-conversation limits for public posting. Audit IP hashing uses the same helper.
- S-03: `Vehicle.qrDisabledByAdminAt` admin hold. The owner can't re-activate a held QR (API 403 plus explanatory UI).
- S-04: web-push endpoint allowlist (https + known push services), 4 KB body cap, canonical storage.
- S-05 (partial): https-only photo URLs (vehicle PATCH, user `image` via a Better Auth hook); `no-referrer` and lazy images.
- S-06: security headers, HSTS in production, CSP in Report-Only mode, `no-referrer` on `/c`, `/v` and `/vehicle`.
- S-07: removed hard-coded third-party trusted origins and base URL; `AUTH_TRUSTED_ORIGINS`.
- S-08: no message bodies in production logs; web push uses `pushBody`; `VAPID_SUBJECT`.
- S-09: seed limited to local DBs and never uses committed passwords. Blank `INITIAL_SUPER_ADMIN_EMAIL` in `.env.example`. Compose DB password from env, port bound to `127.0.0.1`. Credentials removed from the README.
- S-10: Zod validation of every admin server action argument.
- S-11: one open report per conversation (`alreadyReported`); owner report rate limit.
- S-12: Origin check for cookie-authenticated state changes (`requireOwner`).
- S-13 (partial): `/sign-in/email` limited to 5/min.
- S-14: `GET /api/cron/cleanup` (Bearer `CRON_SECRET`) plus opportunistic guest-session purge.

**Fixed**
- B-01 vehicle color saved on create.
- B-02 / B-13: optional vehicle fields, preferred name and photo can be cleared.
- B-03 default page size.
- B-04 sticker-asset key under the owner prefix.
- B-05 token generation can't proceed with a duplicate.
- B-06 atomic message writes.
- B-07 scan counting skips bots, previews and owners; the alias passes `?s=`.
- B-10 block: suspension guard, audit, error display, honest copy.
- B-11 deep health check.
- B-12 seed works.
- Visitor page reloads immediately after the visitor sends a reply.

**Changed (API, additive; see API_DOCUMENTATION.md "Consumer impact")**
- Error bodies gain `code` (and `fieldErrors` for validation). Status codes are unchanged.
- Vehicle PATCH: `""`/`null` clear optional fields; `photoUrl` must be https; responses include `qrDisabledByAdminAt`.
- Reports return `alreadyReported` (200 for a duplicate).
- Visitor conversation messages carry a boolean `seen`.
- `/api/health?deep=1`, `/api/cron/cleanup`, 413 on oversized device registrations.

**Performance**
- PF-01 dashboard layout: one user query instead of about 6 sequential queries.
- PF-02 / PF-03: list views no longer load whole message histories. Prisma 6 sends no `LIMIT` for nested `take: 1`; replaced by `DISTINCT ON` helpers in 6 places.
- PF-04 notifications via `after()`.
- PF-05 visibility-aware visitor polling with backoff.
- PF-06 memoized QR matrix (the print sheet had re-encoded per module).
- PF-07 pdf-lib loaded on demand: `/print/[id]` first load 395 → 197 kB.
- PF-08 admin pagination and search.
- PF-11 marketing pages static.
- PF-12 image attributes.

**UI/UX**
- U-01 Radix confirm dialog.
- U-02 visitor "Copy link".
- U-03 admin search, pagination and empty states.
- U-04 human validation messages.
- U-05 route skeletons.
- U-06 skip link.
- U-07 "How privacy works" label.
- U-09 "Delivered/Seen".
- U-10 robots.
- Step labels and counter are quieter for screen readers.
- Block errors are shown.
- Real unread state on the per-vehicle inbox.

**Database**
- Migration `20261221090000_admin_qr_hold`: nullable `Vehicle.qrDisabledByAdminAt`, index `Report_assignedAdminId_idx` (D-01). Additive; no data rewritten.
- D-05 device dedupe, D-06 nested writes, D-09 vehicle-deletion audit.

**Tooling and docs**
- A-01/A-02 `lib/api/http.ts`.
- A-04 dedupe `hasRealName` / `VEHICLE_TYPES`.
- A-06 README, historical marker on `ARCHITECTURE.md`.
- A-07 CI workflow.
- A-08 Docker build args.
- New env vars documented in `.env.example` and DEVELOPMENT_GUIDE.
- All audit documents updated with statuses.

**Tests**
- New `tests/unit/audit-hardening.spec.ts`: 16 tests covering IP selection, push allowlist, canonical subscription, PATCH clearing, pagination, bot detection, Origin check and QR memo.
- `guest.spec.ts`: structural check accepts `requireOwner` (and asserts the guard itself uses the Better Auth session); new cron-protection check.
- Integration privacy test: allows the boolean `seen` on visitor messages only. The cron test now also checks that `/api/cron/cleanup` refuses anonymous and forged callers.

**Deferred (with reasons in the roadmap)**
- `zod` 4 and other major dependency upgrades.
- Shared limiter storage and staff 2FA (S-13).
- Photo uploads (U-08).
- Enforcing the CSP.
- Conversation retention policy.
- Dropping dead schema (D-03).
- AuditLog index redesign (D-02).
- ESLint.
- `prisma.config.ts` (A-09).
- File and permission removals (A-05).
- Owner unblock.
- Upstash in production (ops).

**Verification**
All commands run on 2026-12-21 (Windows, Node 24.22.1, pnpm 11.24.0) against the final code:
- `pnpm typecheck`: passed.
- `pnpm test:unit`: **96/96 passed** (79 existing + 16 new + 1 new structural check).
- `pnpm build` (placeholder `NEXT_PUBLIC_APP_URL` / `BETTER_AUTH_SECRET`): passed. Marketing pages are now static; `/print/[id]` first load is 197 kB (was 395 kB).
- `pnpm audit --prod`: **7 advisories (0 critical, 2 high, 5 moderate)**, down from 39 (4 critical, 18 high).
- **Database suites, run for the first time**, against an embedded local Postgres (PGlite via `pglite-socket`; Docker was not available). See DEVELOPMENT_GUIDE for the setup:
  - `prisma migrate deploy`: all 11 migrations applied. `prisma migrate diff` against `schema.prisma`: empty (no drift).
  - Integration suite: **8/8 passed**.
  - E2E suite: **21/22 passed**. The one failure (`artifacts.spec.ts:75`) **pre-dates this work**: the test expects the sticker text "NEED TO CONTACT", but commit `097ebc6` changed the sticker copy to "CONNECT WITH…". Left unchanged pending an owner decision.
- `pnpm test:scan`: 5/6 passed. The failing case (square sticker decode) **fails identically on untouched `2776ba8`** (checked in a temporary worktree), so it is pre-existing.
- QR output: byte-identical between `2776ba8` and this branch (SHA-256 over every sticker variant, the bare QR, the print sheet and the PNG).
- Scripts against the local DB:
  - The seed ran on a fresh DB; a seeded account signed in via Better Auth `signInEmail` and a wrong password was rejected.
  - Re-seeding is idempotent.
  - The seed refused a non-local host.
  - The latest-message helpers returned the same rows as the old nested includes.
  - `/api/cron/cleanup`: wrong secret → 401; right secret → 200, purged only the expired row, wrote `SYSTEM_CLEANUP`.
- Not run: Flutter tests, manual browser review, load testing. The CI workflow has not run on GitHub yet (nothing pushed).
- Test-environment safety: the suites ran with `RESEND_API_KEY`, `AWS_*` and FCM credentials blanked, so no real email, storage or push service was contacted.

---

## 2026-12-21 — Project audit and documentation baseline

**Docs**
- Added the `/docs` audit set: `README.md`, `PROJECT_ARCHITECTURE.md`, `PROJECT_STRUCTURE.md`, `API_DOCUMENTATION.md`, `DATABASE_DOCUMENTATION.md`, `SECURITY_AUDIT.md`, `PERFORMANCE_AUDIT.md`, `UI_UX_REVIEW.md`, `IMPROVEMENT_ROADMAP.md`, `KNOWN_ISSUES.md`, `DEVELOPMENT_GUIDE.md`, `CHANGELOG.md`.
- Existing `docs/ARCHITECTURE.md`, `docs/NEON_SETUP.md` and `docs/play-store-launch.md` were left unchanged.

**Code:** no application code, configuration, schema or data was changed.

**Verification (baseline, commit `2776ba8`)**
- `pnpm install --frozen-lockfile`: passed.
- `pnpm typecheck`: passed (0 errors).
- `pnpm test:unit`: 79/79 passed.
- `pnpm build`: fails without env (`NEXT_PUBLIC_APP_URL` required); passes with placeholder `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET`.
- `pnpm audit --prod`: 39 advisories (4 critical, 18 high).
- Not run: e2e, integration and scan suites, Flutter tests, manual browser testing.
