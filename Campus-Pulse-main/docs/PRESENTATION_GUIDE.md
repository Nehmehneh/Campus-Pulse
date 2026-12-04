# Recorded demonstration (15-20 minutes, all three members)

The specs require a 15-20 minute recording with all three members. Record the **running app** (preferably the deployed URL) with your voice; no slides are needed.

## Setup (once, before recording)
1. `npm run db:setup`, then `npm run db:seed-demo` right before recording (reports older than 120 minutes become Unknown).
2. Two browser windows (or one normal + one private): a **student** (`demo.sara@campuspulse.test` / `DemoPass123`, and `demo.omar@campuspulse.test` as the second student) and an **admin** (create with `npm run create-admin`).
3. Browser 1920x1080, zoom 120%, notifications off. Record with OBS or Zoom; export MP4 and check the sound.
4. Each member introduces themselves at the start of their part and says which tasks they did.

## Running order (about 18 minutes)
| Time | Member | What to show | Spec |
|---|---|---|---|
| 0:00-1:00 | All | Project name, who does what, the deployed URL, the stack (Node/Express, MySQL, jQuery + Fetch, no frameworks) | 12 |
| 1:00-2:30 | 1 | Responsive layout: desktop, then phone width (menu toggle, cards in one column); labelled fields, loading and error states | 1 |
| 2:30-4:30 | 1 | Register, **invalid login** (wrong password, generic message), log in; visitor opening `/resources` is redirected to sign in; log out | 2, 14 |
| 4:30-6:00 | 1 | Directory (16 seeded resources), search "library" + Study Area, resource detail page | 3, 4 |
| 6:00-7:30 | 1 | **Admin functions**: add, edit, deactivate a resource; as a student call an admin action and show the 403; show the database schema (users, resources, reports, votes, keys) | 10, 13 |
| 7:30-9:30 | 2 | Submit a report (printer offers only printer conditions); **invalid condition** rejected; **duplicate** within 10 minutes rejected; **unauthorized** posting (logged out) rejected; comment with `<script>` shown as plain text | 5, 14 |
| 9:30-11:30 | 2 | Second student confirms; **self-vote** refused; **change vote** Confirm to Dispute and counts update at once; admin hides a report (history kept) | 8, 10, 14 |
| 11:30-13:00 | 2 | **Creative extension - contribution reputation**: points, rank, recent contributions on `/profile`, leaderboard; explain +1 / +2 / -1 and that points are calculated, not stored | 11 |
| 13:00-15:00 | 3 | Status algorithm on a short on-screen explanation: 120-minute expiry, newer outweighs older, votes count, **Unknown** when nothing active; show an old report in history but excluded from the current status | 7, 14 |
| 15:00-16:30 | 3 | Dashboard: active resources, active reports, recently observed resources, the conditions bars; submit a new report and "Refresh now" shows the change without reloading | 6 |
| 16:30-18:00 | 3 | **Recommendations** page: choose a resource type, a location or Any location, and the observation that matters (Quiet for study areas, Out of order for printers ...); show the ranking, the freshness and the explanation on each result; an Unknown resource has no score | 9, 14 |
| 18:00-19:00 | All | Tests passing (`npm test`), GitHub repository, contribution sheet, README, short closing | Deliverables |

## Acceptance cases checklist (spec 14) - tick each in the video
- [ ] Invalid login
- [ ] Unauthorized posting
- [ ] Invalid condition
- [ ] Duplicate report within 10 minutes
- [ ] Self-voting rejected
- [ ] Vote change
- [ ] Report expiration (visible in history, excluded from current score)
- [ ] Unknown status
- [ ] Correct recommendations

To show expiration without waiting 2 hours, use the demo data: the seed contains a report 80 minutes old; for a report older than 120 minutes, run `UPDATE reports SET created_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 121 MINUTE) WHERE id = <id>;` and refresh the dashboard.

## Tips
Say what you click ("I submit a report as Sara"). Keep the cursor visible, scroll slowly, prepare tabs in advance, and show failures on purpose. Stay under 20:00.
