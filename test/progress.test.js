import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIAL_CARD_IDS } from '../app/js/cards.js';
import {
  defaultProfile,
  mergeProfiles,
  normalizeProfile,
  openRipForProfile,
  recordBattle,
  totalCards,
} from '../app/js/profile.js';
import {
  claimUsername,
  d1Store,
  getAccountProgress,
  handleOnlineRequest,
  memoryStore,
  saveAccountProgress,
  signInAccount,
  signUpAccount,
} from '../app/js/online-core.js';
import { createOnlineClient } from '../app/js/online.js';
import {
  PENDING_PROGRESS_KEY,
  clearPendingProgress,
  loadPendingProgress,
  savePendingProgress,
} from '../app/js/auth.js';
import { memoryStorage } from '../app/js/storage.js';
import { seededRng } from './helpers.js';

const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);
const PASSWORD = 'queen1977!';

function profileWith(overrides = {}) {
  return normalizeProfile({ ...defaultProfile(), ...overrides });
}

test('mergeProfiles keeps progress from both saves without going backwards', () => {
  const left = profileWith({
    name: 'Ani',
    coins: 50,
    extraRips: 1,
    lastRipDay: '2026-06-01',
    collection: { 'nibbles-sock-goblin': 2, 'mochi-moth': 1 },
    record: { wins: 4, losses: 1, streak: 2, bestStreak: 3 },
  });
  const right = profileWith({
    coins: 25,
    extraRips: 3,
    lastRipDay: '2026-05-31',
    collection: { 'nibbles-sock-goblin': 1, 'pebble-penguin': 3 },
    record: { wins: 2, losses: 3, streak: 0, bestStreak: 2 },
  });
  const merged = mergeProfiles(left, right);
  assert.equal(merged.name, 'Ani');
  assert.equal(merged.coins, 50);
  assert.equal(merged.extraRips, 3);
  assert.equal(merged.lastRipDay, '2026-06-01');
  assert.equal(merged.collection['nibbles-sock-goblin'], 2);
  assert.equal(merged.collection['pebble-penguin'], 3);
  assert.equal(merged.collection['mochi-moth'], 1);
  assert.equal(merged.record.wins, 4);
  assert.equal(merged.record.losses, 3);
  assert.equal(merged.record.bestStreak, 3);
  assert.equal(merged.record.streak, 2, 'the streak comes from the side with more battles');

  // Merging again does not double any number.
  assert.deepEqual(mergeProfiles(merged, left), merged);
  assert.deepEqual(mergeProfiles(merged, right), merged);
  assert.deepEqual(mergeProfiles(defaultProfile(), left), left);
  assert.deepEqual(mergeProfiles(left, defaultProfile()), left);
});

test('progress is saved to the account and loads on another device', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  assert.equal(created.ok, true);
  const empty = await getAccountProgress(store, { token: created.token, now: T0 + 1 });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.progress, defaultProfile());
  assert.equal(empty.updatedAt, null);

  const saved = profileWith({
    name: 'Ani',
    coins: 125,
    extraRips: 2,
    lastRipDay: '2026-06-01',
    collection: { 'nibbles-sock-goblin': 3, 'mochi-moth': 1 },
    record: { wins: 5, losses: 2, streak: 1, bestStreak: 3 },
  });
  const put = await saveAccountProgress(store, { token: created.token, progress: saved, now: T0 + 100 });
  assert.equal(put.ok, true);
  assert.deepEqual(put.progress, saved);
  assert.equal(put.updatedAt, T0 + 100);
  assert.deepEqual(store.progress.get('ani').profile, saved, 'the profile is stored against the account name');

  // A second device signs in with the same name and password and gets the save.
  const other = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 200 });
  const loaded = await getAccountProgress(store, { token: other.token, now: T0 + 200 });
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.progress, saved);

  // The first device's save was not changed by the second sign in.
  assert.deepEqual((await getAccountProgress(store, { token: created.token, now: T0 + 200 })).progress, saved);
});

