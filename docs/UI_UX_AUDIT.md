# UI / UX audit

## 2026-12-24 pass (rendered in a headless browser)

**Method:** the new and changed screens were rendered in headless Chromium at
320, 360, 768 and 1280 px wide (`tests/e2e/legal.spec.ts`, screenshots with
`PMC_WEB_SHOTS=<dir>`), and the app screens in Flutter widget tests at
320 to 600 dp, dark mode and 200 % text (`mobile/test/ui_layout_test.dart`).

| Screen | Change | Why |
|---|---|---|
| Policy pages (privacy, terms, refund, shipping, cookies, delete account) | One shared layout: title, effective date, short sections, plain language, a "More policies" box linking the others | Consistent, readable on phones; every page answers one question |
| Contact | Four cards: email (reply time), call, postal address, Grievance Officer; sales email below | Was email only; Play and Indian rules expect phone, address and a grievance contact |
| Footer | "Legal" column with every policy, "Support" column with email, phone, Grievance Officer link and address; operator named in the bottom line | Required links reachable from every page |
| Web sign-in / sign-up | "By continuing, you confirm you are 18 or older and agree to the Terms & Conditions and Privacy Policy" | A first Google sign-in creates the account, so consent belongs there |
| App sign-in | Same consent line; links are real 48 dp buttons that open the website | Screen-reader friendly and big enough to tap |
| App Settings | New "Help & Support" (Email support with reply time, Call support) and "Legal" (Privacy Policy, Terms & Conditions, developer) groups; footer names the operator | Store requirement; users can reach a human |
| App icon | No white frame; adaptive icon with a themed (monochrome) layer | Looks native on every launcher, including Android 13+ themed icons |

**Checked:** no sideways scrolling on the home, sign-in, sign-up and policy
pages at 320, 360, 768 and 1280 px (the cookie table scrolls inside its own
box); focus rings visible on the contact buttons; the app's 128 layout cases
still pass, including the sign-in screen at 320 dp with 200 % text.

**Found and fixed while checking (BR-14):** at 320 px the marketing header's
logo, "Get Your Free QR" button and menu button did not fit, so every
marketing page scrolled sideways by 6 px. Below 360 px the button now reads
"Get Free QR". On local and test setups without Google sign-in, the
configuration notice on `/login` and `/signup` was 12 px too wide; its long
variable name now wraps.

**Not done in this pass:** a full visual re-review of the dashboard and admin
screens (last reviewed 2026-12-21/23, below); manual testing on real phones.

---

# Earlier review (2026-12-21)

**Method:** a code review of pages, components and design tokens at commit `2776ba8`. The app was **not** run in a browser for this review. Responsive behaviour is inferred from Tailwind classes, and contrast from token values. Every recommendation should be confirmed visually (mobile 375 px, tablet 768 px, desktop 1280 px) before implementation.

**Branding to preserve:** midnight navy (`--navy #0b1524`) bands for visitor and admin chrome, electric-blue primary, teal "comm" color for messaging and unread, Inter, 12 px radius, subtle elevation. The existing system is coherent and modern. The recommendations below refine it; they are not a redesign.

## 1. Overall assessment

| Dimension | Rating | Notes |
|---|---|---|
| Visual consistency | Good | A single token source (`globals.css`) with semantic names. Shared `PageHeader`, `EmptyState`, `ErrorState`, `StatCard`. Admin is deliberately distinct (navy header) |
| Typography and color | Good | Utility classes (`page-title`, `section-title`, `supporting`, `meta`, `eyebrow`) are used consistently. The muted text token is documented as AA on white |
| Navigation / IA | Good (owner), Fair (admin) | Owner: 5 primary destinations, identical on sidebar (md+) and bottom nav (mobile), with an unread badge. Admin: permission-filtered nav, but list pages lack search and pagination |
| Forms | Good, with gaps | Labels, character counters and loading buttons. Gaps: raw validation messages, optional fields can't be cleared (B-02), photo fields take pasted URLs |
| States | Fair | Loading skeletons exist only for `dashboard`, `dashboard/messages` and `dashboard/vehicles/[id]`. Admin has none. Empty states are used on 5 pages |
| Responsiveness | Good | Mobile-first public pages (`max-w-md`), a bottom nav with safe padding, admin tables in `overflow-x-auto` with `min-w` |
| Accessibility | Good, with gaps | `aria-pressed` reason buttons, `role="log"` threads, `aria-live` counters, labelled dialogs. Gaps: no focus trap in `ConfirmModal`, no skip link |

