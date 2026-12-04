# Demo outline (about 8 minutes)

Preparation: `npm run db:setup`, `npm run db:seed-demo` (right before the demo - reports older than 120 minutes expire), `npm start`.

| # | Who | Minutes | Show | Say |
|---|---|---|---|---|
| 1 | Member 1 | 1.5 | Register a new student, log in, open the directory, search and filter, open a detail page. Try `/admin/resources` as a student (blocked). | Passwords are hashed with scrypt, sessions live in MySQL, every query is parameterised. |
| 2 | Member 1 | 1 | Log in as admin, add and deactivate a resource. | Validation is repeated on the server; a duplicate gives a clear message. |
| 3 | Member 2 | 2 | On a resource: submit a report, see the status change. Log in as a second student and confirm it; try to vote on your own report (refused). | Conditions depend on the category; one report per 10 min per resource; hidden reports keep history. |
| 4 | Member 2 | 1 | `/profile`: points, rank, recent contributions, rules. | +1 report, +2 confirmation, -1 dispute, minimum 0 - a proposed rule we can change in one file. |
| 5 | Member 3 | 2 | `/dashboard`: the three counters and the conditions bars, click "Refresh now". Then `/recommendations`: pick Study areas + Quiet, read the explanation under each result. | Status uses only reports from the last 120 minutes, newer and confirmed reports weigh more. Unknown is never favorable. Closed/out-of-order are never recommended. |
| 6 | Member 3 | 0.5 | Leaderboard at the bottom of the dashboard. | Same formula as the profile page. |

Backup plan: if the network fails, run everything locally on `localhost`; screenshots of each page are in the slides.
Likely questions: *Why not store points?* (always correct, cannot be tampered with.) *What stops fake reports?* (login, rate window, votes, admin hiding.) *What if nobody reported?* (Unknown, shown honestly.)