test('offline play from two devices merges into the account without losing cards or wins', async () => {
  const store = memoryStore();
  const { token } = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });

  // Both devices start from the same account save.
  const base = openRipForProfile(defaultProfile(), new Date(T0), seededRng(7)).profile;
  await saveAccountProgress(store, { token, progress: base, now: T0 + 10 });

  // Device A plays offline: opens a pack and wins a battle.
  const a = openRipForProfile(base, new Date(T0 + 1000), seededRng(11)).profile;
  const aPlayed = recordBattle(a, { won: true, reward: true });
  // Device B plays offline from the base save: wins two battles and opens a pack.
  let b = recordBattle(recordBattle(base, { won: true, reward: true }), { won: true, reward: true });
  b = openRipForProfile(b, new Date(T0 + 2000), seededRng(13)).profile;

  const fromA = await saveAccountProgress(store, { token, progress: aPlayed, now: T0 + 3000 });
  assert.equal(fromA.ok, true);
  const fromB = await saveAccountProgress(store, { token, progress: b, now: T0 + 4000 });
  assert.equal(fromB.ok, true);

  // Nothing from device A is lost when device B syncs or the other way round.
  assert.equal(fromB.progress.coins, Math.max(aPlayed.coins, b.coins));
  assert.equal(fromB.progress.record.wins, Math.max(aPlayed.record.wins, b.record.wins));
  for (const [cardId, qty] of Object.entries(aPlayed.collection)) {
    assert.ok(fromB.progress.collection[cardId] >= qty, `card ${cardId} from device A is kept`);
  }
  for (const [cardId, qty] of Object.entries(b.collection)) {
    assert.ok(fromB.progress.collection[cardId] >= qty, `card ${cardId} from device B is kept`);
  }
  // Syncing the same offline save twice changes nothing.
  const again = await saveAccountProgress(store, { token, progress: aPlayed, now: T0 + 5000 });
  assert.deepEqual(again.progress, fromB.progress);
});

test('an old saved username without a password cannot be claimed; a new account keeps local progress', async () => {
  const store = memoryStore();
  // Before accounts: an older app claimed the name without a password.
  await claimUsername(store, 'Ani', { now: T0 });
  // Nobody can take the old name over by signing in or creating it.
  const taken = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 10 });
  assert.equal(taken.ok, false);
  assert.equal(taken.error, 'bad_credentials');
  const takenUp = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 11 });
  assert.equal(takenUp.ok, false);
  assert.equal(takenUp.error, 'account_exists');
  // The player has local progress on the device from single-player play and makes a new account.
  const local = profileWith({
    coins: 75,
    extraRips: 1,
    lastRipDay: '2026-06-01',
    collection: { 'nibbles-sock-goblin': 4, 'mochi-moth': 2 },
    record: { wins: 3, losses: 1, streak: 1, bestStreak: 2 },
  });
  const claimed = await signUpAccount(store, { name: 'Ani_2', password: PASSWORD, now: T0 + 12 });
  assert.equal(claimed.ok, true);
  assert.equal(claimed.granted, undefined);
  const uploaded = await saveAccountProgress(store, { token: claimed.token, progress: local, now: T0 + 20 });
  assert.equal(uploaded.ok, true);
  assert.deepEqual(uploaded.progress, local);
  const loaded = await getAccountProgress(store, { token: claimed.token, now: T0 + 20 });
  assert.deepEqual(loaded.progress, local);
});

test('Reset all progress clears the account save, and needs a valid session', async () => {
  const store = memoryStore();
  const { token } = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const busy = profileWith({ coins: 25, collection: { 'nibbles-sock-goblin': 2 }, record: { wins: 1, losses: 0, streak: 1, bestStreak: 1 } });
  await saveAccountProgress(store, { token, progress: busy, now: T0 + 10 });
  const reset = await saveAccountProgress(store, { token, progress: defaultProfile(), reset: true, now: T0 + 20 });
  assert.equal(reset.ok, true);
  assert.deepEqual(reset.progress, defaultProfile());
  assert.deepEqual((await getAccountProgress(store, { token, now: T0 + 20 })).progress, defaultProfile());

  assert.equal((await getAccountProgress(store, { token: 'not a token', now: T0 + 20 })).error, 'bad_session');
  assert.equal((await saveAccountProgress(store, { token: '', progress: busy })).error, 'bad_session');
  assert.equal((await saveAccountProgress(store, { token: 'bad', progress: busy, reset: true })).ok, false);
});

