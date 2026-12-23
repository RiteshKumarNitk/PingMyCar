# Security Audit

Baseline: commit `2776ba8`, 2026-12-21, updated by the 2026-12-24 audit (S-15 to S-18, see [BUG_REPORT.md](BUG_REPORT.md)). The audit is a source review plus `pnpm audit --prod`. No penetration testing or live exploitation was performed. No credentials or secrets appear in this report.

Severity uses the requested scale (Critical / High / Medium / Low). Each finding links to a roadmap ID in [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md).

## Summary

| ID | Severity | Title | Status |
|---|---|---|---|
| S-01 | **Critical** | Known-vulnerable `next` and `better-auth` versions locked | Completed: `next` 15.5.31, `better-auth` 1.7.31, scoped overrides. Remaining advisories need major upgrades (Deferred) |
| S-02 | **High** | Client IP taken from spoofable `X-Forwarded-For`, so every IP rate limit can be bypassed | Completed (logic unit-tested) |
| S-03 | Medium | Owner can re-activate a QR code an admin deactivated | Completed |
| S-04 | Medium | Web-push registration accepts arbitrary endpoint URLs (blind SSRF) and unbounded bodies | Completed (allowlist unit-tested) |
| S-05 | Medium | Arbitrary external image URLs rendered to visitors (visitor IP and tracking leak) | In Progress: https-only + `no-referrer` + lazy loading; third-party hosts remain until uploads (U-08, Deferred) |
| S-06 | Medium | No security headers or CSP at the application level | Completed: headers on; CSP **enforced** since 2026-12-22 (`CSP_REPORT_ONLY=1` falls back) |
| S-07 | Medium | Hard-coded third-party origins in `trustedOrigins` and a hard-coded production base URL | Completed: needs `AUTH_TRUSTED_ORIGINS` if those domains are still yours |
| S-08 | Medium | Message content in logs and on web-push lock screens | Completed |
| S-09 | Medium | Published default super-admin credentials and an insecure compose DB password | Completed (seed verified on a local DB) |
| S-10 | Low | Admin server actions do not validate arguments at runtime | Completed |
| S-11 | Low | Report endpoints have no dedupe or owner-side rate limit | Completed |
| S-12 | Low | Custom API routes rely only on SameSite cookies for CSRF | Completed (unit-tested) |
| S-13 | Low | Staff password sign-in brute-force protection is per instance | In Progress: sign-in limited to 5/min; shared limiter storage and staff 2FA Deferred |
| S-14 | Low | Expired guest sessions are never purged | Completed: traffic-triggered cleanup, no scheduler (`lib/maintenance/cleanup.ts`) |
| S-15 | **Critical** | Production database password and storage keys committed to the public repository (BR-01) | In Progress: removed from the repo 2026-12-24; **rotation pending (owner)** |
| S-16 | Medium | Revoked sessions stayed valid in other browsers for up to 5 minutes (cookie cache, BR-07) | Completed: cookie cache off; integration-tested |
| S-17 | Medium | Upload-URL endpoint unlimited and open to suspended owners (BR-06) | In Progress: rate limit + suspension check; size cap impossible with pre-signed PUT, removal recommended |
| S-18 | Low | Check-then-act races: duplicate reports, admin QR hold overwrite (BR-02, BR-05) | Completed: advisory lock / conditional update; integration-tested |