## 2. Screen-by-screen

### Marketing (`app/(marketing)`)
- **Strengths:** clear hero with a live demo QR (safe `EXAMPLE1` token), how-it-works, sticker showcase, FAQ with JSON-LD, mobile menu.
- **Issues:**
  - Two similarly named pages, `/privacy` (product privacy explainer) and `/privacy-policy` (legal), both in the sitemap and footer. Users and stores may confuse them. Rename `/privacy` to "How privacy works" in navigation, or merge.
  - Every marketing page is server-rendered per request because the Navbar reads the session (PF-11). This doesn't affect the UX directly, but slows the first paint.

### Auth (`app/(auth)`)
- **Login / signup:** a split layout with a brand panel on desktop and a compact card on mobile. Google is the only owner path, which is clear. Terms and Privacy links appear on signup.
- **Staff login** (`/login/staff`) is reachable from the owner login. That is fine, but it makes the staff entry point public. Consider removing the visible link and sharing the URL with staff only (security through obscurity is *not* a control; S-13 is the real fix).
- **Onboarding:** collects the name and first vehicle, then `/onboarding/ready` shows the QR. Good, short funnel.
- **Gap:** OAuth errors land on `/login?error=…`. Make sure every Better Auth error code maps to friendly copy (verify in `GoogleSignInSection`).

### Visitor: public vehicle page (`/v/<token>`)
- **Strengths:** this is the most important screen and it is well executed. Navy header, "Private contact" badge, a 2-step reason grid with icons (`aria-pressed`, a full-width last odd tile), an optional note for self-explanatory reasons, a character counter, a large 56 px send button, a privacy reassurance line, and an emergency disclaimer. Inactive and demo states are explicit.
- **Issues:**
  - "Step 1 of 2 / Step 2 of 2" sits inside the legend and label, so screen readers announce it mid-sentence. Move it to a separate `aria-hidden` visual hint, or into the legend's end.
  - After sending, the visitor's only way back is the URL (the "Bookmark this page" hint). Add a **"Copy link"** button and, where supported, `navigator.share()`. Losing the link means losing the conversation.
  - Validation and 429 messages come from `friendlyError`. Good. Make sure the 403 "isn't accepting messages" message shows as an inline state, not just an error line.

### Visitor: conversation (`/c/<token>`)
- **Strengths:** a one-time "Message sent" success banner, skeleton loading, offline and retry copy, status badge, report link.
- **Issues:** polling continues in background tabs (PF-05). There is no indication of when the owner last read the message. A "Seen" receipt (`readAt` already exists) would reduce repeat messages. Keep the privacy promise: show "Seen", never a time.

### Owner dashboard (`/dashboard`)
- **Home:** greeting, stat cards (vehicles, active QRs, unread, linked to filtered views), recent conversations.
- **Messages:** All / Unread / Read tabs, a vehicle filter chip with a remove action, cursor "Load more", open-report indicator.
  - Thread: header with reason and vehicle, block and delete with confirmation, composer with counter, polling.
- **Vehicles:** cards with a QR thumbnail, last message preview and a 4-action footer (View, Messages, QR, Edit).
  - Detail, profile (visibility toggles with live preview), QR management (activate, regenerate with a warning).
- **Stickers:** 5 print variants, print pack, PNG/PDF downloads.
- **Profile / Settings:** identity, email, notifications, account deletion.
- **Issues:**
  - **B-02:** clearing the registration number, color or photo does nothing, and nothing tells the user. This is a visible bug.
  - **B-01:** the vehicle color entered at creation is lost.
  - Photo fields ask for a pasted URL. Most owners don't have a hosted photo URL. Replace with an upload control backed by `/api/storage/presign` (which already exists but is unused), or hide the field until that is wired.
  - Validation errors show the first raw Zod message (e.g. "String must contain at most 20 character(s)"). Map them to field-level, human copy (A-02).
  - Settings is not in the 5-item primary nav; it is reached from Profile. That is acceptable, but put a Settings entry in the avatar menu for discoverability.
  - No loading skeletons for `/dashboard/stickers`, `/dashboard/profile`, `/dashboard/settings` or vehicle sub-pages. Add `loading.tsx` using the existing `Skeleton`.
  - Blocking is one-way for owners (no unblock). Either document "Blocking is permanent" in the confirm dialog or add an unblock action.