test('Freddie_Mercury keeps the four band cards in the account save on every device', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Freddie_Mercury', password: PASSWORD, now: T0 });
  assert.equal(created.ok, true);
  // A device sends a save without the band cards: the service adds them back.
  const saved = await saveAccountProgress(store, {
    token: created.token,
    progress: profileWith({ collection: { 'nibbles-sock-goblin': 1 } }),
    now: T0 + 10,
  });
  assert.equal(saved.ok, true);
  for (const id of SPECIAL_CARD_IDS) assert.equal(saved.progress.collection[id], 1);
  assert.equal(saved.progress.collection['nibbles-sock-goblin'], 1);

  // Another player never gets the band cards from the progress service.
  const other = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 20 });
  const otherSaved = await saveAccountProgress(store, {
    token: other.token,
    progress: profileWith({ collection: { 'nibbles-sock-goblin': 1, [SPECIAL_CARD_IDS[0]]: 5 } }),
    now: T0 + 30,
  });
  assert.equal(otherSaved.progress.collection['nibbles-sock-goblin'], 1);
  for (const id of SPECIAL_CARD_IDS) assert.equal(otherSaved.progress.collection[id], undefined);
});

test('progress HTTP routes: GET and POST /api/progress, bad token is 401', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const request = (method, path, body) =>
    handleOnlineRequest(
      new Request(`https://daily-rip.test${path}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      }),
      store,
      { now: () => T0 + 50 },
    );
  const progress = profileWith({ coins: 50, collection: { 'nibbles-sock-goblin': 2 }, record: { wins: 2, losses: 0, streak: 2, bestStreak: 2 } });

  const post = await request('POST', '/api/progress', { token: created.token, progress });
  assert.equal(post.status, 200);
  const postBody = await post.json();
  assert.equal(postBody.ok, true);
  assert.equal(postBody.name, 'Ani');
  assert.deepEqual(postBody.progress, progress);

  const get = await request('GET', `/api/progress?token=${encodeURIComponent(created.token)}`);
  assert.equal(get.status, 200);
  const getBody = await get.json();
  assert.equal(getBody.ok, true);
  assert.deepEqual(getBody.progress, progress);

  const bad = await request('GET', '/api/progress?token=nope');
  assert.equal(bad.status, 401);
  assert.equal((await bad.json()).error, 'bad_session');
  const badPost = await request('POST', '/api/progress', { token: 'nope', progress });
  assert.equal(badPost.status, 401);

  // A malformed profile is cleaned up and never stores unknown fields or cards.
  const weird = await request('POST', '/api/progress', {
    token: created.token,
    progress: { coins: '30', collection: { 'not-a-card': 9, 'mochi-moth': 1 }, admin: true },
  });
  const weirdBody = await weird.json();
  assert.equal(weirdBody.ok, true);
  assert.equal(weirdBody.progress.coins, 50, 'coins never go down on sync');
  assert.equal(weirdBody.progress.collection['not-a-card'], undefined);
  assert.equal(weirdBody.progress.collection['mochi-moth'], 1);
  assert.equal(weirdBody.progress.admin, undefined);
});

test('online client sends progress to the account routes and handles offline', async () => {
  const calls = [];
  const client = createOnlineClient({
    base: 'https://example.test',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ ok: true, progress: defaultProfile() }) };
    },
  });
  await client.getProgress('abc');
  await client.saveProgress('abc', { coins: 25 });
  await client.saveProgress('abc', defaultProfile(), { reset: true });
  assert.equal(calls[0].url, 'https://example.test/api/progress?token=abc');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[1].url, 'https://example.test/api/progress');
  assert.equal(calls[1].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[1].init.body), { token: 'abc', progress: { coins: 25 } });
  assert.deepEqual(JSON.parse(calls[2].init.body), { token: 'abc', progress: defaultProfile(), reset: true });

  const offline = createOnlineClient({
    base: 'https://example.invalid',
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  assert.equal((await offline.getProgress('abc')).error, 'offline');
  assert.equal((await offline.saveProgress('abc', defaultProfile())).error, 'offline');
});

test('pending progress helpers keep unsynced saves per username across sign out and sign in', () => {
  const storage = memoryStorage();
  const ani = profileWith({ coins: 40, collection: { 'nibbles-sock-goblin': 1 } });
  const bob = profileWith({ coins: 10, collection: { 'mochi-moth': 2 } });
  assert.equal(loadPendingProgress(storage, 'Ani'), null);
  savePendingProgress(storage, 'Ani', ani);
  savePendingProgress(storage, 'Bob', bob);
  assert.deepEqual(loadPendingProgress(storage, 'ani'), ani, 'names are matched without case');
  assert.deepEqual(loadPendingProgress(storage, 'Bob'), bob);
  assert.equal(clearPendingProgress(storage, 'Ani'), true);
  assert.equal(loadPendingProgress(storage, 'Ani'), null);
  assert.deepEqual(loadPendingProgress(storage, 'Bob'), bob, 'other names are not touched');
  clearPendingProgress(storage, 'Bob');
  assert.equal(storage.getItem(PENDING_PROGRESS_KEY), null);
});

test('d1 store adapter keeps progress in the progress table', async () => {
  const tables = { usernames: new Map(), credentials: new Map(), sessions: new Map(), progress: new Map(), presence: new Map(), achievements: new Map() };
  const db = {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async run() {
          if (sql.startsWith('CREATE TABLE')) return { success: true };
          if (sql.startsWith('INSERT INTO presence')) {
            tables.presence.set(stmt.args[0], stmt.args[1]);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT OR IGNORE INTO usernames')) {
            const [key, name, created] = stmt.args;
            if (tables.usernames.has(key)) return { meta: { changes: 0 } };
            tables.usernames.set(key, { name, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT OR IGNORE INTO credentials')) {
            const [key, hash, created] = stmt.args;
            if (tables.credentials.has(key)) return { meta: { changes: 0 } };
            tables.credentials.set(key, { hash, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO sessions')) {
            const [tokenHash, key, created] = stmt.args;
            tables.sessions.set(tokenHash, { nameKey: key, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO progress')) {
            const [key, data, updated] = stmt.args;
            tables.progress.set(key, { data, updated });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT OR IGNORE INTO achievements')) {
            const [key, id, earnedAt] = stmt.args;
            const rowKey = `${key}|${id}`;
            if (tables.achievements.has(rowKey)) return { meta: { changes: 0 } };
            tables.achievements.set(rowKey, { earnedAt });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('SELECT locked_at, reason FROM account_locks')) return null;
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          return { results: [] };
        },
        async first() {
          if (sql.startsWith('SELECT last_seen FROM presence')) {
            return tables.presence.has(stmt.args[0]) ? { last_seen: tables.presence.get(stmt.args[0]) } : null;
          }
          if (sql.startsWith('SELECT name_key FROM usernames')) {
            return tables.usernames.has(stmt.args[0]) ? { name_key: stmt.args[0] } : null;
          }
          if (sql.startsWith('SELECT name FROM usernames')) {
            const row = tables.usernames.get(stmt.args[0]);
            return row ? { name: row.name } : null;
          }
          if (sql.startsWith('SELECT password_hash FROM credentials')) {
            const row = tables.credentials.get(stmt.args[0]);
            return row ? { password_hash: row.hash } : null;
          }
          if (sql.startsWith('SELECT name_key, created_at FROM sessions')) {
            const row = tables.sessions.get(stmt.args[0]);
            return row ? { name_key: row.nameKey, created_at: row.created } : null;
          }
          if (sql.startsWith('SELECT data, updated_at FROM progress')) {
            const row = tables.progress.get(stmt.args[0]);
            return row ? { data: row.data, updated_at: row.updated } : null;
          }
          if (sql.startsWith('SELECT COALESCE(SUM(cost), 0) AS total FROM shop_purchases')) {
            return { total: 0 };
          }
          if (sql.includes('AS daily_claimed')) {
            const key = stmt.args[0];
            const earned = [...tables.achievements.entries()]
              .filter(([rowKey]) => rowKey.startsWith(`${key}|`))
              .map(([rowKey, row]) => `${rowKey.slice(key.length + 1)}|${row.earnedAt}`)
              .join(',');
            return { streak: null, daily_claimed: 0, earned: earned || null };
          }
          if (sql.startsWith('SELECT locked_at, reason FROM account_locks')) return null;
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      };
      return stmt;
    },
  };
  const store = d1Store(db);
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const progress = profileWith({ coins: 25, collection: { 'nibbles-sock-goblin': 2 }, record: { wins: 1, losses: 0, streak: 1, bestStreak: 1 } });
  const saved = await saveAccountProgress(store, { token: created.token, progress, now: T0 + 10 });
  assert.equal(saved.ok, true);
  assert.ok(tables.progress.has('ani'));
  assert.equal(totalCards(JSON.parse(tables.progress.get('ani').data)), 2);
  const loaded = await getAccountProgress(store, { token: created.token, now: T0 + 10 });
  assert.deepEqual(loaded.progress, progress);
  assert.equal(loaded.updatedAt, T0 + 10);
});
