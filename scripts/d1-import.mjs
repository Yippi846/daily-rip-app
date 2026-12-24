// Builds SQL from a Daily Rip export file (scripts/d1-export.mjs) and can load it
// into the Cloudflare D1 database with Wrangler.
//
// Usage:
//   node scripts/d1-import.mjs [exportFile] [sqlFile] [--run]
// Example:
//   node scripts/d1-import.mjs d1-export.json d1-import.sql --run
//
// Without --run it only writes the SQL file and prints the Wrangler command.
// It skips _cf_KV and private tables, like the export route does.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const run = args.includes('--run');
const files = args.filter((arg) => !arg.startsWith('--'));
const exportFile = path.resolve(files[0] || 'd1-export.json');
const sqlFile = path.resolve(files[1] || 'd1-import.sql');

function quoteName(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function sqlValue(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}

let data;
try {
  data = JSON.parse(readFileSync(exportFile, 'utf8'));
} catch (error) {
  console.error(`Could not read ${exportFile}: ${error.message}`);
  process.exit(1);
}
if (!data || data.ok !== true || !Array.isArray(data.tables)) {
  console.error(`${exportFile} is not a Daily Rip export file.`);
  process.exit(1);
}

const lines = ['-- Daily Rip online data. Load with: npx --yes wrangler@4 d1 execute daily-rip-online --remote --file=d1-import.sql'];
let total = 0;
for (const table of data.tables) {
  if (!table || !table.name) continue;
  const name = quoteName(table.name);
  if (table.sql) {
    const create = String(table.sql).replace(/^CREATE TABLE\s+/i, 'CREATE TABLE IF NOT EXISTS ');
    lines.push(`${create.replace(/;?\s*$/, '')};`);
  }
  const columns = Array.isArray(table.columns) && table.columns.length > 0
    ? table.columns
    : table.rows[0]
      ? Object.keys(table.rows[0])
      : [];
  if (columns.length === 0) continue;
  const columnList = columns.map(quoteName).join(', ');
  for (const row of table.rows || []) {
    const values = columns.map((column) => sqlValue(row[column])).join(', ');
    lines.push(`INSERT OR REPLACE INTO ${name} (${columnList}) VALUES (${values});`);
    total += 1;
  }
}
writeFileSync(sqlFile, lines.join('\n') + '\n');
console.log(`Wrote ${sqlFile} (${data.tables.length} tables, ${total} rows).`);

if (!run) {
  console.log(`Load it with: npx --yes wrangler@4 d1 execute daily-rip-online --remote --file=${path.basename(sqlFile)}`);
  process.exit(0);
}

let databaseName = 'daily-rip-online';
try {
  const config = JSON.parse(readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'));
  databaseName = (config.d1_databases && config.d1_databases[0] && config.d1_databases[0].database_name) || databaseName;
} catch {
  // Use the default name.
}
try {
  execFileSync(
    'npx',
    ['--yes', 'wrangler@4', 'd1', 'execute', databaseName, '--remote', `--file=${sqlFile}`, '--yes'],
    { cwd: root, stdio: 'inherit', timeout: 240000 },
  );
} catch {
  console.error('Wrangler could not load the SQL file. Check the sign-in and the D1 id in wrangler.jsonc.');
  process.exit(1);
}
