// Run once on your computer: node free-connections.js
// Closes old/stuck connections of your database user so the free plan's limit of 5 is free again.
require('dotenv').config();
const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  const [[me]] = await c.query('SELECT CONNECTION_ID() AS id');
  const [rows] = await c.query('SHOW PROCESSLIST');
  let killed = 0;
  for (const r of rows) {
    if (r.Id === me.id) continue;
    try { await c.query(`KILL ${Number(r.Id)}`); killed += 1; } catch (e) { /* already gone */ }
  }
  console.log(`Open connections found: ${rows.length}. Closed: ${killed}.`);
  await c.end();
})().catch((e) => console.error('Failed:', e.code || e.message));
