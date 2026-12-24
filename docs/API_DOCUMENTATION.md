# API Documentation

All endpoints are Next.js route handlers under `app/api`. Every response is JSON unless noted otherwise. The base path is the app origin (`NEXT_PUBLIC_APP_URL`). The API is **not versioned**.

**Consumers:** the web client components (`components/**`) and the Flutter app (`mobile/lib/repositories/repositories.dart`). Endpoints used by the mobile app are marked 📱. Do not break their contracts; released app builds cannot be updated in place.

## Conventions (as implemented)

| Aspect | Current behaviour |
|---|---|
| Owner auth | Better Auth session cookie (web) **or** `Authorization: Bearer <session token>` (mobile, via the `bearer` plugin). Missing or invalid → `401 {"error":"Unauthorized","code":"UNAUTHORIZED"}`. Shared guard: `requireOwner()` in `lib/api/http.ts` |
| CSRF (S-12) | Cookie-authenticated POST/PATCH/DELETE whose `Origin` host differs from the request host → `403 {"code":"CROSS_ORIGIN"}`. Requests without `Origin` and Bearer (mobile) requests are not affected |
| Ownership | Resources are looked up with `ownerId = session.user.id`. Another owner's ID → `404 {"error":"Not found","code":"NOT_FOUND"}` |
| Suspension | Suspended owners get `403 {"error":"Account suspended. Contact support.","code":"SUSPENDED"}` on vehicle create/update/delete, profile update, reply and block |
| Validation | Zod, with human-readable messages. Failure → `400 {"error":"<first message>","code":"VALIDATION","fieldErrors":{"field":["message"]}}` |
| Error shape | `{ "error": string, "code": string, ...extra }`. `error` is unchanged human text; `code` (added 2026-12, additive) is one of `UNAUTHORIZED, FORBIDDEN, SUSPENDED, NOT_FOUND, VALIDATION, CONFLICT, CONVERSATION_CLOSED, RATE_LIMITED, CROSS_ORIGIN, UNAVAILABLE, INTERNAL`. **Status codes were deliberately left unchanged** because the Flutter app maps them (`mobile/lib/core/api_error.dart`) |
| Rate limiting | Public and guest endpoints: per client-IP hash (trusted-proxy aware, S-02) **plus** keys a client can't rotate: per vehicle for new conversations (`RATE_LIMIT_VEHICLE_PER_HOUR`, default 30/h) and per conversation for visitor replies (`RATE_LIMIT_CONVERSATION_PER_10_MIN`, default 30). Owner reports: 10/h per user. → `429 {"code":"RATE_LIMITED"}` |
| Dates | ISO-8601 strings (Prisma `Date` serialized by `NextResponse.json`) |
| Pagination | Cursor-based on `/api/messages` only |

---

## 1. Auth

### `GET|POST /api/auth/*` 📱
Better Auth catch-all (`app/api/auth/[...all]/route.ts`). Relevant sub-routes used by this project:

| Route | Use |
|---|---|
| `POST /api/auth/sign-in/social` | Google sign-in. Web: redirect flow. Mobile: sends the Google ID token, gets the session token in the `set-auth-token` header |
| `POST /api/auth/sign-in/email` | Staff email+password sign-in (`/login/staff`). Sign-up is disabled |
| `GET /api/auth/get-session` | Current session + user |
| `POST /api/auth/sign-out` | End session |
| `POST /api/auth/update-user`, `/change-email` | Used by settings forms (`IdentityForm`, `EmailForm`) and, for `update-user`, the app's Name & photo screen 📱. Change-email applies immediately (`updateEmailWithoutVerification: true`) |

Errors redirect to `/login?error=…` (`onAPIError.errorURL`). CSRF and origin checks are handled by Better Auth against `trustedOrigins` (see S-07).

**Bearer clients (the app):** Better Auth turns a bearer token into a session cookie and then requires a trusted `Origin` on its own write endpoints; without one it answers `403 {"code":"MISSING_OR_NULL_ORIGIN"}`. The app therefore sends its API base URL as `Origin` on authenticated, non-GET `/api/auth/*` calls (`update-user`, `sign-out`). The project's own `/api/*` routes don't need it. Covered by `tests/integration/mobile-api.spec.ts`.