Checked with **no finding**: SQL injection (all queries go through Prisma; the single `$executeRaw` is a parameterized tagged template), stored XSS (React escapes text; every `dangerouslySetInnerHTML` renders server-generated SVG or JSON-LD, and user-controlled vehicle names are XML-escaped in `lib/qr/a4Sheet.ts` and `print-sheet.ts`), IDOR on owner APIs (every lookup is scoped by `ownerId`), privilege escalation in RBAC (the role is read from the DB per request, role changes are SUPER_ADMIN only, and the last admin is protected), storage key traversal (`/api/storage/read` enforces the caller's prefix), secrets committed to git (**wrong in the 2026-12-21 audit**: `.env*` is ignored and `.env.example` is clean, but `NEON_SETUP.md` held real production credentials; see S-15), CORS (no permissive CORS headers are set anywhere).

---

## Implementation status (2026-12-21)

Implemented on branch `audit/improvements-2026-12`. See [CHANGELOG.md](CHANGELOG.md) for verification. In short:

- **S-01:** `pnpm audit --prod` went from 39 advisories (4 critical, 18 high) to **7 (0 critical, 2 high, 5 moderate)**. The remaining ones need major upgrades:
  - `zod` 3 → 4: **done on 2026-12-22**; `pnpm audit --prod` is now 5 (0 critical, 1 high, 4 moderate).
  - `deepmerge-ts` 7 → 8: Prisma CLI internals; wait for Prisma 7.
  - `uuid` 11, `glob` 14, `minimatch` 11: inside `firebase-admin` → `google-gax`/`gaxios`; wait for upstream.
- **S-02:**
  - `lib/security/ip.ts` uses `x-vercel-forwarded-for` only on Vercel; elsewhere it takes the X-Forwarded-For entry `TRUSTED_PROXY_HOPS` from the right.
  - Public posting is also limited per vehicle and per conversation (keys a client can't rotate).
  - Production should still configure Upstash (PF-09, ops).
- **S-03:** new `Vehicle.qrDisabledByAdminAt`. Admin deactivation sets it; owner PATCH refuses `qrActive: true` while it is set; the owner UI explains the hold.
- **S-04:**
  - https push-service allowlist.
  - 4 KB body cap (413).
  - Canonical storage; replaces older rows for the same endpoint.
- **S-05 (partial):**
  - Photo URLs must be https; this applies to vehicle PATCH and to the user `image` field through a Better Auth `databaseHooks.user.update.before` hook.
  - Public images use `referrerPolicy="no-referrer"` and lazy loading, and `/c`, `/v` and `/vehicle` send `Referrer-Policy: no-referrer`.
  - A third-party image host can still see the visitor's IP. Only first-party uploads (U-08) remove that.
- **S-06:** `next.config.ts` sends nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy, HSTS (production) and an **enforced** CSP (since 2026-12-22; it shipped Report-Only first). `tests/e2e/csp.spec.ts` fails on any violation across public, owner, visitor and print pages. `CSP_REPORT_ONLY=1` switches back to report-only without a code change.
- **S-07:**
  - The two hard-coded `*.vercel.app` origins and the hard-coded production base URL were removed.
  - Extra origins now come from `AUTH_TRUSTED_ORIGINS`; localhost is trusted only outside production.
  - **Action for the owner:** if either removed domain is still a live deployment of yours, add it to `AUTH_TRUSTED_ORIGINS`.
- **S-08:**
  - Production no longer logs email bodies.
  - Web push uses the short `pushBody`.
  - Push/FCM debug logs are development-only.
  - The VAPID contact comes from `VAPID_SUBJECT`.
- **S-09:**
  - The seed refuses non-local databases and production, and never uses a committed password.
  - `INITIAL_SUPER_ADMIN_EMAIL` is blank in `.env.example`.
  - The Compose DB password comes from env and its port is bound to `127.0.0.1`.
  - The README no longer publishes credentials.
- **S-10:** every admin server action Zod-validates its arguments.
- **S-11:** one open report per conversation (duplicates return `alreadyReported: true`); owner reports are limited to 10/hour.
- **S-12:** `requireOwner()` refuses cookie-authenticated state changes with a foreign `Origin` (Bearer/mobile requests are exempt).
- **S-13 (partial):** a Better Auth custom rule limits `/sign-in/email` to 5 per minute. The limiter storage is still per instance; shared storage and staff 2FA are deferred.
- **S-14:** `lib/maintenance/cleanup.ts` purges expired guest sessions, verifications and sessions after dashboard visits and guest-session creation (at most every 6 hours per instance). The former `GET /api/cron/cleanup` route and its `CRON_SECRET` were removed on 2026-12-22, which also removes a secret-protected endpoint from the attack surface.

The finding sections below are kept as written at the baseline for traceability.

## S-01 — Vulnerable dependencies (Critical)

`pnpm audit --prod` on 2026-12-21: **39 advisories (4 critical, 18 high, 14 moderate, 3 low).** The ones that matter:

| Package (locked) | Advisory | Patched |
|---|---|---|
| `next` 15.5.25 | GHSA-2464-fhr4-w9xw: unauthenticated RCE in the Image Optimization API when SVG files are used (critical). Plus a DoS in App Router server actions (high) | ≥ 15.5.28 |
| `better-auth` 1.7.5 | GHSA-965c-763c-88jm: OAuth state usable as a magic link to sign in as another user (critical). GHSA-r4xp-prcw-77qf: OAuth proxy account takeover (high) | ≥ 1.7.7 |
| `zod` (transitive, via better-auth) | Memory exhaustion on oversized constrained collections (high) | via better-auth update |
| `firebase-admin` 14.5.0 transitive | `cross-spawn`, `websocket-driver`, `fast-xml-parser` | Mostly unreachable in server-side FCM sending; update when available |

**Impact:** the app does not import `next/image`, but the `/_next/image` endpoint exists by default. The project does not enable the Better Auth magic-link or OAuth-proxy plugins, but the advisory concerns the OAuth state used by Google sign-in. Exploitability in this configuration was **not verified**. Treat as critical because both fixes are patch releases **inside the existing semver ranges** (`next ^15.5.0`, `better-auth ^1.3.0`).

**Remediation:** `pnpm update next better-auth`, then commit the lockfile. Re-run typecheck, unit tests, build and the e2e auth suite. Optionally set `images: { unoptimized: true }` in `next.config.ts`, since the optimizer is unused. Add `pnpm audit --prod --audit-level=high` to CI.

## S-02 — Spoofable client IP defeats rate limiting (High)

`lib/security/ip.ts` and `lib/admin/audit.ts` take the **first** `X-Forwarded-For` entry. The bundled `nginx.conf` uses `$proxy_add_x_forwarded_for`, which **appends** the real address, so the first entry is whatever the client sent. In a Docker deployment (port 3100 is published directly as well), an attacker can rotate the header on every request.

**Impact:** unlimited visitor messages to any owner's QR (spam and notification flooding of email, push and FCM), unlimited guest-session creation (unbounded `Verification` rows), and unlimited public reports. On Vercel the platform overwrites the header, so the risk is mostly for self-hosted deployments, plus the fact that the memory fallback is per instance there.

**Remediation:**

1. Derive the IP from a trusted source: `x-real-ip` set by your own proxy, or the *last* untrusted hop with a configurable `TRUSTED_PROXY_HOPS`. Use `request.ip`/`x-vercel-forwarded-for` on Vercel.
2. Add a second limiter key that cannot be spoofed: per `publicToken` (e.g. 20 new conversations per vehicle per hour) and per `visitorTokenHash` for replies.
3. Configure Upstash in production. Without it, limits are per instance (already warned in the logs).

## S-03 — Owner can override admin QR deactivation (Medium)

`setQrActive` (admin) and `PATCH /api/vehicles/:id { qrActive }` (owner) write the same column. An owner whose QR was disabled for abuse can turn it back on immediately. Broken access control on a moderation action.

**Remediation:** add `Vehicle.qrDisabledByAdminAt DateTime?` (migration). The admin action sets or clears it. The owner PATCH refuses `qrActive: true` while it is set (403 with a clear message), and the public page treats it as inactive. Contract: additive.

## S-04 — Web-push endpoint SSRF and unbounded body (Medium)

`POST /api/devices` validates `endpoint` with `z.string().url()` (any scheme, host or port, including internal addresses) and stores `JSON.stringify(body)` of the **entire** request. On every new message, `web-push` sends an HTTPS POST to that endpoint from the server.

**Impact:** an authenticated user can make the server send requests to internal hosts (blind SSRF, limited to an encrypted POST body) and can store arbitrarily large rows.

**Remediation:** require `https:` and a host allowlist of the known push services (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.notify.windows.com`, `web.push.apple.com`). Store only `{endpoint, expirationTime, keys}`. Cap the request body (e.g. 4 KB).

## S-05 — External image URLs on the public page (Medium)

`Vehicle.photoUrl` (any absolute URL, any scheme) and `User.image` (free text via `authClient.updateUser`) are rendered as `<img src>` on `/v/<token>` when the visibility toggles allow it. An owner can point these at a server they control and log the IP, user agent and timing of every visitor who scans. That contradicts the visitor-privacy promise. No script execution is possible, because the values are only used in `img src`.

**Remediation:** accept only `https:` URLs from an allowlist (Google avatar host and your storage domain). Better: wire uploads through the existing `/api/storage/presign` flow and serve them through a same-origin proxy or signed URLs.

## S-06 — No application-level security headers (Medium)

Headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`) exist only in `nginx/nginx.conf`. That config is unused on Vercel and bypassed by the directly published port 3100. There is no CSP or HSTS anywhere. `/c/<visitorToken>` URLs are bearer credentials, so the referrer policy matters.

**Remediation:** add `headers()` in `next.config.ts` for all routes: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`), `Referrer-Policy: strict-origin-when-cross-origin` (`no-referrer` on `/c/*` and `/v/*`), `Strict-Transport-Security` (production), `Permissions-Policy`. Start CSP in `Report-Only` mode, since inline JSON-LD and SVG need care.

## S-07 — Hard-coded trusted origins and base URL (Medium)

`lib/auth/index.ts` always trusts `https://rajweb-sage.vercel.app` and `https://ping-my-car.vercel.app`, and falls back to `https://ping-my-car.vercel.app` as the production `baseURL`. Every deployment trusts origins it may not control for Better Auth's origin and CSRF checks and callback redirects.

**Remediation:** build `trustedOrigins` only from env (`NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL`, Vercel URLs, optional comma-separated `AUTH_TRUSTED_ORIGINS`). Keep the localhost entries only when `NODE_ENV !== "production"`. Fail fast instead of falling back to a hard-coded domain.

## S-08 — Sensitive content in logs and lock screens (Medium)

- `lib/notifications/email.ts` logs the full email (recipient address, visitor message text, dashboard URL) whenever `RESEND_API_KEY` is unset, **including in production**.
- Web push (`push.ts`) sends `body` = the visitor's full message, which shows on the lock screen. FCM deliberately uses privacy-safe `pushBody`. The two are inconsistent.
- `[FCM]` info logs on every message (low value, noisy).
- Better Auth stores raw `Session.ipAddress`, while the project's own policy hashes IPs. Disclose it or disable it (`advanced.ipAddress.disableIpTracking`).

**Remediation:** log email bodies only when `NODE_ENV !== "production"`, otherwise log `"[email] skipped: provider not configured"`. Send `pushBody` to web push as well. Downgrade the FCM logs to debug.

## S-09 — Default credentials and DB password (Medium)

- The README and `.env.example` publish the seeded super-admin email and password. `.env.example` pre-fills `INITIAL_SUPER_ADMIN_EMAIL`. If `pnpm db:seed` is ever run against a shared or production DB, a known-password SUPER_ADMIN exists.
- `docker-compose.yml` uses fixed Postgres credentials and publishes `5433` on all host interfaces. The README presents the same compose file as the "full stack" production path.

**Remediation:** make `prisma/seed.ts` refuse to run when `NODE_ENV=production` or when the DB host is not localhost (mirror `tests/helpers/db.ts`), or generate a random password and print it once. Leave `INITIAL_SUPER_ADMIN_EMAIL` empty in `.env.example`. Use `${POSTGRES_PASSWORD:?}` in compose and bind the port to `127.0.0.1` (or don't publish it in prod).

## S-10 — Server actions without runtime validation (Low)

Server actions are callable with arbitrary arguments. `newRole`, `status`, `toStatus` and `reason` are trusted from TypeScript types. A non-string `reason` throws on `.trim()`, and invalid enums throw inside Prisma. All actions are permission-guarded first, so this is robustness, not escalation.

**Remediation:** parse arguments with Zod at the top of each action and return `{ ok:false, error }`.

## S-11 — Report spam (Low)

Unlimited reports per conversation (public: IP-rate-limited, but see S-02; owner: not limited). Each report creates an admin queue item.

**Remediation:** at most one open report per (conversation, reporter type). Rate-limit the owner endpoint.

## S-12 — CSRF on custom routes (Low, accepted)

Custom `/api/*` handlers authenticate by cookie and do not check `Origin`. They are protected by Better Auth's default `SameSite=Lax` session cookie, and by JSON bodies or non-simple methods for most routes. `POST /api/conversations/:id/block` has no body and would be form-postable cross-site if SameSite were ever relaxed.

**Remediation (cheap hardening):** in the shared handler helper (A-01), reject cookie-authenticated state-changing requests whose `Origin` is not in the trusted list.

## S-13 — Staff login brute force (Low, verify)

Staff use email+password. Better Auth's built-in rate limiter defaults to in-memory storage, so it is per instance on serverless. This was not verified at runtime.

**Remediation:** configure Better Auth `rateLimit.storage: "database"` or secondary storage (Redis), with stricter rules for `/sign-in/email`. Consider TOTP 2FA for staff.

## S-14 — Guest session accumulation (Low)

Guest rows are deleted only when an expired token is presented. Combined with S-02, the table can grow without bound.

**Remediation:** a periodic `DELETE FROM "Verification" WHERE identifier LIKE 'guest-session:%' AND "expiresAt" < now()` (cron or opportunistic on create).

---

## S-15 — Production credentials in the public repository (Critical)

`NEON_SETUP.md` and `docs/NEON_SETUP.md` (commit `eaf8e46`, 2026-09-23) held a
Postgres connection string with the production owner role's password, the Neon
project and endpoint identifiers, and a storage access key pair. The repository
is public. A comparison script (values never printed) confirmed on 2026-12-24
that the password still works for production. The 2026-12-21 history check
missed it because it looked only for `.env` files.

Done: both files replaced by a placeholder-only `docs/NEON_SETUP.md`; whole
history scanned with value-free scripts. No other real secret was found
(local Docker and CI database URLs use throwaway local passwords; the keystore
and `key.properties` were never committed).

**Owner actions (in this order; Neon and Vercel menu names may differ slightly):**

1. Neon console → project → branch `production` → Roles → `neondb_owner` →
   Reset password. Then Vercel → Settings → Environment Variables → update
   `DATABASE_URL` (and any other variable that holds the old URL) → Redeploy.
   Check `https://ping-my-car.vercel.app/api/health?deep=1` returns 200.
2. In the Neon console, open the project's object storage settings and create
   new access keys (menu names may differ slightly); update
   `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in Vercel; redeploy; then
   delete the old keys.
3. Update your local `.env` with the new values.
4. Optional, after rotation: remove the old values from git history
   (`git filter-repo`, then force-push). Not required once the values are dead.

Until step 1 is done, anyone can read and change the production database.

## S-16 — Session revocation delay (Medium)

Better Auth's cookie cache let a browser trust a signed session copy for 5
minutes. Deleting the account (or any session revocation) therefore didn't
sign other browsers out at once; with an open report the anonymized account
could still read the kept conversation. Cache disabled in `lib/auth/index.ts`;
`tests/integration/account-deletion.spec.ts` proves web and app sessions get
`401` immediately. Bearer (app) sessions were never cached.

## S-17 — Upload-URL endpoint (Medium)

`POST /api/storage/presign` has no client in the web or the app. It now
refuses suspended owners and allows 30 URLs per owner per hour. A pre-signed
PUT can't cap the object size; if no client will use the endpoint, delete it
(KNOWN_ISSUES).

## S-18 — Check-then-act races (Low)

Report filing now runs under a transaction-scoped advisory lock per
conversation; owner QR activation includes the admin-hold condition in the
update itself; vehicle and conversation deletes are conditional. Tests:
`tests/integration/concurrency.spec.ts`.

## Account deletion and "password confirmation"

Owners sign in only with Google, so there is no password to re-enter. Both
clients require two explicit steps ("I understand" plus a final confirmation)
and block double submits; the server derives the account from the session
only and refuses cross-site requests. A stronger step-up (sign in with Google
again before deleting) is a possible follow-up.

## Positive controls observed

- Visitor tokens: 256-bit and SHA-256 hashed at rest. Guest tokens: hashed, 24 h, revocable, and never accepted by `getSession()`.
- Public QR tokens use an unambiguous alphabet. Demo tokens cannot collide with real ones.
- Admin content access requires a reason and is audited *before* content is returned. The audit metadata allowlist prevents PII and secrets leaking into logs.
- Account deletion preserves moderation evidence while anonymizing the user. Staff accounts cannot self-delete.
- The super-admin bootstrap requires a provider-verified email, is idempotent and is audited.
- The test helpers refuse non-localhost databases. There is no test-login bypass in the app.
