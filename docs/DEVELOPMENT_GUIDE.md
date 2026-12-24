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
| `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD` | no | local | Passwords for `pnpm db:seed` (generated when unset) |
| `POSTGRES_PASSWORD` | Compose only | local | Overrides the dev default `vehicle` for the Compose database |
| `DOCKER_BUILD=1` | Docker only | build | Enables `output: "standalone"` |
| `CSP_REPORT_ONLY=1` | no | build/server | Sends the CSP as Report-Only instead of enforcing it. An escape hatch if something external is ever blocked; leave unset |
| `E2E_DATABASE_URL` | tests | test | Local throwaway DB for the e2e and integration suites (non-localhost is refused) |

Variables prefixed `NEXT_PUBLIC_` are embedded in the client bundle. Never put secrets in them.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Next dev server with Turbopack on port 3100 |
| `pnpm build` | `prisma generate && next build` (needs `NEXT_PUBLIC_APP_URL`) |
| `pnpm start` | Serve the production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint with the Next.js rules (`eslint.config.mjs`); `next build` skips it, CI runs it |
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

### Expired-data cleanup

Nothing to schedule. `lib/maintenance/cleanup.ts` removes expired guest sessions, verifications and sessions after a dashboard visit or guest-session creation, at most once every 6 hours per server instance. `CRON_SECRET` is no longer used; delete it from your environment if you set it.

## Mobile app

```bash
cd mobile
flutter pub get
flutter run --dart-define=PINGMYCAR_API_BASE_URL=http://10.0.2.2:3100 \
            --dart-define=PINGMYCAR_GOOGLE_CLIENT_ID=<WEB_CLIENT_ID>.apps.googleusercontent.com
flutter test
```

See `mobile/README.md` for Google and Firebase setup.

- `flutter test` was last run on the project's Flutter **3.35.7** (2026-12-23): 269/269, and `flutter analyze` is clean. Set `PMC_SHOTS=<dir>` to have `test/ui_layout_test.dart` write screenshots of every screen (also set `FLUTTER_ROOT` to the SDK so the Material icon font is found).
- **Release builds:** `flutter build apk --release` (or `appbundle` for Play) works with Flutter **3.35.x**, which produced `pubspec.lock`. Flutter 3.47 and newer refuse the project's Gradle 8.12 (they need 8.14+): bump `android/gradle/wrapper/gradle-wrapper.properties` before switching SDKs. Flutter's migrator may also add `android.newDsl=false` / `android.builtInKotlin=false` to `android/gradle.properties`.
- **Signing:** release builds are signed with the **upload key** named in `android/key.properties` (`storeFile`, `storePassword`, `keyAlias=upload`, `keyPassword`). The keystore (PKCS12, RSA 4096, valid 10,000 days) lives **outside the repo**; `key.properties` and `*.jks` are git-ignored. Without `key.properties` the build falls back to the debug key: fine for sideloading, rejected by Google Play.
  - **Back up the keystore and its password** (password manager plus an offline copy). With Play App Signing a lost upload key can be reset through Play support, but that takes days. Without Play App Signing a lost key means the app can never be updated.
  - Fingerprints: `keytool -list -v -keystore <keystore> -alias upload`, or `apksigner verify --print-certs <apk>`.
  - Google sign-in needs the build's SHA-1 on an **Android OAuth client in the same Google Cloud project as the web client id** the app uses (`PINGMYCAR_GOOGLE_CLIENT_ID`). Register the upload key's SHA-1, every debug key you sideload with (each computer has its own), and, after the first Play upload, the Play **app signing** SHA-1 from Play Console → App integrity.
  - Push needs `android/app/google-services.json` (git-ignored) from the Firebase project whose service account is in `GOOGLE_APPLICATION_CREDENTIALS_JSON`.
- **Emulator:** `http://10.0.2.2:3100` is trusted automatically outside production (`lib/auth/index.ts`). Any other dev origin still goes in `AUTH_TRUSTED_ORIGINS`.
- Running `pub get` on an SDK other than the one that produced `pubspec.lock` rewrites the lockfile and `analysis_options.yaml`; don't commit those changes by accident.
- The app sends its API base URL as `Origin` on authenticated Better Auth writes (name/photo editing, sign-out), so that origin must be trusted by the server (see Emulator above).

