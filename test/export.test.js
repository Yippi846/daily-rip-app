// Tests for moving the online data off one host: the authenticated /api/export
// route, the Cloudflare Worker entry and the SQL import builder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXPORT_PAGE_SIZE,
  exportDatabase,
  handleExportRequest,
  isExportableTable,
} from '../app/js/online-core.js';
import { ONLINE_SERVER, onlineBase } from '../app/js/online.js';
import worker from '../site/cloudflare-worker.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Small fake D1 that answers the export queries and holds named tables.
function fakeExportDb(tables) {
  const schemas = Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      `CREATE TABLE ${name} (${Object.keys(rows[0] || { id: 0 }).join(', ')})`,
    ]),
  );
  return {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async all() {
          if (sql.startsWith("SELECT name, sql FROM sqlite_master WHERE type = 'table'")) {
            return {
              results: Object.entries(schemas)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([name, schema]) => ({ name, sql: schema })),
            };
          }
          const pragma = sql.match(/^PRAGMA table_info\("(.+)"\)$/);
          if (pragma) {
            const rows = tables[pragma[1].replace(/""/g, '"')] || [];
            const columns = Object.keys(rows[0] || { id: 0 });
            return { results: columns.map((name) => ({ name })) };
          }
          const select = sql.match(/^SELECT \* FROM "(.+)" LIMIT \? OFFSET \?$/);
          if (select) {
            const rows = tables[select[1].replace(/""/g, '"')] || [];
            const [limit, offset] = stmt.args;
            return { results: rows.slice(offset, offset + limit) };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      };
      return stmt;
    },
  };
}

test('export skips private tables and reads every row in pages', async () => {
  assert.equal(isExportableTable('usernames'), true);
  assert.equal(isExportableTable('_cf_KV'), false);
  assert.equal(isExportableTable('_cf_something'), false);
  assert.equal(isExportableTable('sqlite_sequence'), false);
  assert.equal(isExportableTable('d1_migrations'), false);

  const big = Array.from({ length: EXPORT_PAGE_SIZE + 3 }, (_, i) => ({ name_key: `u${i}`, name: `U${i}` }));
  const db = fakeExportDb({
    usernames: big,
    progress: [{ name_key: 'ani', data: '{"coins":5}', updated_at: 10 }],
    rooms: [],
    _cf_KV: [{ key: 'x', value: 'secret' }],
  });
  const result = await exportDatabase(db, { now: 1234 });
  assert.equal(result.ok, true);
  assert.equal(result.exportedAt, 1234);
  const names = result.tables.map((table) => table.name);
  assert.deepEqual(names, ['progress', 'rooms', 'usernames']);
  const usernames = result.tables.find((table) => table.name === 'usernames');
  assert.equal(usernames.rows.length, EXPORT_PAGE_SIZE + 3);
  assert.deepEqual(usernames.columns, ['name_key', 'name']);
  assert.ok(usernames.sql.startsWith('CREATE TABLE usernames'));
  // An empty table still goes in the export with its column list.
  const rooms = result.tables.find((table) => table.name === 'rooms');
  assert.deepEqual(rooms.rows, []);
  assert.deepEqual(rooms.columns, ['id']);
});

