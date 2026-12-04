'use strict';

/**
 * Test runner:  node tests/run.js <unit|frontend|integration>
 * Uses Node's built-in test runner (node:test) - no extra test framework needed.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const suite = process.argv[2];
const dir = path.join(__dirname, suite || '');
if (!suite || !['unit', 'frontend', 'integration'].includes(suite) || !fs.existsSync(dir)) {
  console.error('Usage: node tests/run.js <unit|frontend|integration>');
  process.exit(2);
}

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.js')).sort().map((f) => path.join(dir, f));
if (files.length === 0) {
  console.error(`No test files found in tests/${suite}`);
  process.exit(2);
}

const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { stdio: 'inherit' });
process.exit(result.status === null ? 1 : result.status);