---

## 2. Owner: vehicles

### `GET /api/vehicles` 📱
- **Purpose:** list the caller's vehicles, newest first.
- **Auth:** owner session.
- **Response 200:** `{ "vehicles": Vehicle[] }`. Full `Vehicle` rows, including `publicToken`, `scanCount`, `variantScanCounts`, `ownerId`.
- **DB:** `vehicle.findMany({ ownerId })`.

### `POST /api/vehicles` 📱
- **Purpose:** create a vehicle with a default `VehicleProfile`.
- **Auth:** owner session + not suspended.
- **Body:** `{ name: string(1–80), type?: CAR|BIKE|SCOOTER|TRUCK|VAN|OTHER, registrationNumber?: string(≤20), color?: string(≤30) }`
- **Response 201:** `{ "vehicle": Vehicle }`
- **Errors:** 400 validation, 401, 403 suspended.
- **DB:** collision-checked 8-character `publicToken` (`lib/vehicles/publicToken.ts`, up to 10 attempts, never proceeds with a duplicate), then `vehicle.create` with nested `profile.create`. `color` is saved (B-01 fixed).

### `GET /api/vehicles/:id` 📱
- **Response 200:** `{ "vehicle": Vehicle }`. Errors: 401, 404.

### `PATCH /api/vehicles/:id` 📱
- **Auth:** owner + not suspended.
- **Body (all optional):** `name`, `type`, `registrationNumber`, `color`, `photoUrl` (**https only**, ≤ 2048), `qrActive: boolean`, `regenerateToken: boolean` (rotates `publicToken`, so old stickers return 404).
- **Clearing (B-02, changed 2026-12):** for `registrationNumber`, `color` and `photoUrl`: omitted → unchanged; `null` or `""` → cleared; text → set. The mobile app already sends `""` to mean "clear", which now works as its code intends. Web sends `null`.
- **Response 200:** `{ "vehicle": Vehicle }`. Errors: 400, 401, 403, 404.
- **Admin hold (S-03):** if support deactivated the QR (`qrDisabledByAdminAt` set), `qrActive: true` → `403 {"code":"FORBIDDEN","error":"This QR code was turned off by OwnerPing support and can't be re-activated here. Contact support."}`. `Vehicle` responses include the additive `qrDisabledByAdminAt` field. Since 2026-12-24 the hold is also part of the update's condition (BR-05), so a hold set during the request still wins with the same 403.

### `DELETE /api/vehicles/:id` 📱
- Deletes the vehicle; profile, conversations, messages and reports cascade. **Response 200** `{ "ok": true }`. Errors: 401, 403, 404. Writes audit `VEHICLE_DELETED_BY_OWNER` (D-09).
- **Double submit (BR-03, 2026-12-24):** a second delete of the same vehicle (double tap, retry) now gets **404** instead of 500. Clients already treat 404 as "gone"; no client change needed.

### `GET /api/vehicles/:id/profile` 📱
- **Response 200:** `{ "profile": VehicleProfile }`. Used by the app's "What visitors see" screen since 2026-12-22.

### `PATCH /api/vehicles/:id/profile` 📱
- **Auth:** owner + not suspended.
- **Body:** any subset of booleans: `showVehicleName, showVehicleType, showVehiclePhoto, showRegistrationNumber, showOwnerName, showOwnerPhoto, showPreferredName, allowMessages, allowParkingAlerts, allowVehicleIssues, allowDamageReports, allowEmergencyAlerts`.
- **Response 200:** `{ "profile": VehicleProfile }`.

### `GET /api/vehicles/:id/qr.png` 📱
- **Response 200:** `image/png` attachment `ownerping-qr-<token>.png` (scale 12), `Cache-Control: no-store`.

