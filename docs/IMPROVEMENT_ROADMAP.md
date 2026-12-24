# Improvement Roadmap

The master issue list. Every finding in the other audit documents has an entry here. **Status values:** Identified · Planned · In Progress · Completed · Verified · Deferred.

**2026-12-21 implementation pass** (branch `audit/improvements-2026-12`, uncommitted for review):
- **Completed** means the change is in the code and passes typecheck, unit tests and the production build.
- **Verified** means it was also exercised by a test or measurement that actually ran: a unit test, a migration run, the build output, a script against a local database, or the e2e/integration suites (see *Verification after implementation* below).
- **Deferred** items list the reason, usually an owner decision, infrastructure, or a destructive change.

**Priority:** P0 critical security or breaking · P1 important functional or architectural · P2 UX, performance or maintainability · P3 optional.
**Complexity:** S (< ½ day) · M (½–2 days) · L (> 2 days).

## Verification baseline

Commands run on 2026-12-21 at commit `2776ba8` (Windows, Node 24.22.1, pnpm 11.24.0):

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile` | ✅ success (runs `prisma generate`; Prisma warns that `package.json#prisma` config is deprecated for Prisma 7) |
| `pnpm typecheck` | ✅ exit 0, no errors |
| `pnpm test:unit` | ✅ **79 passed** (4.8 s) |
| `pnpm build` (no env) | ❌ fails at prerender: `NEXT_PUBLIC_APP_URL must be set in production`. This is intended fail-fast behaviour, but it is undocumented |
| `pnpm build` with placeholder `NEXT_PUBLIC_APP_URL` + `BETTER_AUTH_SECRET` | ✅ success, 53 routes |
| `pnpm audit --prod` | ⚠ 39 advisories: 4 critical, 18 high, 14 moderate, 3 low (see S-01) |
| `pnpm test:e2e`, integration, scan, Flutter tests | ⏭ **not run**. They need a local throwaway Postgres (`E2E_DATABASE_URL`) and a Flutter SDK |

---

## Verification after implementation (2026-12-21)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ passed |
| `pnpm test:unit` | ✅ **96 passed** |
| `pnpm build` (placeholder env) | ✅ passed |
| `pnpm audit --prod` | ⚠ 7 advisories, **0 critical** (2 high, 5 moderate; all need major upgrades) |
| `prisma migrate deploy` + `migrate diff` (local PGlite) | ✅ 11 migrations applied, no drift |
| Integration suite (local PGlite) | ✅ **8/8** |
| `pnpm test:e2e` (local PGlite) | ⚠ **21/22**. The failure pre-dates this work (stale sticker-copy assertion, see CHANGELOG) |
| `pnpm test:scan` | ⚠ 5/6. The square-sticker decode fails identically on `2776ba8` |
| Flutter tests, manual browser review | ⏭ not run |

---

## Phase A — P0 (do first)

| ID | Module | Description | Current | Recommended | Benefit | Cx | Depends | Status |
|---|---|---|---|---|---|---|---|---|
| S-01 | `package.json` / lockfile | Critical advisories in locked `next` 15.5.25 and `better-auth` 1.7.5 | Vulnerable versions | `pnpm update next better-auth` (patches within the current ranges: ≥ 15.5.28, ≥ 1.7.7); optionally `images.unoptimized: true`; add an audit step to CI | Closes RCE and account-takeover advisories | S | e2e auth run for verification | **Completed.** next 15.5.31, better-auth 1.7.31, scoped overrides; audit 39→7, 0 critical. zod 4 **done** (2026-12-22). deepmerge-ts 8 (via prisma) and firebase-admin transitives **Deferred** (wait for upstream releases) |

## Phase B — P1

