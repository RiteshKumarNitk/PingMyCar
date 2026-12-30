# Changelog

All notable changes, newest first. Each entry references roadmap IDs from [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md) and states how it was verified.

Format: `## YYYY-MM-DD — summary`, then **Changed / Fixed / Security / Docs**, then **Verification**.

---

## 2026-12-30 — Designer stickers: vehicle-shaped QRs, admin-managed, Coming Soon

Adds a migration (`20261230120000_designer_stickers`, additive: two enums, four tables, starting catalogue). Apply it before or with the deploy. The five standard stickers, their QR, their print pack and the mobile app are unchanged.

**Added**
- **12 designer stickers** (hatchback, sports car, SUV, motorcycle, helmet, scooter, truck, auto rickshaw, alloy wheel, contact card, ring badge, pixel car). The vehicle's normal QR is part of the drawing; decorative dots on the same grid fill the body and never enter the QR's margin (`lib/stickers/render.ts`).
- **A design is data**: the drawing, colours, words, QR position, category, price and status are in `StickerDesign`. New designs need no code change.
- **Gallery** at `/stickers/gallery` (public) and `/dashboard/stickers/designs` (owners), filtered by category. The five standard stickers are listed there as Free, and in the admin page as always active. Active designs download as A4 PDF, PNG and SVG with the owner's own QR.
- **Admin → Sticker designs** (`STICKER_MANAGE`): Hidden, Coming Soon or Active in one click; free or premium; price; colours; words; artwork upload with QR placement; copy; order; categories; Coming Soon label; default premium price (₹10).
- `GET /api/vehicles/:id/designer-sticker?design=` refuses Coming Soon and locked designs (403 `DESIGN_LOCKED`). Previews carry the demo QR.

**Not included**: payment. `designAccess()` in `lib/stickers/rules.ts` is the one place that decides a download; a server-checked purchase goes there. Until then the admin chooses whether active premium designs are free or locked.

**Verification**: see the pull request.

---

## 2026-12-29 — Admin Analytics and Stickers open; Orders removed

Admin pages only. No API change, no migration.

**Changed**
- **Admin → Analytics** (`/admin/analytics`, `ANALYTICS_READ`). Choose 7, 30 or 90 days (India time, today included). Tiles: new users, vehicles added, conversations started, messages sent (visitors and owners), answered by the owner, median time to first reply, vehicles scanned, reports filed. Charts: conversations, new users and vehicles added per day; conversations by category; the 8 messages visitors picked most; the 8 replies owners picked most. All time: scans by sticker style, vehicles by type, devices registered for alerts. Every chart has a table view, and the day charts can be read with the arrow keys. All counts come from tables the app already has (`lib/admin/analytics.ts`); nothing new is tracked.
- **Admin → Stickers** is in the menu (the page existed but the menu showed it as "soon"). Each card now links to the vehicle and shows QR on, QR off or turned off by admin, the scan count and the last scan date.
- **Orders** is gone from the admin menu. OwnerPing doesn't sell or ship stickers (see the Shipping Policy), so there is nothing to list. The `ORDER_*` permissions stay for later.
- `responseStats()` takes an optional start time, so Analytics counts replies over the same India days as its charts.

**Verification**
- `tsc --noEmit` and `eslint .`: clean.
- Unit suite: 159 passed (new: analytics period and India days; every admin menu link has a page).
- Integration suite on PGlite (46 tests): the full run had 45 passed and 1 failed, a too-broad "soon" text check in the new `admin-analytics.spec.ts` that also matched message text. After narrowing it to the menu's disabled items, both tests in that file pass (counts by day, category, message, sticker style and vehicle type; an admin opens both pages from the menu; an owner gets Access denied).
- `tests/e2e/access.spec.ts`: 3 passed.
- Pages checked in screenshots at 1280 px and 390 px with seeded data.

---

## 2026-12-26 — Store screenshots show the reply list

Test data and store images only. No app, API or database change.

**Fixed**
- The Play Store reply screenshot (`mobile/store/phone/02-reply.png`) still showed the old typed reply box. The demo data the screenshots and widget tests use now carries the real seeded categories and messages ("Lights and doors", "Your vehicle's lights are on.") and the owner reply list, so the screenshot shows the one-row reply bar with Hide.
- All six phone screenshots regenerated from the real app.

**Docs**
- Play App Signing was upgraded on 2026-12-25, so the Play build is signed with two keys. Each needs its own Android OAuth client in the sign-in Google Cloud project, or Google sign-in fails on the Play build. Both are registered; sign-in works on the Play build (checked on a real phone by the owner).

**Verification**
- `flutter test`: 293 passed, 7 skipped, 0 failed.
- Screenshots regenerated with `PMC_STORE_SHOTS=store` (7 passed) and checked by eye.

---

## 2026-12-25 — Terms match pick-from-a-list messages

Website text only. No API change, no migration.

**Changed**

- Terms, "Messages and moderation": the old line "we are not responsible for what users write" is gone. It now says messages can't be typed, visitors and owners pick from a list we write, and each person is responsible for which message they send.
- Terms, "Your responsibilities" and "Your content and our name": wording no longer assumes users type messages (rights cover the details users add, such as vehicle details).

**Verification**

- `tests/e2e/legal.spec.ts` 16/16, typecheck and lint clean. Wording still to be reviewed by a lawyer before launch.

## 2026-12-25 — The operator is Kiesh India LLP

Website and app text only. No API change, no migration.

**Changed**

- Policies, footer, contact page and the app's Settings name the operator as **Kiesh India LLP** (LLPIN ACY-6255), registered office T-603, Roseland Society, Pimple Saudagar, Pune 411027, with contact@kieshindia.com and +91 98230 93125. Pooja Sharma is the Grievance Officer (same email and phone). Courts: Pune, Maharashtra. Policies' effective date: 25 December 2026. Earlier the same day the pages briefly named another company; that was replaced in this change.
- Fewer details on purpose: one address (the registered office), one email, one phone. `config/business.json` drops `salesEmail` and gains `operator.llpin`; the app's copy (`mobile/lib/core/business.dart`) was regenerated.

**Verification:** typecheck and lint clean; unit 153/153 (LLPIN format checked); e2e `legal.spec.ts` 16/16 (privacy page shows the LLP with its LLPIN and registered office, footer shows the LLPIN); production build OK; Flutter analyzer clean, Flutter 293/293, 7 skipped.

---

## 2026-12-24 — Reply bar: one row of suggestions that can be hidden; one logo everywhere

Website and app. No API change, no migration.

**Changed**

- **Reply bar** (the owner's thread on the website and in the app, and the visitor's conversation page). The suggested replies used to wrap over several lines and fill a third of a phone screen. Now they sit in one row that scrolls sideways, under "Suggested replies" with a **Hide** button. Below the row is a bar with the chosen reply in full (a long reply is shortened in its chip) and a round Send button that stays grey until a reply is chosen. While the row is hidden, the bar says "Choose a reply" and tapping it brings the row back. In the app, hiding lasts until the app closes; on the website, until the browser tab closes. Replies are still only chosen, never typed; only the chosen reply's id is sent.
- **One logo.** The website's header and footer show the app's logo (the QR car with the teal signal on navy), the same artwork as the phone icon and the browser tab icon, instead of a generic QR symbol with a dot. `public/brand/logo-mark.png` is made by `scripts/generate-icons.mjs` with the other icons; the other icons it writes came out byte-for-byte unchanged.