### `GET /api/vehicles/:id/sticker-a4` 📱
- **Consumers:** the app's print screen, only when opened without a design. Since 2026-12-22 the designer's Print builds a single-design PDF on the device instead, so current app builds normally don't call this; older builds do. Keep it backward compatible.
- **Query (optional, added 2026-12-22):** `lang=hi` for the Hindi + English sticker. Any other value, or none, gives the English sheet, so existing callers are unaffected. Since the sticker UI went English-only (2026-12-22) neither the web nor the app sends it; it stays for compatibility. An older server ignores it and returns English.
- **Response 200:** `application/pdf`, inline, vector A4 sheet. File name `ownerping-sticker-a4-<token>.pdf`, or `…-<token>-hi.pdf` for Hindi. Hindi lines are vector outlines (no embedded font).

### `GET /api/vehicles/:id/sticker-asset`
- **Query (optional):** `lang=hi` for the Hindi + English sticker (stored as `…-<token>-hi.svg`).
- **Response:** if storage is configured, uploads an SVG to `userprofile/<ownerId>/sticker-<vehicleId>-<token>.svg` and returns `{ mode: "signed-url", url, expiresIn: 300 }`. Otherwise it streams `image/svg+xml` as an attachment. `Cache-Control: no-store`.
- B-04 fixed: the object now lives under the owner's prefix, so account deletion removes it, and the key is deterministic per token (re-requests overwrite one object instead of piling up). It is still written on GET (PF-10, low impact).
- **Consumers:** none found in `components/`, `app/` or `mobile/lib` (verified by search). Candidate for removal once external use is ruled out (A-05).

---

## 3. Owner: conversations

### `GET /api/messages` 📱
- **Purpose:** the inbox, one row per conversation, most recent activity first.
- **Query:** `limit` (1–50), `cursor` (conversation id from `nextCursor`), `vehicle` (vehicle id filter, still owner-scoped).
- **Response 200:**
```json
{
  "conversations": [{
    "id": "uuid", "vehicleId": "uuid", "vehicleName": "string",
    "reason": "LIGHTS_ON", "status": "OPEN|CLOSED|BLOCKED",
    "lastMessage": { "body": "…", "senderType": "VISITOR|OWNER", "createdAt": "ISO" } ,
    "updatedAt": "ISO", "unread": true, "unreadCount": 2
  }],
  "nextCursor": "uuid | null"
}
```
- `status` is reported as `CLOSED` when `expiresAt` has passed.
- `reasonLabel` and `topic` (additive, 2026-12-24, predefined messages): `reasonLabel` is the category's name (or the fixed reason's label for older conversations); `topic` is `{ label, icon: string|null, color: "#RRGGBB"|null, priority: "NORMAL"|"HIGH"|"EMERGENCY" }`. The app shows an "Urgent"/"Emergency" badge from `topic.priority`.
- **DB:** `conversation.findMany` (include vehicle and category), one `DISTINCT ON` query for the latest message per conversation (PF-03, `lib/conversations/latest.ts`) and one `message.groupBy` for unread counts (skipped for an empty page).
- Omitting `limit` gives the default page size of 20 (B-03 fixed).

### `GET /api/conversations/:id` 📱
- **Response 200:** `{ id, vehicleId, vehicleName, registrationNumber, reason, status, messages: [{ senderType, body, createdAt, seen? }] }` (all messages, ascending).
- `registrationNumber` (additive, 2026-12-23): `string|null`, the owner's own plate, shown as a plate chip in the thread header. Only consumer: the mobile app (`ConversationDetail`), which treats it as optional, so older app builds and older servers need no migration. The guest demo (`/api/guest/...`) returns it too.
- `reasonLabel`, `topic` (additive, 2026-12-24): as in `GET /api/messages`.
- `replyOptions` (additive, 2026-12-24): the replies the owner may send, `[{ id, name, description, icon, color, priority, messages: [{ id, text, priority }] }]` (active `OWNER_REPLY` categories, admin order). Empty when the conversation is closed. The guest demo returns the starting replies.
- `seen` (additive, 2026-12-22) appears only on `OWNER` messages: `true` once the visitor has loaded their thread after the reply. Boolean only.
- Does **not** mark messages as read. The web thread page does that server-side; mobile calls `/read`.

### `DELETE /api/conversations/:id` 📱
- Permanently deletes the conversation (messages cascade). **409** while a report is `NEW` or `INVESTIGATING`. Writes audit `CONVERSATION_DELETED_BY_OWNER`.
- **Double submit (BR-04, 2026-12-24):** the second of two simultaneous deletes gets **404** (was 500); a report filed during the delete still blocks it (**409**).

