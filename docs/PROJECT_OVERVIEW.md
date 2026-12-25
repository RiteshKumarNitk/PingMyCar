# OwnerPing: project overview

## What it is

OwnerPing gives a vehicle a QR sticker. Anyone who scans it (a neighbour, a
parking attendant, a passer-by) can send the owner a message, such as "your
lights are on" or "you're blocking my car", **without seeing the owner's phone
number or email, and without an app or an account**. The owner gets a push
notification and an email, and replies from the website or the Android app.

- Live website and API: https://ping-my-car.vercel.app
- Operator: InnovateX Technology Private Limited, Jaipur (CIN
  U62013RJ2023PTC091046). All business details: [`config/business.json`](../config/business.json).
- Price: free. No payments, ads or analytics.

## Who uses it

| User | How they use it | Account |
|---|---|---|
| Vehicle owner | Adds vehicles, chooses what is public, prints stickers, reads and answers messages, blocks or reports abuse | Google sign-in (web and app) |
| Visitor | Scans a sticker, chooses what it's about and a message from the admin's list (nothing is typed), follows the owner's replies and answers from a list, on a private link | None |
| Staff (support, moderators, admins) | Reviews reports, suspends abusers, turns off QR codes, reads reported conversations with a logged reason; admins manage the message categories and messages | Pre-created staff accounts with email + password |
| App reviewer / curious user | Explores a read-only demo in the app | Guest session (24 h) |

## What it is made of

| Part | Technology | Where |
|---|---|---|
| Website, owner dashboard, admin, public QR pages, API | Next.js 15 (App Router), React 19, TypeScript, Tailwind | `app/`, `components/`, `lib/` |
| Sign-in | Better Auth: Google for owners, bearer tokens for the app | `lib/auth/` |
| Database | PostgreSQL on Neon (Singapore), Prisma 6 | `prisma/` |
| Files | Neon S3-compatible storage (private bucket) | `lib/storage/` |
| Notifications | Firebase Cloud Messaging (app), web push, Resend email | `lib/notifications/` |
| Android app | Flutter 3.35, Riverpod, go_router | `mobile/` |
| Hosting | Vercel (functions currently in Washington DC, see BR-10) | |

Architecture details: [ARCHITECTURE.md](ARCHITECTURE.md). Endpoints:
[API_DOCUMENTATION.md](API_DOCUMENTATION.md). Tables:
[DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md).

## Status (2026-12-24)

- **Working and tested:** owner sign-in, vehicles, privacy toggles, QR and
  sticker downloads (PNG, SVG, A4 PDF, Hindi + English), visitor messaging and
  replies, read receipts, block/report/delete, account deletion (web, app and
  by email), admin moderation with audit log, demo mode, legal pages.
- **Tests (run 2026-12-24, all passing):** web 124 unit, 25 integration and
  49 browser tests (against a throwaway local database), 19 QR scan tests;
  271 Flutter tests. See [QA_TEST_REPORT.md](QA_TEST_REPORT.md).
- **Before public launch:** rotate the leaked production credentials, get a
  lawyer to review the policies, make the operator name match the Play
  organization account, and ideally move the server region next to the
  database. See [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).

## Where to start

- Run it locally: [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md).
- Release the Android app: [RELEASE.md](RELEASE.md).
- Open problems: [KNOWN_ISSUES.md](KNOWN_ISSUES.md) and [BUG_REPORT.md](BUG_REPORT.md).
- What changed and when: [CHANGELOG.md](CHANGELOG.md).
