'use strict';

/**
 * Demo data for the dashboard, recommendations, leaderboard and reputation.
 * Run AFTER database/setup.js:   npm run db:seed-demo
 *
 * - Creates three demo students (demo.sara / demo.omar / demo.lina @campuspulse.test).
 * - Re-creates the "[demo-seed]" reports every time with FRESH timestamps, because
 *   reports older than 120 minutes no longer count. Run it again before a demo.
 * - Safe to run many times; it never touches real users' reports.
 */
require('dotenv').config();
const db = require('../config/db');
const { hashPassword } = require('../utils/password');

const DEMO_PASSWORD = 'DemoPass123';
const MARKER = '[demo-seed]';
const USERS = [
  ['Sara Demo', 'demo.sara@campuspulse.test'],
  ['Omar Demo', 'demo.omar@campuspulse.test'],
  ['Lina Demo', 'demo.lina@campuspulse.test'],
];
// [resource index, user index, condition by category, minutes ago, voters who confirm, voters who dispute]
const PLAN = [
  [0, 0, { study_area: 'quiet', computer_lab: 'available', printer: 'available', cafeteria: 'open' }, 8, [1, 2], []],
  [1, 1, { study_area: 'busy', computer_lab: 'limited', printer: 'out_of_order', cafeteria: 'busy' }, 25, [0], [2]],
  [2, 2, { study_area: 'quiet', computer_lab: 'available', printer: 'available', cafeteria: 'open' }, 50, [0], []],
  [3, 0, { study_area: 'crowded', computer_lab: 'busy', printer: 'available', cafeteria: 'busy' }, 80, [], [1]],
  [4, 1, { study_area: 'closed', computer_lab: 'unavailable', printer: 'out_of_order', cafeteria: 'closed' }, 15, [2], []],
];

async function ensureUser(name, email, hash) {
  const found = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (found[0]) return found[0].id;
  const result = await db.query("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'student')", [name, email, hash]);
  return result.insertId;
}

async function main() {
  const resources = await db.query('SELECT id, category FROM resources WHERE is_active = 1 ORDER BY id LIMIT 5');
  if (resources.length === 0) throw new Error('No active resources. Run "npm run db:setup" first (it loads the sample resources).');

  const hash = await hashPassword(DEMO_PASSWORD);
  const userIds = [];
  for (const [name, email] of USERS) userIds.push(await ensureUser(name, email, hash));

  await db.query('DELETE FROM reports WHERE comment LIKE ?', [`${MARKER}%`]); // votes are removed by ON DELETE CASCADE

  let reports = 0;
  let votes = 0;
  for (const [resourceIndex, userIndex, conditions, minutesAgo, confirmers, disputers] of PLAN) {
    const resource = resources[resourceIndex];
    if (!resource) continue;
    const result = await db.query(
      'INSERT INTO reports (resource_id, user_id, `condition`, comment, created_at) VALUES (?, ?, ?, ?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? MINUTE))',
      [resource.id, userIds[userIndex], conditions[resource.category], `${MARKER} Demo report`, minutesAgo],
    );
    reports += 1;
    const cast = [...confirmers.map((i) => [i, 'confirm']), ...disputers.map((i) => [i, 'dispute'])];
    for (const [voterIndex, vote] of cast) {
      if (voterIndex === userIndex) continue; // nobody votes on their own report
      await db.query('INSERT INTO votes (report_id, user_id, vote) VALUES (?, ?, ?)', [result.insertId, userIds[voterIndex], vote]);
      votes += 1;
    }
  }
  console.log(`Demo data ready: ${reports} reports and ${votes} votes (fresh timestamps).`);
  console.log(`Demo logins: ${USERS.map((u) => u[1]).join(', ')}  password: ${DEMO_PASSWORD}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => db.close());
