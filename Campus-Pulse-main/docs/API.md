# Campus Pulse – API and database contract

Written by Member 1 **before** the other members connect their work. Sections marked
**PROPOSED** are interfaces owned by Member 2 / Member 3: they must confirm or change
them (then update this file and the listed frontend file). Member 1 does not silently
rename anything that others depend on.

All endpoints return JSON. Errors always look like:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Please correct the highlighted fields.", "fields": { "email": "Enter a valid e-mail address." } } }
```

`fields` is optional. Rules for every request:

- Everything under `/api` except `/api/auth/register|login|logout` needs a logged-in session (cookie `campuspulse.sid`) → otherwise `401 UNAUTHENTICATED`. This is enforced once in `app.js`, so **routers from Member 2/3 are protected automatically**.
- `POST/PUT/PATCH/DELETE` must send `Content-Type: application/json` (CSRF defence) → otherwise `415`.
- The logged-in user is `req.user` (`{ id, name, email, role, createdAt }`) inside protected routes. Use it; never trust a user id sent by the client.
- Admin-only routes use `requireAdmin` from `middleware/auth.js`.

## 1. Database (Member 1 – `database/schema.sql`)

| Table | Columns |
|---|---|
| `users` | `id` INT UNSIGNED PK AUTO_INCREMENT · `name` VARCHAR(100) · `email` VARCHAR(254) **UNIQUE** · `password_hash` VARCHAR(255) · `role` ENUM('student','admin') default 'student' · `created_at` · `updated_at` |
| `resources` | `id` INT UNSIGNED PK AUTO_INCREMENT · `name` VARCHAR(120) · `category` ENUM('study_area','computer_lab','printer','cafeteria') · `building` VARCHAR(100) · `location` VARCHAR(150) · `description` TEXT NULL · `opening_hours` VARCHAR(100) NULL · `capacity` INT UNSIGNED NULL · `is_active` TINYINT(1) default 1 · `created_by` INT UNSIGNED NULL **FK → users.id** (ON DELETE SET NULL) · `created_at` · `updated_at` · UNIQUE(`name`,`building`) |
| `sessions` | `session_id` VARCHAR(128) PK · `expires` INT UNSIGNED · `data` MEDIUMTEXT (used by express-mysql-session) |

For Member 2 / 3: please reference `users(id)` and `resources(id)` with foreign keys (both `INT UNSIGNED`). Resources are never deleted, only deactivated (`is_active = 0`), so reports stay valid.
Reputation is **not** stored in `users`; Member 2 owns whatever tables hold it.

JSON field names are camelCase (`openingHours`, `isActive`, `createdAt`) and map to the snake_case columns above.

## 2. Authentication (Member 1)

### `POST /api/auth/register` (public)
Body: `{ "name", "email", "password", "confirmPassword" }`
Rules: name 2–100 chars (letters, spaces, `'`, `.`, `-`); valid e-mail ≤254; password 8–128 chars with a letter and a number; `confirmPassword` equal. A `role` in the body is ignored – new accounts are always `student`.
`201` → `{ "user": { id, name, email, role, createdAt } }` and the user is logged in. `400` validation (with `fields`), `409 EMAIL_TAKEN`, `429` too many attempts.

### `POST /api/auth/login` (public)
Body: `{ "email", "password" }` → `200 { "user": {...} }` · `400` empty fields · `401 INVALID_CREDENTIALS` ("Invalid e-mail or password." – same text for wrong password and unknown e-mail) · `429`.

### `POST /api/auth/logout`
Body `{}` → `200 { "message": "You have been logged out." }`. Destroys the server-side session.

### `GET /api/auth/me`
`200 { "user": {...} }` or `401`. Used by the navigation bar on every page.

## 3. Resources (Member 1) – any logged-in user unless noted

| Method & path | Who | Description |
|---|---|---|
| `GET /api/resources/categories` | user | `{ "categories": [ { "value": "study_area", "label": "Study Area" }, … ] }` |
| `GET /api/resources?search=&category=` | user | Active resources, ordered by name. `search` (≤100 chars) matches name, building, location, description. `category` must be a valid value. Admins may add `includeInactive=true`. → `{ "resources": [...], "count": 3 }` (empty list is a normal `200`). `400 INVALID_QUERY` for bad parameters. |
| `GET /api/resources/:id` | user | `{ "resource": {...} }` · `404` if missing – or deactivated and the caller is a student · `400` bad id |
| `POST /api/resources` | **admin** | Create. `201 { "resource" }` · `400` with `fields` · `409 DUPLICATE_RESOURCE` · `403` student · `401` guest |
| `PUT /api/resources/:id` | **admin** | Replace all editable fields. `200 { "resource" }` · `400` · `404` · `409` · `403` |
| `PATCH /api/resources/:id/deactivate` | **admin** | Sets `isActive:false`. Body `{}`. `200 { "resource" }` |
| `PATCH /api/resources/:id/activate` | **admin** | Sets `isActive:true`. `200 { "resource" }` |

