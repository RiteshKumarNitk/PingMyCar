# Known Issues

Updated 2026-12-23 (production migration applied (B-20), shared colours and type, visitor dark mode, large-text notes, stale-APK build issue); 2026-12-22 (sticker wording, A4 print fix, mobile app update, pending production migration); first written 2026-12-21 after the implementation pass (merged to `main` as `0081af1`). IDs match [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md). Fixed items are listed at the end with how they were verified. Record every fix in [CHANGELOG.md](CHANGELOG.md).

## Open bugs

From the 2026-12-24 audit ([BUG_REPORT.md](BUG_REPORT.md)), open because they need the owner:

| ID | Summary | What is needed |
|---|---|---|
| BR-01 / S-15 | **Production database password and storage keys are in the public git history** (removed from the files, still valid) | Rotate both, update Vercel, redeploy ([SECURITY_AUDIT.md](SECURITY_AUDIT.md) S-15) |
| BR-10 | Server functions run in the USA (`iad1`), the database in Singapore: about 0.2 s per database round trip | Approve moving the function region to `sin1` |
| BR-13 | First request after an idle period waits 2 to 3 s for the database to wake up | Neon plan / scale-to-zero setting |
| BR-06 / S-17 | `POST /api/storage/presign` can't cap upload size and nothing uses it | Decide: delete it, or switch to a POST policy when uploads are built |

None of the bugs found in the 2026-12-21 audit remain open in code. Two have caveats:

| ID | Summary | Remaining caveat |
|---|---|---|
| B-04 / PF-10 | `GET /api/vehicles/:id/sticker-asset` writes to object storage on every call | The object now lives under the owner's prefix (deleted with the account) and is overwritten per token rather than accumulating. It is still a write on GET. No client calls this route (A-05) |
| B-10 | Owners can't unblock a conversation | Intentional for now, and the confirmation copy says so. Support can reopen it (`moderateConversation`). Owner unblock is a product decision |

## Security-related limitations

See [SECURITY_AUDIT.md](SECURITY_AUDIT.md) for details:
- **Dependency advisories (S-01):** 5 remain (0 critical, 1 high, 4 moderate), all transitive: `deepmerge-ts` 8 via the Prisma CLI (high), and `uuid`/`glob`/`minimatch` inside `firebase-admin`. Both wait for upstream releases. `zod` 4 was done on 2026-12-22.
- **Per-instance limits without Upstash (PF-09):** rate limits, including the stricter staff sign-in rule (S-13), are per instance unless Upstash is configured. The staff sign-in limiter uses Better Auth's memory storage regardless.
- **Third-party images (S-05):** vehicle and owner photos are still external https URLs, so the image host can see a visitor's IP address. Referrers are not sent. Uploads (U-08) are the full fix.
- **CSP is enforced (S-06)** and still allows `'unsafe-inline'` scripts and styles, which Next.js needs without a nonce setup. Anything new loaded from another origin (analytics, a CDN script, an embed) must be added to `next.config.ts`, or the browser will block it.
- **Admin holds before this change (S-03):** QRs that support deactivated *before* migration `20261221090000_admin_qr_hold` have no hold flag. An admin can re-apply the hold by toggling the QR.
- **Removed trusted origins (S-07):** if `rajweb-sage.vercel.app` is still one of your deployments, add it to `AUTH_TRUSTED_ORIGINS`, or auth calls from it will be refused. `ping-my-car.vercel.app` (the live site) is trusted through Vercel's production-URL variable: checked live on 2026-12-22 (a sign-in with that Origin reached the password check; a foreign Origin got `INVALID_ORIGIN`).
- **Mobile dev builds and Better Auth writes:** the app sends its API base URL as `Origin` on authenticated `/api/auth/*` writes (name/photo, sign-out). The Android emulator's `http://10.0.2.2:3100` is trusted automatically outside production; a dev build pointed at any other untrusted address needs it in `AUTH_TRUSTED_ORIGINS`.

## Functional limitations (by design or not yet built)