### `PATCH /api/conversations/:id/read` 📱
- Marks unread VISITOR messages as read. **Response 200** `{ ok: true, markedRead: number }`.

### `POST /api/conversations/:id/reply` 📱
- **Auth:** owner + not suspended. **Body (since 2026-12-24):** `{ messageId: uuid }`, an active `OWNER_REPLY` message from `replyOptions`. The server stores that message's text; any `body` sent is ignored. Free text is no longer accepted.
- **Response 201** `{ ok: true }`. **400** `{"error":"This conversation is closed","code":"CONVERSATION_CLOSED"}` when the conversation is not open or has expired (status kept at 400 for mobile compatibility; the `code` disambiguates). **400** `VALIDATION` without a valid `messageId` (an app build that still sends `{ body }` gets "Choose a reply from the list. If there is no list, update the OwnerPing app."). **400** `TEMPLATE_UNAVAILABLE` for an unknown, disabled or deleted message, or one that isn't an owner reply. **409** `DUPLICATE` `{ retryAfterSeconds }` when the same reply was sent in this conversation within its cooldown (at least a minute).
- **DB:** in one transaction holding an advisory lock per conversation: the cooldown check, `conversation.update({ updatedAt, messages: { create: { body: <template text>, templateId } } })` (B-06) and a `NotificationHistory` row.

### `POST /api/conversations/:id/block` 📱
- Sets `status = BLOCKED` (idempotent). **Response 200** `{ ok: true }`. Suspended owners get 403. Writes audit `CONVERSATION_BLOCKED_BY_OWNER`. Owners cannot unblock (support can, via `moderateConversation`); the confirmation copy says so.

### `POST /api/conversations/:id/report` 📱
- **Body:** `{ reason?: string(≤500) }`. Rate limited to 10/hour per owner. Creates a `Report` (`NEW`) unless an open (`NEW`/`INVESTIGATING`) report already exists for the conversation.
- **Response:** **201** `{ ok: true, alreadyReported: false }` when created, **200** `{ ok: true, alreadyReported: true }` for a duplicate (S-11). `alreadyReported` is additive; both are 2xx. Since 2026-12-24 simultaneous reports (owner and/or visitor) are serialized, so exactly one is created (BR-02).

### `GET /api/dashboard/summary` 📱
- **Response 200:** `{ vehicleCount, activeQrCount, unreadMessageCount, totalMessageCount, recentConversations: [{ id, vehicleId, vehicleName, reason, reasonLabel, status, unread, lastMessageBody, lastMessageAt }] }` (4 most recent).
- **DB:** 5 parallel queries, then one latest-message query and one unread `groupBy` for the 4 recent conversations (PF-02/PF-03; previously every message of those conversations was loaded).

---

## 4. Owner: devices, account, storage

### `POST /api/devices`
- **Purpose:** register a browser web-push subscription.
- **Body:** a PushSubscription JSON `{ endpoint, expirationTime?, keys: { p256dh, auth } }`, at most **4096 bytes** (larger → `413`).
- `endpoint` must be `https` on a known push service (FCM, Mozilla, Apple, Windows; S-04). Anything else → `400 VALIDATION` ("Unsupported push service").
- Stored canonically (fixed key order, only `endpoint`/`expirationTime`/`keys`) as `Device.fcmToken` (`platform=WEB`). Older rows for the same endpoint are replaced in the same transaction (D-05).
- **Response 201** `{ ok: true }`.

### `POST /api/devices/mobile` 📱
- **Body:** `{ token: string(32–4096), platform: "ANDROID"|"IOS", deviceId?: string(8–255) }` (`deviceId` is accepted but unused).
- In a transaction: removes the token from other users, then upserts it for the caller. **201** `{ ok: true }`.

### `DELETE /api/devices/mobile` 📱
- **Body:** `{ token }`. Deletes only the caller's row for that token. **200** `{ ok: true }`.

