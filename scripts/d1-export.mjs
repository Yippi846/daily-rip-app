// Downloads all online player data from a deployed Daily Rip worker through
// the authenticated /api/export route (needs the worker secret EXPORT_TOKEN).
//
// Usage:
//   EXPORT_TOKEN=<secret> node scripts/d1-export.mjs [baseUrl] [outFile]
// Example:
//   EXPORT_TOKEN=... node scripts/d1-export.mjs https://daily-rip-ivlhbq.freebuff.site d1-export.json
//
// The output file holds player names, password hashes and saves. Keep it out of
// git (it is in .gitignore) and delete it when the move is done.

import { writeFileSync } from 'node:fs';
import path from 'node:path';

const base = String(process.argv[2] || 'https://daily-rip-ivlhbq.freebuff.site').replace(/\/+$/, '');
const outFile = path.resolve(process.argv[3] || 'd1-export.json');
const token = process.env.EXPORT_TOKEN || '';
if (!token) {
  console.error('Set EXPORT_TOKEN to the worker export secret first.');
  process.exit(1);
}

let response;
try {
  response = await fetch(`${base}/api/export`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(60000),
  });
} catch (error) {
  console.error(`Could not reach ${base}/api/export: ${error.message}`);
  process.exit(1);
}
const text = await response.text();
let data = null;
try {
  data = JSON.parse(text);
} catch {
  // Handled below.
}
if (!response.ok || !data || data.ok !== true || !Array.isArray(data.tables)) {
  console.error(`Export failed (HTTP ${response.status}): ${(data && (data.message || data.error)) || text.slice(0, 200)}`);
  process.exit(1);
}

writeFileSync(outFile, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
console.log(`Saved ${outFile}`);
for (const table of data.tables) {
  console.log(`  ${table.name}: ${table.rows.length} rows`);
}