| ID | Module | Description | Current | Recommended | Benefit | Cx | Depends | Status |
|---|---|---|---|---|---|---|---|---|
| S-02 | `lib/security/ip.ts`, `lib/admin/audit.ts`, public routes | Rate limits can be bypassed by spoofing `X-Forwarded-For` | First XFF hop | Trusted-proxy-aware IP + per-vehicle/per-conversation limit keys + Upstash in prod | Stops message and notification flooding | M | — | **Verified** (unit tests for IP selection). Upstash in prod is PF-09 (ops) |
| B-01 | `app/api/vehicles/route.ts:31` | `color` dropped on vehicle create (web + mobile send it) | Not destructured or saved | Include `color` in `create` data | Data the user entered is saved | S | — | **Completed** |
| B-02 | `lib/validation/vehicle.ts`, `VehicleForm.tsx` | Optional vehicle fields (`registrationNumber`, `color`, `photoUrl`) cannot be cleared | `""`→undefined (= no change); `null` rejected | Update schema: `null` or `""` → `null` (clear); omitted → unchanged. Web form sends `null` for emptied fields. Mobile already sends `""`, which will start clearing | Fixes a visible editing bug on web and mobile | S | Contract: additive; mobile behaviour changes to what its code comment already intends | **Verified** (unit tests for clear/keep/set) |
| S-03 | Vehicle PATCH + admin `setQrActive` | Owner can undo an admin QR deactivation | Shared `qrActive` column | Add `qrDisabledByAdminAt` (migration); owner PATCH refuses re-activation; public page honours it | Moderation actions stick | M | DB migration | **Completed** (migration verified on a local DB) |
| S-04 | `app/api/devices/route.ts`, `lib/validation/device.ts` | Web-push endpoint SSRF and unbounded stored body | Any URL; raw body stored | https + push-service host allowlist; store normalized `{endpoint, keys}`; body cap | Removes SSRF and storage abuse | S | — | **Verified** (unit tests for allowlist + canonical form) |
| S-07 | `lib/auth/index.ts` | Hard-coded third-party trusted origins and fallback base URL | Two fixed vercel.app origins always trusted | Env-only origins; localhost only outside prod; fail fast | Correct origin trust per deployment | S | Confirm with owner that those domains are theirs or obsolete | **Completed.** Owner action: add those domains to `AUTH_TRUSTED_ORIGINS` if still in use |
| S-08 | `lib/notifications/email.ts`, `push.ts`, `fcm.ts` | Visitor message content in prod logs and on web-push lock screens | Logs the full body when no Resend key; web push sends the full body | Prod logs metadata only; web push uses `pushBody` | Privacy consistency | S | — | **Completed** |
| B-12 | `prisma/seed.ts` | Seeding a fresh DB fails: `ensureAccount` calls `auth.api.signUpEmail`, which Better Auth rejects (`sign-up.mjs:144` throws BAD_REQUEST when `emailAndPassword.disableSignUp` is true). The documented super-admin/demo logins can't be created. *Confirmed from source; not executed* | Signs up via disabled endpoint | Create the user + `credential` Account directly in the seed, hashing with Better Auth's password hasher (`ctx.password.hash` / `better-auth/crypto`), or temporarily build a seed-only auth instance without `disableSignUp` | Restores the only staff-provisioning path | S | Combine with S-09 | **Verified**: seed ran on a fresh local DB; a seeded account signed in through Better Auth's `signInEmail`; re-run is idempotent |
| S-09 | `prisma/seed.ts`, README, `.env.example`, `docker-compose.yml` | Published default super-admin credentials; fixed DB password and port exposed | Documented password; seed runs anywhere | Seed refuses non-local DB/prod; blank `INITIAL_SUPER_ADMIN_EMAIL`; compose password from env, port bound to localhost | Removes a known-credential path | S | — | **Verified** (seed refused a non-local host in a test run) |

## Phase C — P2

