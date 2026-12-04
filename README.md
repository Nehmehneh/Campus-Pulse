# Campus Pulse

**Live site:** _add the deployed URL here after following `docs/DEPLOYMENT.md`_ · **Repository:** _add the GitHub link here_

Campus Pulse lets university students find campus resources – study areas, computer labs, printers and cafeterias – and see their estimated current status. Administrators manage the resource list.

This repository contains Member 1's authentication/resource features and Member 2's report submission, report history, voting and moderation features. Member 3's status calculations, dashboard, recommendations and leaderboard remain separate work; see [docs/API.md](docs/API.md).

## Technologies

HTML5 · CSS3 (no framework) · **jQuery 3.6.1** (vendored in `public/js/vendor`, no CDN) for DOM, events, forms and AJAX · native **Fetch API** for reading data · Node.js · Express.js · MySQL · REST/JSON.

How jQuery and Fetch share the work: `CP.api.get()` (Fetch) loads data; `CP.api.send()` (`$.ajax`) submits forms and changes. Both are in `public/js/main.js`.

## Folder structure

```
server.js                 starts the server (loads .env, checks MySQL)
app.js                    builds the Express app (middleware order, routes, integrations)
config/                   env.js (validated settings) · db.js (MySQL pool) · session.js · constants.js
                          integrations.js (where Member 2/3 plug in)
middleware/               auth.js (login/admin guards) · security.js (headers, CSRF) · rateLimit.js · errorHandler.js
routes/                   auth · resources · pages (HTML, guarded) · placeholders (sample APIs)
controllers/              auth.controller.js · resources.controller.js
models/                   user.model.js · resource.model.js (all SQL, parameterised)  [added folder]
utils/                    validators.js (server validation) · password.js (scrypt) · httpError.js · asyncHandler.js
database/                 schema.sql · seed.sql · setup.js · create-admin.js
public/css/style.css      all styling, responsive
public/js/                main.js (shared) · auth.js · resources.js · resource-detail.js · admin.js
                          profile.js · reputation.js · vendor/jquery.min.js
public/pages/             login · register · resources · resource-detail · profile · admin-resources · 403 · 404
public/img/favicon.svg
tests/                    unit/ · frontend/ (Playwright) · integration/ · helpers/ · run.js
docs/API.md               endpoints, JSON shapes, database fields, integration contract
.env.example · .gitignore · package.json
```

Differences from the suggested layout, and why: added `models/` (keeps SQL out of controllers), `app.js` (separates app creation from listening), extra page scripts `resource-detail.js`, `admin.js`, `profile.js` (one file per page instead of one large `resources.js`). HTML pages are **not** served as static files; `routes/pages.routes.js` sends them so the server can check login/admin rights first.

## Setup

Requirements: Node.js 18.11+ and MySQL 8 (or MariaDB 10.5+).

```bash
npm install
cp .env.example .env          # Windows: copy .env.example .env
```

Edit `.env`: set `DB_USER`, `DB_PASSWORD`, `DB_NAME` and a random `SESSION_SECRET` (the file shows the command that generates one). `.env` is ignored by Git – never commit it.

### Create the database

Either let the project do it (uses `.env`; the MySQL user needs the right to create databases):

```bash
npm run db:setup              # schema.sql + seed.sql
```

or run the files yourself:

```bash
mysql -u YOUR_USER -p < database/schema.sql
mysql -u YOUR_USER -p < database/seed.sql
```

`seed.sql` adds 16 sample resources (study areas, computer labs, printers, cafeterias) and can be re-run safely. It creates **no user accounts**.

### Create an administrator

```bash
npm run create-admin          # asks for name, e-mail and password
```

Students register themselves at `/register`. Registration can never create an admin.

### Run

```bash
npm start                     # or: npm run dev  (restarts on file changes)
```

Open <http://localhost:3000>. The report API is live. Set `USE_PLACEHOLDER_APIS=true` in `.env` only for clearly-labelled **sample** status and reputation responses while those features are pending.

## Tests

```bash
npm test                      # unit tests (no database needed)
npx playwright install chromium   # once
npm run test:frontend         # browser tests: real pages + in-memory mock API
npm run test:integration      # real server + MySQL; see header of tests/integration/api.test.js
```

## What Member 1 implemented

