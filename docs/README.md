# OwnerPing — Project Documentation

> Audit baseline: commit `2776ba8` (branch `main`), 2026-12-21. Roadmap implemented on branch `audit/improvements-2026-12` the same day; see [CHANGELOG.md](CHANGELOG.md).
> Product name: **OwnerPing**. The repository, npm package and some identifiers still use the earlier name *PingMyCar*.

## What it is

OwnerPing gives every vehicle a **private contact profile**. The owner prints a QR sticker; anyone who scans it can send the owner a message **without seeing the owner's phone number or email, and without installing an app or creating an account**. The owner replies from the web dashboard or the Flutter mobile app.

Core product rule (from the root README): *vehicle → private contact profile → owner-controlled visibility → owner-controlled contact reasons → anonymous relay.*

## Feature summary

| Area | Features |
|---|---|
| Owners (web + mobile) | Google sign-in, onboarding, multiple vehicles, per-vehicle visibility toggles, contact-reason toggles, QR generation/activation/regeneration, PNG / SVG / A4 PDF sticker packs (5 variants), inbox with unread state, replies, block, report, delete conversation, web push + FCM + email notifications, account deletion |
| Visitors (no account) | Public vehicle page `/v/<publicToken>`, choose a reason + message, private conversation page `/c/<visitorToken>` (polled for replies), report conversation |
| Staff / admin | Separate email+password sign-in for pre-provisioned staff, 7-role RBAC, users / vehicles / messages / reports / stickers / activity / security views, audited actions (suspend, role change, QR toggle, report triage, reveal content with a reason, block, delete) |
| Guest / reviewer mode | Read-only demo API (`/api/guest/*`) backed by static data for the mobile app and app-store reviewers |

## Technology stack (verified from `package.json`)

| Layer | Technology |
|---|---|
| Web framework | Next.js 15.5 (App Router, Turbopack dev), React 19, TypeScript 5 (strict) |
| Styling / UI | Tailwind CSS v4, shadcn/ui ("new-york"), `radix-ui`, `lucide-react`, Inter (`@fontsource-variable/inter`; the app bundles static Inter weights) |
| Auth | Better Auth 1.7 (Prisma adapter, Google OAuth, email+password sign-in only, `bearer` plugin for mobile) |
| Database | PostgreSQL 17 (local Docker) / Neon (hosted), Prisma 6 ORM + migrations |
| Validation | Zod 3 |
| Notifications | Resend (email), `web-push` (VAPID), `firebase-admin` (FCM) |
| Storage | S3-compatible object storage via AWS SDK v3 (Neon object storage) |
| QR / print | `qrcode`, `pdf-lib` |
| Rate limiting | Upstash Redis REST (optional) with in-memory fallback |
| Mobile | Flutter app in `mobile/` (consumes the same `/api/*`); Material 3 with its own design system, no UI packages (DEVELOPMENT_GUIDE → App design system) |
| Tests | Playwright (unit, e2e, integration, scan suites); Flutter tests in `mobile/test` |
| Deploy | Dockerfile (standalone output) + docker-compose + Nginx; code also targets Vercel |

## Documentation index

| Document | Contents |
|---|---|
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | What OwnerPing is, who uses it, where everything lives, current status |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Architecture map: routes, APIs, auth and roles, data, integrations, env vars |
| [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) | Directory and file responsibilities |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | Every HTTP endpoint and server action, with assessment |
| [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md) | Schema, relationships, indexes, migrations, important queries |
| [SECURITY_AUDIT.md](SECURITY_AUDIT.md) | Security findings by severity, with remediation |
| [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) | Performance bottlenecks and optimizations |
| [UI_UX_AUDIT.md](UI_UX_AUDIT.md) | Screen-by-screen UI/UX review |
| [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md) | Master prioritized issue list (P0–P3) with status |
| [KNOWN_ISSUES.md](KNOWN_ISSUES.md) | Confirmed bugs, limitations, technical debt |
| [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md) | Setup, env vars, commands, workflow |
| [CHANGELOG.md](CHANGELOG.md) | Record of implemented changes |
| [BUG_REPORT.md](BUG_REPORT.md) | 2026-12-24 audit findings: file, cause, severity, fix, reproduced |
| [QA_TEST_REPORT.md](QA_TEST_REPORT.md) | What was tested, how, and the results (and what was not run) |
| [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) | Go-live checklist: env vars, migrations, backups, health, monitoring, rollback, blockers |
| [RELEASE.md](RELEASE.md) | Android build and signing, Google Play listing, Data safety answers, testing before production |
| [NEON_SETUP.md](NEON_SETUP.md) | Neon database and storage setup (no real values) |
| [MVP_PLAN.md](MVP_PLAN.md) | The original MVP plan (historical) |

Business and legal details (operator, contact, Grievance Officer, promises such as reply times) live in one file, [`config/business.json`](../config/business.json), used by the website and the app.

## How this audit was performed

- The source was read directly: schema and migrations, all `lib/` modules, all 24 route handlers, server actions, layouts and key pages and components. The Flutter API consumer (`mobile/lib/repositories/repositories.dart`) was read to identify contract consumers.
- Commands executed on 2026-12-21 (results in [IMPROVEMENT_ROADMAP.md § Verification baseline](IMPROVEMENT_ROADMAP.md#verification-baseline)): `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`, `pnpm audit --prod`.
- **Not executed during the audit itself:** the e2e and integration suites, Flutter tests, and in-browser manual testing. The UI review is based on the code, not on rendered screens.
- During the implementation pass, the e2e, integration and scan suites **were** run against an embedded local Postgres (PGlite). Results are in [CHANGELOG.md](CHANGELOG.md). Flutter tests and manual browser review were still not run.
