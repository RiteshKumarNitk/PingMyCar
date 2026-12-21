# Known Issues

Updated 2026-12-21 after the implementation pass (merged to `main` as `0081af1`). IDs match [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md). Fixed items are listed at the end with how they were verified. Record every fix in [CHANGELOG.md](CHANGELOG.md).

## Open bugs

None of the bugs found in the audit remain open in code. Two have caveats:

| ID | Summary | Remaining caveat |
|---|---|---|
| B-04 / PF-10 | `GET /api/vehicles/:id/sticker-asset` writes to object storage on every call | The object now lives under the owner's prefix (deleted with the account) and is overwritten per token rather than accumulating. It is still a write on GET. No client calls this route (A-05) |
| U-15 | Sticker headline wording is inconsistent | `097ebc6` renamed "Need to contact" to "Connect with" in the app and the downloadable stickers (web and Flutter), but the **A4 print sheet** (`lib/qr/print-sheet.ts`) and the sticker preview on the marketing `/stickers` page still say "NEED TO CONTACT THIS VEHICLE?". Owner to pick one wording; not changed because it alters printed output |
| B-10 | Owners can't unblock a conversation | Intentional for now, and the confirmation copy says so. Support can reopen it (`moderateConversation`). Owner unblock is a product decision |

## Security-related limitations

See [SECURITY_AUDIT.md](SECURITY_AUDIT.md) for details:
- **Dependency advisories (S-01):** 7 remain (0 critical, 2 high, 5 moderate). All need major upgrades: `zod` 4, `deepmerge-ts` 8 via the Prisma CLI, and `firebase-admin` transitives.
- **Per-instance limits without Upstash (PF-09):** rate limits, including the stricter staff sign-in rule (S-13), are per instance unless Upstash is configured. The staff sign-in limiter uses Better Auth's memory storage regardless.
- **Third-party images (S-05):** vehicle and owner photos are still external https URLs, so the image host can see a visitor's IP address. Referrers are not sent. Uploads (U-08) are the full fix.
- **CSP is Report-Only (S-06):** violations are reported by the browser, not blocked. Enforce it once reports are clean.
- **Admin holds before this change (S-03):** QRs that support deactivated *before* migration `20261221090000_admin_qr_hold` have no hold flag. An admin can re-apply the hold by toggling the QR.
- **Removed trusted origins (S-07):** if `rajweb-sage.vercel.app` or `ping-my-car.vercel.app` is still one of your deployments, add it to `AUTH_TRUSTED_ORIGINS`, or auth calls from it will be refused.

## Functional limitations (by design or not yet built)

- **No real-time delivery.** Visitors and owners see replies by polling: the visitor page every 10 s while visible, the owner thread every 15 s. Visitors get no notification of owner replies, so they must keep the `/c/<token>` link. A "Copy link" button now helps (U-02).
- **Visitor link is the only credential.** A lost `/c/<token>` URL means the visitor loses the conversation.
- **Conversations expire after 30 days** (read-only, shown as CLOSED) and are never deleted. The cleanup cron purges only guest sessions, verifications and expired sessions (D-04: retention policy not decided).
- **Cleanup needs scheduling.** `GET /api/cron/cleanup` exists, but nothing calls it until a scheduler and `CRON_SECRET` are configured.
- **Photos:** vehicle and owner photos are pasted https URLs. The upload API (`/api/storage/presign`) exists but has no UI (U-08).
- **Call request / WhatsApp** flags exist in `VehicleProfile` but are intentionally unimplemented.
- **`Notification` table** and `Conversation.keptAt` are unused. The migration comment about a 5-day purge describes a cron that never existed (D-03).
- **Staff accounts** must be pre-provisioned (seed for local development, or Google with `INITIAL_SUPER_ADMIN_EMAIL`). There is no staff invite flow.
- **Production build needs env:** `pnpm build` fails without `NEXT_PUBLIC_APP_URL`. This is intentional, so localhost is never printed into QR codes. Docker passes it as a build arg.

## Technical debt

- No ESLint configuration yet. CI runs typecheck, unit tests, migrations, build and audit only (A-07).
- Legacy phone-login code paths remain: `lib/auth/tempEmail.ts` and `User.phoneNumber*` (A-04). The admin users list no longer shows a Phone column.
- Unused files and permissions; see A-05 (removal needs owner confirmation).
- Two divergent `NEON_SETUP.md` copies (root and `docs/`).
- Prisma config in `package.json` is deprecated ahead of Prisma 7 (A-09).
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

## Test failures that pre-date this work

| Test | Failure | Notes |
|---|---|---|
| ~~`tests/e2e/artifacts.spec.ts:75`~~ | ~~Expected the sticker text "NEED TO CONTACT"~~ | **Resolved:** assertion updated to "CONNECT WITH", the wording `097ebc6` deliberately introduced. E2E is now 23/23 |
| `tests/scan/sticker-scannable.spec.ts` (square) | Square sticker QR doesn't decode with jsQR at print resolution | Same failure on `2776ba8`. The other 4 variants and the A4 sheet decode. Worth checking on a real phone before printing square stickers |

Full results of the e2e and integration runs are in [CHANGELOG.md](CHANGELOG.md).
