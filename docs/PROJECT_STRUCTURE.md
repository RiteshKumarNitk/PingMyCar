# Project Structure

```text
PingMyCar-1/
├── app/                      Next.js App Router (pages, layouts, route handlers)
│   ├── (marketing)/          Public website: /, about, contact, faq, for-owners, how-it-works,
│   │                         stickers, privacy, privacy-policy, terms, delete-account
│   ├── (auth)/               login, login/staff, signup, onboarding, onboarding/ready, post-login
│   ├── dashboard/            Owner app: home, messages, messages/[id], vehicles, vehicles/new,
│   │                         vehicles/[id] (+ /messages, /profile, /qr), stickers, profile, settings
│   ├── admin/                Staff console: overview, users, users/[id], vehicles, vehicles/[id],
│   │                         messages, messages/[id], reports, stickers, activity, security,
│   │                         admin-users, forbidden
│   ├── api/                  JSON route handlers (see API_DOCUMENTATION.md); there are no cron routes
│   ├── v/[publicToken]/      Public vehicle contact page (QR target)
│   ├── vehicle/[qrCode]/     Alias of /v/ (legacy QR path; passes the ?s= variant tag)
│   ├── c/[visitorToken]/     Visitor's private conversation page
│   ├── print/[id]/           Owner-only A4 print view: ?design=<variant> = that sticker only,
│   │                         otherwise the 5-design pack
│   ├── layout.tsx            Root layout, metadata, viewport
│   ├── error.tsx, not-found.tsx, opengraph-image.tsx, robots.ts, sitemap.ts, icon/apple-icon
│   └── globals.css           Design tokens + Tailwind v4 theme + utility classes
├── components/
│   ├── ui/                   shadcn primitives: badge, button, card, field, input, label, skeleton,
│   │                         textarea, qr-code (qr-code is unused by the app — A-05)
│   ├── shared/               ConfirmModal (Radix Dialog), EmptyState, ErrorState, Logo, PageHeader,
│   │                         StatCard, PageSkeleton (route loading states), SkipLink
│   ├── site/                 Marketing sections (Hero, HowItWorks, Faq, Navbar, NavAuthActions
│   │                         (client island), MobileMenu, Footer …)
│   ├── auth/                 Google sign-in section, staff email/password form, logout
│   ├── dashboard/            DashboardNav (sidebar + bottom nav), EnableNotifications, Greeting
│   ├── messages/             MessageThread (shared owner/visitor), Block/Delete buttons
│   ├── public/               PublicVehicleScreen, StartConversationForm, VisitorConversation,
│   │                         ReportConversationLink, reason icons
│   ├── vehicles/             VehicleForm, VehicleProfileForm, VehiclePublicCard, QrManagement,
│   │                         VehicleQrActions, DeleteVehicleButton
│   ├── qr/                   QrSvg, StickerSvg, PrintPackActions
│   ├── settings/             IdentityForm, EmailForm, DeleteAccount
│   ├── onboarding/           OnboardingForm
│   └── admin/                AdminNav, AdminActionDialog (reason-required actions), AdminPager
│                             (pagination + search form), RevealConversationContent, ForbiddenState
├── lib/
│   ├── auth/                 Better Auth server config (index), client, session helpers,
│   │                         identity (hasRealName), tempEmail (legacy phone-login placeholder)
│   ├── admin/                permissions (RBAC map), auth (guards), actions (server actions),
│   │                         audit (writeAudit), bootstrap (super-admin), guards (suspension),
│   │                         vehicles (admin list filters)
│   ├── api/                  http.ts (requireOwner, parseJson, apiError + error codes, CSRF origin
│   │                         check), pagination.ts (parseLimit, parsePage)
│   ├── account/deletion.ts   Owner account deletion plan + transaction
│   ├── conversations/latest.ts  Latest message per conversation/vehicle (DISTINCT ON, PF-03)
│   ├── reports.ts            fileReport(): one open report per conversation
│   ├── vehicles/publicToken.ts  Collision-checked public token generation
│   ├── db/index.ts           Prisma client singleton
│   ├── guest/                Guest session store + static demo data
│   ├── maintenance/          Expired-data cleanup triggered by traffic (no cron) + its throttle
│   ├── templates/            Predefined messages: rules, store (DB), validation, defaults
│   │                         (starting data, = the migration), icons and colors
│   ├── notifications/        notifyOwner fan-out: email (Resend), push (web-push), fcm (firebase-admin)
│   ├── qr/                   matrix (memoized qrMatrix), style.ts (the modern QR look: dots, soft
│   │                         eyes; every renderer uses it), sticker variants + copy (English, Hindi
│   │                         outlines in hindi-glyphs.ts/hindi-text.ts), A4 pack and single-sticker
│   │                         sheets (SVG/PDF), PNG,
│   │                         scan analytics + bot detection,
│   │                         client download helpers
│   ├── security/             trusted-proxy client IP + hashing, rate limiter (IP, vehicle, conversation
│   │                         keys), token generation/hashing, app URL helpers
│   ├── storage/s3.ts         S3 client, presign, delete
│   ├── validation/           Zod schemas: vehicle, vehicleProfile, publicMessage, report, device
│   ├── ui/errors.ts          User-facing error copy
│   ├── onboarding.ts         onboardingRequired (pure) / needsOnboarding / postLoginPath
│   ├── publicVehicleView.ts  Privacy boundary for the public page
│   └── utils.ts              cn()
├── types/index.ts            Contact reasons, reason→flag gating, PublicVehicleView type
├── prisma/
│   ├── schema.prisma         Data model
│   ├── migrations/           11 SQL migrations (2026-09-20 … 2026-12-21)
│   └── seed.ts               Seeds super admin + demo owner (local DBs only; env or generated passwords)
├── tests/
│   ├── unit/                 14 specs, pure logic (no DB/browser) — `pnpm test:unit`
│   ├── e2e/                  6 browser specs — need local Postgres (`E2E_DATABASE_URL`)
│   ├── integration/          Conversation privacy/authz suite — local Postgres
│   ├── scan/                 Sticker scannability (jsQR)
│   └── helpers/              auth (test sessions via Better Auth test-utils), db guards
├── .github/workflows/ci.yml  CI: install, typecheck, unit tests, migrations on Postgres, build, audit
├── config/business.json      Business and legal details (operator, contact, Grievance Officer,
│                             promises). Read by lib/business.ts; copied into the app by
│                             scripts/sync-business-details.mjs
├── scripts/generate-icons.mjs  Builds every Android, iOS, Play and web icon from mobile/assets/icon.png
├── scripts/sync-business-details.mjs  Writes mobile/lib/core/business.dart (--check verifies it)
├── scripts/test-owner-api.mjs  Manual end-to-end script for the mobile API flow (not wired to npm)
├── scripts/sticker-hindi/    Noto Sans Devanagari (OFL) + generate.mjs: writes the pre-shaped Hindi
│                             sticker outlines (lib/qr/hindi-glyphs.ts, mobile/…/hindi_glyphs.dart)
├── mobile/                   Flutter owner app (Android/iOS/web/desktop scaffolds)
│   ├── lib/core/             ApiClient, token store, API errors, business.dart (generated)
│   ├── lib/repositories/     The only HTTP consumer of the web API
│   ├── lib/services/         FCM, Google sign-in, sign-out, account deletion
│   ├── lib/ui/               Screens, components, theme tokens, router
│   └── test/                 Flutter widget/unit tests
├── public/                   sw.js (web push service worker), .gitkeep
├── nginx/nginx.conf          Reverse proxy (HTTP, security headers)
├── Dockerfile, docker-compose.yml, .dockerignore
├── neon.ts, hello.ts         Neon project config + placeholder Neon Function
├── replace_brand.js          One-off rebrand script (now a no-op — A-05)
├── playwright*.config.ts     Test suite configs
├── components.json           shadcn config
└── docs/                     This documentation
```

## Conventions observed

- Path alias `@/*` points to the repo root.
- Server-only modules (`lib/db`, `lib/auth/index.ts`, `lib/admin/*`) are imported only from RSC, route handlers and server actions. `lib/auth/identity.ts` and `types/index.ts` are client-safe.
- Route handlers live in `route.ts` under `app/api`. Dynamic `params` are awaited (Next 15).
- Validation schemas live in `lib/validation/*` and are shared by handlers. Admin server actions validate their own arguments with Zod (S-10).
- Owner route handlers start with `requireOwner(request)` and parse bodies with `parseJson(request, schema)` from `lib/api/http.ts`.
- Comments are thorough and explain invariants. Several reference an "ARCHITECTURE invariant #N" from the original design document.
- There is no ESLint or Prettier configuration in the repo, although the code contains `eslint-disable` comments. CI exists; ESLint is deferred (A-07).