### `POST /api/devices/test` 📱
- **Purpose (2026-12-24):** sends a test notification to all of the caller's registered browsers and phones, so an owner can check alerts work. Used by the website's Profile page and the app's notification settings.
- **Auth:** owner session (cookie or bearer). Cross-site requests get **403** (CSRF check). Without a session **401**.
- **Rate limit:** 5 per owner per 10 minutes, then **429** `RATE_LIMITED`.
- **Response 200** (`Cache-Control: no-store`): `{ web: { configured, devices, delivered, error? }, mobile: { configured, devices, delivered, error? } }`. `error` (when known) is a code only: `credentials` (the server key can't be used), `sender-mismatch` (the key is for another Firebase project), `token-expired` (a phone's registration was gone and removed) or `other`. `configured` is false when the server has no push keys for that channel; `devices` is how many devices of that kind are registered; `delivered` is how many the push service accepted. The test message has `data.type = "test"` (FCM), and the app neither counts it as unread nor opens a conversation for it.
- Tested in `tests/integration/notifications.spec.ts`.

### `DELETE /api/account` 📱
- Deletes the caller's account (see `lib/account/deletion.ts`). Staff accounts get **409**. Open reports keep an anonymized, suspended shell plus the reported conversations. Writes audit `ACCOUNT_DELETED_BY_OWNER` and clears auth cookies (both plain and `__Secure-` names).
- **Response 200** `{ ok: true }`. 500 on failure, with the session preserved.
- **Every device is signed out at once** (2026-12-24, BR-07): all session rows are deleted and sessions are no longer cached in cookies, so other browsers and the app get 401 on their next request. Cross-site requests get 403 (CSRF check). Tested in `tests/integration/account-deletion.spec.ts`.

### `POST /api/storage/presign`
- **Body:** `{ filename: string(1–200), contentType: image/png|image/jpeg|image/webp }`.
- **Response 201** `{ uploadUrl, key, expiresIn: 300 }`, with key `userprofile/<userId>/<ts>-<sanitized>`. **503** if storage is not configured.
- **Since 2026-12-24 (BR-06):** suspended owners get **403** `SUSPENDED`; more than 30 URLs per owner per hour get **429** `RATE_LIMITED`. Additive for well-behaved clients; there are none in this repo.
- Note: the content type is bound into the signature, but there is **no size limit**. A presigned PUT cannot enforce one; a presigned POST policy could. No client in this repo (web or mobile) calls `/api/storage/presign` or `/api/storage/read`. Photo fields currently take pasted URLs instead (S-05).

### `GET /api/storage/read?key=…`
- Returns `{ url, expiresIn: 60 }` only for keys under `userprofile/<callerId>/`. Otherwise **400**.

---

## 5. Public (visitor) — no authentication

### `GET /api/public/vehicles/:publicToken/categories` (new, 2026-12-24)
- What a visitor can send to this vehicle: `{ categories: [{ id, name, description, icon, color, priority, messages: [{ id, text, priority }] }] }`. Only enabled, not-deleted `CONTACT` categories with at least one enabled message, and only those the owner's switches allow (`ownerSwitch` → `VehicleProfile.allow*`). Empty for a suspended owner or a vehicle that doesn't accept messages. **404** for an unknown or inactive QR. `Cache-Control: no-store`. The demo QR returns the starting categories without reading the database.

### `GET /api/public/vehicles/:publicToken/categories/:categoryId/messages` (new, 2026-12-24)
- One category's active messages: `{ category: { id, name, priority }, messages: [{ id, text, priority }] }`. **404** when the QR or the category isn't available to this vehicle.

