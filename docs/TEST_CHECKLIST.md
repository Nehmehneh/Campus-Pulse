# Acceptance test checklist

Automated: `npm test` (96 unit tests, no database needed) and `npm run test:frontend` (38 browser tests, needs `npx playwright install chromium`). Manual steps below are for the final check on the running app (`npm run db:setup`, `npm run db:seed-demo`, `npm start`).

## Member 1 - accounts and resources
| Check | Expected | Automated |
|---|---|---|
| Register with a weak password / bad e-mail / mismatching confirmation | Field errors, no account | yes |
| Register an existing e-mail | `409`, generic message | yes |
| Login with a wrong password | Generic "invalid e-mail or password" | yes |
| Open `/resources` or `/api/resources` logged out | Redirect / `401` | yes |
| Student opens `/admin/resources` or calls admin APIs | `403` | yes |
| Search + category filter + clear filters | List updates | yes |
| Admin adds, edits, deactivates a resource; duplicate name+building | Saved; duplicate gives `409` | yes |
| Comment with `<script>` / `<img onerror>` | Shown as plain text | yes |

## Member 2 - reports, votes, reputation
| Check | Expected | Automated |
|---|---|---|
| Condition not allowed for the category (e.g. `open` for a printer) | `400` | yes |
| Report while logged out | `401` | yes |
| Second report for the same resource within 10 minutes | Rejected | yes |
| Vote on your own report | Rejected | yes |
| Change a vote | One vote row, updated | yes |
| Student hides a report | `403` | yes |
| Hidden report keeps history for admin, earns no points | Yes | yes |
| Points: +1 report, +2 confirmation, -1 dispute, min 0 | Matches `/profile` and leaderboard | yes |
| `/api/reputation/me` ignores any user id in the URL or query | Always the logged-in user | yes |

## Member 3 - status, dashboard, recommendations
| Check | Expected | Automated |
|---|---|---|
| Report older than 120 minutes | Does not change current status, still in history (marked "Expired") | yes (estimate) |
| Newer report vs older report | Newer weighs more | yes |
| Confirmations / disputes | Change the estimate | yes |
| No active report | Status Unknown, not favorable, no recommendation score | partly |
| Dashboard counters: resources, active reports, recently observed | Match the data | manual |
| Conditions bars: favorable / mixed / unfavorable / unknown | Add up to the number of resources | manual |
| Recommendation form (type, location or Any, observation) | Ranked list, each result explained, Unknown last | manual |
| Refresh now / automatic refresh every minute; server error | Old data kept + message | manual |

## Deployment
Follow the checklist in `docs/DEPLOYMENT.md` section 5 on the live site. `/healthz` must return `{"status":"ok"}`.