**Verification:** typecheck and lint clean; unit 153/153, QR scan 19/19, e2e 50/50 (1 new in `messaging.spec.ts`: at 360 px the replies sit in one row and the page doesn't scroll sideways; Hide keeps the chosen reply and it still sends; the row stays hidden after a reload and the bar brings it back), integration 44/44, production build OK. Flutter analyzer clean; Flutter 293/293 (2 new in `reply_picker_test.dart`: the row hides and the bar brings it back; the bar fits a 320 dp phone at 200 % text), 7 skipped (store-image tool). Looked at screenshots of the visitor's conversation at 360 px, the owner's thread at 1280 and 360 px, the home page header, the footer, and the app's thread at 390 dp and at 320 dp with 160 % text. Release APK (`OwnerPing-0.1.0-chat-notifications.apk`): built from fresh Dart code, signed with the upload key, 57.0 MB, version 0.1.0 (code 1), Firebase project pingmycar-da11d; contains the reply bar's and the notification prompt's text (checked by text). Not tried on a phone yet.

---

## 2026-12-24 — App asks to turn on notifications (cause of BR-15)

App only; no server change, no migration.

**Fixed**

- **Phone alerts didn't arrive because the app never asked for them (BR-15).** Android 13 and later start every app with notifications off, and the app only asked when the owner opened Settings → Notifications. Home now asks once per launch while they're off ("Turn on notifications?", then Android's own dialog) and shows a "Notifications are off" banner with a button until they're on. If Android won't show its dialog any more (refused twice, or switched off for the app), the button opens the app's notification settings; if only the OwnerPing messages channel is muted, it opens that channel. After a "Don't allow" the app doesn't push the owner into settings; the banner's button says "Open settings" instead. When alerts come on, the phone's token is sent to the server again. Nothing shows in a demo session.

**Changed**

- Confirmation dialogs scroll when their text is long at large font sizes (the buttons stay in view), and can name their second button ("Not now").
- `InfoBanner` can carry a button.

**Verification:** Flutter analyzer clean; Flutter 291/291 (8 new in `notification_prompt_test.dart`: asked once per launch, "Turn on" shows Android's dialog and hides the banner, "Not now" keeps the banner, a "Don't allow" isn't followed by settings, no dialog → settings, a muted channel → its settings, nothing when on, in demo sessions or without Firebase, fits 320 dp at 200 % text), 7 skipped (store-image tool). Rendered Home with notifications off and looked at the dialog and the banner. Ships in the same APK as the reply bar above.

---

## 2026-12-24 — Predefined messages: admin-managed categories, nothing typed

**Needs a database migration on production before the deploy:** `20261224120000_predefined_messages` (applied to production on 2026-12-24, before the push). It only adds: 3 tables, 3 enums, 2 nullable columns (`Conversation.categoryId`, `Message.templateId`), and the starting list (9 categories, 30 messages). It drops nothing and changes no existing row. No new package.

**Breaking for free text.** Visitors, owners and visitor follow-ups now send the id of a message from the admin's list; the server refuses typed text. App builds made before this change can still read messages but **can't send replies**; install the new APK. Consumers and migration steps: [API_DOCUMENTATION.md](API_DOCUMENTATION.md), "Consumer impact of predefined messages".

**Added**

- **Admin → Categories** (`/admin/categories`, new permission `TEMPLATE_MANAGE` for ADMIN and SUPER_ADMIN). Three lists: the visitor's first message, owner replies and visitor follow-ups. For each category: name, description, icon, color (a white icon must stay readable on it), on/off, order, Emergency or High priority, and which owner privacy switch hides it. For each message: text (2–160 characters, one line), on/off, priority, order, cooldown in minutes and a preview of how it looks on the visitor's page, in the owner's inbox and as an alert. Delete is soft: past conversations keep their text. A warning shows when a list has nothing active. Every change is in the audit log (`template.category.*`, `template.message.*`).
- **Starting list:** Emergency, Parking, Lights and doors, Vehicle issue, Damage, Security and General for the first message; 6 owner replies; 5 visitor follow-ups. Same ids on every database, so tests and the demo page use them.
- **Visitor page (`/v/<token>`):** 1) choose what it's about, 2) choose a message, 3) check exactly what the owner gets ("Lights and doors: Your vehicle's lights are on.") and send.
- **Replies are chosen, not typed:** the owner's thread (website and app) and the visitor's conversation page show the reply list instead of a text box.
- **Emergency and High** show as a badge on the owner's inbox and thread (website and app), and the alert title says "Emergency: …" or "Urgent: …".
- New public endpoints: `GET /api/public/vehicles/:publicToken/categories` and `…/categories/:categoryId/messages` (only active categories and messages, filtered by the owner's switches).
- `NotificationHistory` records every message sent, with a copy of its category, text and priority, so editing or deleting a template never changes what was sent.

**Security**

- **The server writes every message from the database.** `POST /api/public/messages` takes `{ publicToken, categoryId, messageId }`; replies take `{ messageId }`. The message must be on, not deleted, in that category, in an active category, and of the right kind (a visitor can't send an owner reply). Otherwise 400 `TEMPLATE_UNAVAILABLE`.
- **Duplicates:** the same message to the same vehicle within its cooldown (never under a minute) gets 409 `DUPLICATE` with `retryAfterSeconds`; so does the same reply sent twice in one conversation within its cooldown. Checked under a database lock, so parallel taps can't both get through. The existing rate limits still apply first.
- Each category follows one of the owner's privacy switches (parking, vehicle issues, damage, emergency, or always on), so owners' current settings keep working.
- Phone and browser alerts show only the category on the lock screen ("Parking: someone contacted you about your vehicle."), as the privacy policy promises; email shows the message too.

**Changed**

- `POST /api/public/messages`: `{ reason, message }` → `{ categoryId, messageId }`. `POST /api/conversations/:id/reply` and `POST /api/public/conversations/:visitorToken`: `{ body }` → `{ messageId }`. The old bodies get 400 with "Choose a reply from the list. If there is no list, update the OwnerPing app."
- Conversation responses add `replyOptions`; inbox and summary items add `topic` (name, icon, color, priority) and take `reasonLabel` from the category. `Conversation.reason` is still filled from the category, for older readers.
- Privacy policy, "What we collect": "the message they write" → "the message they choose". Effective date unchanged.
- `MESSAGE_MAX_CHARS` is gone (admins set message length); removed from `.env.example`, `docker-compose.yml` and the docs. A value left in Vercel does nothing.
- Website copy that described typing: the FAQ (what a visitor sees, how misuse is limited) and the home page's example messages, now taken from the starting list. The guest demo's messages and reply use the starting list too.

**Removed**

- The visitor's text box (including "Other" with free text), the owner's reply box on the website and in the app, and the quick-reply chips that filled it (`lib/messages/quick-replies.ts`, `kQuickReplies`); `components/public/reasonIcons.tsx` and `REASON_VISIBILITY` (replaced by the category's own icon and switch).

**Docs**

- API_DOCUMENTATION (new and changed endpoints, admin actions, consumer impact), DATABASE_DOCUMENTATION, ARCHITECTURE, PROJECT_STRUCTURE, KNOWN_ISSUES (predefined only, older apps can't reply, empty reply list, no icons in the app yet), PROJECT_OVERVIEW, RELEASE (the Play listing's visitor line no longer says "write a message"), DEVELOPMENT_GUIDE, PRODUCTION_READINESS, README, QA_TEST_REPORT.

**Verification:** lint 0 errors and 0 warnings; type check passes; production build passes (58 pages); unit 153/153; integration 44/44; e2e 49/49 (the first run failed 3 messaging tests, which clicked the hidden radio inside a row instead of the row; fixed in the tests); QR scan 19/19; Flutter analyzer clean; Flutter 283/283 (7 skipped: the store-image tool). The tests ran the migration only on a throwaway database; production got it afterwards, with approval, and read-only checks after the deploy passed (QR pages, categories, old request refused). CI on the pushed commit: all steps passed. Release APK: built from fresh Dart code, signed with the upload key, 57.0 MB, version 0.1.0 (code 1), Firebase project pingmycar-da11d, contains the reply picker (checked by file hash and text). Details: [QA_TEST_REPORT.md](QA_TEST_REPORT.md).

---

## 2026-12-24 — Owner alerts: test notification, battery help, one reminder; reply stats; lint, uptime check, Singapore region, store images

No database migration: reminders use the existing `Notification` table. New packages are development-only (`eslint`, `eslint-config-next`, `@eslint/eslintrc`); nothing new ships to users.

**Added**

- **Send a test notification.** The website's Profile page (once browser notifications are on) and the app's Settings → Notifications have a button that sends a test alert to all of the owner's browsers and phones. New `POST /api/devices/test` (owner only, 5 per 10 minutes) reports per channel whether the server can send, how many devices are registered and how many were reached, so the message says what to do ("This phone isn't connected for alerts yet…").
- **"Alerts not arriving?" in the app (Android).** Battery steps for the phone's maker (Xiaomi/Redmi/POCO, Oppo/Realme/OnePlus, Vivo/iQOO, Samsung, Huawei/Honor, or general steps) and an "Open app settings" button. Two new methods on the app's `app.ownerping/notification_settings` channel: `appDetails` and `manufacturer`.
- **One reminder when the owner doesn't reply.** If a visitor's message is neither answered nor opened 3 minutes after it was sent (open thread, under an hour old), the owner gets one more alert by email, web push and FCM: "Still waiting: someone messaged you about …". The lock-screen text has none of the visitor's words. The visitor's page then says "No reply yet, so we sent the owner a reminder." Parallel polls send it once (advisory lock plus a `Notification` row). Additive `ownerReminded` in `GET /api/public/conversations/:visitorToken`.
- **Admin dashboard: "Owner responses (last 30 days)".** Conversations started, share answered by the owner, median time to the first reply, reminders sent.
- **ESLint** (`pnpm lint`, Next.js core-web-vitals and TypeScript rules): no errors; the 7 warnings (unused imports and variables) are fixed. CI now runs lint and the QR scan suite (A-07).
- **Uptime check** (`.github/workflows/uptime.yml`): home page and `/api/health` every 30 minutes; the database and a sticker-link lookup every 6 hours; 3 tries, 20 s apart, before it fails.
- **Play store images** in `mobile/store/`: a 1024 × 500 feature graphic and six 1080 × 1920 phone screenshots, rendered from the real app screens with demo data by `mobile/test/store_screenshots_test.dart` (skipped in normal test runs).

**Fixed**

- **Phone alerts (BR-15).** The server now reads a Firebase key pasted with real line breaks or with `\n` left in the private key; a key for the wrong Firebase project no longer makes the server delete every phone's registration; the app re-registers at most an hour after the last time (was 6) and right before a test. The admin dashboard has a new **Alerts** line that says whether phone alerts work and, if not, why. The root cause of the owner's report can only be confirmed with that line after the deploy.
- App: the OwnerPing wordmark (sign-in, splash) overflowed by 118 px on a 320 dp phone at 200 % text; it now grows only to 130 % and never past the screen.

**Changed**

- Server functions run in Singapore (`vercel.json`, `sin1`), next to the database, instead of Washington DC (BR-10).
- FCM data carries `type` (`new_message` or `test`); the app doesn't count a test alert as unread and shows its text in the foreground banner.
- The push senders return how many devices accepted a message (only the test endpoint uses it).
- Privacy policy, "Why we use it": also to remind the owner once when a visitor is still waiting.
- `next build` no longer runs ESLint (CI does), so a lint finding can't block an urgent deploy.

**Docs**

- BUG_REPORT (BR-15 new, BR-10 fixed in code), API_DOCUMENTATION, ARCHITECTURE, DATABASE_DOCUMENTATION (`Notification` in use; D-03 partly resolved), IMPROVEMENT_ROADMAP (A-07 done, B-08 partly), KNOWN_ISSUES, RELEASE (store images, Android vitals for crash reports, demo-QR item resolved), PRODUCTION_READINESS (monitoring, region), DEVELOPMENT_GUIDE, QA_TEST_REPORT.

**Verification:** lint 0 errors and 0 warnings; type check passes; production build passes (57 pages); unit 141/141; integration 34/34; e2e 49/49 (run before the BR-15 changes, re-run after them: 49/49); QR scan 19/19; Flutter analyzer clean; Flutter 280/280 (7 skipped: the store-image tool). New tests failed first where they found something: the key-repair test (a line break after the key's END line), and the 320 dp / 200 % test (the wordmark overflow). Release APK: built and signed with the upload key, 57.0 MB, version 0.1.0 (code 1), Firebase project pingmycar-da11d, contains the new code (checked by file hash and text). Details: [QA_TEST_REPORT.md](QA_TEST_REPORT.md).

---

## 2026-12-24 — Full audit: leaked credentials, races, account deletion, legal pages, icons, docs

Findings and evidence: [BUG_REPORT.md](BUG_REPORT.md). No database migration, no new package.

**Security**

- **Leaked production credentials removed from the repo (BR-01 / S-15).** `NEON_SETUP.md` (root and `docs/`) held the production database owner password, storage keys and database identifiers since 2026-09-23, in a public repository. Rewritten with placeholders; root duplicate deleted. **The credentials are still valid and must be rotated by the owner** (steps in SECURITY_AUDIT S-15).
- **Account deletion signs out every device at once (BR-07 / S-16).** Better Auth's 5-minute cookie cache kept other browsers signed in after deletion; it is now off.
- **Upload-URL endpoint limited (BR-06 / S-17):** suspended owners refused, 30 per owner per hour.

**Fixed**

- Simultaneous reports no longer create duplicate open reports (BR-02, advisory lock).
- Double-tapped vehicle or conversation delete returns 404 instead of 500 (BR-03, BR-04); a report filed mid-delete still blocks it.
- Owner QR activation can't override an admin hold set during the request (BR-05).
- Web icons were JPEGs named `.png`; app icons had a white frame; no adaptive, monochrome or Play icon (BR-08, BR-09). New `scripts/generate-icons.mjs` builds all of them from `mobile/assets/icon.png`; old `flutter_launcher_icons` config removed.
- Setup doc no longer suggests `prisma db push` on production (BR-11).
- Sitemap and robots fall back to the live site URL, never localhost.
- On 320 px phones the marketing header no longer makes every page scroll sideways (BR-14): below 360 px the button reads "Get Free QR".
- Delete-account and cookie pages describe the new behaviour: every device is signed out at once, and the short-lived `session_data` cookie is gone.
- E2E assertions wait up to 15 s (was 5 s) so a page's first compile on a slow machine doesn't fail the run; no assertion changed.

**Added**

- `config/business.json`: one source for operator, contact, Grievance Officer and promises. Website via `lib/business.ts`; app via generated `mobile/lib/core/business.dart` (`scripts/sync-business-details.mjs`, `--check` in tests).
- Policy pages on a shared layout: Privacy Policy (operator, Grievance Officer, providers, retention, rights, children, changes), Terms & Conditions (eligibility 18+, acceptable use, liability, Jaipur courts), new Refund & Cancellation, Shipping & Delivery and Cookie Policy pages, Contact (email, phone, address, Grievance Officer, sales email), Delete account (web, app and email routes, no app needed).
- Footer links to every policy plus phone and address; sitemap lists the new pages; web app manifest.
- Sign-in consent ("18 or older", Terms, Privacy) on `/login`, `/signup` and the app's sign-in screen.
- App Settings: Help & Support (email, call) and Legal (Privacy Policy, Terms); Android `DIAL` intent query for "Call support".

**Docs**

- New: BUG_REPORT, QA_TEST_REPORT, PRODUCTION_READINESS, PROJECT_OVERVIEW. Renamed to the requested names: PROJECT_ARCHITECTURE → ARCHITECTURE (the old MVP plan → MVP_PLAN), UI_UX_REVIEW → UI_UX_AUDIT, PERFORMANCE_AUDIT → PERFORMANCE_REPORT (now with live measurements), play-store-launch → RELEASE (permissions, icons, build steps, policy URLs, testing before production). Updated SECURITY_AUDIT, API_DOCUMENTATION, DATABASE_DOCUMENTATION, KNOWN_ISSUES, DEVELOPMENT_GUIDE, PROJECT_STRUCTURE, NEON_SETUP.

- The Play developer account is an organization account, so the 12-tester closed test does not apply (RELEASE §5). New open item: the operator in the policies must match the organization's legal name and address (PRODUCTION_READINESS blocker 3).

**Not changed (needs the owner):** Vercel function region (BR-10, measured `iad1` vs a Singapore database), Neon cold starts (BR-13), credential rotation.

**Verification:** type check and production build pass; unit 124/124, integration 25/25 (including 6 concurrency and 5 account-deletion tests), e2e 49/49, QR scan 19/19, Flutter analyzer clean, Flutter 271/271. Bugs BR-02, BR-03, BR-04, BR-07 and BR-14 were reproduced by a failing test first. Details, and what was not verified: [QA_TEST_REPORT.md](QA_TEST_REPORT.md).

---

## 2026-12-23 — App: vehicle-first Home (redesign, second pass)

App only (`mobile/`); the API, sign-in, routing and business logic are unchanged. No new packages. The first pass kept Home's old structure (a navy header with stat tiles, then buttons and lists), so on a phone it looked much like before. This pass changes the layout, in the direction the owner chose ("vehicle first").

**Changed**
- **Home:** a light greeting with the avatar, then each vehicle on a navy stage card that swipes sideways (page dots): the vehicle's emblem, name, plate, QR status and kind, then its scans, last scan and unread messages on glass. Tap the card to open the vehicle; tap Unread for its messages. Under it, four round quick controls: QR code, Stickers and Messages act on the vehicle in view, Add adds a vehicle. The newest unread message gets its own cyan-edged card with Reply, which opens the thread. The getting-started steps (until the first scan or message) and Latest conversations follow.
- **Removed from Home:** the navy header with the unread gauge and the totals (vehicles, "1 of 2" QRs active, total scans), the Add vehicle and Stickers buttons, and the "Your vehicles" list. The carousel replaces them: each vehicle's own numbers are on its card, and the unread total is on the new-message card and the Messages tab badge.
- **No vehicle yet:** an empty navy stage ("Add your first vehicle") with the Add vehicle button; the getting-started card no longer repeats the button.
- **`VehicleEmblem`:** the vehicle's photo or type icon on a lit blue disc, with a cyan halo and an orbit carrying one cyan "satellite". It is dark while the QR is off, and on the vehicle page it fades out or in as the QR switch is turned.
- **Vehicles tab:** the top of each card is a navy band with the emblem, name, plate and QR status (`NavyQrStatus`). The readings band and the QR code / Messages / Edit actions are unchanged.
- **Vehicle page:** a navy header with the emblem, name, plate and kind ("Silver car"), replacing the small photo row.
- Home also loads the conversation list (`/api/messages?limit=50`, which the Vehicles tab already used) for the unread count per vehicle. If that call fails, the reading is left out rather than shown as 0.
- Home's status bar: dark icons on the light page (light ones in dark mode). Only the status bar is styled; the navigation bar is left as it was.
- Shared: `InstrumentRow(minCellWidth:)` (Home's short labels fit three across at 320 dp), `NavyPanel(edge:)`, and `vehicleKindLabel` (moved from the vehicle page).

**Tests (mobile)**
- New `home_screen_test.dart` (6 tests): the first vehicle's plate, status and readings; swiping to the next vehicle (no plate, QR off) moves the controls to it; the controls open that vehicle's stickers, messages and QR, and Add; tapping the card opens the vehicle and Unread opens its messages; the new-message card and Reply; the empty garage.
- `design_system_test.dart`: the emblem lit, dark, and without a vehicle (3 tests).

**Docs**
- DEVELOPMENT_GUIDE: the Home layout, the new components, the carousel sizing (invisible copies size the `PageView`; widget tests should look for card text inside the `PageView`), the motion table, and the test count. KNOWN_ISSUES: the 200 % text note.

**Verification**
- `flutter test`: 269/269 passed. `flutter analyze`: no issues.
- `ui_layout_test.dart`: every screen at 320, 360, 390, 412 and 600 dp, plus dark mode, 200 % text, empty and offline states, an open keyboard, and the 48 dp tap-target and label guidelines. All pass. Screenshots reviewed: Home at 320/360/390/600 dp, dark, 200 %, empty, offline and the second vehicle; Vehicles at 320/360 dp, dark and 200 %; the vehicle page at 320/390 dp. Fix found in review: on a 320 dp phone the plate beside the name cut the name to "Honda City VX CVT Aut…", so below 360 dp the plate now goes under the name.
- Release APK (`OwnerPing-0.1.0-vehicle-first.apk`, upload-signed with the same certificate as the earlier APKs, so it installs over them): built from a clean Dart snapshot. `app.so` was compiled after the last code change (later edits touched only comments in `tokens.dart`, which don't reach the binary); the APK's arm64 `libapp.so` equals the stripped build output; the new strings are present and the old Home strings are gone.
- Android emulator (API 37), release APK against production in demo mode, at 100 % and 200 % font size: the carousel (Demo Car, then Demo Scooter with its QR off), the quick controls, the new-message card, Latest conversations, the scrolled status-bar band, and the Vehicles tab. All render with production demo data. The emulator's font size was put back to 200 % afterwards.

## 2026-12-23 — Production: missing migration applied (B-20)

**Fixed**
- B-20: in production, every signed-in owner saw "Unable to load your dashboard", and the vehicle list and the visitor page `/v/:token` returned 500. The deployed code reads `Vehicle.qrDisabledByAdminAt`, but migration `20261221090000_admin_qr_hold` had not been applied to the production database (Neon project `PingMyCar`, branch `production`). It was applied with `prisma migrate deploy`, with the owner's approval. The migration adds one nullable column and one index; no rows were changed.

**Docs**
- KNOWN_ISSUES: the "pending migration" section moved to "Fixed on 2026-12-23"; a new technical-debt item says production migrations are applied by hand. DATABASE_DOCUMENTATION's production note is updated.

**Verification**
- Before: production `prisma migrate status` listed `20261221090000_admin_qr_hold` as not applied, and `/v/<unknown token>` returned 500 instead of 404.
- After: `prisma migrate status` reports "Database schema is up to date!" (11 migrations); `/v/<unknown token>` returns 404; `/api/health` and `/api/health?deep=1` return 200; `/api/vehicles` without a session returns 401.
- Both commands ran from a copy of `prisma/` with no `.env`, with the production URL from the Neon CLI passed for that command only (not written to disk or printed).

## 2026-12-23 — App redesign: Premium Hybrid Automotive design system

App only (`mobile/`); the website, the API, sign-in, routing and the data the app shows are unchanged. No new packages.

**Changed: design system**
- Palette from the brief: navy `#0B1730`, primary `#2563EB`, cyan `#20C5C5`, background `#F4F7FB`, card `#FFFFFF`, text `#172033`, in central light and dark `ThemeData` (`lib/ui/theme.dart`, `lib/ui/theme/tokens.dart`). Brand blue, teal, success, warning and danger still equal the web's. Cyan is used only as a fill (unread badges and dots, with navy text on them).
- New shared components: `NavyPanel` and `GlassPanel` (navy sections and glass on them), `IconBadge`, `PingDot`, `InstrumentRow` / `Reading`, `ListGroup` / `ListRow`, `InfoBanner`, `confirmDialog`, a `tonal` `AppButton`, and `Layout` (responsive gutters, 640 px content width, large-text check).
- Theme: type scale retuned (tighter headlines, untracked body text as before), 24 px dialogs and sheets, navy snackbars and tooltips, cyan badges, stadium chips, 2 px input focus ring.

**Changed: screens**
- **Tab bar:** the same four tabs as a floating navy-glass dock (blurred, inset from the edges). Pages scroll under it and fade out behind it; tab pages pad their lists by its height.
- **Home:** a full-width navy hero with the greeting and a glass instrument panel: unread messages (big number, cyan ping, opens Messages), vehicles, live QRs ("1 of 2") and total scans (the sum of the vehicles' own scan counts). The status bar gets a frosted navy band once the page scrolls. Quick actions are Add vehicle and Stickers (the Messages button repeated the tab bar). A new owner without vehicles sees the getting-started guide only, without an empty inbox card.
- **Vehicle cards:** name (two lines), plate and QR status, then an edge-to-edge readings band (scans, last scan, conversations) and the actions QR code, Messages (cyan unread badge) and Edit. The separate View action is gone; the card header still opens the vehicle.
- **Vehicles:** the Add button moved from a floating button (the dock would cover it) to the app bar.
- **Sign-in:** navy top with the headline and a small picture of what the app does (a QR and the message it brings), light bottom with Continue with Google and the demo link.
- **Profile and Account:** the account on a navy card; settings as icon-badge rows (`ListRow`).
- **Messages and thread:** names, reasons and previews get two lines before "…"; the thread header wraps (plate and status under the name). Read receipts show a tick (Delivered) or two green ticks (Seen) instead of "You · 4:25 PM · Seen". The unread line reads "2 unread".
- All confirmations (log out, delete conversation, report, block, delete vehicle, regenerate QR, delete account) use `confirmDialog`; the wording and the button labels are unchanged.
- Copy: "Add vehicle" and "QR sticker" in sentence case, no all-caps "OWNERPING" label, fewer "A · B" strings.

**Fixed**
- **Text cut off at 200 %** (listed in KNOWN_ISSUES): the Home tiles and buttons, vehicle names, "None yet", conversation names, the Messages filters ("Unre/ad" was split in two), "Continue with Google". Headlines and big numbers now grow to at most 1.4–1.5×; tab and card action labels stop at 1.3×, like Material's navigation bar.
- **Small phones and tablets:** gutters are 16 px below 360 dp and 24 px from 600 dp, and content stays at most 640 px wide. On a 320 dp phone the Home buttons stack instead of cutting "Add vehicle".
- The last items on the Messages list could not scroll above the tab bar (no bottom padding).
- `flutter analyze` is clean: an unused `cupertino.dart` import in `theme.dart` caused its 2 warnings.

**Tests (mobile)**
- `ui_layout_test.dart`: two more sizes (320×640 and 600×960) for every screen, 200 % text on Home, Vehicles, Messages, Profile and sign-in, and Flutter's tap-target (48 dp) and labelled-target guidelines on Home, Vehicles, Messages, Profile and sign-in.
- New `design_system_test.dart`: `confirmDialog`, readings side by side and stacked, the dock and its badge.
- `theme_test.dart`: the brief's palette, contrast of the new pairs (navy, cyan, tonal buttons, readings), the dock glass.
- Two tests that check guests never see the owner dashboard now look for "Add vehicle" (sentence case); before, they would have passed even on the dashboard.

**Docs:** DEVELOPMENT_GUIDE → "App design system", colour table and shape notes; KNOWN_ISSUES.

**Verification**
- `flutter analyze`: no issues. `flutter test`: 260/260 (204 before).
- Screenshots of every screen at 320, 360, 390, 412 and 600 dp, dark mode and 200 % text (`PMC_SHOTS`), reviewed.
- Release APK built after deleting `build/app/intermediates/flutter/release`: the compiled `app.so` is newer than the last source change, the APK's `libapp.so` equals the stripped build output, and it contains strings that exist only in the new code (e.g. "Your contact details are hidden from the visitor.").
- Emulator (Android, 411 dp), that APK against production in the guest demo: Home (hero, instrument panel with 1 unread, 2 vehicles, "1 of 2", 15 scans; frosted status band on scroll), Vehicles, Messages, a thread and Profile at 100 % text, and Home and Vehicles at 200 % text. Signed-in owner screens were not checked on production, which still lacks the 2026-12-22 migration (see KNOWN_ISSUES).

## 2026-12-23 — One look on web and app: colours, Inter, plate chip, visitor dark mode

**Changed: colours (web and app)**
- Brand blue is `#2563EB` everywhere: web buttons (was `#146AE3`), app buttons (was `#1E40AF`), and the stickers, which already used it.
- Messages and unread counts are **teal on both sides**. In the app they were blue, so a new message looked like a button. Teal is `#007980` (was `#00868C` on the web), dark enough for white 12 px badge text (5.2:1; it was 4.4:1).
- Warning text is a little darker, `#985B0B`: 4.9:1 on its tint, where it was 4.3:1, e.g. the visitor page's "Not an emergency service" note.
- The app's success, danger, background, surface, border, ink and muted values now equal the web's. The app's muted text is darker (`#586474`, 6.0:1; it was 3.9:1).
- App dark theme: teal `#5ECBCB` with navy text on unread counts (`AppColors.onComm`). The old dark-mode badge was white on light blue (2.4:1).
- The Messages tab badge on the navy bar uses that dark-theme teal, replacing a hard-coded `#3B82F6` with white text (3.7:1).
- Unread times and the "· N unread" line in the app's Messages list are teal like Home's, not blue.

**Changed: visitor pages follow the phone's dark setting (web)**
- `/v`, `/vehicle` and `/c` (the QR page, the inactive-QR page and the visitor's conversation) carry `.theme-auto`: a dark phone gets the app's dark palette, a light phone the light one. Fills stay brand blue; blue text and icons switch to `#8AB4FF`. The owner dashboard stays light.
- **Readable outside:** on the same pages (`.visitor-readable`), supporting text is 16 px, meta text 13 px and grey text darker (7.4:1). Reason chips are 15 px. The chips (at least 56 px, 76 px in the grid) and the full-width Send button were already in place.

**Changed: type**
- The app now uses **Inter**, like the website: four static weights bundled in `mobile/assets/fonts` (~235 KB total), the licence on the licences page.
- Body text has no extra tracking on either side. Material 3's Roboto tracking made Inter look loose; with it removed, labels such as "Unread" fit again at 200 % text.
- The web's `font-feature-settings: "cv11", "ss01"` line was removed. The fontsource files don't contain those features, so it never had any effect.
- No Devanagari font was added: the UI is English only, and the Hindi sticker text is pre-shaped outlines.

**Changed: plate chip and shape**
- One plate chip on both sides: web `components/vehicles/PlateChip.tsx` replaces three copies of inline classes; app `PlateChip` was restyled to match. Both use Inter semibold, capitals, 0.12 em tracking, tabular digits, 6 px corners and a 15 % ink border.
- The plate now also shows in conversation headers (web thread page, app thread). In the app header it takes at most 40 % of the row, so at large text it ends in "…" instead of overflowing.
- Unread badges: 12 px text (was 11 px) on the web and in the app.
- Cards are flat on both sides: `.surface` and `Shadows.card` keep the border and drop the near-invisible shadow. Floating cards keep the raised shadow.
- App buttons and inputs have 10 px corners (`Radii.md`, was 12), like the web.

**API (additive): `GET /api/conversations/:id`**
- New `registrationNumber: string|null`: the owner's own plate, for the thread header. The only consumer is the mobile app, which treats it as optional, so old app builds and old servers need nothing. The guest demo returns it too.

**Fixed: app at large text sizes (pre-existing, found while checking Inter)**
- Splash: "Connect Vehicle Owners" overflowed the screen at 200 % text (99 px on a 360 dp phone). It now wraps.
- Thread: quick-reply chips sat in a fixed 40 px row and were cut off at 200 % text. The row now grows with the text scale.

**Correction: the 2026-12-22 release APK did not contain that day's app changes**
- The release APK built on 2026-12-22 (18:45) reused a compiled Dart snapshot from 15:15. The Flutter Gradle step was skipped as "up to date", so the motion work was missing from that APK.
- The same happened with today's first debug builds. Fix: delete `mobile/build/app/intermediates/flutter/<debug|release>` before building, and check that `libapp.so` / `kernel_blob.bin` changed (see DEVELOPMENT_GUIDE → Troubleshooting).
- Today's release APK was built that way. Its `libapp.so` differs from yesterday's, it contains the Inter fonts, and on the emulator it shows the new colours and type.

**Docs:**
- DEVELOPMENT_GUIDE → Mobile app → "Colours, type and shape": colour table web ↔ app, contrast, visitor dark mode, Inter and how to regenerate it, radii, plate chip. Also a Troubleshooting row for stale APKs.
- API_DOCUMENTATION: the new field.
- docs/README.md: the stack row.

**Verification**
- App: `flutter analyze`, only the 2 known SDK warnings. `flutter test` 204/204, including:
  - new `test/theme_test.dart`: web colour values; AA contrast of every text pair in both themes; tab badge; Inter and zero tracking; plate chip;
  - a 200 % text layout test of the thread, which caught the splash overflow;
  - the plate in the fake thread at 360/390/412 dp;
  - the model test for the new field.
- `test/flutter_test_config.dart` loads Inter for every test. Without it, the first run had 108 failures: text fell back to a font of 1 em squares.
- Emulator, debug build against a local server (guest demo):
  - Home, Vehicles (plate chip), Messages (teal unread, AA badge), Thread (plate in the header) at 100 % and 200 % text.
  - Release build against production: the login screen and the guest demo show Inter, `#2563EB` and teal (pixel-sampled).
- Web:
  - `tsc` clean; unit 122/122.
  - E2E 33/33 (PGlite), including new `tests/e2e/theme.spec.ts` 3/3: visitor page dark on a dark phone and light on a light one, dashboard light under a dark phone, identical plate chip styles.
  - Integration 13/13, plus a new assertion that the owner's thread detail carries `registrationNumber` (10/10 in `conversations.spec.ts`).
  - The visitor page was checked in light and dark screenshots.
- Contrast ratios were computed for every new pair (see the guide).

## 2026-12-22 — Motion at the moments that matter (web and app)

**Changed: web**
- Visitor contact form: reason chips scale slightly on press and their ✓ pops in. After a successful send, the button turns green and shows ✓ "Sent" while the conversation page loads (announced to screen readers), so the visitor isn't tempted to send again. The demo "message ready" card rises in.
- Visitor conversation: the "Message sent" banner rises in and its tick draws itself.
- Message threads (owner and visitor): messages that arrive after the page opened (a poll, or your own send) rise in; the ones already there don't move. "Delivered → Seen" changes colour smoothly. Quick-reply chips get press feedback.
- Dashboard: recent conversations, the vehicle list on Home, the Messages inbox and the Vehicles page stagger in on load (35 ms apart, capped at 175 ms).
- "Download A4 PDF": the icon becomes a ✓ for 2 seconds after the file is saved (also announced).
- Reduced motion now also zeroes `animation-delay`, so staggered content never waits.

**Changed: app**
- New `mobile/lib/ui/components/motion.dart`: `EnterMotion` (fade + 8 px rise, optional stagger), `PopOnIncrease`, `FlashHighlight`, `Haptics`. New tokens `Motion.slow`, `Motion.enter/exit`, `Motion.staggerStep/maxStagger`.
- Messages: the first list staggers in. On a refresh, a new conversation slides in and a conversation with a new visitor message gets a soft 1 s highlight. Unread badges (cards and the Messages tab) pop when the count goes up.
- Thread: new messages slide in (the thread itself opens still); "Delivered → Seen" cross-fades; light haptic on send, selection haptic on a quick reply.
- Sticker designer: selection haptic, a ✓ that scales onto the chosen tile, the preview settles in from 96 % when you switch designs, and Download shows ✓ "Saved" for 2 seconds.
- `AppButton`: icon ↔ spinner ↔ ✓ swap with a short fade + scale; new `done` flag.
- Vehicles: the list staggers in on first load; newly added vehicles enter on their own.
- Nothing animates for reduced motion. No new dependencies. Scannable QRs are never animated.

**Not done (already in place):** skeleton loaders. The app already uses skeletons on every list and detail screen. Spinners remain only inside buttons, where they belong.

**Docs:** DEVELOPMENT_GUIDE → Mobile app → Motion (rules, building blocks, tests).

**Verification**
- App: `flutter analyze` (only the 2 known SDK-version warnings in `theme.dart`), `flutter test` 187 existing tests pass; new `test/motion_test.dart` 9/9 (entrance, stagger cap, reduced motion, tappable while entering, badge pop up-only, highlight, button states). Release APK built and installed on the emulator. The new build starts and navigates; with production returning 500 for the dashboard (missing migration, see KNOWN_ISSUES) and an empty inbox, the list motion could not be seen on live data.
- Web: `tsc` clean, unit 122/122, E2E 28/28 (PGlite), new `tests/e2e/motion.spec.ts` 2/2 (stagger timings and cap, reduced motion = no delay and ~0 duration).

## 2026-12-22 — Modern QR, Print = only the chosen sticker, English-only sticker UI

**Changed: modern QR style (web and app)**
- Every QR (sticker designs, the plain QR SVG and PNG, the A4 sheet SVG and PDF, and the Flutter stickers) now uses round data dots, softly rounded finder "eyes" with a dark-blue (`#1e3a8a`) centre, and standard square alignment patterns. One definition: `lib/qr/style.ts`, ported to `mobile/lib/qr/qr_style.dart`. The encoded data, error correction (M) and URL are unchanged, so **stickers already printed keep working**.
- The numbers were chosen by measurement, not taste. Every sticker design was rendered and decoded under 24 camera-like conditions (4 sizes × 3 blurs × tilt, plus noise) with OpenCV, OpenCV-Aruco and ZXing. Very round eyes, rounded alignment rings and a bright-blue eye centre each cost scans and were dropped. Final style vs the old square QR, out of 120 attempts per decoder: OpenCV 75 vs 69, Aruco 70 vs 67, ZXing 100 vs 99 (better or equal on every design).
- `lib/qr/png.ts` draws the same style with 4×4 anti-aliasing. It also fixes the raw buffer size, which was one row too long (`stride × (dim + 1)`); zlib accepted it, but the PNG had trailing data.
- `lib/qr/matrix.ts` keeps only `qrMatrix`; the square-module renderers moved to `lib/qr/style.ts` (`qrSvgMarkup` is still exported from `lib/qr`).

**Changed: Print prints only the chosen sticker**
- Web: each design on the Stickers page has its own **Print** button, which opens `/print/:id?design=<square|wide|plate|round|arrow>`. That sheet holds only that sticker at its real size, with crop marks, placement tips for that design and print-at-100% instructions. "Print this sticker" and "Download A4 PDF" (`…-sticker-<design>-a4.pdf`, 600 DPI artwork) both use it. The QR page's "Print this sticker" opens the square design.
- The 5-design pack is still available: "Print all 5 (A4 sticker pack)" on the Stickers page, and an "All 5" chip on the print page. `/print/:id` with no or an unknown `design` is the pack, as before.
- App: Print in the sticker designer opens `/stickers/:id/print?design=<design>`, which builds an A4 PDF of only that design on the device (`mobile/lib/ui/stickers/sticker_print_pdf.dart`, same layout as the web, artwork rendered at 600 DPI by the same painter as the preview) and offers system print and share. Previously it always printed the server sheet, whatever design was selected. `pdf` is now a direct dependency; it was already in `pubspec.lock` through `printing`, same version (3.12.0).

**Changed: sticker UI is English only**
- The "English / हिंदी + English" switch is removed from Stickers, the QR page, the print page and the app's sticker designer (`components/qr/StickerLangToggle.tsx` deleted).
- Kept, because removing them would break the API contract and they cost nothing: the library `lang` option, the API `?lang=hi` on `sticker-a4` and `sticker-asset` (now only reachable by calling the API directly), the Hindi outlines and their tests. Say the word and they can be deleted too.

**Fixed: Google sign-in errors said nothing useful (web)**
- "Continue with Google" showed "Google sign-in failed. Please try again." for several different problems: an untrusted origin (`403 INVALID_ORIGIN`), rate limiting (429), and 5xx responses without a JSON body. It now says which one it is: the untrusted address and how to allow it, "too many attempts", "server problem (HTTP 5xx)", or the status and code for anything else (`components/auth/GoogleSignInSection.tsx`, `tests/unit/google-signin-errors.spec.ts`). Reproduced locally: from `127.0.0.1:3200` (not trusted) the button now shows the address; from the configured origin it goes to Google as before.

**Mobile: release signing**
- Created a Play upload keystore (PKCS12, RSA 4096, alias `upload`) outside the repo, with `mobile/android/key.properties` pointing to it (git-ignored; the existing Gradle config picks it up). Added `google-services.json` (Firebase project `pingmycar-da11d`, git-ignored). Release APK/AAB builds are now upload-signed with push enabled. Signing and backup steps are in DEVELOPMENT_GUIDE → Mobile app.

**Testing**
- New: `tests/unit/single-sticker-print.spec.ts`; scan tests for the single-sticker sheet (all five designs), the plain QR SVG at 3, 6 and 12 px per module, and the QR PNG; an E2E test that Print on one design prints only that sticker (one QR on the sheet, one image in the PDF) and the pack still has five; `mobile/test/sticker_print_test.dart` (QR style constants, alignment centres, dots match the matrix, single-sticker PDF).
- Updated for round dots: `tests/unit/mobile-assets.spec.ts` (counts curves instead of module rectangles), `tests/unit/sticker-hindi.spec.ts`, `tests/e2e/csp.spec.ts` (English pages plus `?design=plate`).

**Verification**
- Web (PGlite, dev server): typecheck clean; unit 119/119; scan 19/19; E2E 28/28; integration 13/13.
- Decoder comparison above on fresh renders of all five designs. The app's five stickers (exported by `test/sticker_design_test.dart` with `PMC_STICKERS`) decode with ZXing at 1×, 0.5× and 0.33×; OpenCV missed one (arrow at 0.5×, the weakest design on the web too).
- App single-sticker PDFs (square, wide) rendered with PyMuPDF: one A4 page, the sticker at exactly 50 × 78 mm and 90 × 35 mm, decodes at 150 and 300 DPI.
- Mobile: `flutter test` 186/186 and `flutter analyze` on the project's Flutter 3.35.7. Analyze reports 2 warnings in `lib/ui/theme.dart` (unused / unknown `cupertino.dart` import), which this change doesn't touch; they depend on the SDK version.

---

## 2026-12-22 — Hindi + English stickers, cleanup without cron, zod 4, CSP enforced

> The Hindi language switch described here was taken out of the UI later the same day (see the entry above); the library and API support remain.

**Added: Hindi + English stickers**
- Every sticker design, the A4 print sheet (SVG and PDF), the web sticker pack and the Flutter designer can print a **Hindi + English** version: "मालिक से बात करनी है?" over "NEED THE OWNER?", "स्कैन करके मैसेज करें" over "SCAN TO MESSAGE", and "न ऐप, न लॉगिन, न पेमेंट". The plate design adds "मालिक से बात करनी है? स्कैन करें". English stays the default; the QR is identical in both languages.
- Hindi is drawn from **pre-shaped outlines** of Noto Sans Devanagari (SIL OFL 1.1), generated by `scripts/sticker-hindi/generate.mjs` into `lib/qr/hindi-glyphs.ts` and `mobile/lib/ui/stickers/hindi_glyphs.dart`. No font is embedded or served and there is no new runtime dependency (fontkit is only needed to regenerate). Reason: pdf-lib cannot shape Devanagari, and outlines look the same in browsers, at print shops, in the PDF and in the app.
- Web: an "English / हिंदी + English" switch (`?lang=hi`, plain links) on Stickers, the QR page and the print pack; downloads get a `-hi` file name.
- API (additive): `GET /api/vehicles/:id/sticker-a4?lang=hi`, `GET /api/vehicles/:id/sticker-asset?lang=hi` and the guest `vehicles/:id/sticker-a4?lang=hi`. Without the parameter, responses are unchanged.
- App: a language switch in the sticker designer; the PNG export and the A4 print screen follow it.

**Changed: expired-data cleanup without cron (D-04, S-14, PF-13)**
- `GET /api/cron/cleanup` and `CRON_SECRET` are **removed** (now 404). Nothing in the repo, the app or the deployment called the route.
- `lib/maintenance/cleanup.ts` deletes expired guest sessions, verifications and sessions after a dashboard visit, `GET /api/dashboard/summary` or guest-session creation, after the response (`after()`), at most once every 6 hours per server instance. It writes `SYSTEM_CLEANUP` with the count when anything was removed. Conversations are still never purged.
- Migration: remove `CRON_SECRET` from your environment and any scheduler that called the route. No database change.

**Security**
- **zod 3 → 4** (`^4.6.7`), which fixes the high-severity zod advisory in `pnpm audit --prod`. Every custom validation message is unchanged (checked case by case). zod's own fallback text changed for inputs real clients never send (for example "Required" → "Invalid input: expected string, received undefined"). Status codes and `code` values are unchanged.
- **CSP is now enforced** (`Content-Security-Policy`, was Report-Only, S-06). Added `worker-src 'self'` and `frame-src 'self'`; Vercel preview deployments also allow `https://vercel.live` for the toolbar. Set `CSP_REPORT_ONLY=1` to fall back to report-only without a code change.

**Testing**
- New: `tests/unit/sticker-hindi.spec.ts` (outlines match the copy, layout bounds, PDF vector paths), Hindi cases in the scan suite, an E2E test for the language switch and `?lang=hi`, `tests/e2e/csp.spec.ts` (enforced header; no violations across public, owner, visitor and print pages, including the PDF download), `tests/unit/csp.spec.ts`, `mobile/test/sticker_hindi_test.dart`.
- `tests/helpers/auth.ts`: `E2E_SECURE_COOKIES=1` lets the E2E and integration suites run against a production build (`next start` with `E2E_REUSE_SERVER=1`).

**Fixed during verification**
- zod 4 probes for JIT compilation with `Function("")` on first parse. The enforced CSP blocked that probe on every page with a form (zod fell back, so nothing broke, but each page logged a violation). All zod imports now go through `lib/validation/zod.ts`, which sets `z.config({ jitless: true })`; a unit test keeps it that way. Found by `csp.spec.ts` against a production build.

**Verification**
- Web (PGlite): typecheck clean; unit 113/113; scan 12/12 (all five designs and the A4 pack, English and Hindi, decode at print resolution); E2E 27/27 and integration 13/13 on the dev server.
- Against a production build (`next build && next start`): `csp.spec.ts` 3/3 with no violations; integration 13/13; E2E 26/27. The one failure was the block test hitting the visitor rate limit (429): the long-running production server keeps its per-IP counters across the suite. It passed when re-run on its own.
- A temporary test confirmed the CSP watcher does catch a real violation (an injected `eval` and a foreign script).
- Cleanup: `purgeExpiredRows()` run against PGlite deleted only the expired guest session and the expired verification, kept the live rows, wrote `SYSTEM_CLEANUP` (count 2), and a second run removed nothing.
- Hindi A4 PDF rendered with PyMuPDF and inspected; its QR decodes at 150 and 300 DPI. All ten web sticker variants (5 × 2 languages) and the five Flutter Hindi renders were inspected.
- Mobile: `flutter analyze` clean and `flutter test` 180/180 on Flutter 3.47.9. Release APK built with the project's Flutter 3.35.7 (`C:/dev-tools/flutter`): `build/app/outputs/flutter-apk/app-release.apk` 51.8 MB, package `app.pingmycar.pingmycar_mobile` 0.1.0 (1), target SDK 36. It is **debug-signed** (no `android/key.properties`) and built without `google-services.json`, so push is off. Not installed on a phone.

---

## 2026-12-22 — Sticker wording, A4 print fix, owner quick replies and "Seen", mobile app update

**Changed: sticker wording (resolves U-15)**
- One wording everywhere, defined once in `lib/qr/sticker-copy.ts` (web stickers, A4 sheet) and mirrored in `StickerCopy` (`mobile/lib/ui/stickers/sticker_designs.dart`): headline **"NEED THE OWNER?"**, call to action **"SCAN TO MESSAGE"**, trust line "No app, no login, no payment.", and "Your number stays private". Plate design: "SCAN ME" / "Need the owner? Scan to message." The marketing `/stickers` description matches. QR codes are unchanged, so printed stickers keep working.

**Fixed**
- **A4 print sheet PDF (`/api/vehicles/:id/sticker-a4`, used by the web and the app) printed a broken sticker.** Text was drawn about 2.8× too large (font size converted mm→pt twice), so the headline ran off the sticker and over the QR, and the QR panel was placed without the design's top padding and left offset. Geometry now matches the square sticker exactly, font sizes are converted once, and the sheet's instructions were resized to stay readable (5 / 3.3 / 3.5 mm).
- A4 sheet PDF failed outright for a vehicle name with Hindi or emoji characters (the built-in PDF font can't encode them). Text is now passed through the same `toWinAnsi` filter the sticker-pack PDF uses.
- A4 sheet QR modules are drawn as merged row runs with a hair of overlap, so PDF viewers no longer show white seams between modules. Before, a 300 DPI render didn't decode; it now decodes at 72, 150, 300 and 600 DPI.
- **Mobile: Better Auth calls made with the app's bearer token were refused with "Missing or null Origin".** This affected the new name/photo editing and the existing sign-out (which fails silently, so the server session stayed alive after "Log out"). The app now sends its API base URL as `Origin` on authenticated, non-GET `/api/auth/*` calls (`authOriginFor` in `mobile/lib/core/api_client.dart`). Sign-in carries no token and is unchanged.
- Mobile `theme.dart` didn't compile on current Flutter (3.47+), which no longer exports `CupertinoPageTransitionsBuilder` from `material.dart`. It is now imported from `cupertino.dart`, which works on older versions too.

**Added: web**
- Owner thread: one-tap quick replies ("On my way, 2 minutes.", "Moving it now.", …) fill the reply box (`lib/messages/quick-replies.ts`).
- Owner replies show **Delivered / Seen**. The visitor loading their thread marks the owner's replies seen (only written when something is unseen). `GET /api/conversations/:id` gains an additive boolean `seen` on OWNER messages, never a time.
- Guest demo: `GET /api/guest/vehicles/:id/profile` (read-only demo contact profile) and per-sticker scan counts on demo vehicles.

**Added: mobile app**
- Conversation updates in place: refreshes on any push, on return to the app and every 20 s while open; no "Tap to open" banner for the conversation already on screen.
- Home, Messages and the unread badge refresh when the app returns to the foreground.
- Quick-reply chips above the reply box, and Delivered / Seen under the owner's latest reply.
- New **What visitors see** screen (`/vehicles/:id/visitors`): a live preview of the visitor page plus every contact-profile switch, each saved on its own.
- New **Name & photo** screen (`/settings/identity`, owners only) for name, preferred name and photo link.
- Vehicle screen redesigned: status card (accept-messages switch, scan count, last scan) on top, **Get stickers** as the main action, a scans-by-sticker breakdown, and Regenerate QR moved to a separate danger zone.
- Home: a three-step **Get started** guide (add vehicle → put the sticker on → turn on notifications) until the first scan or message.
- Sign-in: "Continue as Guest" is now a quiet "Just looking? Explore the demo" link; the headline says what the app does.

**Testing**
- `playwright.config.ts`: the dev server's port follows `E2E_BASE_URL`, so the suites can run while another server holds 3100.

**Verification**
- Web: typecheck; unit 98/98 (new: non-Latin vehicle name, sheet wording, demo profile); scan 6/6; E2E 23/23; integration 13/13 on PGlite (new: Delivered→Seen, and `mobile-api.spec.ts` covering update-user, contact profile, scan fields and sign-out with a bearer token). One E2E run had a single failure in the block test that did not reproduce in 3 isolated runs or a full re-run.
- A4 PDF rendered with PyMuPDF and inspected; QR decoded with jsQR at 72–600 DPI. All five sticker SVGs rendered and inspected.
- Mobile: `flutter analyze` clean and `flutter test` 171/171 on Flutter 3.47.9 (scratch install), including overflow checks of the two new screens at 360/390/412 px and new unit tests (`test/mobile_update_test.dart`). Screenshots of the vehicle screen, What visitors see, thread, empty Home and sign-in were inspected. Not run on a physical phone.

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