### QR style

All QR rendering goes through `lib/qr/style.ts` (web: SVG, PDF, PNG) and its port `mobile/lib/qr/qr_style.dart`: round dots (radius 0.45 module), eyes with corner radii 0.35 / 0.2 / 0.2 and a `#1e3a8a` centre, square alignment patterns. These values were chosen with decoder tests on camera-like renders. Rounder eyes, rounded alignment patterns and a lighter eye colour all measurably hurt OpenCV. Before changing them:

1. Change both files together.
2. Run `pnpm test:scan` (jsQR at print resolution, all designs and sheets).
3. Repeat the camera comparison (OpenCV, OpenCV-Aruco and ZXing over several sizes, blurs and a tilt) against the previous style, and keep the change only if it scores at least as well on every decoder.

Keep a white quiet zone around the QR (the sticker panels already reserve it). Don't add a logo over the QR: with error correction M there is little headroom.

### Hindi sticker text

The sticker UI is English only (2026-12-22). The Hindi + English variant remains in the library and behind `?lang=hi` on the sticker API routes. Hindi on the stickers is drawn from pre-shaped outlines, not a font: pdf-lib can't shape Devanagari, and outlines render the same in browsers, print shops, the PDF and Flutter. To change a Hindi line:

1. Edit `STICKER_COPY_HI` in `lib/qr/sticker-copy.ts`, the `LINES` table in `scripts/sticker-hindi/generate.mjs`, and `StickerCopy.hi*` in `mobile/lib/ui/stickers/sticker_designs.dart`.
2. Regenerate both outline files. fontkit is not a project dependency, so install it in a scratch folder and run the script from there:
   ```bash
   cd "$(mktemp -d)" && npm i fontkit@2 && node <repo>/scripts/sticker-hindi/generate.mjs
   ```
3. Run `pnpm test:unit`, the scan suite and `flutter test`. Unit and Flutter tests fail while the copy and the outlines disagree.

The font is Noto Sans Devanagari (SIL Open Font License 1.1, `scripts/sticker-hindi/OFL.txt`). It is only read by the generator and is never served.

### Colours, type and shape (web and app)

The website and the app share the brand colours and type. Colours are defined only in `app/globals.css` (web) and `mobile/lib/ui/theme/tokens.dart` (app, `AppColors`); change the shared ones together. Since the app redesign (2026-12-23, see "App design system" below) the app's neutrals (page, inset panel, text, navy) follow the redesign palette and differ from the web's by a hair; brand blue, teal, success, warning and danger are still identical.

| Role | Web token | App token | Light | Dark (app, visitor pages) |
|---|---|---|---|---|
| Brand blue: filled buttons, selection | `--primary` | `primary` | `#2563EB` | `#2563EB` |
| Blue text and links | `--primary-hover` | `primaryInk` | `#1D4ED8` | `#8AB4FF` |
| Selected / highlight fill | `--primary-soft` | `primarySoft` | `#E1F0FF` | `#15264A` |
| Messages, unread (teal) | `--comm` | `comm` | `#007980` | `#5ECBCB` |
| Text on a teal fill | `text-white` | `onComm` | white | navy |
| Teal tint | `--comm-bg` | `commSoft` | `#DAF7F8` | `#082C30` |
| Success | `--success` / `-bg` | `success` / `successSoft` | `#137D41` / `#D9FAE3` | `#4CCB7E` / `#10291C` |
| Warning | `--warning` / `-bg` | `warning` / `warningSoft` | `#985B0B` / `#FFF2CE` | `#F0B54A` / `#2D2310` |
| Danger | `--danger` / `-bg` | `danger` / `dangerSoft` | `#CC2827` / `#FFE9E6` | `#F2766E` / `#331719` |
| Page background | `--background` | `background` | web `#F4F7FA`, app `#F4F7FB` | `#070E1E` |
| Card | `--card` | `surface` | `#FFFFFF` | `#0F1A31` |
| Inset panel | `--surface-2` | `surface2` | web `#ECF1F5`, app `#ECF1F7` | `#16233F` |
| Border / input border | `--border` / `--input` | `border` / `inputBorder` | `#DEE3EA` / `#CED5DD` | `#213155` / `#2C3D63` |
| Text / muted text | `--foreground` / `--muted-foreground` | `ink` / `muted` | text: web `#121A2B`, app `#172033`; muted `#586474` | `#E8EDF5` / `#7F8BA0` (visitor pages `#AAB5C6`) |
| Navy sections, tab dock | `--navy` | `navy` | web `#0B1524`, app `#0B1730` | same as light |
| Cyan accent (app only) | — | `cyan` | `#20C5C5` | `#20C5C5` |

