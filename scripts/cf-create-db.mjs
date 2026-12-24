// Creates the D1 database for the Cloudflare Worker and saves its id in wrangler.jsonc.
// Run after the Cloudflare account is connected:  node scripts/cf-create-db.mjs
// It runs: npx --yes wrangler@4 d1 create daily-rip-online

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, 'wrangler.jsonc');
const config = JSON.parse(readFileSync(configPath, 'utf8'));
const entry = config.d1_databases && config.d1_databases[0];
if (!entry || entry.binding !== 'DB') {
  console.error('wrangler.jsonc has no DB binding.');
  process.exit(1);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const current = String(entry.database_id || '');
if (UUID.test(current) && !/^0{8}-/.test(current)) {
  console.log(`D1 database id is already set in wrangler.jsonc: ${current}`);
  process.exit(0);
}

let output = '';
try {
  output = execFileSync('npx', ['--yes', 'wrangler@4', 'd1', 'create', entry.database_name], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (error) {
  console.error(String(error.stdout || '') + String(error.stderr || '') || String(error));
  console.error('Could not create the D1 database. Check that wrangler is signed in to the Cloudflare account.');
  process.exit(1);
}

const match = output.match(UUID);
if (!match) {
  console.error(output);
  console.error('No database id in the wrangler output.');
  process.exit(1);
}
entry.database_id = match[0];
writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
console.log(`Created D1 database "${entry.database_name}" and saved its id in wrangler.jsonc: ${entry.database_id}`);