Resource object:

```json
{ "id": 4, "name": "Engineering Computer Lab", "category": "computer_lab",
  "building": "Engineering Building", "location": "Room E-210",
  "description": "Sixty Windows workstations…", "openingHours": "Mon-Fri 08:00-20:00",
  "capacity": 60, "isActive": true, "createdAt": "2026-09-01T10:00:00.000Z", "updatedAt": "…" }
```

Write body (`POST` / `PUT`): `name` (2–120, required), `category` (required), `building` (≤100, required), `location` (≤150, required), `description` (≤2000, optional), `openingHours` (≤100, optional), `capacity` (integer 0–100000 or `null`, optional). Unknown fields (`id`, `isActive`, …) are ignored.

## 4. Status – **PROPOSED**, owner: **Member 3**

`GET /api/resources/:id/status` → file `routes/status.routes.js` (a router with `router.get('/resources/:id/status', …)`, auto-mounted at `/api`).

```json
{ "resourceId": 4, "status": "available", "label": "Available",
  "updatedAt": "2026-11-11T20:15:00.000Z", "basedOnReports": 3 }
```

- `status`: string. The UI has colours for `available`, `open`, `busy`, `crowded`, `limited`, `unavailable`, `full`, `closed`, `out_of_order`. Any other non-empty value is displayed as sent (neutral colour). Optional `label` overrides the text.
- `status: null` / missing → the page shows **Unknown**. A `404`/`500` from this endpoint also shows **Unknown**.
- Hidden reports and reports at least 120 minutes old are excluded. An estimate can be **Unknown** when no report carries weight.
- Each report starts with a recency weight of `1 - ageInMinutes / 120`. The vote multiplier starts at 1, adds 0.25 per net confirmation, and stays between 0 and 2. For example, a 30-minute-old report with one net confirmation contributes `0.75 x 1.25 = 0.9375`.
- The server adds up the weights for each condition. The highest total wins. If totals tie, the condition with the newer report wins. An exact tie after that is broken by condition name.

### Dashboard and recommendations

`GET /api/dashboard` returns active resource/report counts, recently observed resource count, condition summaries and
resource estimates. Hidden reports and reports at least 120 minutes old are excluded from current estimates but stay in
history. The dashboard refreshes with Fetch on demand and once per minute. `quiet`, `available` and `open` are
favorable; crowded, limited, unavailable, closed and out-of-order are unfavorable; intermediate conditions such as
busy are mixed.

`GET /api/recommendations?category=study_area&preference=quiet&location=Any` accepts a category, one of that
category's report observations, and an optional building/location text filter. It ranks resources by observation match
and freshness. Unknown resources remain in results with a null score and an Unknown label. Study-area observations are
`quiet`, `busy`, `crowded`, `closed`; computer labs: `available`, `busy`, `limited`, `unavailable`; printers:
`available`, `out_of_order`; cafeterias: `open`, `busy`, `closed`.

## 5. Reports and votes (Member 2)

`database/schema.sql` creates `reports` and `votes`. Reports reference users/resources; votes reference reports/users with one active vote per user/report. Reports store a category-specific condition, optional plain-text comment (max 500 characters), moderation flag and database timestamp. Reports remain in history; current-status expiry and calculations belong to Member 3.

| Resource category | Allowed report conditions |
|---|---|
| `study_area` | `quiet`, `busy`, `crowded`, `closed` |
| `computer_lab` | `available`, `busy`, `limited`, `unavailable` |
| `printer` | `available`, `out_of_order` |
| `cafeteria` | `open`, `busy`, `closed` |

All routes are mounted under authenticated `/api`; the server uses `req.user` and ignores user ids supplied by clients.

