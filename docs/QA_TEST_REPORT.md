# QA test report: 2026-12-24

What was run for the audit in [BUG_REPORT.md](BUG_REPORT.md), on the final
code of that audit. Every result below comes from a run on this date. Anything
not run says **NOT RUN** or **NOT VERIFIED**.

## Fifth round, 2026-12-24: reply bar and logo

The owner found the conversation messy (the suggested replies filled a third
of the screen), asked to be able to hide them, and asked for one logo. Chosen:
one sideways row with Hide; the app's QR-car logo on the website too.

| Check | Command | Result |
|---|---|---|
| Typecheck | `pnpm typecheck` | No errors |
| Lint | `pnpm lint` | No errors |
| Unit | `pnpm test:unit` | **153 / 153 passed** |
| QR scan | `pnpm test:scan` | **19 / 19 passed** |
| Browser (e2e) | `pnpm test:e2e` | **50 / 50 passed** (1 new: one row at 360 px with no sideways page scroll; Hide keeps the chosen reply and it still sends; still hidden after a reload; the bar brings the row back) |
| Integration | `pnpm test:integration` | **44 / 44 passed** |
| Production build | `pnpm build` | Compiled; 58 pages |
| Flutter analyzer | `flutter analyze --no-pub` | No issues |
| Flutter tests | `flutter test --no-pub` | **293 / 293 passed** (2 new), 7 skipped (the store-image tool) |
| Look | Screenshots (temporary tests, deleted after) | Website: the visitor's conversation at 360 px with the row shown, a reply chosen and the row hidden; the owner's thread at 1280 px and 360 px; the header and footer logo. App: the thread at 390 dp (shown, chosen, hidden) and at 320 dp with 160 % text. Nothing cut off; the chosen reply shows in full in the bar |
| Android release build | `flutter build apk --release` | **Built** from fresh Dart code (the old Flutter build folder deleted first): 57.0 MB, signed with the upload key, version 0.1.0 (code 1), Firebase project pingmycar-da11d; contains the reply bar's text ("Suggested replies", "Pick a reply above", "Choose a reply") and the notification prompt's ("Turn on notifications?", "Notifications are off", "Message alerts are muted") |

One thing checked during the look: the first, full-page screenshot showed the
row scrolled away from the chosen reply. A measured re-run (the row's scroll
position before and after the click, and after a normal screenshot) showed the
chosen reply stays in view; the full-page capture is the likely cause. No
change made. The app's Hide button now has its arrow after the word, as on the
website.

Not verified: on a real phone. On a desktop, the row scrolls with a touchpad,
the thin scrollbar or Shift + mouse wheel.

## Fourth round, 2026-12-24: the app asks to turn on notifications (BR-15)

The owner confirmed that alerts arrive once notifications are allowed on the
phone, and asked for the app to ask. App-only change.

| Check | Command | Result |
|---|---|---|
| Flutter analyzer | `flutter analyze --no-pub` | No issues |
| Flutter tests | `flutter test --no-pub` | **291 / 291 passed** (8 new), 7 skipped (the store-image tool) |
| Look | Home rendered in a widget test with notifications off | The "Turn on notifications?" dialog over Home, then the "Notifications are off" banner after "Not now", in the app's style; nothing cut off |
| Android release build | `flutter build apk --release` | Built together with the fifth round (one APK has both); the prompt's text is in it |

Not verified: Android's own permission dialog on a real Android 13+ phone
(the tests stand in for it). Install the APK and open the app with
notifications off to see it.

## Third round, 2026-12-24: predefined messages (branch `feature/message-templates`)

Same machine and the same kind of throwaway test database (PGlite), with
the new migration `20261224120000_predefined_messages` applied by
`prisma migrate deploy`; email, storage, push and the shared rate-limit store
switched off for every test server. The tests never touched production; the
migration was applied there afterwards, with the owner's approval (below).

