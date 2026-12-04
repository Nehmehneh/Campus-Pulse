CAMPUS PULSE - VERCEL + ONLINE MYSQL: FILES AND ORDER

A) FILES FOR GITHUB (folder deploy-files/, same paths as in your repo)
   Copy each one into your repo, replacing the old version, then commit to main:
   api/index.js            Vercel entry point (NEW - was missing on GitHub)
   vercel.json             Routes every request to api/index.js (NEW)
   .vercelignore           Keeps tests/docs out of the upload (NEW, dot-file)
   app.js                  Exports a handler Vercel accepts
   config/db.js            Small pool + idle-connection cleanup (free DB allows 5 connections)
   config/session.js       Sessions share the same pool on Vercel
   config/dbSsl.js, config/env.js, config/constants.js
   server.js, package.json
   database/*.sql, setup.js, create-admin.js, seed-demo.js
   .env.example            Template only. NEVER commit the real .env
   docs/DEPLOYMENT_VERCEL.md   Full guide

   Tip: dot-files (.vercelignore, .env.example) and folders are skipped by GitHub's
   "upload files" page. Check on GitHub that api/ and the dot-files are really there.

B) FILES FOR YOUR COMPUTER ONLY (folder local-tools-do-not-commit/)
   check-db.js            node check-db.js          -> shows tables, row counts, connection limit
   free-connections.js    node free-connections.js  -> closes stuck connections (when the site says "Too many connections")
   Put them next to package.json. Do not commit them. Delete when finished.

C) ONE-TIME DATABASE SETUP (from your computer, with a local .env)
   .env values (from the Clever Cloud add-on page):
     DB_HOST, DB_PORT=3306, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL=false, SESSION_SECRET=<long random>
   npm install
   npm run db:setup          creates tables + 16 sample resources
   npm run create-admin      creates the admin account
   npm run db:seed-demo      optional demo users/reports

D) VERCEL (Settings -> Environment Variables, Production)
   NODE_ENV=production
   DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME   (same as .env)
   DB_SSL=false
   SESSION_SECRET=<a different long random text>
   TRUST_PROXY=1
   COOKIE_SECURE=true
   USE_PLACEHOLDER_APIS=false
   Framework Preset: Other. Build command: empty.
   After changing variables or files: Deployments -> top one -> Redeploy.

E) CHECK
   https://<your-site>.vercel.app/healthz  ->  {"status":"ok"}