### `POST /api/public/messages`
- **Rate limit:** `RATE_LIMIT_VISITOR_PER_MINUTE`/min per IP hash (default 5) and `RATE_LIMIT_VEHICLE_PER_HOUR` new conversations per vehicle (default 30).
- **Body (since 2026-12-24):** `{ publicToken: string, categoryId: uuid, messageId: uuid }`. Any `body` or `reason` sent is ignored: the stored text is the template's, and `Conversation.reason` is the category's `reasonCode`.
- **Response 201:** `{ "visitorToken": "<43-char base64url>" }`. This is the visitor's only credential for the conversation.
- **Errors:** 400 `VALIDATION` (missing ids, or the owner turned this kind of message off), 400 `TEMPLATE_UNAVAILABLE` (unknown, disabled or deleted message or category, or a message from another category or use), 403 owner suspended or messages disabled, 404 unknown or inactive token, **409** `DUPLICATE` `{ retryAfterSeconds }` when the same message went to this vehicle within its cooldown, 429.
- **Side effects:** in one transaction with an advisory lock per vehicle: the cooldown check, the conversation and first message (`templateId`, `categoryId`) and a `NotificationHistory` row. Then `notifyOwner` (email, web push, FCM) runs **after** the response via `after()` (PF-04). The alert title is "Emergency: <vehicle>" / "Urgent: <vehicle>" / "New message about <vehicle>" by priority. Email gets "<category>: <message>"; the lock screen (web push, FCM) gets only "<category>: someone contacted you about your vehicle." (S-08, as the privacy policy promises).

### `GET /api/public/conversations/:visitorToken`
- **Response 200:** `{ vehicleName: string|null (respects showVehicleName), status, messages: [{ senderType, body, createdAt, seen? }], ownerReminded, replyOptions }`. **404** for an unknown token. `Cache-Control: no-store`.
- `replyOptions` (additive, 2026-12-24): the visitor's follow-ups (active `VISITOR_REPLY` categories, same shape as the owner's). Empty when the conversation is closed.
- `seen` (additive, U-09) appears only on `VISITOR` messages: `true` once the owner has opened it. It is a boolean only; the read time is never exposed.
- Not rate limited. Polled every 10 s while the tab is visible, paused while hidden, backing off to 60 s on errors (PF-05).
- Side effect (2026-12-22): marks the owner's unseen replies as read (`readAt`), which is what the owner's "Seen" shows. Written only when there is an unseen owner reply, so polling doesn't write every time.
- `ownerReminded` (additive, 2026-12-24): `true` once the owner has been reminded about this conversation. The visitor page then says "No reply yet, so we sent the owner a reminder."
- Side effect (2026-12-24): **one reminder per conversation.** When the owner hasn't replied, hasn't opened the visitor's message, the first message is between 3 and 60 minutes old and the conversation is open, the next poll sends the owner a second alert ("Still waiting: someone messaged you about …") by email, web push and FCM, after the response. A `Notification` row (`type = "visitor_waiting_reminder"`, `messageId` = the conversation id) records it; an advisory lock makes parallel polls send it once. Rules in `lib/notifications/reminderRules.ts`.

### `POST /api/public/conversations/:visitorToken`
- Visitor follow-up. Rate limited per IP hash and per conversation. **Body (since 2026-12-24)** `{ messageId: uuid }`, an active `VISITOR_REPLY` message; free text is refused. **201** `{ ok: true }`. **400** `CONVERSATION_CLOSED` if closed, `VALIDATION` / `TEMPLATE_UNAVAILABLE` as for owner replies, **409** `DUPLICATE`. Same transaction as owner replies; the owner is notified after the response.

### `POST /api/public/conversations/:visitorToken/report`
- Rate limited. **Body** `{ reason?: string(≤500) }`. **201** `{ ok: true, alreadyReported: false }`, or **200** `{ ok: true, alreadyReported: true }` when an open report already exists.

---

## 6. Guest / reviewer demo 📱

### `POST /api/guest/session`
- Rate limited to 10/hour per IP hash. No input. **201** `{ token: "guest_…", expiresAt, user: GUEST_PROFILE }`.

### `GET /api/guest/session` / `DELETE /api/guest/session`
- Bearer `guest_…` token. GET → `{ expiresAt, user }` or 401. DELETE → revoke (idempotent) `{ ok: true }`.

### `GET /api/guest/<path>`
- Bearer guest token, rate limited to 300/10 min per session. Supported paths: `me`, `dashboard/summary`, `vehicles`, `vehicles/:id`, `vehicles/:id/profile`, `vehicles/:id/qr.png`, `vehicles/:id/sticker-a4[?lang=hi]`, `messages[?vehicle=]`, `conversations/:id`. These are static demo data with the same shapes as the owner API. Anything else → 404. Only `GET` is implemented.

---

## 7. Health