test('export route needs the worker secret and the right token', async () => {
  const db = fakeExportDb({ usernames: [{ name_key: 'ani', name: 'Ani' }] });
  const call = (url, init, secret = 'top-secret') =>
    handleExportRequest(new Request(url, init), db, secret, { now: 55 });

  const noSecret = await call('https://daily-rip.example/api/export', {}, '');
  assert.equal(noSecret.status, 404);

  const missing = await call('https://daily-rip.example/api/export');
  assert.equal(missing.status, 401);
  assert.equal((await missing.json()).error, 'unauthorized');

  const wrong = await call('https://daily-rip.example/api/export', {
    headers: { Authorization: 'Bearer nope' },
  });
  assert.equal(wrong.status, 401);

  const post = await call('https://daily-rip.example/api/export', {
    method: 'POST',
    headers: { Authorization: 'Bearer top-secret' },
  });
  assert.equal(post.status, 404);

  const ok = await call('https://daily-rip.example/api/export', {
    headers: { Authorization: 'Bearer top-secret' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Cache-Control'), 'no-store');
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), null);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.equal(body.tables[0].rows[0].name, 'Ani');

  const noDb = await handleExportRequest(
    new Request('https://daily-rip.example/api/export', { headers: { Authorization: 'Bearer top-secret' } }),
    null,
    'top-secret',
  );
  assert.equal(noDb.status, 503);
});

test('Cloudflare Worker serves static assets and the online route, and has no export route', async () => {
  const db = fakeExportDb({ usernames: [{ name_key: 'ani', name: 'Ani' }] });
  const assetCalls = [];
  const env = {
    DB: db,
    EXPORT_TOKEN: 'top-secret',
    ASSETS: {
      async fetch(request) {
        assetCalls.push(new URL(request.url).pathname);
        return new Response('static', { status: 200 });
      },
    },
  };
  const home = await worker.fetch(new Request('https://daily-rip.ani.workers.dev/'), env);
  assert.equal(home.status, 200);
  assert.equal(await home.text(), 'static');
  assert.deepEqual(assetCalls, ['/']);

  const card = await worker.fetch(new Request('https://daily-rip.ani.workers.dev/images/cards/nibbles-sock-goblin.jpg'), env);
  assert.equal(card.status, 200);
  assert.deepEqual(assetCalls, ['/', '/images/cards/nibbles-sock-goblin.jpg']);

  // No export route on the Cloudflare Worker, even when EXPORT_TOKEN is set.
  const exportNoToken = await worker.fetch(new Request('https://daily-rip.ani.workers.dev/api/export'), env);
  assert.equal(exportNoToken.status, 404);
  assert.equal((await exportNoToken.json()).error, 'not_found');
  const exported = await worker.fetch(
    new Request('https://daily-rip.ani.workers.dev/api/export', { headers: { Authorization: 'Bearer top-secret' } }),
    env,
  );
  assert.equal(exported.status, 404);
  const exportBody = await exported.json();
  assert.equal(exportBody.ok, false);
  assert.equal(exportBody.tables, undefined);

  // No D1 binding: the online route answers with the plain "no service" message.
  const noDb = await worker.fetch(new Request('https://daily-rip.ani.workers.dev/api/health'), {
    ASSETS: env.ASSETS,
  });
  assert.equal(noDb.status, 503);
  assert.equal((await noDb.json()).error, 'no_service');
});

test('Freebuff backup Worker has no export route either', () => {
  // The backup Worker uses the Freebuff module names, so Node cannot import it.
  // Check its source instead: it must not route or mention the export route.
  const source = readFileSync(path.join(root, 'site/worker.js'), 'utf8');
  assert.doesNotMatch(source, /\/api\/export/);
  assert.doesNotMatch(source, /EXPORT_TOKEN/);
  assert.doesNotMatch(source, /handleExportRequest/);
  assert.match(source, /handleOnline\(request, env\.DB\)/);
});

test('the web app calls its own origin on any site; installed apps use the full address', () => {
  assert.equal(onlineBase('daily-rip-ivlhbq.freebuff.site'), '');
  assert.equal(onlineBase('daily-rip-ivlhbq-preview.freebuff.site'), '');
  assert.equal(onlineBase('daily-rip.ani.workers.dev'), '');
  assert.equal(onlineBase('cards.example.com'), '');
  assert.equal(onlineBase('dailyrip'), ONLINE_SERVER);
  assert.equal(onlineBase('localhost'), ONLINE_SERVER);
  assert.equal(onlineBase('127.0.0.1'), ONLINE_SERVER);
  assert.equal(onlineBase(''), ONLINE_SERVER);
  assert.equal(ONLINE_SERVER, 'https://daily-rip.daily-rip-5e3e69.workers.dev');
});

test('d1-import builds SQL that keeps quotes and empty values safe', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'daily-rip-import-'));
  const exportFile = path.join(dir, 'export.json');
  const sqlFile = path.join(dir, 'import.sql');
  const exportData = {
    ok: true,
    tables: [
      {
        name: 'usernames',
        sql: 'CREATE TABLE usernames (name_key TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL)',
        columns: ['name_key', 'name', 'created_at'],
        rows: [
          { name_key: 'ani', name: "Ani O'Connor", created_at: 100 },
          { name_key: 'bob', name: null, created_at: 200 },
        ],
      },
    ],
  };
  writeFileSync(exportFile, JSON.stringify(exportData));
  execFileSync('node', [path.join(root, 'scripts', 'd1-import.mjs'), exportFile, sqlFile], {
    cwd: root,
    encoding: 'utf8',
  });
  const sql = readFileSync(sqlFile, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS usernames/);
  assert.match(sql, /INSERT OR REPLACE INTO "usernames" \("name_key", "name", "created_at"\) VALUES \('ani', 'Ani O''Connor', 100\);/);
  assert.match(sql, /VALUES \('bob', NULL, 200\);/);
});