| ID | Module | Description | Recommended | Cx | Depends | Status |
|---|---|---|---|---|---|---|
| S-05 | Vehicle/user photo fields, public page | External image URLs leak visitor IPs to owners | Restrict to an https allowlist; move to uploads (U-08) | M | U-08 | **In Progress**: https-only (vehicle + user image hook), `no-referrer`, lazy images. Full fix needs uploads (U-08, Deferred) |
| S-06 | `next.config.ts` | No app-level security headers or CSP | `headers()` with nosniff, frame-ancestors, Referrer-Policy (no-referrer on `/c`, `/v`), HSTS; CSP Report-Only first | S | — | **Completed.** CSP enforced on 2026-12-22 after a violation-free run across all pages (`tests/e2e/csp.spec.ts`); `CSP_REPORT_ONLY=1` falls back |
| B-03 | `app/api/messages/route.ts:11` | Default page size is 1 when `limit` is omitted | Default to 20 when the param is absent | S | — | **Verified** (unit tests) |
| B-04 | `app/api/vehicles/[id]/sticker-asset` | S3 object outside the user prefix, never deleted; upload on every GET; no consumers | Remove the route (no consumers found), or key under `userprofile/<userId>/` and make it idempotent | S | Confirm no external consumer | **Completed**: key under `userprofile/<ownerId>/`, deterministic per token, `no-store`. Route kept (removal needs owner confirmation, A-05) |
| B-07 | `PublicVehicleScreen`, `/vehicle/[qrCode]` | Scan count includes owner previews, refreshes and bots; alias route ignores `?s=` | Skip counting when the viewer is the owner; pass `variantParam` in the alias; optional per-IP-hash dedupe window | S | — | **Completed** (bot detection unit-tested): skips bots/previews and the owner's own visits; alias passes `?s=` |
| B-11 | `app/api/health/route.ts` | Health check ignores the DB | Add `/api/health?deep=1` (or default) running `SELECT 1` with a timeout | S | — | **Completed**: `?deep=1` readiness check; compose healthcheck uses it |
| A-01 | `app/api/**` | Duplicated auth, parse and error handling; inconsistent codes | `lib/api/handler.ts` helpers; migrate incrementally; Origin check (S-12) | M | — | **Completed**: `lib/api/http.ts`; all owner routes migrated |
| A-02 | Validation schemas, API errors | Raw Zod text shown to users; no error codes | Custom messages + additive `code`/`fieldErrors` | M | A-01 | **Completed**: additive `code` + `fieldErrors`; human messages |
| A-06 | README, `docs/ARCHITECTURE.md`, branding | Docs drift (README says phone-OTP auth; ARCHITECTURE says no Redis); mixed names (OwnerPing / PingMyCar / innovatex VAPID contact) | Update the README; mark ARCHITECTURE.md historical; move the VAPID subject to env (`VAPID_SUBJECT`) | S | — | **Completed**: README fixed, ARCHITECTURE.md marked historical, `VAPID_SUBJECT` |
| A-07 | Tooling | No ESLint config or script, no CI | Add `next lint` (ESLint flat config) + a CI workflow: install, typecheck, unit, build, audit | M | — | **Completed**: CI workflow; ESLint (`pnpm lint`, Next.js core-web-vitals + TypeScript rules) since 2026-12-24, 0 errors and 0 warnings, run in CI. `next build` skips lint so a finding never blocks a deploy |
| A-08 | Build/deploy | Build fails without `NEXT_PUBLIC_APP_URL`; undocumented | Document it in DEVELOPMENT_GUIDE (done) and the Dockerfile `ARG`; optional clearer error | S | — | **Completed**: Dockerfile `ARG`s + compose build args |
| PF-01 | `app/dashboard/layout.tsx`, `lib/admin/bootstrap.ts`, `lib/onboarding.ts` | 6–7 sequential queries per dashboard navigation and poll | Early-exit bootstrap; dedupe role lookup; `Promise.all`; React `cache()` | S | — | **Completed** |
| PF-02 | `app/dashboard/page.tsx`, `/api/dashboard/summary` | Loads every message of the recent conversations | `take: 1` + `groupBy` unread | S | — | **Completed** |
| PF-03 | Inbox and vehicle list queries | Possible unbounded nested relation fetch (*verify*) | Query-log check; `relationJoins` or denormalize | M | — | **Verified**: query log showed no LIMIT; replaced with `DISTINCT ON` helpers, results matched on a local DB |
| PF-04 | Public message routes | Notifications awaited inline | `after()` from `next/server` | S | S-01 (newer Next OK) | **Completed** |
| PF-08 / U-03 | Admin users, reports, stickers | Hard caps, no search or pagination | Shared paginated, searchable admin table | M | — | **Completed** |
| PF-09 | Prod config | Rate limit per instance without Upstash | Configure Upstash env in production | S | Ops | **Deferred** (ops): needs Upstash credentials in production |
| D-04 / S-14 / PF-13 | Data retention | No purge of guest sessions or expired data; no cron | Traffic-triggered cleanup (no cron); retention policy aligned with the privacy policy | M | Product decision on retention | **In Progress**: guest/session purge runs from everyday traffic (cron route removed 2026-12-22). Conversation retention **Deferred** (needs a published policy) |
| D-05 | `Device` (web push) | Duplicate rows per endpoint possible | Normalize and upsert by endpoint | S | S-04 | **Verified** (unit test for canonical form) |
| U-01 | `components/shared/ConfirmModal.tsx` | No focus trap or focus restore | Radix Dialog (already installed) | S | — | **Completed** |
| U-02 | `VisitorConversation` | Visitors lose conversations when they lose the URL | Copy-link / Web Share button | S | — | **Completed** |
| U-04 | Forms | Raw validation errors | Field-level human messages | S | A-02 | **Completed** |
| U-08 | Vehicle and profile forms | Photo inputs need a pasted URL | Upload via the existing presign API, or hide the field | M | S-05 | **Deferred**: needs object storage configured to build and test uploads |

