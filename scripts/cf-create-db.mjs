// Makes sure the D1 database for the Cloudflare Worker exists and saves its id
// in wrangler.jsonc.
//
// Run locally:  node scripts/cf-create-db.mjs   (wrangler signed in, or
//               CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID set)
// Run in CI:    the "Deploy Cloudflare Worker" workflow runs this with the
//               repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
//
// It looks for a database with the name in wrangler.jsonc (wrangler d1 list).
// When the database does not exist, it creates it (wrangler d1 create).
// The database id is not a secret; it is written to wrangler.jsonc for deploy.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, 'wrangler.jsonc');
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// wrangler.jsonc may hold // and /* */ comments. Remove them, but keep strings
// (and anything inside them) as they are.
function parseJsonc(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
      out += '\n';
    } else if (ch === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      i += 1;
    } else {
      out += ch;
    }
  }
  return JSON.parse(out);
}

let config;
try {
  config = parseJsonc(readFileSync(configPath, 'utf8'));
} catch (error) {
  console.error(`Could not read wrangler.jsonc: ${error.message}`);
  process.exit(1);
}
const entry = config.d1_databases && config.d1_databases[0];
if (!entry || entry.binding !== 'DB' || !entry.database_name) {
  console.error('wrangler.jsonc has no DB binding with a database_name.');
  process.exit(1);
}
const databaseName = entry.database_name;

const current = String(entry.database_id || '');
if (UUID.test(current) && !/^0{8}-/.test(current)) {
  console.log(`D1 database id is already set in wrangler.jsonc: ${current}`);
  process.exit(0);
}

function wrangler(args) {
  try {
    const stdout = execFileSync('npx', ['--yes', 'wrangler@4', ...args], {
      cwd: root,
      encoding: 'utf8',
      timeout: 180000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
    return { ok: true, output: stdout };
  } catch (error) {
    return { ok: false, output: `${String(error.stdout || '')}${String(error.stderr || '')}` };
  }
}

// 1. Find an existing database with this name.
const list = wrangler(['d1', 'list', '--json']);
let databaseId = '';
if (list.ok) {
  try {
    const parsed = JSON.parse(list.output);
    const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed.result) ? parsed.result : [];
    const match = rows.find((row) => row && (row.name === databaseName || row.database_name === databaseName));
    if (match) databaseId = String(match.uuid || match.database_id || match.id || '');
  } catch {
    // Not JSON: fall through to create.
  }
  if (databaseId && !UUID.test(databaseId)) databaseId = '';
}

// 2. Not there yet: create it.
if (!databaseId) {
  console.log(`D1 database "${databaseName}" not found. Creating it...`);
  const created = wrangler(['d1', 'create', databaseName]);
  const match = created.output.match(UUID);
  if (!created.ok || !match) {
    console.error(created.output.trim());
    console.error('');
    console.error(`Could not list or create the D1 database "${databaseName}".`);
    console.error('Check CLOUDFLARE_API_TOKEN (needs "Edit Cloudflare Workers" and Account -> D1 -> Edit) and CLOUDFLARE_ACCOUNT_ID.');
    process.exit(1);
  }
  databaseId = match[0];
}

entry.database_id = databaseId;
writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
console.log(`D1 database "${databaseName}" is ready. Id saved in wrangler.jsonc: ${databaseId}`);