### `GET /api/health`
- **200** `{ ok: true, service: "pingmycar" }`: liveness only (unchanged).
- `GET /api/health?deep=1`: readiness. Also runs `SELECT 1` with a 2 s timeout; **503** if the database is unreachable (B-11). The docker-compose healthcheck uses the deep form.

## 7a. Expired-data cleanup (no endpoint)

There is **no cron endpoint**. `GET /api/cron/cleanup` was removed on 2026-12-22 and now returns **404**; nothing in the repo or the mobile app called it.

Cleanup now rides on everyday traffic (`lib/maintenance/cleanup.ts`): the dashboard layout, `GET /api/dashboard/summary` and `POST /api/guest/session` call `scheduleCleanup()`. It runs after the response is sent (`after()`), at most once every 6 hours per server instance. It deletes expired guest sessions, expired `Verification` rows and expired `Session` rows, and writes the audit entry `SYSTEM_CLEANUP` with the counts when anything was removed. Conversations are **not** purged (no retention policy has been decided, D-04). No response shape changed.

---

## 8. Admin server actions (`lib/admin/actions.ts`)

These are not REST endpoints. Next.js exposes them as POST server actions called from `/admin` pages. Each call re-checks the DB role, requires a `reason`/`notes` string of at least 4 characters, and writes an `AuditLog` row. Each returns `{ ok: true } | { ok: false, error }`.

