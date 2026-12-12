const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('direct-file preview data stays synchronized with the authoritative JSON', () => {
  const output = execFileSync(process.execPath, [path.join(__dirname, '../scripts/build-local-data.cjs'), '--check'], { encoding:'utf8' });
  assert(output.includes('matches both source JSON files'));
});