- The web's light tokens are written in `oklch()`; the app's hex values were converted from them. Brand blue, teal and warning are written as hex on both sides, so they match exactly. The brand blue is also the stickers' blue.
- The main text pairs meet WCAG AA (4.5:1), checked when these values were set: white on blue 5.2, white on teal 5.2, teal on the page 4.8, muted on white 6.0, warning on its tint 4.9; in dark mode muted 8.4, blue text 8.3, navy on teal 9.3. Re-check before changing a value.
- Navy chrome (`--navy` `#0B1524` on the web, `navy` `#0B1730` in the app, close to the logo tile colour) differs by a hair.
- **Dark mode on the web is limited to the visitor pages** (`/v`, `/vehicle`, `/c`): a QR is often scanned at night. They carry `.theme-auto`, which follows `prefers-color-scheme` (the `:root:has(.theme-auto)` rule also darkens the body). Fills stay brand blue; blue text and icons switch to `#8AB4FF`. The owner dashboard stays light. The app follows the system theme everywhere.
- **Visitor readability:** `.visitor-readable` (same pages) makes `.supporting` text 16 px, `.meta` 13 px and muted text darker (7.4:1 on white), because the page is read outside, often in sunlight. Category buttons have 15 px text and are at least 76 px tall (56 px when the last one spans both columns), message rows have 15 px text, and Send is full width.

**Type:** Inter on both. The web loads `@fontsource-variable/inter`. The app bundles four static weights (400, 500, 600 and 700) in `mobile/assets/fonts`, about 60 KB each. They were cut from Google Fonts' variable Inter at `opsz` 14 and subset to Latin plus `₹ € ✓ ✕`. Static files avoid relying on variable-font weight support across Android versions. The licence (`Inter-OFL.txt`) is registered in `main.dart`. `test/flutter_test_config.dart` loads the font for widget tests, so layout tests measure real text; without it, text falls back to a font of 1 em squares.
- The fontsource files don't contain Inter's `cv11`/`ss01`/`zero` features, so neither platform uses them. The web's old `font-feature-settings` line had no effect and was removed.
- No Devanagari font is bundled: the UI is English only, and the Hindi sticker text is pre-shaped outlines (see Hindi sticker text). If Hindi UI text is added, add Noto Sans Devanagari then.
- To regenerate the app fonts (fontTools is a tool, not a project dependency):
  ```bash
  python -m venv .venv && .venv/bin/pip install fonttools
  # Inter[opsz,wght].ttf from github.com/google/fonts (ofl/inter)
  fonttools varLib.instancer "Inter[opsz,wght].ttf" wght=600 opsz=14 -o tmp.ttf
  pyftsubset tmp.ttf --output-file=Inter-SemiBold.ttf \
    --unicodes="U+0020-007E,U+00A0-017F,U+0192,U+02C6,U+02DA,U+02DC,U+2010-2027,U+2030-203A,U+2044,U+20AC,U+20B9,U+2122,U+2190-2193,U+2212,U+2215,U+2713,U+2715,U+FEFF" \
    --layout-features="kern,liga,calt,tnum,cv11,ss01,zero,case,ccmp,locl,mark,mkmk"
  # repeat for wght=400/500/700 (Regular/Medium/Bold)
  ```

**Shape:** buttons and inputs have 10 px corners (web `rounded-[10px]`, app `Radii.md`); cards 16 px (`.surface` / `Radii.lg`); sheets 20 px on the web, dialogs, sheets and the tab dock 24 px in the app (`Radii.xl`); the app's navy sections 28 px (`Radii.xxl`). Cards are flat, separated by a hairline border (`.surface`, `Shadows.card`). Only cards that float over other content (the visitor card, QR previews) add the raised shadow; the app's navy sections and dock use `Shadows.navy`.