### Print (`/print/[id]`)
- Clear "Print at 100%" warning, placement guidance, A4 preview. Heavy client bundle (PF-07). The "Back to stickers" link is a ghost button; fine.

### Admin (`/admin`)
- **Strengths:** a visually distinct navy chrome with a role badge, permission-filtered navigation, reason-required action dialogs, content hidden behind an explicit audited "Reveal".
- **Issues:**
  - **Users:** capped at 200 rows with no search, filter or pagination. There is a "Phone" column for a legacy field (almost always "—"), no suspended or status indicator, and the eyebrow says "Super Admin" even for SUPPORT users.
  - **Reports:** capped at 100. The status filter exists, but there is no pagination and no link from a report to the conversation detail (verify).
  - **Stickers:** capped at 100, no pagination.
  - No `loading.tsx` anywhere under `/admin`. Tables don't have empty states in all cases (e.g. Users).
  - Recommendation: one reusable `AdminTable` (header, empty state, pagination footer, search input) built from the pattern already used on admin Vehicles and Messages, which do paginate.

## 3. Cross-cutting recommendations

| ID | Recommendation | Benefit | Priority | Status (2026-12) |
|---|---|---|---|---|
| U-01 | `ConfirmModal`: add a focus trap, restore focus to the trigger on close, and lock body scroll. Prefer `radix-ui`'s Dialog (already a dependency) over the hand-rolled modal | Keyboard and screen-reader correctness | P2 | Completed: Radix Dialog (focus trap, scroll lock, focus return, Cancel focused first); `role=dialog` kept for the e2e selectors |
| U-02 | Visitor "Copy link / Share" on the conversation page and in the success banner | Prevents lost conversations | P2 | Completed: "Copy link" (falls back to the share sheet) next to the bookmark tip |
| U-03 | Admin list pages: search + pagination + empty states via a shared table component | Admin usable at scale | P2 | Completed: search, pagination, empty states; users page eyebrow fixed and the legacy Phone column replaced by Status/Devices |
| U-04 | Field-level, human validation messages (custom Zod messages + inline display) | Fewer confusing errors | P2 | Completed: custom messages in every schema; `fieldErrors` in API errors; server messages shown in forms |
| U-05 | Add `loading.tsx` skeletons to the remaining dashboard and admin routes | Perceived performance | P3 | Completed: skeletons for vehicles, new vehicle, stickers, settings, profile, and the admin leaf routes (reports, stickers, activity, security, admin users). Admin users/vehicles/messages lists have none on purpose: a loading boundary above their `[id]` pages streams them and turns `notFound()` into HTTP 200 (caught by the integration suite) |
| U-06 | Add a skip-to-content link in the dashboard and admin layouts | Keyboard accessibility | P3 | Completed: skip link + focusable `<main id="main">` in dashboard, admin and marketing layouts |
| U-07 | Clarify `/privacy` vs `/privacy-policy` naming | Less confusion; app-store review clarity | P3 | Completed: the explainer is labelled "How privacy works" (footer and tab title); URLs unchanged |
| U-08 | Replace photo-URL inputs with uploads (or hide them) | Usable photo feature; also fixes S-05 | P2 | Deferred: needs object storage configured and tested; photo field is now edit-only, https-validated |
| U-09 | "Seen" indicator for visitors (no timestamps) | Fewer duplicate visitor messages | P3 | Completed: "Delivered" / "Seen" under the visitor's latest message |
| U-10 | `robots.ts`: also disallow `/admin`, `/print`, `/onboarding`, `/post-login` | Keeps private shells out of search engines | P3 | Completed |

## 4. Verification checklist (to run when implementing)

- [ ] Visitor flow on a 375 px viewport: scan, choose a reason, send, conversation, owner reply visible within 10 s.
- [ ] Keyboard-only: reason grid, textarea, send; confirm modal open, Tab cycling and Esc; admin action dialog.
- [ ] Screen reader (NVDA or VoiceOver): reason buttons announce their pressed state; the thread is announced as a log.
- [ ] Dashboard at 768 px: sidebar/bottom-nav switch at `md`, no horizontal scroll except tables.
- [ ] Contrast check on `--muted-foreground` over `--surface-2` and on teal badges.
