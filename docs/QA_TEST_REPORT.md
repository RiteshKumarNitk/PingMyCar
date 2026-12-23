# QA test report: 2026-12-24

What was run for the audit in [BUG_REPORT.md](BUG_REPORT.md), on the final
code of that audit. Every result below comes from a run on this date. Anything
not run says **NOT RUN** or **NOT VERIFIED**.

## Environment

- Windows 11, Node 24.22.1, Next.js 15.5.31, Prisma 6.19.3, Playwright 1.63.0
  (Chromium), Flutter 3.35.7.
- **Test database:** a throwaway in-memory Postgres (PGlite 0.6.3) on
  `127.0.0.1`, migrations applied with `prisma migrate deploy`, deleted after
  the run. The production database was never written to; the only production
  access was read-only (see the last section).
- External services were switched off for every test server (email, storage,
  push, shared rate-limit store), so tests sent nothing to real users.
- Another heavy job kept this machine's CPU at 100 % during the browser runs,
  so the durations below are longer than usual.

## Results

| Check | Command | Result |
|---|---|---|
| Type check | `pnpm typecheck` | Pass, no errors |
| Lint | none | **NOT RUN:** no linter is configured (A-07 in [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md)) |
| Production build | `pnpm build` | Pass: compiled in 55 s, 56 pages prerendered; every policy page is static |
| Unit tests | `pnpm test:unit` | **124 / 124 passed** |
| Integration tests (API against the test database, incl. concurrency and account deletion) | `pnpm test:integration` | **25 / 25 passed** |
| Browser tests (e2e) | `pnpm test:e2e` | **49 / 49 passed** (10.7 min) |
| QR scan tests (stickers decode at print resolution) | `pnpm test:scan` | **19 / 19 passed** |
| Business details in sync (website and app) | `node scripts/sync-business-details.mjs --check` | Pass |
| Flutter analyzer | `flutter analyze --no-pub` | No issues |
| Flutter tests | `flutter test --no-pub` | **271 / 271 passed** |
| Android release build | `flutter build apk --release` | Built (56.8 MB) from fresh code; signed with the upload key, signature verified; the launcher icon is an adaptive icon with background, foreground and monochrome layers |

## Tests added in this audit

| File | Tests | What it proves |
|---|---|---|
| `tests/integration/concurrency.spec.ts` | 6 | Simultaneous requests: 6 reports at once leave exactly one open report (BR-02); double vehicle and conversation deletes give 200 then 404, not 500 (BR-03, BR-04); a conversation with an open report can't be deleted (409); an admin QR hold survives two owner requests (BR-05); parallel renames stay consistent |
| `tests/integration/account-deletion.spec.ts` | 5 | Deleting an account signs out two browsers and the app at once (401 everywhere), on both the delete and the anonymize path (BR-07); a cross-site request is refused (403); no session gives 401; staff accounts can't self-delete (409) |
| `tests/e2e/legal.spec.ts` | 16 | Every policy page renders with the operator's name and email; the privacy policy names the Grievance Officer with response times; the delete-account page works without the app; the footer links every policy and the phone number; sign-in shows the age and consent line; the sitemap lists the pages; no sideways scrolling at 320, 360, 768 and 1280 px (BR-14) |
| `tests/unit/business-details.spec.ts` | 2 | `config/business.json` is complete and well formed, and the app's generated copy matches it |
| `mobile/test/business_details_test.dart` | 2 | The app's business details match `config/business.json`; Settings shows Help & Support (email, call) and Legal (Privacy Policy, Terms) |

### Failed first, then fixed

These tests were run against the old code and failed, which shows they catch
the bug:

| Bug | Before the fix | After |
|---|---|---|
| BR-02 duplicate reports | two `201 Created` out of 6 simultaneous reports | one `201`, five `200` (the existing report), one open report |
| BR-03 double vehicle delete | `[200, 500]` | `[200, 404]` |
| BR-04 double conversation delete | `[200, 500]` | `[200, 404]` |
| BR-07 sign-out after deletion | second browser still got `200` | `401` on every device |
| BR-14 header at 320 px | page 6 px wider than the screen | no sideways scroll |

BR-05 (admin hold race) could not be made to fail on demand; the fix is in
place and the test checks the outcome under concurrent requests.

## Test-setup change

`playwright.config.ts` now waits up to 15 s (was 5 s) for an assertion to
become true. The e2e server compiles each page on its first visit; with the CPU
saturated, the first visit to the print page took 6.2 s, and
`artifacts.spec.ts` ("Print on one design…") failed three times at 5 s with the
page still loading. With the longer wait it passes, and the page loads in under
1.5 s once compiled. No assertion was changed or removed; a real failure still
fails, only later. CI runs the same dev server on a smaller machine, so it
benefits too.

## Visual checks

- Web: home, sign-in, sign-up and all policy pages rendered in headless
  Chromium at 320, 360, 768 and 1280 px; screenshots reviewed (kept locally,
  not committed). Result in [UI_UX_AUDIT.md](UI_UX_AUDIT.md).
- App: the sign-in consent line and the new Settings groups rendered in
  widget tests with the real fonts and reviewed as images; the 128 layout
  cases (320 to 600 dp, dark mode, 200 % text) pass.

## Not run or not verified

- **Real devices:** no test on a physical Android phone or iPhone. Google
  Play's pre-launch report has not run (no upload yet).
- **iOS:** the iOS icons were generated, but no iOS build was made (needs a
  Mac).
- **Launcher look:** the new icons were checked as generated images and inside
  the APK, not on a phone's home screen.
- **Load test:** NOT RUN. Concurrency was tested with simultaneous requests
  (above), not with sustained traffic.
- **Other browsers:** only Chromium. Safari and Firefox NOT VERIFIED.
- **Screen readers:** no manual test with TalkBack, VoiceOver or NVDA.
- **Email and push delivery:** switched off in tests; delivery to real inboxes
  and phones NOT VERIFIED in this audit.
- **Production configuration:** Vercel environment variables, Neon backups and
  restore window, monitoring: NOT VERIFIED (see
  [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md)).

## Production checks (read-only)

Run against the live site from India on 2026-12-24, about 90 s after the push
(deployment `7bfb7f7`). Only GET requests; nothing was written.

| Check | Result |
|---|---|
| All 7 policy pages | `200`; each names the operator and shows the support email; the privacy policy has the Grievance Officer section |
| New wording live | delete-account says every device is signed out straight away; the cookie table no longer lists `session_data`; sign-in shows the 18+ consent line |
| `/api/health?deep=1` | first call `503` after 2.8 s (database waking up, BR-13), then `200` five times in 0.55 to 0.83 s |
| `/v/<unknown>` | `404` (no schema drift), median 0.72 s |
| `/api/vehicles` without a session | `401`, median 0.35 s |
| `/`, `/privacy-policy`, `/refund-policy` | `200`, median 0.13 to 0.14 s to first byte (static pages) |
| `sitemap.xml`, `robots.txt` | sitemap lists all 7 policy pages on the live domain; robots points to it |
| Web manifest and icons | manifest `200` (`application/manifest+json`); `icon.png` 512, `apple-icon.png` 180, `icon-192`, `icon-512`, `maskable-512` are real PNGs at the right sizes |
| Security headers | CSP, HSTS (1 year, subdomains), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` present |