| Action | Permission | Effect | Audit action |
|---|---|---|---|
| `setUserSuspended(userId, suspend, reason)` | `USER_SUSPEND` | Set or clear `User.suspendedAt` | `USER_SUSPENDED` / `USER_REACTIVATED` |
| `changeUserRole(userId, newRole, reason)` | `ADMIN_USER_MANAGE` (SUPER_ADMIN only) | Change `adminRole`; refuses to demote the last ADMIN/SUPER_ADMIN | `ADMIN_ROLE_CHANGED` |
| `setQrActive(vehicleId, active, reason)` | `QR_MANAGE` | Toggle `qrActive`; deactivation sets `qrDisabledByAdminAt` (admin hold the owner can't undo), reactivation clears it | `QR_ACTIVATED` / `QR_DEACTIVATED` |
| `updateReportStatus(reportId, status, notes)` | `REPORT_MANAGE` | Set status + notes + assignee | `MESSAGE_MODERATED` |
| `readMessageContent(conversationId, reason)` | `MESSAGE_READ_CONTENT` | Return message bodies (audit is written first) | `ADMIN_VIEWED_MESSAGE_CONTENT` |
| `moderateConversation(id, "BLOCKED"\|"OPEN", reason)` | `MESSAGE_MODERATE` | Block or reopen | `ADMIN_MODERATED_CONVERSATION` |
| `deleteConversation(id, reason)` | `CONVERSATION_DELETE` | Hard delete | `ADMIN_DELETED_CONVERSATION` |

All arguments are runtime-validated with Zod (S-10): ids, the reason/notes text, and enum values. Invalid input returns `{ ok: false, error }` instead of throwing a Prisma exception.

### Categories and predefined messages (`lib/admin/templateActions.ts`, 2026-12-24)

Used by `/admin/categories`. Permission `TEMPLATE_MANAGE` (ADMIN and SUPER_ADMIN). No reason text is asked for; every change writes an `AuditLog` row (category `SYSTEM`, severity `INFO`). Input rules: `lib/templates/validation.ts` (one line of plain text, no `<` `>`; name 2–40, description ≤ 80, message 2–160 characters; icon from `ICON_KEYS`; color `#RRGGBB` with at least 3:1 contrast against white; cooldown 0–1440 minutes). Each returns `{ ok: true, id? } | { ok: false, error }`.

| Action | Effect | Audit action |
|---|---|---|
| `createCategory({ use, name, description, icon, color, priority, ownerSwitch, reasonCode, enabled })` | New category at the end of its list. Reply categories are forced to `NORMAL`, `ALWAYS`, `OTHER` | `template.category.create` |
| `updateCategory(id, {…same without use})` | Edit; `use` never changes | `template.category.update` |
| `setCategoryEnabled(id, enabled)` | Show or hide | `template.category.enable` / `.disable` |
| `moveCategory(id, "up"\|"down")` | Swap with its neighbour, renumber 10, 20, 30… | `template.category.reorder` |
| `deleteCategory(id)` | Soft delete (`deletedAt`), its messages too. Past conversations keep their label | `template.category.delete` |
| `createTemplate(categoryId, { text, priority, cooldownMinutes, enabled })` | New message at the end. Reply messages carry no priority | `template.message.create` |
| `updateTemplate(id, {…})` | Edit; future sends only (sent messages keep their text) | `template.message.update` |
| `setTemplateEnabled(id, enabled)` | Show or hide | `template.message.enable` / `.disable` |
| `moveTemplate(id, "up"\|"down")` | Reorder within its category | `template.message.reorder` |
| `deleteTemplate(id)` | Soft delete | `template.message.delete` |

---

## 9. Assessment and recommendations

Status after the 2026-12 implementation pass (see [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md)):

| # | Finding | Outcome | Contract impact |
|---|---|---|---|
| A-01 | Each handler repeated session lookup, JSON parse, Zod mapping and 401/404 | **Done.** `lib/api/http.ts` (`requireOwner`, `parseJson`, `apiError`, `notFound`, `rateLimited`); all owner routes migrated | None |
| A-01 | Closed conversation → 400 (409 would be more accurate) | **Kept at 400** with `code: "CONVERSATION_CLOSED"`. Changing the status would alter the mobile app's message mapping | None |
| A-02 | Errors were free text only; raw Zod messages reached users | **Done.** Additive `code` + `fieldErrors`; custom messages in every schema | Additive |
| A-03 | No versioning | Current shapes are v1. Add `/api/v2/...` only for a breaking change | None |
| B-03 | Default `limit` bug | **Fixed** (`lib/api/pagination.ts`) | None (mobile always sends `limit`) |
| PF-02/03/04 | Over-fetching and inline notifications | **Fixed.** See PERFORMANCE_REPORT.md | None |
| — | `GET /api/vehicles` returns full rows, including `ownerId` and analytics JSON | Unchanged (owner-only). If trimmed, keep every field the mobile `Vehicle.fromJson` reads | Breaking if fields used by mobile are removed |
| — | No pagination on `/api/vehicles` | Unchanged; admin pages now paginate (U-03) | Additive when added |
| S-02 | Rate limiting depended on a spoofable header | **Fixed.** See SECURITY_AUDIT.md | None |

### Consumer impact of the 2026-12 changes

Everything is additive except one intentional behaviour change, which matches what the mobile client already tries to do:
- **Vehicle PATCH:** `""` and `null` now clear `registrationNumber` / `color` / `photoUrl`. The Flutter app sends `""` to clear, so clearing starts working there. No client relies on `""` meaning "keep".
- **Vehicle PATCH:** `photoUrl` must be `https`. Neither client sends other schemes.
- **New fields:** `code`, `fieldErrors`, `alreadyReported`, `seen`, `qrDisabledByAdminAt`, `ownerReminded`. JSON consumers ignore unknown keys (the Flutter models read named fields only).
- **New endpoint:** `POST /api/devices/test` (above). FCM messages now carry `data.type` (`new_message` or `test`); app versions without this change treat every push as a new message, so a test push from an old app version shows as a normal alert.
- **Duplicate report:** returns 200 instead of 201. The Flutter client treats any 2xx as success.

### Consumer impact of predefined messages (2026-12-24) — breaking for free text

Sending changed from free text to ids. Consumers and what happens to each:
- **Website (QR page form, visitor thread, owner thread):** changed in the same release; nothing to migrate.
- **Owner app, this release:** sends `{ messageId }` from `replyOptions` and shows the server's `reasonLabel` and urgency badge.
- **Owner app, older builds** (sideloaded test APKs; nothing is on Play yet): reading works unchanged (all new fields are additive). **Replying fails** with 400 and the message "Choose a reply from the list. If there is no list, update the OwnerPing app." Fix: install the new APK.
- **Scripts or other clients** posting `{ reason, body }` or `{ body }` get 400 `VALIDATION`.
- **Stored data:** untouched. Old conversations keep `reason` and their free-text messages; new ones also get `categoryId` / `templateId`.
