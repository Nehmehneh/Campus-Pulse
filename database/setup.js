'use strict';

/**
 * Creates the database, tables and sample data using the values in .env.
 *   npm run db:setup            -> schema.sql + seed.sql
 *   npm run db:setup -- --schema-only
 *
 * The SQL files use the database name `campus_pulse`; if DB_NAME in .env is
 * different, it is substituted here (DB_NAME is validated to letters, digits
 * and underscores, so it is safe to insert).
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { getConfig } = require('../config/env');

async function main() {
  const { db } = getConfig();
  const mysql = require('mysql2/promise'); // eslint-disable-line global-require
  const schemaOnly = process.argv.includes('--schema-only');

  const connection = await mysql.createConnection({
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    ...(db.ssl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
    multipleStatements: true, // only used here, to run our own trusted .sql files
  });

  const files = schemaOnly ? ['schema.sql'] : ['schema.sql', 'seed.sql'];
  try {
    for (const file of files) {
      const sql = fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/`campus_pulse`/g, `\`${db.database}\``);
      await connection.query(sql);
      console.log(`Ran ${file}`);
    }
    console.log(`Database "${db.database}" is ready.`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Database setup failed: ${error.code || error.message}`);
  process.exit(1);
});