| Check | Command | Result |
|---|---|---|
| Type check | `pnpm typecheck` | Pass, no errors |
| Lint | `pnpm lint` | Pass: 0 errors, 0 warnings |
| Production build | `pnpm build` | Pass: 58 pages, including `/admin/categories` and the two new public endpoints |
| Unit tests | `pnpm test:unit` | **153 / 153 passed** (17 new; the 5 tests of the old reason rules removed with them) |
| Integration tests | `pnpm test:integration` | **44 / 44 passed** (10 new) |
| Browser tests (e2e) | `pnpm test:e2e` | First run: 46 passed, **3 failed** (see `messaging.spec.ts` below). After the fix: **49 / 49 passed** (5.1 min). After the last copy edits (FAQ, home page examples, demo data) the specs that open those pages: **19 / 19 passed** (`csp`, `legal`) |
| QR scan tests | `pnpm test:scan` | **19 / 19 passed** |
| Flutter analyzer | `flutter analyze --no-pub` | No issues |
| Flutter tests | `flutter test --no-pub` | **283 / 283 passed** (3 new), 7 skipped (the store-image tool) |
| Android release build | `flutter build apk --release` | **Built** from fresh Dart code (the old Flutter build folder deleted first): 57.0 MB, signed with the upload key, version 0.1.0 (code 1), Firebase project pingmycar-da11d; the app code differs from the previous APK and contains the reply picker's text ("Choose a reply", "Ready to send", "Send reply") |

### Tests added or changed in this round