- Express project, MySQL pool, `.env` configuration (the server refuses to start with missing or weak settings).
- `users`, `resources`, `sessions` tables with keys and constraints; schema and seed files.
- Register, login, logout; scrypt password hashing; MySQL-backed server sessions (HttpOnly, SameSite=Lax cookies, id regenerated on login); roles `student` / `admin`; guards for pages and APIs; login rate limit.
- Shared layout: role-aware navigation, responsive CSS, loading / success / error messages.
- Resource directory with search, category filter, clear filters, empty / loading / error states; resource detail page.
- Admin page: add, edit, deactivate / reactivate with server-side validation.
- Security: server validation, parameterised SQL, CSRF guard, CSP (no inline scripts), `Cache-Control: no-store` on API, safe text rendering (no `.html()` with data – enforced by a test), generic error messages.
- Reputation section on `/profile` (display only).

**Other member work:** Member 2's reports, votes, moderation and **contribution reputation** and Member 3's status calculation (120-minute expiry), **dashboard**, **recommendations** and **leaderboard** are all implemented in this checkout.

## Contribution reputation (extension feature)

Students earn points for useful reports. Proposed rule (change it in `config/reputation.js` or with `REPUTATION_*` variables in `.env`):
**+1** per visible report, **+2** for each confirmation your report receives, **-1** for each dispute, never below 0. Hidden reports earn nothing and nobody can vote on their own report. Points are calculated from the `reports` and `votes` tables, never stored.

- `GET /api/reputation/me` - your points, rank, counters, recent contributions (shown on `/profile`).
- `GET /api/leaderboard` - top contributors (shown on `/dashboard`).

## Dashboard and recommendations (Member 3)

- `/dashboard`: active resources, active reports, recently observed resources, a bar summary of conditions (favorable / mixed / unfavorable / unknown), favorable places, all resources with their status, the top contributors, and an automatic refresh every minute (or "Refresh now").
- `/recommendations`: choose a resource type, a building or "Any location", and an observation that matters (for study areas: quiet, busy, crowded, closed; for printers: available, out of order ...). Results are ranked by observation match and report freshness, every result explains its score, and Unknown resources get no score.
- `/resources` shows the live status of every resource on its card.

Endpoints: `GET /api/dashboard`, `GET /api/recommendations`. Details in [docs/API.md](docs/API.md).

## Demo data

```
npm run db:setup        # tables + sample resources
npm run db:seed-demo    # 3 demo students, fresh reports and votes (re-run before each demo: reports expire after 120 min)
```
Demo logins: `demo.sara@campuspulse.test`, `demo.omar@campuspulse.test`, `demo.lina@campuspulse.test` - password `DemoPass123`. Never run the demo seed on a public production site.

## Deployment and demo

See [docs/DEPLOYMENT_VERCEL.md](docs/DEPLOYMENT_VERCEL.md) (Vercel + online MySQL, step by step), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/DEMO_OUTLINE.md](docs/DEMO_OUTLINE.md), [docs/PRESENTATION_GUIDE.md](docs/PRESENTATION_GUIDE.md) and [docs/TEST_CHECKLIST.md](docs/TEST_CHECKLIST.md) and [docs/SPEC_COMPLIANCE.md](docs/SPEC_COMPLIANCE.md). The contribution sheet is `docs/Contribution_Sheet.xlsx`.

## Member 1 API endpoints

| Endpoint | Access |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | public |
| `POST /api/auth/logout`, `GET /api/auth/me` | session |
| `GET /api/resources/categories`, `GET /api/resources`, `GET /api/resources/:id` | logged in |
| `POST /api/resources`, `PUT /api/resources/:id`, `PATCH /api/resources/:id/deactivate`, `PATCH /api/resources/:id/activate` | admin |

Pages: `/login`, `/register`, `/resources`, `/resources/:id`, `/profile`, `/dashboard`, `/recommendations`, `/admin/resources`. Full request/response formats: [docs/API.md](docs/API.md).

## Member 2 reports and votes

The Member 2 router adds authenticated report submission/history, confirm/dispute votes, and admin-only report moderation. Resource conditions are checked server-side against the resource category, comments are limited to 500 characters, and a user can submit at most one report for a resource per 10-minute window. Votes are unique per user/report and can be changed. Report history is retained even when an admin hides a report from student views.

See [docs/API.md](docs/API.md) for request and response details, condition values, and the acceptance checklist. After creating at least two accounts and one resource, `npm run db:seed-reports` adds repeatable demonstration reports/votes.

## Integration guide for Members 2 and 3

Create your router file with the name listed in `config/integrations.js` (e.g. `routes/status.routes.js`), export an Express `Router`, and define paths relative to `/api` (e.g. `router.get('/resources/:id/status', …)`). `app.js` mounts it automatically behind login protection; the user is `req.user`. No change to `app.js` is needed.