| Method & path | Access | Behavior |
|---|---|---|
| `GET /api/resources/:id/reports?offset=0` | user | 20 reports per page, newest first, with history, vote counts and caller's `myVote`; response has total `count`, `offset` and `hasMore`. Students do not see moderated reports; admins can. |
| `POST /api/resources/:id/reports` | user | Body `{ "condition": "busy", "comment": "..." }`; validates category, text and 10-minute per-user/resource cooldown; returns `201 { "report": ... }`. |
| `PUT /api/reports/:id/vote` | user | Body `{ "vote": "confirm" }` or `{ "vote": "dispute" }`; updates the caller's existing vote. Authors cannot vote on their own reports. |
| `PATCH /api/reports/:id/moderation` | admin | Body `{ "isHidden": true }` hides a report from students; `false` restores it. History remains stored. |

Report objects include `id`, `resourceId`, `reporterId`, `condition` (also returned as `status` for the existing detail page), `comment`, `reporterName`, `createdAt`, `confirmations`, `disputes`, `myVote` and `isHidden`. User text is rendered as text, never HTML.

Run `npm run db:seed-reports` after creating at least two accounts and one resource to add repeatable sample reports and votes. It does not create accounts or resources.

### Report/vote acceptance checklist

- Reject conditions inappropriate for a resource category.
- Reject unauthenticated submissions and ensure the session user is the reporter regardless of body `userId`.
- Reject duplicate reports inside 10 minutes; allow a report after the window.
- Reject malformed comments, invalid vote values, unknown ids and self-voting.
- Confirm a vote and change it to dispute and back; there must remain one vote row and counts must reflect its active choice.
- Verify students cannot moderate, admins can hide/restore, and report history remains stored.
- Verify markup in comments is displayed as literal text in the browser.

The resource detail page includes the report form, history, vote controls and admin moderation controls.

## 6. Reputation – owner: **Member 2** (implemented; scoring numbers still **PROPOSED**)

`GET /api/reputation/me` → `routes/reputation.routes.js` → `controllers/reputation.controller.js`. **No user id in the URL**: the server returns data for `req.user.id`.

```json
{ "userId": 1, "totalPoints": 5, "reportsSubmitted": 3, "confirmedReports": 2, "disputedReports": 1,
  "confirmationsReceived": 3, "disputesReceived": 1, "rank": 2,
  "recentContributions": [
    { "id": 1, "description": "Report confirmed by other students", "resourceName": "Engineering Computer Lab",
      "points": 5, "createdAt": "2026-11-11T19:00:00.000Z" } ],
  "rules": [ "You earn 1 point for every report you submit.", "..." ],
  "formulaStatus": "proposed" }
```

**Formula (proposed, configurable in `config/reputation.js` or `REPUTATION_*` env variables):**
`total = max(0, reports x 1 + confirmations received x 2 + disputes received x (-1))`

- Only **visible** reports count (a report hidden by an admin earns nothing). Points are always calculated from the `reports` and `votes` tables, never stored, so they cannot drift.
- You cannot vote on your own report (enforced by the votes controller), so you cannot farm points.
- `rank` is the leaderboard position (ties share a rank); `null` if the user has no visible report yet.

## 6b. Leaderboard

`GET /api/leaderboard` → top contributors (default 10, `REPUTATION_LEADERBOARD_SIZE`).

```json
{ "contributors": [ { "rank": 1, "userId": 3, "name": "Sara", "totalPoints": 9, "reportsSubmitted": 4, "confirmedReports": 3, "isYou": true } ],
  "rules": [ "..." ], "formulaStatus": "proposed" }
```
Only users with at least one visible report appear. Sorted by points, then confirmed reports, then name. Names are shown as text only (no e-mail).

Note: `GET /api/leaderboard` now ranks by these reputation points (the response still contains `confirmedReports` for each contributor).

## 7. Placeholders while others are not ready

The real routes now exist, so keep `USE_PLACEHOLDER_APIS=false`. With `USE_PLACEHOLDER_APIS=true` (only for a checkout where a route file is missing), `routes/placeholders.routes.js` serves **sample** answers for status, reports and reputation, each with `"placeholder": true` (the UI shows a "Sample data" badge). They disappear automatically when the real route file exists. They are not real features: nothing is stored and no votes exist. See `config/integrations.js`.

## 8. Proposed changes to share names (none applied silently)

- If Member 2/3 prefer different JSON names or status words, tell Member 1 – only `public/js/resource-detail.js` and `public/js/reputation.js` read these responses.
- Page URLs used by the navigation: `/resources`, `/resources/:id`, `/profile`, `/admin/resources`, `/login`, `/register`. Link to them; don't redefine them.