| File | Tests | What it proves |
|---|---|---|
| `tests/integration/predefined-messages.spec.ts` | 7 | The QR page's categories follow the owner's switches; the text is built from the database (typed text is ignored, the old `{ reason, message }` format is refused); unknown, disabled, deleted and mismatched messages are refused; the same message to the same vehicle waits for its cooldown while another message doesn't; two sends of the same message at once: exactly one gets through; owner replies and visitor follow-ups are predefined too; editing a message later never rewrites what was sent |
| `tests/integration/admin-categories.spec.ts` | 3 | An admin creates a category and a message and the QR page shows them; turning the only message off hides the category from visitors; SUPPORT staff and owners can't open or change categories |
| `tests/unit/predefined-messages.spec.ts` | 17 | Owner switches hide only their own categories (also on the demo page); a message's priority wins over its category's; the cooldown is never under the duplicate window; urgent alert titles; the lock-screen text has the category and never the message; the request formats (two ids, typed text dropped, old format refused); the admin form rules (markup, unknown icons and colors too light for a white icon refused; reply lists can't be urgent or hidden by owner switches); only ADMIN and SUPER_ADMIN manage categories; the migration inserts exactly the defaults and only adds |
| `mobile/test/reply_picker_test.dart` | 3 | The app reads reply options and the topic (an older server sends none); the owner picks a reply and only its id is sent; with no replies offered the screen says so instead of showing a text field |
| `tests/e2e/messaging.spec.ts` | changed | The visitor chooses a category and a message, sees exactly what the owner gets, and finds no text box; the owner and the visitor reply by choosing. The first full run failed 3 tests here: the tests clicked the hidden radio inside each row and hit the row's drawn circle; they now click the row, as a person does, and check that its radio is selected |
| `tests/integration/conversations.spec.ts`, `tests/e2e/access.spec.ts`, `tests/e2e/theme.spec.ts` | changed | Send ids instead of text; field lists include `topic`, `reasonLabel` and `replyOptions` |

### Production, after approval

- **Migration:** `prisma migrate status` first (the only pending migration
  was this one), then `prisma migrate deploy`, from a copy of `prisma/`
  outside the repo, before the push. Read-only counts afterwards: 9 active
  categories (7 for the first message, 1 owner-reply list, 1 visitor
  follow-up list), 30 active messages, 0 history rows. The old code kept
  working meanwhile: `/` 200, `/api/health?deep=1` 200, unknown sticker 404.
- **Deploy checks (read-only):** the demo categories endpoint answers 200
  with 7 categories; the demo QR page shows step 1 ("What is it about?") and
  no text box; one real QR page answers 200 with step 1, and its categories
  endpoint lists 7; `/admin/categories` signed out redirects (307) to
  `/login`; the old free-text request gets 400 `VALIDATION`; unknown
  conversation 404; unknown sticker 404; deep health check 200; functions
  still answer from Singapore.
- **CI** on the pushed commit: **all steps passed** (8 min).
- **APK rebuilt from main** after the merge: same app code as the APK above
  (identical `libapp.so` hash), same signing key, version and Firebase project.

### Not verified in this round

- A real phone with the new APK against the deployed server.
- Older app builds against the new server: by design they can read but not
  reply (checked by the integration test that the old `{ body }` request gets
  400; not tried on a phone).

## Second round, 2026-12-24: owner alerts, lint, uptime check, region, store images

Same machine and the same throwaway test database (PGlite, migrations
applied with `prisma migrate deploy`); email, storage, push and the shared
rate-limit store switched off for every test server.

| Check | Command | Result |
|---|---|---|
| Type check | `pnpm typecheck` | Pass, no errors |
| Lint | `pnpm lint` | Pass: 0 errors, 0 warnings (7 warnings fixed) |
| Production build | `pnpm build` | Pass: 57 pages |
| Unit tests | `pnpm test:unit` | **141 / 141 passed** (17 new) |
| Integration tests | `pnpm test:integration` | **34 / 34 passed** (9 new) |
| Browser tests (e2e) | `pnpm test:e2e` | **49 / 49 passed** (10.9 min) before the BR-15 changes; after them: **49 / 49 passed** (4.8 min) |
| QR scan tests | `pnpm test:scan` | **19 / 19 passed** |
| Flutter analyzer | `flutter analyze --no-pub` | No issues |
| Flutter tests | `flutter test --no-pub` | **280 / 280 passed**, 7 skipped (the store-image tool) |
| Store images | `PMC_STORE_SHOTS=store flutter test --no-pub test/store_screenshots_test.dart` | 7 / 7: six 1080 × 1920 screenshots and a 1024 × 500 feature graphic, 8-bit RGB without alpha (PNG header checked); every caption fits; no "Couldn't load the QR" |
| Uptime script | the workflow's check, run locally against production | Pass: `/` 200, `/api/health` 200, `/api/health?deep=1` 503 then 200 on the second try (cold start), unknown sticker 404. A forced failure exits 1 with an error line, under GitHub's `bash -eo pipefail` |
| Android release build | `flutter build apk --release` | **Built**: 57.0 MB, signed with the upload key, version 0.1.0 (code 1), Firebase project pingmycar-da11d; the app code differs from the previous APK and contains the new messages |

### Tests added in this round

| File | Tests | What it proves |
|---|---|---|
| `tests/integration/notifications.spec.ts` | 9 | A visitor waiting 4 minutes gets the owner exactly one reminder even with 4 parallel polls; the visitor's page then shows the notice; no reminder in the first 3 minutes, after an owner reply, once the owner opened the message, for an hours-old thread or a closed one; the test-notification endpoint needs a session (401), refuses other sites (403), reports each channel and stops at the 6th call in 10 minutes (429); the admin stats count new conversations, replies and reminders |
| `tests/unit/notification-reminder.spec.ts` | 10 | The reminder timing rules, the website's test-notification messages, and the admin reply-time and reply-rate formats |
| `tests/unit/fcm-payload.spec.ts` | +7 | A test push carries `type: "test"`; the server key is read when pasted with real line breaks or with `\n` left in it (this test failed first: the line break after END wasn't repaired); a sender mismatch counts as a server problem, not a dead phone; the website says so |
| `mobile/test/notification_help_test.dart` | 9 | The app's test-notification messages, the request it sends, the battery steps per phone maker, the help shown on Notifications (also at 320 dp with 200 % text: this failed first, on the OwnerPing wordmark, now fixed) and hidden in demo mode; a server-side push failure isn't blamed on the phone |
| `tests/integration/conversations.spec.ts` | changed | The visitor response's exact field list now includes `ownerReminded`, checked to be a boolean |

### Phone notifications (BR-15), read-only checks

- The release APK's Firebase project is `pingmycar-da11d`, the same as
  `google-services.json` (checked with `aapt2 dump resources`).
- Production database, read-only counts: 3 Android device rows for 2 owners,
  updated today; the owner of today's visitor message had 2 phones registered.
- Not checked (no access from here): the Vercel key. After this deploy the
  admin dashboard's Alerts line shows it.

### Production checks after this deploy (read-only)

- Functions answer from Singapore (`x-vercel-id: bom1::sin1::…`).
- `POST /api/devices/test` without a session: **401**. Unknown conversation
  `GET /api/public/conversations/<id>`: **404**.
- `/` 200, `/api/health` 200, `/api/health?deep=1` 200, unknown sticker 404,
  with the speeds in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).
- The first push failed CI at `pnpm install --frozen-lockfile` (the lockfile
  had exact ESLint specifiers, package.json `^`); fixed in the next commit. CI on that commit: **all steps passed** (install,
  lint, type check, unit, migrations, QR scan, e2e, integration, build, audit).

### Not verified in this round

- A real push on a real phone (test notification, reminder): push providers
  are off in tests. Try both on the internal-test build.
- The first scheduled uptime run on GitHub (after the push).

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