## Phase D — P3 (optional)

| ID | Description | Recommended | Cx | Status |
|---|---|---|---|---|
| S-10 | Admin server actions lack runtime validation | Zod-parse action args | S | **Completed** |
| S-11 | Report spam / no dedupe | One open report per conversation per reporter type; rate-limit the owner endpoint | S | **Completed** |
| S-12 | CSRF depends on SameSite only | Origin check in the shared handler | S | **Verified** (unit tests) |
| S-13 | Staff brute-force limits per instance (*verify*) | Better Auth DB or Redis rate-limit storage; staff 2FA | M | **In Progress**: 5/min sign-in rule. Shared storage + staff 2FA **Deferred** |
| B-05 | Token collision loop can exit still colliding (vanishingly unlikely) | Retry on unique violation (P2002) instead of pre-checking | S | **Completed**: bounded loop that throws instead of proceeding with a duplicate |
| B-06 / D-06 | Message + `updatedAt` writes not atomic | Nested write in a single `conversation.update` | S | **Verified**: nested writes; reply flows pass in the e2e and integration suites |
| B-08 / D-03 | Dead schema (`Notification`, `keptAt`), misleading retention comment | Implement or drop via migration; fix the comment | S | **Partly done** (2026-12-24): `Notification` now records owner reminders. `keptAt` still deferred: dropping it is destructive and needs an owner decision. Docs corrected |
| B-10 | Owner block: no suspension guard or audit; no unblock | Add the guard and an audit row; decide on unblock | S | **Completed**: suspension guard, audit row, idempotent, error shown, copy says owners can't undo. Owner unblock **Deferred** (product decision) |
| A-03 | No API versioning | Treat the current API as v1; add `/api/v2` only for breaking changes | S | **Completed** (documented: current API = v1) |
| A-04 | Duplication / legacy: `hasRealName` re-implemented in `publicVehicleView.ts`; `VEHICLE_TYPES` defined twice; `/vehicle/[qrCode]` alias; phone-login leftovers (`tempEmail`, `phoneNumber`); two divergent `NEON_SETUP.md` | Reuse the helpers; keep the alias (printed QRs may use it) but share code; delete the root duplicate doc after merging | S | **Completed** for `hasRealName` and `VEHICLE_TYPES`. Phone-login leftovers **Deferred** (removal needs confirmation). The duplicate root `NEON_SETUP.md` was **removed** on 2026-12-24 (it held real credentials, BR-01) |
| A-05 | Unused or stray: `components/ui/qr-code.tsx` (no importer), `replace_brand.js` (no-op), `hello.ts` (Neon placeholder), `.freebuff/`, unused permissions (`USER_ROLE_MANAGE`, `SYSTEM_SETTINGS_MANAGE`, `VEHICLE_MANAGE`, `STICKER_MANAGE`, `ORDER_*` never checked), `/api/storage/*` and `sticker-asset` (no consumers) | Remove after owner confirmation; keep `scripts/test-owner-api.mjs` but document it | S | **Deferred**: removals need owner confirmation (possible external consumers) |
| A-09 | Prisma `package.json#prisma` config deprecated for Prisma 7 | Move to `prisma.config.ts` | S | **Deferred**: moving to `prisma.config.ts` changes `.env` loading and the Docker deps stage; do it with the Prisma 7 upgrade |
| D-01, D-02, D-07, D-09 | Index and constraint tuning; vehicle deletion not audited | See DATABASE_DOCUMENTATION.md §6 | S | D-01 **Completed** (index), D-09 **Completed** (audit row); D-02, D-07 **Deferred** (need prod query plans / optional) |
| PF-05, PF-06, PF-07, PF-10, PF-11, PF-12 | Polling backoff, double QR compute, print bundle, GET side effect, static marketing pages, image attributes | See PERFORMANCE_REPORT.md | S–M | PF-05, PF-06, PF-12 **Completed**; PF-07, PF-11 **Verified** (build output); PF-10 partly (see B-04) |
| U-05, U-06, U-07, U-09, U-10 | Skeletons, skip link, privacy naming, "Seen" indicator, robots | See UI_UX_AUDIT.md | S | **Completed**. U-09 also covered by the updated integration privacy test |

