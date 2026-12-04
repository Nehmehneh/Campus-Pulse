# Host Campus Pulse online with Vercel and an online MySQL database

Vercel runs the website. It does **not** host MySQL, so you need a second free service for the database. Total time: about 30 minutes. This repo already contains `api/index.js`, `vercel.json` and `.vercelignore` for Vercel.

## Step 1 - Put the code on GitHub
1. Make sure `.env` is **not** in the repository (`git status` must not list it).
2. Push a branch, open a pull request and merge it into `main`.

## Step 2 - Create the online database
Use a MySQL-compatible service with a free plan. Two good options:

**Option A - TiDB Cloud Serverless (recommended: its certificate works without extra settings)**
1. Create an account at tidbcloud.com and create a **Serverless** cluster.
2. Open **Connect**, choose the **Public** endpoint, and generate/copy the password.
3. Write down: **Host**, **Port** (4000), **User** (it looks like `abc123.root`), **Password**.
4. The database name can be one you create (use `campus_pulse`) - the setup script in Step 3 creates it.

**Option B - Aiven for MySQL (free plan)**
1. Create the service, open its overview page and copy Host, Port, User, Password, Database name.
2. Download the **CA certificate** from the same page. You will paste it into `DB_SSL_CA` (see Step 5), with `\n` instead of line breaks.
3. Under allowed IP addresses, allow `0.0.0.0/0` (Vercel's addresses change).

For either provider the connection must allow access from anywhere, because Vercel's servers have no fixed address.

## Step 3 - Create the tables from your computer (once)
In the project folder, make a `.env` file with the online database values:
```
NODE_ENV=development
DB_HOST=<host from step 2>
DB_PORT=<port from step 2>
DB_USER=<user from step 2>
DB_PASSWORD=<password from step 2>
DB_NAME=campus_pulse
DB_SSL=true
SESSION_SECRET=any-long-random-text-at-least-32-characters
USE_PLACEHOLDER_APIS=false
```
(For Aiven also add `DB_SSL_CA=...`, and use the database name Aiven gave you, usually `defaultdb`.) Then run:
```
npm install
npm run db:setup        # tables + sample resources
npm run create-admin    # your admin account
npm run db:seed-demo    # optional: demo students, reports, leaderboard (never on a real public site)
```
If `db:setup` says it cannot create a database, create an empty database named like `DB_NAME` in the provider's page first and run it again.

## Step 4 - Create the Vercel project
1. Sign in at vercel.com with GitHub.
2. **Add New -> Project**, pick your repository, click **Import**.
3. Framework Preset: **Other**. Leave Build Command and Output Directory empty. Root Directory: the folder that contains `package.json` and `vercel.json`.
4. Do **not** click Deploy yet. Open **Environment Variables** first (Step 5).

## Step 5 - Add the environment variables in Vercel
Add each of these (Settings -> Environment Variables, for Production):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DB_HOST` | from Step 2 |
| `DB_PORT` | from Step 2 |
| `DB_USER` | from Step 2 |
| `DB_PASSWORD` | from Step 2 |
| `DB_NAME` | the same as in Step 3 |
| `DB_SSL` | `true` |
| `DB_SSL_CA` | only for Aiven: the CA text with `\n` for line breaks |
| `SESSION_SECRET` | a new long random text (32+ characters, different from your local one) |
| `TRUST_PROXY` | `1` |
| `COOKIE_SECURE` | `true` |
| `USE_PLACEHOLDER_APIS` | `false` |

These replace the `.env` file, which must never be uploaded to GitHub.

## Step 6 - Deploy and test
1. Click **Deploy**. When it finishes, open the link Vercel shows (`https://your-project.vercel.app`).
2. Check `https://your-project.vercel.app/healthz` shows `{"status":"ok"}`. That proves the website reaches the database.
3. Register a student, log in, open Resources, submit a report, check `/dashboard`, `/recommendations` and `/profile`.
4. Log in with the admin account and open `/admin/resources`.
5. Write the link in `README.md` (Live site).

## Step 7 - Updating the site later
Every time you merge a pull request into `main`, Vercel redeploys automatically. After changing environment variables, use **Deployments -> Redeploy**.

## If something goes wrong
| Problem | Fix |
|---|---|
| Page shows `SERVER_MISCONFIGURED` | A variable is missing or invalid. Open Vercel -> Logs; the message names it. |
| `/healthz` returns `unavailable` | Wrong host/user/password, `DB_SSL` not `true`, or the database does not allow outside connections. |
| `ER_ACCESS_DENIED_ERROR` | Wrong `DB_USER` or `DB_PASSWORD` (TiDB users include a prefix like `abc123.root`). |
| Certificate / self-signed errors (Aiven) | Add the CA text to `DB_SSL_CA`. |
| You log in but are logged out on the next page | `TRUST_PROXY` must be `1` and `COOKIE_SECURE` `true`, then redeploy. |
| Dashboard shows everything Unknown | Nobody reported in the last 120 minutes. Submit reports or run `npm run db:seed-demo` locally (it fills the online database). |
| First page after a pause is slow | Normal on the free plan: Vercel wakes the function up. |

## Limits to know
- The login-attempt limiter keeps its counters in memory, so on Vercel each server instance counts separately. It still slows attacks, but is weaker than on a single server.
- Keep the database free plan's connection limit in mind: this app uses at most 3 connections per running instance on Vercel.
