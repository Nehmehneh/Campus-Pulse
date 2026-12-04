# Deployment guide

Campus Pulse is a Node.js + MySQL app. Any host that runs Node 18+ and offers a MySQL database works (Render, Railway, a VPS, ...). The steps are the same everywhere.

## 1. Prepare
1. Push the repository to GitHub. `.env` and `node_modules` must NOT be committed (they are in `.gitignore`).
2. Create a managed MySQL 8 database and note host, port, user, password, database name. If the provider requires encryption, you will set `DB_SSL=true`.

## 2. Environment variables (set them in the host's dashboard, never in the code)
| Variable | Production value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | given by the host (often automatic) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | from your MySQL provider |
| `DB_SSL` | `true` if the provider requires TLS |
| `SESSION_SECRET` | 48+ random characters: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `TRUST_PROXY` | `1` (the host terminates HTTPS in front of Node) |
| `COOKIE_SECURE` | `true` (default in production) |
| `USE_PLACEHOLDER_APIS` | `false` |
| `REPUTATION_*` | optional, only to change the scoring |

## 3. Build and start
- Build command: `npm install --omit=dev`
- Start command: `npm start`

## 4. Create the tables and the first admin (once)
Run these in the host's shell (or locally with the production variables exported):
```
npm run db:setup
npm run create-admin
```
`db:setup` creates the tables and sample resources. Do **not** run `db:seed-demo` on a public site (it creates accounts with a known password); use it locally for the demo.

If your provider does not allow `CREATE DATABASE`, create an empty database in its dashboard with the same name as `DB_NAME` first; the setup script then only creates the tables (`CREATE DATABASE IF NOT EXISTS` is harmless when it already exists).

## 5. Verify online (checklist)
- [ ] The site opens over `https://`, `/healthz` returns `{"status":"ok"}` (database reachable) and `/login` loads.
- [ ] Register a student, log out, log in again (the cookie must be `Secure` + `HttpOnly`).
- [ ] `/resources` lists resources; a resource detail page opens.
- [ ] A student can submit a report; the status changes; another student can confirm it.
- [ ] `/profile` shows points and `/dashboard` shows the counters, conditions and leaderboard, and `/recommendations` ranks places.
- [ ] Admin can add/edit/deactivate a resource and hide a report; a student cannot open `/admin/resources`.
- [ ] An unlogged visitor gets `401` from `/api/resources`.

## 6. Troubleshooting
- Server refuses to start: the message lists the missing or weak environment variables.
- Login works but the user is logged out on the next request: set `TRUST_PROXY=1` (and keep `COOKIE_SECURE=true` only on HTTPS).
- `ER_ACCESS_DENIED` / connection reset: check the DB credentials and `DB_SSL`.

## 7. Ready-made files in this repo
- `render.yaml` - one-click Blueprint for Render (web service; create the MySQL database on a provider such as Aiven, Railway or PlanetScale-compatible MySQL, then fill the `DB_*` variables).
- `Dockerfile` + `.dockerignore` - run anywhere Docker runs: `docker build -t campus-pulse .` then `docker run -p 3000:3000 --env-file .env campus-pulse`.
- Health check path: `/healthz`.