## Newly found during implementation

| ID | Module | Description | Status |
|---|---|---|---|
| B-13 | `components/settings/IdentityForm.tsx` | Sent `undefined` for an emptied preferred name or photo URL, so they couldn't be cleared (same class as B-02) | **Completed** |
| PF-03b | `lib/qr/print-sheet.ts` | Re-encoded the QR code inside the per-module loop (~1,000 encodes per print sheet) | **Completed** (PF-06) |
| U-11 | `StartConversationForm` | "Step x of 2" was read as part of field names; the character counter announced every keystroke | **Completed**: steps `aria-hidden`; counter announces only near the limit |
| U-12 | `BlockConversationButton` | Failed silently on error | **Completed**: shows the server message |
| U-13 | `app/dashboard/vehicles/[id]/messages` | "Unread" only checked the newest message | **Completed**: real unread state via `groupBy` |

## Suggested implementation order (original plan)

1. **S-01** (dependency patch) → run the full verification including e2e auth.
2. **Quick, contained fixes:** B-01, B-02, B-12 (with S-09), B-03, S-08, S-04, S-07, S-09, B-11. Each is small with its own test.
3. **S-02** rate-limit hardening, then **S-03** (needs a migration).
4. **S-06** headers, PF-01, PF-02, PF-04 performance batch.
5. **A-01/A-02** API helper refactor (incremental, one route group per change).
6. UX batch: U-01, U-02, U-03/PF-08, U-04, U-08 (with S-05).
7. P3 cleanup after owner confirmation of removals.

Every change must update `CHANGELOG.md`, the status column here, and any affected document (API, DB, Known Issues).
