# Bug report: audit of 2026-12-24

Scope: the whole repository at `c5c0eb3` (web app, API, database access, Flutter
app, docs and git history), plus read-only checks of the live site. Earlier
findings (B-, S-, PF- and U- IDs) are tracked in [KNOWN_ISSUES.md](KNOWN_ISSUES.md),
[SECURITY_AUDIT.md](SECURITY_AUDIT.md) and [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md).
This report covers what this audit found.

**Reproduced** means the problem was shown by running something (a test, a
script or a request), not only by reading code. All destructive and concurrency
tests ran against a throwaway in-memory Postgres (PGlite) on this machine, never
against production.

## Summary

| ID | Severity | Area | Problem | Status |
|---|---|---|---|---|
| BR-01 | **Critical** | Secrets | Production database password, storage keys and database identifiers committed to the public repository | Removed from the repo. **Rotation is still needed (owner action)** |
| BR-15 | **High** | Notifications | Owner reports that phone notifications don't arrive | **Cause found:** the app never asked to allow notifications, and Android 13+ starts apps with them off. Alerts arrive once allowed (confirmed by the owner). Fixed: Home now asks, see below |
| BR-10 | **High** | Performance | Server functions run in the USA while the database is in Singapore | **Fixed and verified**: functions run in Singapore (`sin1`); database requests about 2× faster |
| BR-07 | Medium | Auth | Deleting the account didn't sign out other browsers for up to 5 minutes | Fixed and tested |
| BR-06 | Medium | Storage | Unused upload-URL endpoint: no rate limit, open to suspended owners | Fixed (limit + suspension check); size cap not possible, see below |
| BR-09 | Medium | Store readiness | App icons had a white frame; no adaptive, monochrome or Play icon | Fixed (generated from one source) |
| BR-12 | Medium | Legal | Missing refund, shipping and cookie pages; policy without operator or Grievance Officer; no consent text on sign-in; app had no Terms/Privacy links or phone support | Fixed |
| BR-02 | Low | Reports | Two reports filed at the same moment both get saved | Fixed and tested |
| BR-03 | Low | Vehicles | Deleting a vehicle twice at once returns a server error (500) | Fixed and tested |
| BR-04 | Low | Conversations | Deleting a conversation twice at once returns 500; a report filed mid-delete could be lost | Fixed and tested |
| BR-05 | Low | Moderation | An owner request could re-enable a QR code an admin turned off moments earlier | Fixed; race not reproduced |
| BR-08 | Low | Web | Web icons were JPEG files with a `.png` name (wrong type, 1024 px favicon) | Fixed |
| BR-11 | Low | Docs | Setup doc told people to run `prisma db push` against the production database | Fixed |
| BR-13 | Low | Operations | After a quiet period the first database request takes 2 to 3 s; `/api/health?deep=1` reported 503 once | Open: Neon setting (scale to zero) |
| BR-14 | Low | Web | On a 320 px wide phone every marketing page scrolled sideways by 6 px (the header's button did not fit) | Fixed and tested |

No payment code exists (the service is free), so there were no payment or stock
bugs to look for.

## Details

### BR-01: Production credentials committed to the public repository (Critical)

- **Where:** `NEON_SETUP.md` and `docs/NEON_SETUP.md`, added in commit `eaf8e46`
  (2026-09-23), still present in `c5c0eb3`. The GitHub repository is public
  (anonymous `git ls-remote` succeeds).
- **Problem:** both files contained a full Postgres connection string with the
  password of the production database's owner role, the Neon endpoint and
  project identifiers, and an S3 access key pair for Neon object storage.
- **Root cause:** a setup guide was written with real values instead of
  placeholders; secret scanning was not part of the workflow.
- **Reproduced:** yes. A history scan (`git log -p --all`, values never
  printed) found them; a script compared them with the live production
  connection details and confirmed the password **is still valid** for the
  production owner role and the endpoint is the production one.
- **Fix:** `docs/NEON_SETUP.md` rewritten with placeholders only; the root copy
  deleted. Git history still contains the values, so **rotation is the real
  fix** (owner action, see [SECURITY_AUDIT.md](SECURITY_AUDIT.md) S-15):
  reset the `neondb_owner` password in Neon, update `DATABASE_URL` in Vercel,
  redeploy; create new storage keys, update `AWS_ACCESS_KEY_ID` /
  `AWS_SECRET_ACCESS_KEY`, revoke the old ones. Rewriting git history is
  optional once the credentials are rotated.

### BR-15: Phone notifications don't arrive (High)

- **Reported:** by the owner on 2026-12-24 ("mobile notification not working").
- **Cause (found later the same day):** notifications were off on the
  owner's phone. Android 13 and later start every app with notifications
  off, and the app only asked when the owner opened Settings →
  Notifications themselves, so a new owner never got alerts. Once they were
  allowed, alerts arrived (confirmed by the owner); the server key was fine.
- **Fixed (app):** Home asks once per launch while notifications are off
  (an explanation, then Android's own dialog) and keeps a "Notifications
  are off" banner with a button until they're on. If Android won't show
  its dialog any more, the button opens the app's notification settings; a
  muted message channel opens that channel's settings. Nothing shows in a
  demo session.
- **Checked, and fine:**
  - The release APK is built for Firebase project `pingmycar-da11d`
    (sender 399111291922), the same project as `google-services.json`.
  - Phones register: production has 3 Android device rows for 2 owners,
    updated on 2026-12-24 (read-only count; no tokens read). The owner who
    got today's visitor message had 2 phones registered at the time.
  - The server builds a valid high-priority FCM message on the app's
    channel (`ownerping_messages`), unit-tested.
- **Not verifiable from here:** whether Vercel's
  `GOOGLE_APPLICATION_CREDENTIALS_JSON` is set, readable and from
  `pingmycar-da11d`. Every one of those failures is silent today: the
  visitor's message still saves, and only Vercel's function log says why.
- **Fixed:**
  - A key pasted with real line breaks inside the private key (invalid JSON)
    or with its line breaks still written as `\n` is now read correctly
    (`parseServiceAccount`, unit-tested). Both are common when pasting into a
    hosting dashboard.
  - When the server key belonged to another Firebase project, every send
    returned `mismatched-credential` and the server **deleted every phone's
    registration** as if it were dead. Those rows are now kept; only truly
    dead tokens are removed.
  - The app re-registers its token at most an hour after the last time
    (was 6 hours), and right before a test notification.
- **New diagnostics:**
  - Admin dashboard → **Alerts**: "Phone alerts (FCM): working, Firebase
    project …" or "NOT working: <reason>" (variable missing, key unreadable,
    or key for the wrong project).
  - "Send a test notification" (app and website) says when the failure is on
    the server side rather than the phone.
- **Owner action:** after this deploy, open `/admin` and read the Alerts line.
  If it says NOT working, set `GOOGLE_APPLICATION_CREDENTIALS_JSON` in Vercel
  (Production) to the service-account JSON of `pingmycar-da11d` (Firebase →
  Project settings → Service accounts → Generate new private key), redeploy,
  then use "Send a test notification" in the app. If it says working and the
  test still doesn't arrive, it's the phone: notifications allowed for
  OwnerPing, and battery set to Unrestricted (the app's "Alerts not
  arriving?" steps).

### BR-10: Function region far from the database (High)

- **Where:** Vercel project settings (no `vercel.json`, so the default region
  applies).
- **Problem:** every response header `x-vercel-id` reads `bom1::iad1::…`: the
  request enters at Mumbai, the function runs in Washington DC (`iad1`), and
  the database is in Singapore (`ap-southeast-1`). Each database round trip
  crosses the Pacific.
- **Reproduced:** yes, measured from India (5 to 6 requests each):
  `/api/health` (no database) median 0.50 s; `/api/health?deep=1` (one
  `SELECT 1`) median 0.56 to 0.74 s; `/v/<unknown>` (one lookup) median 0.74 s.
  Numbers in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).
- **Fix (2026-12-24, with the owner's go-ahead):** `vercel.json` sets
  `"regions": ["sin1"]` (Singapore), which overrides the project setting on
  the next deploy.
- **Checked after deploy (2026-12-24):** functions answer from `sin1`;
  `/api/health?deep=1` median 0.56 s → 0.22 s, `/v/<unknown>` 0.74 s → 0.34 s.
  **Status: fixed and verified.**

### BR-07: Account deletion left other browsers signed in (Medium)

- **Where:** `lib/auth/index.ts:104` (Better Auth `session.cookieCache`, 5 min).
- **Problem:** a browser that had loaded a page kept a signed copy of the
  session in a cookie and trusted it for up to 5 minutes without checking the
  database. After "Delete account" on one device, another browser could still
  call the API; when a report kept the account as an anonymized record, that
  browser could still read the reported conversation.
- **Root cause:** cookie cache trades revocation for speed.
- **Reproduced:** yes, failing first: `tests/integration/account-deletion.spec.ts`
  (second browser got `200` instead of `401`, in both deletion paths).
- **Fix:** cookie cache turned off; every request checks the session row (one
  indexed query joined with the user). The app's bearer tokens never used the
  cache, so the app is unaffected. All 5 deletion tests pass. Cost: one extra
  database round trip per web request (about 1 to 3 ms once BR-10 is fixed).

### BR-06: Upload-URL endpoint without limits (Medium)

- **Where:** `app/api/storage/presign/route.ts:18`.
- **Problem:** any signed-in owner, including a suspended one, could mint
  unlimited 5-minute upload URLs into the private bucket. Neither the website
  nor the app calls this endpoint.
- **Fix:** suspended owners get `403 SUSPENDED`; 30 upload URLs per owner per
  hour (`429` after). A pre-signed PUT can't enforce a maximum file size, so
  if no client is going to use this endpoint, removing it is the better
  long-term fix (KNOWN_ISSUES).
- **Reproduced:** no (code review). Covered by typecheck; the limiter itself is
  unit-tested.

### BR-09: App icons not store-ready (Medium)

- **Where:** `mobile/android/app/src/main/res/mipmap-*`,
  `mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset`, old
  `flutter_launcher_icons` config in `mobile/pubspec.yaml`.
- **Problem:** the icons were made from the source image including its white
  margin, so iOS and Android showed a navy tile inside a white square. There
  was no adaptive icon, no monochrome (themed) icon, and no 512×512 Play icon.
- **Reproduced:** yes, by viewing the generated files.
- **Fix:** `scripts/generate-icons.mjs` lifts the artwork off the source tile
  and generates every Android (legacy, adaptive, monochrome), iOS, Play and web
  icon. Checked visually on circle, rounded-square and themed masks.

### BR-12: Legal and store pages incomplete (Medium)

- **Where:** `app/(marketing)/*`, `components/site/Footer.tsx`,
  `app/(auth)/login/page.tsx`, `mobile/lib/ui/screens/settings/settings_screen.dart`,
  `mobile/lib/ui/screens/login_screen.dart`.
- **Problem:** no Refund & Cancellation, Shipping & Delivery or Cookie pages;
  the privacy policy named neither the operator nor a Grievance Officer; the
  sign-in page (where a first Google sign-in creates the account) had no
  consent text; the app had no Terms or Privacy Policy links and no phone
  support; contact details were copied by hand into several files.
- **Fix:** one source of business details (`config/business.json`, also
  generated into `mobile/lib/core/business.dart`), new and rewritten pages,
  footer, sitemap, consent text on web and app sign-in, Help & Support and Legal
  sections in app Settings. Tests: `tests/e2e/legal.spec.ts`,
  `tests/unit/business-details.spec.ts`, `mobile/test/business_details_test.dart`.

### BR-02: Duplicate open reports (Low)

- **Where:** `lib/reports.ts:11`.
- **Problem:** `fileReport` checked for an open report and then inserted one.
  Two requests at the same moment (double tap, or the owner and the visitor
  together) both passed the check.
- **Reproduced:** yes, failing first: six reports at once created two open
  reports (`tests/integration/concurrency.spec.ts`).
- **Fix:** check and insert run in one transaction holding a Postgres advisory
  lock keyed on the conversation (`pg_advisory_xact_lock`). No schema change.

### BR-03: Double vehicle delete returns 500 (Low)

- **Where:** `app/api/vehicles/[id]/route.ts:82`.
- **Reproduced:** yes, failing first (`[200, 500]`).
- **Fix:** the delete is scoped to the owner and a "not found" from the losing
  request becomes `404`. Exactly one audit row is written.

### BR-04: Double conversation delete returns 500; report could slip through (Low)

- **Where:** `app/api/conversations/[id]/route.ts:71`.
- **Reproduced:** the 500, yes, failing first (`[200, 500]`). The report race
  is the same check-then-act pattern; not reproduced separately.
- **Fix:** "no open report" is now a condition of the delete itself; the
  losing request gets `404`, or `409` when a report appeared in between.

### BR-05: Admin QR hold could be lifted in a race (Low)

- **Where:** `app/api/vehicles/[id]/route.ts:47`.
- **Problem:** the hold was checked on a read, then the update ran without the
  condition. An admin hold set between the two would be overwritten.
- **Reproduced:** no (the window is a few milliseconds). Regression test sends
  two activations at once against a held QR: both `403`, QR stays off.
- **Fix:** the hold (`qrDisabledByAdminAt IS NULL`) and ownership are part of
  the update's `WHERE`.

### BR-08: Web icons were mislabelled JPEGs (Low)

- **Where:** `app/icon.png`, `app/apple-icon.png`.
- **Reproduced:** yes (`file` reports JPEG, 1024×1024).
- **Fix:** real PNGs from the icon script (512 px icon, 180 px Apple touch
  icon) plus a web manifest (`app/manifest.ts`).

### BR-11: Dangerous migration advice in the setup doc (Low)

- **Where:** old `docs/NEON_SETUP.md` §6.
- **Problem:** recommended `pnpm prisma db push` against the remote (production)
  database, which can drop data.
- **Fix:** the doc now points to `prisma migrate deploy` with the checks in
  [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md#database-migrations) and
  forbids `db push`, `migrate dev`, `migrate reset` and seeding on production.

### BR-13: Database cold start (Low)

- **Problem:** after the database has been idle, the first query waits while
  Neon starts the compute. One `/api/health?deep=1` returned `503` (the check
  times out after 2 s); the next took 2.2 s; after that about 0.7 s.
- **Fix (proposed):** on a paid Neon plan, turn off scale-to-zero for the
  production compute, or accept the occasional slow first request.

### BR-14: Header too wide on 320 px phones (Low)

- **Where:** `components/site/NavAuthActions.tsx` (the marketing header).
- **Reproduced:** headless Chromium at 320 px: `scrollWidth - clientWidth`
  was 6 px on the home page and on every policy page. The logo, the
  "Get Your Free QR" button and the menu button did not fit in one row, so the
  page moved sideways. `/login` and `/signup` were 12 px too wide, but only
  when Google sign-in is not configured (local and test runs): the notice's
  long `NEXT_PUBLIC_GOOGLE_CLIENT_ID` word could not wrap.
- **Fix:** below 360 px the button reads "Get Free QR" ("Your" is hidden; the
  label is unchanged at 360 px and wider). The notice's code word may now wrap.
- **Test:** `tests/e2e/legal.spec.ts` checks every policy page at 320, 360, 768
  and 1280 px (failed first at 320 px, now passes). A one-off measurement over
  the home, sign-in and sign-up pages at the same widths found no sideways
  scroll after the fix.

## Checked with no new finding

- **Authorization / tenancy:** every owner query is scoped by `ownerId` (or by
  the conversation's vehicle owner); IDOR tests pass
  (`tests/integration/conversations.spec.ts`). Admin actions check the role
  from the database on every call.
- **Validation:** every write endpoint validates with Zod; bodies have size
  caps where they are free-form.
- **Transactions:** account deletion, message-and-bump writes and device
  registration were already atomic.
- **Indexes / N+1:** list endpoints batch the "latest message" and unread
  counts; every foreign key used in a filter has an index (see
  [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md)). No new index was needed, so
  no migration.
- **Client double submits:** web and app buttons disable while a request runs
  (reply, start conversation, delete account, vehicle forms); the server-side
  fixes above cover the remaining races.
- **Broken links:** the e2e suite visits every marketing and legal page; the
  footer links are asserted in `tests/e2e/legal.spec.ts`.
