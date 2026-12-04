'use strict';

/** Add repeatable demonstration reports/votes after database/setup.js has run. */
require('dotenv').config();
const db = require('../config/db');

const EXAMPLES = {
  study_area: ['quiet', 'busy'],
  computer_lab: ['available', 'limited'],
  printer: ['available', 'out_of_order'],
  cafeteria: ['open', 'busy'],
};

function seed() {
  return Promise.all([
    db.query('SELECT id FROM users ORDER BY id LIMIT 2'),
    db.query('SELECT id, category FROM resources WHERE is_active = 1 ORDER BY id LIMIT 2'),
  ]).then(([users, resources]) => {
    if (users.length < 2 || resources.length < 1) {
      throw new Error('Create at least two users and one active resource before seeding report examples.');
    }

    const reportTasks = resources.map((resource, index) => {
      const owner = users[index % users.length].id;
      const condition = EXAMPLES[resource.category][index % 2];
      const marker = `[demo-report-${resource.id}-${owner}]`;
      return db.query('SELECT id FROM reports WHERE user_id = ? AND resource_id = ? AND comment = ? LIMIT 1', [owner, resource.id, marker])
        .then((found) => {
          if (found[0]) {
            return db.query('UPDATE reports SET `condition` = ? WHERE id = ?', [condition, found[0].id])
              .then(() => found[0].id);
          }
          return db.query('INSERT INTO reports (resource_id, user_id, `condition`, comment) VALUES (?, ?, ?, ?)', [resource.id, owner, condition, `${marker} Seeded example for demonstrating report history and voting.`])
            .then((result) => result.insertId);
        }).then((reportId) => ({ id: reportId, owner }));
    });

    return Promise.all(reportTasks).then((reportIds) => {
      const voter = users[0].id === reportIds[0].owner ? users[1].id : users[0].id;
      return db.query("INSERT INTO votes (report_id, user_id, vote) VALUES (?, ?, 'confirm') ON DUPLICATE KEY UPDATE vote = VALUES(vote)", [reportIds[0].id, voter]);
    }).then(() => {
      console.log(`Seeded ${reportIds.length} repeatable demonstration report(s).`);
    });
  });
}

seed().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => db.close());