- **No real-time delivery.** Visitors and owners see replies by polling: the visitor page every 10 s while visible, the owner thread every 15 s. Visitors get no notification of owner replies, so they must keep the `/c/<token>` link. A "Copy link" button now helps (U-02).
- **Messages are predefined only (2026-12-24).** Visitors, owners and visitor follow-ups choose from the admin's list (`/admin/categories`); nothing can be typed, so a situation the list doesn't cover can't be described. Admins add messages as needs show up. Conversations from before keep their free text.
- **Older app builds can't reply.** An owner app built before predefined replies still sends free text and gets "Choose a reply from the list. If there is no list, update the OwnerPing app." Reading still works. Install the new APK.
- **If an admin turns off every reply,** owners (or visitors) see "No replies are available right now". `/admin/categories` warns when a list has nothing active.
- **The app shows no category icon or color** yet, only the category's name and an "Urgent"/"Emergency" badge. The website shows both.
- **Visitor link is the only credential.** A lost `/c/<token>` URL means the visitor loses the conversation.
- **Conversations expire after 30 days** (read-only, shown as CLOSED) and are never deleted. The automatic cleanup purges only guest sessions, verifications and expired sessions (D-04: retention policy not decided).
- **Cleanup runs only with traffic.** There is no cron. Expired rows are removed after a dashboard visit or guest-session creation, at most once every 6 hours per server instance. A deployment with no traffic keeps its expired rows, but they are refused everywhere anyway.
- **Photos:** vehicle and owner photos are pasted https URLs. The upload API (`/api/storage/presign`) exists but has no UI (U-08).
- **Call request / WhatsApp** flags exist in `VehicleProfile` but are intentionally unimplemented.
- **`Notification` table** and `Conversation.keptAt` are unused. The migration comment about a 5-day purge describes a cron that never existed (D-03).
- **Staff accounts** must be pre-provisioned (seed for local development, or Google with `INITIAL_SUPER_ADMIN_EMAIL`). There is no staff invite flow.
- **Production build needs env:** `pnpm build` fails without `NEXT_PUBLIC_APP_URL`. This is intentional, so localhost is never printed into QR codes. Docker passes it as a build arg.

- **Single-sticker print is raster artwork.** The web and app single-sticker PDFs embed the sticker as a PNG (web 24 px/mm, app 600 DPI), like the pack PDF. That is plenty for home and shop printers, but a print shop that wants vector artwork should use the sticker SVG download.
- **Web dark mode covers the visitor pages only.** `/v`, `/vehicle` and `/c` follow the phone's setting. The owner dashboard, admin and marketing pages are light only; their components were not reviewed for dark colours.
- **App at 200 % text:** fixed in the 2026-12-23 redesign: readings stack, buttons and filters move onto their own lines, and names wrap, so Home's vehicle cards, the Messages filters and "Continue with Google" are no longer cut off. Long free text (message previews, a very long vehicle name) still ends in "…" after two or three lines by design. Tab labels, Home's quick-control labels and the vehicle card's action labels stop growing at 130 % text, as Material's navigation bar does.
- **QR style on a few low-end scanners.** Round-dot QRs decoded at least as well as the old square ones in our OpenCV/ZXing tests, but they were not tested on real phones. Try two or three phones (including an older Android camera app) before a large print run.

## Technical debt

