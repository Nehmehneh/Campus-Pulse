// Run on your computer only: node check-db.js   (do not commit this file)
require('dotenv').config();
const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  const [tables] = await c.query('SHOW TABLES');
  console.log('Tables:', tables.map((t) => Object.values(t)[0]).join(', '));
  for (const t of ['users', 'resources', 'reports', 'votes', 'sessions']) {
    try { const [[row]] = await c.query(`SELECT COUNT(*) AS n FROM \`${t}\``); console.log(`${t}: ${row.n} rows`); } catch (e) { console.log(`${t}: MISSING (${e.code})`); }
  }
  const [[v]] = await c.query('SELECT @@max_user_connections AS m');
  console.log('max_user_connections:', v.m);
  await c.end();
})().catch((e) => console.error('Failed:', e.code || e.message));
