# CMPS 278 Campus Pulse - specification compliance

Each numbered requirement of the project specs, where it is implemented, and how to demonstrate it.

| # | Requirement | Implemented in | Demonstrate |
|---|---|---|---|
| 1 | Responsive site, accessible menus, labelled fields, loading states, clear errors; cards become one column on phones | `public/css/style.css`, `js/main.js` (nav toggle, `aria-expanded`), `CP.ui.loading/error` | Resize the window to phone width on `/resources` |
| 2 | Register, log in/out, hashed passwords, server sessions, users + admins; visitor is redirected to sign in | `utils/password.js` (scrypt), `controllers/auth.controller.js`, `middleware/auth.js`, `data-auth="required"` pages | Open `/resources` logged out -> redirected; wrong password |
| 3 | 12+ seeded resources (study, labs, printers, cafeterias) with name, category, building, description, capacity, active; search + category filter | `database/seed.sql` (16 resources), `js/resources.js` | Search "library" + category Study Area |
| 4 | Resource details: info, estimated status, latest valid reports, reporting form | `public/pages/resource-detail.html`, `js/resource-detail.js` | Open a printer |
| 5 | Resource-specific condition + optional comment, server timestamp; reject invalid condition and a 2nd report within 10 minutes | `utils/report.validators.js` (`CONDITIONS_BY_CATEGORY`), `controllers/reports.controller.js` | Printer offers Available / Out of order; submit twice |
| 6 | Dashboard: active resources, active reports, resources with recent observations, favorable/unfavorable, a chart, Fetch updates | `public/pages/dashboard.html`, `js/dashboard.js`, `models/dashboard.model.js` (`overview`) | New report + "Refresh now" changes the counters |
| 7 | 120-minute expiry (history kept), newer reports weigh more, Unknown when no active report | `utils/estimateStatus.js`, `models/report.model.js` (history) | Report history vs current status |
| 8 | Confirm/dispute others' reports, one vote per user/report, changeable, totals, used in estimation | `controllers/reports.controller.js`, `votes UNIQUE(report_id,user_id)`, `estimateStatus.js` | Switch Confirm to Dispute, counts change at once |
| 9 | Recommendations: category, location or Any, category-relevant preference; ranked, every score explained, Unknown never favorable | `public/pages/recommendations.html`, `js/recommendations.js`, `routes/recommendations.routes.js` | Study areas + Quiet; read the explanation; Unknown has no score |
| 10 | Admin add/edit/deactivate resources and moderate reports; server-enforced roles | `routes/resources.routes.js`, `middleware/auth.js` (`requireAdmin`), `js/admin-resources.js` | Student gets 403 |
| 11 | ONE creative extension | **Contribution reputation**: `config/reputation.js`, `utils/reputation.js`, `/api/reputation/me`, `/api/leaderboard`, profile page, dashboard leaderboard | Profile points and leaderboard |
| 12 | HTML5/CSS3/JS/DOM/Fetch, Node + Express JSON APIs, MySQL, server validation, secure sessions, safe comment rendering; no React/Vue/Angular/Bootstrap | Whole project; `tests/unit/project-rules.test.js` enforces no `.html()`/innerHTML | `<script>` comment shows as text |
| 13 | Linked users/resources/reports/votes tables, PK/FK, uniqueness; schema + seed scripts | `database/schema.sql`, `database/seed.sql`, `npm run db:setup` | Show the schema |
| 14 | Acceptance cases: invalid login, unauthorized posting, invalid condition, duplicate report, self-vote, vote change, expiration + Unknown, correct recommendations | `tests/`, `docs/TEST_CHECKLIST.md`, `npm run db:seed-demo` | See `docs/PRESENTATION_GUIDE.md` |

## Deliverables
| Deliverable | Where |
|---|---|
| Online URL | Deploy with `docs/DEPLOYMENT.md`; write the URL in the README |
| Source ZIP + GitHub link (no node_modules, no credentials) | `.gitignore` excludes `.env` and `node_modules`; `.env.example` holds placeholders only |
| MySQL schema + seed files, README with install/config/run | `database/schema.sql`, `database/seed.sql`, `README.md` |
| Excel sheet: who did what | `docs/Contribution_Sheet.xlsx` (fill in the names and correct anything that is not true) |
| 15-20 minute recorded demonstration with all three members | Script in `docs/PRESENTATION_GUIDE.md` |

## Known differences from the examples in the spec
- The cafeteria example in requirement 5 mentions Short / Moderate / Long wait. Our cafeteria conditions are Open / Busy / Closed. They are still resource-specific and validated on the server. Changing them to wait times is possible but touches the status algorithm and tests.