- CI runs lint, typecheck, unit, QR scan, E2E and integration tests, migrations, build and audit (A-07; ESLint added 2026-12-24).
- **Phone alerts need the owner's permission on Android 13+.** The app asks on Home (once per launch while they're off) and shows a banner until they're on; an owner who never allows them still gets no alerts, only email if set up.
- **Phone alerts depend on one Vercel variable (BR-15).** If `GOOGLE_APPLICATION_CREDENTIALS_JSON` is missing, unreadable or from another Firebase project than the app (`pingmycar-da11d`), no phone gets alerts and nothing fails visibly. The admin dashboard's Alerts line says which; check it after every key change.
- **Reminders depend on the visitor's page staying open.** The "still waiting" reminder is sent by the visitor page's own polling (3 to 60 minutes after the first message), because there is no cron on the Hobby plan. A visitor who leaves within 3 minutes triggers no reminder. A scheduled job could cover that later.
- **Uptime checks rely on GitHub's scheduler.** `.github/workflows/uptime.yml` runs every 30 minutes (database checks every 6 hours); GitHub can start scheduled runs late and pauses them after 60 days without a commit in a public repository.
- **Production migrations are applied by hand.** The Vercel build runs `prisma generate && next build` only, so a new migration reaches production only when someone runs `prisma migrate deploy` against it. Run it before (or together with) the push that needs it; B-20 happened because this step was missed. A deploy step or a CI job could do it, but would need the production database URL as a secret.
- **Still open (need your accounts or a decision):** shared rate limiting needs Upstash credentials in production (PF-09; today limits are per server instance); error tracking needs an account and DSN (e.g. Sentry), plus a decision to add its SDK; staff 2FA (S-13) needs a database migration (Better Auth `twoFactor`: a new table and a `user` column) and enrollment and recovery-code screens.
- **Mobile release build:** an upload keystore and `google-services.json` now exist on the build machine (both outside git), so local release builds are upload-signed with push on. Still open: the upload key's SHA-1 must be registered on the Android OAuth client in the sign-in project, otherwise Google sign-in fails with code 10. The keystore exists on one computer only until it's backed up. Gradle 8.12 blocks Flutter 3.47+ (needs 8.14).
- **APK builds can reuse a stale Dart snapshot.** The Flutter Gradle step was skipped as "up to date" twice (2026-12-22 release, 2026-12-23 debug), so an APK lacked the latest code. Workaround in DEVELOPMENT_GUIDE → Troubleshooting. Root cause not investigated (possibly the space in this machine's repo path).
- **Flutter tests are not in CI.** `flutter analyze` and `flutter test` pass on Flutter 3.47.9, but `pubspec.lock` was resolved with a different SDK, so `pub get` on 3.47.9 rewrites the lockfile (SDK-pinned packages such as `vector_math`). Pin one Flutter version for the team, commit the lockfile it produces, then add a CI job.
- **Sticker copy lives in two places:** `lib/qr/sticker-copy.ts` and `StickerCopy` in Flutter. (Owner replies used to be duplicated too; since 2026-12-24 they come from the server.) A Flutter test pins the Flutter side to the current wording. The Hindi lines (library/API only; not offered in the UI) additionally need their outlines regenerated (DEVELOPMENT_GUIDE, "Hindi sticker text"); unit and Flutter tests fail until they match.
- **Hindi vehicle names in the A4 PDF.** The sticker's own Hindi lines are fixed outlines, but a vehicle name typed in Hindi still can't be drawn by the PDF's built-in font, so it is left out of the sheet's instruction line (the download no longer fails). Showing arbitrary Hindi names would need a shaping engine on the server.
- Legacy phone-login code paths remain: `lib/auth/tempEmail.ts` and `User.phoneNumber*` (A-04). The admin users list no longer shows a Phone column.
- Unused files and permissions; see A-05 (removal needs owner confirmation).
- Prisma config in `package.json` is deprecated ahead of Prisma 7 (A-09).
- `flutter_launcher_icons` is still a dev dependency in `mobile/pubspec.yaml` but no longer configured (icons come from `scripts/generate-icons.mjs`). Remove it at the next `pub get`.
- Account deletion asks for two explicit confirmations but not a fresh Google sign-in (there is no password to re-enter). A step-up sign-in before deletion is a possible improvement.
- `GET /api/vehicles` returns full `Vehicle` rows. That's fine for an owner-only route, but trim it carefully because the mobile app reads named fields.

## Fixed in the 2026-12-21 pass

| ID | Fix | Verification |
|---|---|---|
| B-01 | Vehicle color saved on create | Typecheck, build |
| B-02 | Optional vehicle fields can be cleared (`null` or `""`); web sends `null` | Unit tests |
| B-03 | `/api/messages` defaults to 20 without `limit` | Unit tests |
| B-05 | Public-token generation never proceeds with a duplicate | Typecheck |
| B-06 | Message + `updatedAt` in one nested write (both reply routes) | E2E messaging flow + integration suite passed |
| B-07 | Scans skip bots, link previews and the owner; alias route honours `?s=` | Unit tests (bot detection) |
| B-11 | `/api/health?deep=1` checks the database | Typecheck, build |
| B-12 | Seed creates accounts directly with Better Auth's hasher | Ran on a fresh local DB; a seeded account signed in through Better Auth |
| B-13 | Settings: preferred name and photo can be cleared | Typecheck |
| PF-03 | List views no longer load whole message histories | Query log before; same results after, on a local DB |
| B-14 | A signed-in non-admin opening any `/admin` URL got `ERR_TOO_MANY_REDIRECTS`, because `/admin/forbidden` sat behind the same layout guard that redirected to it. The layout now renders "Access denied" in place (`requireAdminLayout`). Pre-existing on `2776ba8`. | New e2e test (`access.spec.ts`); manual check as owner, admin and signed-out visitor; no admin data in owner HTML/RSC responses |
| B-15 | Better Auth startup warning: `nextCookies()` must be the last plugin. Moved after `bearer()`. | E2E auth suite and integration suite (includes Bearer sign-in) passed |
| U-14 | Next.js warning about `scroll-behavior: smooth`; added `data-scroll-behavior="smooth"` to `<html>` | Warning gone in walkthrough |

## Fixed on 2026-12-22

| ID | Fix | Verification |
|---|---|---|
| U-15 | One sticker wording everywhere ("NEED THE OWNER?" / "SCAN TO MESSAGE"), from `lib/qr/sticker-copy.ts` and Flutter `StickerCopy` | Unit + E2E assertions; all five stickers and the A4 sheet rendered and inspected |
| B-16 | A4 sheet PDF: text 2.8× too large and QR panel misplaced, so the printed sticker overlapped and overflowed. Pre-existing and live | PDF rendered with PyMuPDF; QR decodes at 72–600 DPI |
| B-17 | A4 sheet PDF crashed for Hindi/emoji vehicle names | New unit test |
| B-18 | Mobile Better Auth writes (sign-out, update-user) refused for missing Origin; sign-out never ended the server session | New `tests/integration/mobile-api.spec.ts` (bearer token: 403 without Origin, 200 with it; sign-out then 401) |
| B-19 | Mobile `theme.dart` failed to compile on Flutter 3.47+ | `flutter analyze` clean, `flutter test` 171/171 |

## Fixed on 2026-12-23

| ID | Fix | Verification |
|---|---|---|
| B-20 | Production outage: the signed-in app showed "Unable to load your dashboard", and the vehicle list and the visitor page `/v/:token` returned 500. The code that reads `Vehicle.qrDisabledByAdminAt` was live, but migration `20261221090000_admin_qr_hold` (one nullable column, one index) had never been applied to production. Applied with `prisma migrate deploy`, with the owner's approval; no rows changed. | Before: `prisma migrate status` listed the migration as not applied, and `/v/<unknown token>` returned 500. After: `migrate status` reports "Database schema is up to date", `/v/<unknown token>` returns 404, `/api/health?deep=1` returns 200, and `/api/vehicles` without a session returns 401 |

## Fixed on 2026-12-24

| ID | Fix | Verification |
|---|---|---|
| BR-02 | Simultaneous reports created duplicate open reports; now serialized with an advisory lock | `tests/integration/concurrency.spec.ts`, failing first (two created), then passing |
| BR-03 / BR-04 | Double-tapped vehicle or conversation delete returned 500; now 404 (409 if a report appeared) | Same spec, failing first (`[200, 500]`), then passing |
| BR-05 | Admin QR hold is part of the owner's update condition | Same spec (regression; race not reproducible) |
| BR-07 | Other browsers stayed signed in for up to 5 min after account deletion; cookie cache off | `tests/integration/account-deletion.spec.ts`, failing first (200), then passing |
| BR-08 / BR-09 | Icons: real PNGs, no white frame, adaptive + monochrome Android icons, Play 512 icon | Generated files checked visually on circle, rounded and themed masks |
| BR-11 | Setup doc no longer suggests `db push` on production; root duplicate removed | Doc review |
| BR-12 | Refund, Shipping, Cookie pages; operator and Grievance Officer in the policies; consent text on sign-in; app Help & Support and Legal links | `tests/e2e/legal.spec.ts`, `tests/unit/business-details.spec.ts`, `mobile/test/business_details_test.dart` |

## Test failures that pre-date this work

| Test | Failure | Notes |
|---|---|---|
| ~~`tests/e2e/artifacts.spec.ts:75`~~ | ~~Expected the sticker text "NEED TO CONTACT"~~ | **Resolved:** assertion updated to "CONNECT WITH", the wording `097ebc6` deliberately introduced. E2E is now 23/23 |
| `tests/scan/sticker-scannable.spec.ts` (square) | Square sticker QR didn't decode with jsQR at print resolution | Failed on `2776ba8`; passed (6/6) on 2026-12-22 after the wording change, which doesn't touch the QR. Treat as possibly flaky and check on a real phone before printing square stickers |

Full results of the e2e and integration runs are in [CHANGELOG.md](CHANGELOG.md).