**Number plate:** always shown with the plate chip: web `components/vehicles/PlateChip.tsx`, app `PlateChip` in `mobile/lib/ui/components/vehicle_card.dart`. Both use Inter semibold 12 px (13 px on the visitor card), capitals, 0.12 em tracking, tabular digits, 6 px corners and a 15 % ink border on the inset colour. It appears in vehicle lists and details, the visitor card (only when the owner shows the plate), conversation headers, QR previews and the sticker designer. Indian plate series skip I and O, so no slashed zero is needed.

Tests: `mobile/test/theme_test.dart` (the shared colour values, the redesign palette, AA contrast of the text pairs in both themes including cyan and navy, the dock, Inter with zero tracking, the plate chip), `tests/e2e/theme.spec.ts` (visitor dark/light, dashboard stays light, identical plate chips), the 200 % text tests in `ui_layout_test.dart`, and the whole `flutter test` suite with Inter loaded.

### App design system (Premium Hybrid Automotive)

The app (2026-12-23) pairs a minimal light working area with premium navy sections, electric-blue actions, a cyan accent and subtle glass. The web is unchanged. Everything is built from Flutter's own widgets: no new packages.

- **Not added, on purpose:** `google_fonts` (Inter is already bundled; the package would download fonts at run time), `flutter_animate` (`motion.dart` already covers entrances, pops, highlights and reduced motion), Phosphor/Lucide icons (Material's rounded and outlined icons cover every symbol used).
- **Palette:** navy `#0B1730`, primary `#2563EB`, cyan `#20C5C5`, background `#F4F7FB`, card `#FFFFFF`, text `#172033` (`AppColors`, light; dark mode keeps navy and cyan). **Cyan is a fill, never text on a light surface** (2.1:1 on white): unread badges and dots, with navy text on them (`onCyan`, 8.35:1). Teal `comm` stays for teal text such as unread times.
- **Navy sections** (`NavyPanel` in `components/surfaces.dart`): Home's vehicle stages, the vehicle page header, the band at the top of each Vehicles card (`edge: false` inside a card), the sign-in top, the Profile account card. A navy gradient lit by a soft blue glow (top right) and a faint cyan one (bottom left). Text on navy is white (17.8:1) or `AppColors.navMuted` (`#A3B1CC`, 8.2:1, and 6.2:1 on the dock glass over a white page).
- **Glass:** `GlassPanel` is a white sheen and hairline edge on navy, without blur (blur over a smooth gradient costs GPU and shows nothing). Only the tab dock and Home's scrolled status-bar band blur for real, because content moves behind them.
- **Tab dock** (`PrimaryBottomNavigation`): the same four tabs, now a floating navy-glass bar inset 12 px from the edges, 520 px wide at most. `HomeShell` sets `extendBody`, so pages scroll under it and fade out behind it. Tab pages must add the bottom padding: use `Layout.page(context)` for list padding (it adds `MediaQuery.paddingOf(context).bottom`). Don't put a `FloatingActionButton` on a tab page; the dock would cover it (Vehicles has its Add button in the app bar).
- **Components** (`lib/ui/components/`): `NavyPanel`, `GlassPanel`, `IconBadge`, `PingDot` (one cyan ripple when an unread count first appears or grows); `VehicleEmblem` (the vehicle on navy: its photo or type icon on a lit blue disc, a cyan halo and an orbit with one cyan "satellite"; dark while the QR is off, and the light fades in or out when it is switched); `NavyQrStatus` ("QR active" with a cyan dot, or "QR off", on navy); `vehicleKindLabel` ("Silver car"); `InstrumentRow` + `Reading` (instrument-style readings with tabular figures, stacked as label–value rows when narrow or at large text; `minCellWidth` defaults to 96 px, enough for "Conversations", and can go lower for short labels); `ListGroup` + `ListRow` (settings and link rows with icon badges, at least 56 px tall, titles wrap); `InfoBanner` (info, success, warning, danger); `confirmDialog` (every confirmation: names the action on its button, red when destructive); `AppButton` (primary, secondary, tonal, ghost, danger; 52 px, compact 48 px).
- **Home (vehicle first):** a light greeting with the avatar; then one navy stage per vehicle in a `PageView` (emblem, name, plate, QR status and kind, then Scans, Last scan and Unread on glass; tap the top to open the vehicle, tap Unread for its messages) with page dots; four round quick controls (QR code, Stickers and Messages act on the vehicle in view, Add adds one); a cyan-edged card with the newest unread message and Reply (opens its thread); the getting-started steps until the first scan or message; Latest conversations. No vehicle: an empty stage with Add vehicle. Unread per vehicle comes from `countsByVehicle` (`/api/messages?limit=50`, newest activity first, so unread conversations are always in it); if that call fails the reading is left out, never shown as 0. A `PageView` needs a fixed height, so invisible copies of every card (`Visibility(maintainSize: true)`, no paint, taps or semantics) size the carousel to its tallest card; in widget tests look for card text inside the `PageView`, or it is found twice.
- **Layout** (`Layout` in `theme/tokens.dart`): side gutters 16 px below 360 dp, 20 px on phones, 24 px from 600 dp; content at most 640 px wide, centred (`Layout.side`); `Layout.largeText` is true from 130 % text.
- **Text that never cuts words:** names get two lines (three at large text) before "…"; on a vehicle stage the plate moves under the name below 360 dp and at large text; at large text Messages puts each filter on its own line, conversation badges move under the message, and the new-message card stacks its Reply button. The sign-in headline grows only to 1.4×; the tab labels, Home's quick-control labels and the vehicle card's action labels stop at 1.3×, as Material's navigation bar does.
- **Touch targets:** 48 dp minimum (`kMinTouch`); `ui_layout_test.dart` runs Flutter's `androidTapTargetGuideline` and `labeledTapTargetGuideline` on Home, Vehicles, Messages, Profile and sign-in.
- **Copy:** sentence case ("Add vehicle", "QR sticker"), no all-caps labels, and no "A · B" strings (the thread shows a tick for Delivered and two green ticks for Seen).

Tests: `mobile/test/design_system_test.dart` (confirmation dialog, readings side by side and stacked, the vehicle emblem lit and dark, the dock), `home_screen_test.dart` (the carousel and swiping, quick controls on the vehicle in view, Unread and Reply, the empty garage), `theme_test.dart` (palette and contrast), and `ui_layout_test.dart` at 320, 360, 390, 412 and 600 dp, dark mode, 200 % text and an open keyboard.

### Motion

Motion is reserved for moments that tell the user something happened: a message went out, a new one arrived, a choice was made. No new libraries: CSS on the web, Flutter's built-in widgets in the app.

| | Web (`app/globals.css`) | App (`mobile/lib/ui/components/motion.dart`) |
|---|---|---|
| New item / list entrance | `.stagger` on a list (35 ms apart, first 6 only), `.animate-enter`, `.animate-rise` | `EnterMotion(index:, animate:)` |
| New unread message | — | `PingDot` (one cyan ripple, 1.2 s, on Home's new-message card) |
| QR switched on or off | — | `VehicleEmblem` fades its halo, orbit and satellite (320 ms) |
| Success tick | `.animate-pop`, `.check-draw` (draws a lucide circle-check) | `AppButton(done: true)` |
| New message highlight | — | `FlashHighlight(trigger:)`, `PopOnIncrease` (unread badges) |
| Press feedback | `.press` (scale 0.97) | Material ink + `Haptics.selection()` |

Rules:
- **Duration:** feedback 120–150 ms, cards and items 200–260 ms, nothing over ~320 ms (the one-off highlight fade is ~1 s). Tokens: `Motion.fast / medium / slow`, `Motion.enter` (ease-out) / `Motion.exit` (ease-in).
- **Distance:** rise 4–8 px. No bounces, no loops on dashboards.
- **Only new things move.** Lists remember which ids are already on screen, so refreshes, rebuilds and scrolling never replay an entrance (see `_shown` in the messages and vehicles screens, and `initialCount` in `MessageThread`).
- **Never block input.** Content is laid out and tappable from the first frame.
- **Reduced motion:** the web's global `prefers-reduced-motion` rule zeroes durations *and delays*; every app widget checks `MediaQuery.disableAnimations` and renders its final state. New motion must do the same.
- **Never animate a scannable QR** (downloads, print sheets, the QR shown for scanning).
- Haptics only at: design selected, message sent, destructive confirm (`Haptics` in `motion.dart`).

Tests: `mobile/test/motion_test.dart` and `tests/e2e/motion.spec.ts` (stagger cap and reduced motion).

## Business details, policies and icons

- **Business and legal details** (operator, emails, phone, address, Grievance
  Officer, reply times, minimum age, notice periods) live only in
  `config/business.json`. The website reads it through `lib/business.ts`.
  After editing it, regenerate the app's copy and commit both:

  ```bash
  node scripts/sync-business-details.mjs          # writes mobile/lib/core/business.dart
  node scripts/sync-business-details.mjs --check  # what the tests run
  ```

- **Policy pages** (`app/(marketing)/{privacy-policy,terms,refund-policy,shipping-policy,cookie-policy,contact,delete-account}`)
  describe what the code does. When a data flow changes (a new provider, a new
  field, a new retention rule), update the pages in the same change.
- **Icons:** `node scripts/generate-icons.mjs` rebuilds every Android
  (legacy, adaptive, monochrome), iOS, Play (`mobile/store/play-icon-512.png`)
  and web icon, and the website's logo (`public/brand/logo-mark.png`), from
  `mobile/assets/icon.png`. Uses the `sharp` that Next.js already installs.

## Development workflow

1. Branch from `main` (`feature/<topic>` or `fix/<issue-id>`).
2. Pick an item from [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md) and set its status to *In Progress*.
3. Implement it while following the existing conventions: Zod schemas in `lib/validation`, ownership scoping on every query, audit rows for privileged actions, no new dependencies without justification.
4. **API changes:** check `mobile/lib/repositories/repositories.dart` for consumers. Changes must be additive or versioned. Update [API_DOCUMENTATION.md](API_DOCUMENTATION.md).
5. **Schema changes:** `pnpm db:migrate --name <change>`, review the SQL (no destructive changes without a data plan), and update [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md).
6. Verify: `pnpm lint && pnpm typecheck && pnpm test:unit && pnpm build` (with env). Run `pnpm test:e2e` for anything touching auth, messaging or vehicles. CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, `db:deploy` on a throwaway Postgres, the QR scan suite, the E2E and integration suites against that database, build and a critical-level audit on every PR and push to `main`. On failure, Playwright traces are uploaded as the `playwright-test-results` artifact. A separate workflow (`.github/workflows/uptime.yml`) checks the live site every 30 minutes.
7. Record the change in [CHANGELOG.md](CHANGELOG.md). Set the roadmap status to *Completed*, then *Verified* once tested. Update [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `pnpm typecheck` prints the old `tsc` 1.0 help text | `node_modules` missing, so a global ancient `tsc` ran. Run `pnpm install` |
| Build fails: `NEXT_PUBLIC_APP_URL must be set in production` | Set it (the real public origin for prod builds) |
| `You are using the default secret` | Set `BETTER_AUTH_SECRET`/`AUTH_SECRET` |
| "Continue with Google" missing | Google client env vars not set |
| Web: "Sign-in isn't allowed from this address (…)" | The page was opened from an origin Better Auth doesn't trust (LAN IP, a Vercel branch alias, a custom domain, `next start` on localhost). Use the configured URL or add the origin to `AUTH_TRUSTED_ORIGINS`. Better Auth only checks the origin when the browser sends cookies, so it can work in a fresh incognito window and fail in a normal one |
| Web: any other Google sign-in error | The browser console has `[auth] Google sign-in failed {errorCode, errorMessage, status}`; the on-screen message now includes the status and code |
| App: "… (code 10)" | The build's signing SHA-1 isn't registered as an Android OAuth client (see Mobile app → Signing) |
| `[rate-limit] DEGRADED` in logs | No Upstash configured; limits are per instance |
| App APK doesn't show your latest Dart changes | The Flutter Gradle step can be skipped as "up to date" and reuse an old snapshot (seen on 2026-12-22 and 2026-12-23). Delete `mobile/build/app/intermediates/flutter/<debug or release>` and build again; check that `kernel_blob.bin` (debug) or `libapp.so` (release) changed |
| `prepared statement "s0" already exists` | Connecting to PGlite or PgBouncer without `pgbouncer=true` in the URL |
| `pnpm db:seed` refuses to run | The database host isn't local. Use a local DB, or `SEED_ALLOW_REMOTE=1` only for a disposable branch database |
| Windows build symlink errors | Only with `DOCKER_BUILD=1` (standalone). Build normally on Windows |
