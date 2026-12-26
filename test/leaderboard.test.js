// Tests for the leaderboard: server-side numbers from saved progress, top 20,
// own rank outside the top 20, W-L, 3080 normal cards, special cards excluded,
// signed-in only, no private data, short cache, D1 adapter and UI hooks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, getCard, isSpecialCard } from '../app/js/cards.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';
import { statsAt, upgradesFor } from '../app/js/upgrade.js';
import {
  LEADERBOARD_BOARDS,
  LEADERBOARD_SIZE,
  TOTAL_CARDS,
  buildLeaderboard,
  leaderboardStats,
} from '../app/js/leaderboard.js';
import {
  LEADERBOARD_CACHE_MS,
  d1Store,
  getLeaderboard,
  handleOnlineRequest,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
  usernameKey,
} from '../app/js/online-core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'queen1977!';
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const CARD = NORMAL_CARDS[0];
const CARD_B = NORMAL_CARDS[1];
const CARD_C = NORMAL_CARDS[2];

function profileWith({ collection = {}, levels = {}, evolved = {}, wins = 0, losses = 0, coins = 0 } = {}) {
  const base = defaultProfile();
  return normalizeProfile({
    ...base,
    coins,
    coinsEarned: coins,
    coinsSpent: 0,
    collection,
    levels,
    evolved,
    record: { wins, losses, streak: 0, bestStreak: 0 },
  });
}

async function seedPlayer(store, name, progress) {
  const key = usernameKey(name);
  await store.claimUsername(key, name, T0);
  await store.putProgress(key, progress, T0);
  return key;
}

async function newAccount(store, name, progress) {
  const account = await signUpAccount(store, { name, password: PASSWORD, now: T0 });
  assert.equal(account.ok, true);
  const saved = await saveAccountProgress(store, { token: account.token, progress, now: T0 + 1 });
  assert.equal(saved.ok, true);
  return account;
}

// ---------------------------------------------------------------------------
// Pure board numbers
// ---------------------------------------------------------------------------

test('the leaderboard has a small set of three all-time boards and 3080 normal cards', () => {
  assert.equal(TOTAL_CARDS, 3080);
  assert.deepEqual(
    LEADERBOARD_BOARDS.map((board) => board.id),
    ['wins', 'cards', 'power'],
  );
  for (const board of LEADERBOARD_BOARDS) {
    assert.ok(board.label.length <= 6, 'short tab label');
    assert.ok(board.title && board.hint);
  }
});

test('stats count unique normal cards, upgrades and evolutions, and never special cards', () => {
  const specials = {
    'freddie-mercury': 1,
    'brian-may': 1,
    'roger-taylor': 1,
    'john-deacon': 1,
    'sushi-loser': 1,
  };
  const base = leaderboardStats({ collection: { [CARD.id]: 1, ...specials } });
  assert.equal(base.wins, 0);
  assert.equal(base.losses, 0);
  assert.equal(base.cards, 1, 'only the normal card counts');
  assert.equal(base.power, CARD.attack + CARD.health, 'special cards add no power');

  const dup = leaderboardStats({ collection: { [CARD.id]: 7, ...specials } });
  assert.equal(dup.cards, 1, 'duplicates do not add cards');
  assert.equal(dup.power, base.power, 'duplicates do not add power again');

  const upgraded = leaderboardStats({
    collection: { [CARD.id]: 1 },
    levels: { [CARD.id]: 3 },
    evolved: { [CARD.id]: 2 },
  });
  const info = upgradesFor({ collection: { [CARD.id]: 1 }, levels: { [CARD.id]: 3 }, evolved: { [CARD.id]: 2 } }, CARD.id);
  const stats = statsAt(CARD, info.level, info.stage);
  assert.equal(upgraded.cards, 1);
  assert.equal(upgraded.power, stats.attack + stats.health);
  assert.ok(upgraded.power > base.power, 'level and stage add power');

  const variants = leaderboardStats({ collection: { [CARD.id]: 1 }, variants: { [CARD.id]: 'holo' } });
  assert.equal(variants.power, base.power, 'a border never changes power');

  const record = leaderboardStats({ record: { wins: 4, losses: 2, streak: 4, bestStreak: 4 } });
  assert.deepEqual(record, { wins: 4, losses: 2, cards: 0, power: 0 });
});

test('boards sort by their number, show W-L tie-break and keep internal keys out', () => {
  const players = [
    { nameKey: 'a', name: 'Ani', wins: 5, losses: 4, cards: 10, power: 100 },
    { nameKey: 'b', name: 'Bob', wins: 5, losses: 1, cards: 5, power: 300 },
    { nameKey: 'c', name: 'Cid', wins: 9, losses: 9, cards: 10, power: 50 },
  ];
  const result = buildLeaderboard(players, 'b', 'Bob');
  assert.equal(result.totalCards, 3080);
  assert.equal(result.size, 20);
  const wins = result.boards.find((board) => board.id === 'wins');
  assert.deepEqual(wins.top.map((row) => row.name), ['Cid', 'Bob', 'Ani'], 'more wins first, fewer losses next');
  assert.equal(wins.top[0].losses, 9, 'W-L data is present');
  assert.equal(wins.me.rank, 2);
  assert.equal(wins.top[1].me, true);
  const cards = result.boards.find((board) => board.id === 'cards');
  assert.equal(cards.top[0].name, 'Ani', 'cards tie broken by power');
  const power = result.boards.find((board) => board.id === 'power');
  assert.equal(power.top[0].name, 'Bob');
  const text = JSON.stringify(result);
  assert.ok(!text.includes('nameKey'), 'internal name keys are not returned');
  assert.ok(!text.includes('"name_key"'));
});

test('top 20 is shown and the own rank is kept outside the top 20', () => {
  const players = [];
  for (let i = 1; i <= 24; i += 1) {
    players.push({
      nameKey: `p${i}`,
      name: `Player${String(i).padStart(2, '0')}`,
      wins: 100 - i,
      losses: i,
      cards: 1,
      power: 100,
    });
  }
  const me = { nameKey: 'me', name: 'Viewer', wins: 1, losses: 3, cards: 2, power: 50 };
  players.push(me);
  const result = buildLeaderboard(players, 'me', 'Viewer');
  assert.equal(result.totalCards, 3080);
  for (const board of result.boards) assert.equal(board.top.length, LEADERBOARD_SIZE);
  const wins = result.boards.find((board) => board.id === 'wins');
  assert.deepEqual(wins.top.map((row) => row.rank), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(wins.top.some((row) => row.me), false, 'own row is outside the top 20');
  assert.equal(wins.me.rank, 25);
  assert.equal(wins.me.wins, 1);
  assert.equal(wins.me.losses, 3);
  assert.equal(wins.me.me, true);
  const cards = result.boards.find((board) => board.id === 'cards');
  assert.equal(cards.top[0].name, 'Viewer', 'own row in the top 20 is marked');
  assert.equal(cards.top[0].me, true);
  assert.equal(cards.me.rank, 1);
});

// ---------------------------------------------------------------------------
// Server side checks and data
// ---------------------------------------------------------------------------

test('only signed-in players can read the leaderboard', async () => {
  const store = memoryStore();
  const noToken = await handleOnlineRequest(
    new Request('http://daily-rip.test/api/leaderboard'),
    store,
    { now: () => T0 },
  );
  assert.equal(noToken.status, 401);
  assert.equal((await noToken.json()).error, 'bad_session');

  const badToken = await handleOnlineRequest(
    new Request('http://daily-rip.test/api/leaderboard?token=not-a-session'),
    store,
    { now: () => T0 },
  );
  assert.equal(badToken.status, 401);

  const absent = await getLeaderboard(store, { token: '', now: T0 });
  assert.equal(absent.ok, false);
  assert.equal(absent.error, 'bad_session');

  const account = await newAccount(store, 'Ani', profileWith());
  const ok = await handleOnlineRequest(
    new Request(`http://daily-rip.test/api/leaderboard?token=${encodeURIComponent(account.token)}`),
    store,
    { now: () => T0 + 2 },
  );
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.equal(body.boards.length, 3);
});

test('server reads saved progress: top 20, own rank, W-L, cards out of 3080 and power', async () => {
  const store = memoryStore();
  for (let i = 1; i <= 21; i += 1) {
    const name = `Player${String(i).padStart(2, '0')}`;
    await seedPlayer(store, name, profileWith({ collection: { [CARD.id]: 1 }, wins: 100 - i, losses: i }));
  }
  const viewer = await newAccount(
    store,
    'Viewer',
    profileWith({
      collection: { [CARD.id]: 1, [CARD_B.id]: 1 },
      levels: { [CARD.id]: 2 },
      evolved: { [CARD.id]: 2 },
      wins: 1,
      losses: 3,
    }),
  );
  const result = await getLeaderboard(store, { token: viewer.token, now: T0 + 5 });
  assert.equal(result.ok, true);
  assert.equal(result.totalCards, 3080);
  assert.equal(result.size, 20);
  const wins = result.boards.find((board) => board.id === 'wins');
  assert.equal(wins.top.length, 20);
  assert.equal(wins.top[0].name, 'Player01');
  assert.equal(wins.top[0].wins, 99);
  assert.equal(wins.top[0].losses, 1);
  assert.equal(wins.me.name, 'Viewer');
  assert.equal(wins.me.rank, 22, 'own rank is kept outside the top 20');
  assert.equal(wins.me.wins, 1);
  assert.equal(wins.me.losses, 3);

  const cards = result.boards.find((board) => board.id === 'cards');
  assert.equal(cards.top[0].name, 'Viewer');
  assert.equal(cards.top[0].cards, 2);
  assert.equal(cards.me.rank, 1);

  const power = result.boards.find((board) => board.id === 'power');
  const expected =
    statsAt(CARD, 2, 2).attack +
    statsAt(CARD, 2, 2).health +
    CARD_B.attack +
    CARD_B.health;
  assert.equal(power.top[0].name, 'Viewer');
  assert.equal(power.top[0].power, expected);
  assert.equal(power.me.power, expected);
});

test('special cards are excluded from card counts and power, and no private data is exposed', async () => {
  const store = memoryStore();
  const freddie = await newAccount(
    store,
    'Freddie_Mercury',
    profileWith({ collection: { [CARD.id]: 1 }, wins: 50, losses: 2 }),
  );
  const sushi = await newAccount(store, 'Sushi', profileWith({ collection: { [CARD.id]: 1 }, wins: 40, losses: 2 }));
  const viewer = await newAccount(store, 'Viewer', profileWith({ collection: { [CARD.id]: 1, [CARD_B.id]: 1 } }));
  assert.ok(freddie.granted && freddie.granted.length === 4);
  assert.ok(sushi.granted && sushi.granted.includes('sushi-loser'));

  const savedFreddie = await store.getProgress('freddie_mercury');
  const savedSushi = await store.getProgress('sushi');
  for (const id of ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon']) {
    assert.ok(savedFreddie.profile.collection[id] > 0, 'the server save has the band cards');
    assert.ok(isSpecialCard(getCard(id)));
  }
  assert.ok(savedSushi.profile.collection['sushi-loser'] > 0, 'the server save has the loser card');

  const result = await getLeaderboard(store, { token: viewer.token, now: T0 + 10 });
  const cards = result.boards.find((board) => board.id === 'cards');
  const freddieRow = cards.top.find((row) => row.name === 'Freddie_Mercury');
  const sushiRow = cards.top.find((row) => row.name === 'Sushi');
  assert.equal(freddieRow.cards, 1, 'the four band cards do not count');
  assert.equal(sushiRow.cards, 1, 'the loser card does not count');
  const power = result.boards.find((board) => board.id === 'power');
  const freddiePower = power.top.find((row) => row.name === 'Freddie_Mercury');
  assert.equal(freddiePower.power, CARD.attack + CARD.health, 'special cards add no power');

  const text = JSON.stringify(result);
  for (const word of [
    'password',
    'token',
    'session',
    'email',
    'coins',
    'collection',
    'variants',
    'levels',
    'evolved',
    'nameKey',
    'name_key',
    'sushi-loser',
    'freddie-mercury',
    'pbkdf2',
  ]) {
    assert.ok(!text.includes(word), `response must not include ${word}`);
  }
  for (const board of result.boards) {
    for (const row of [...board.top, board.me].filter(Boolean)) {
      assert.deepEqual(
        Object.keys(row).sort(),
        ['cards', 'losses', 'me', 'name', 'power', 'rank', 'wins'],
        'only public leaderboard fields',
      );
    }
  }
});

test('the leaderboard result is cached briefly, then reads fresh saved data', async () => {
  const store = memoryStore();
  const ani = await newAccount(store, 'Ani', profileWith({ wins: 10, losses: 1, collection: { [CARD.id]: 1 } }));
  await seedPlayer(store, 'Bob', profileWith({ wins: 2, losses: 5, collection: { [CARD.id]: 1 } }));
  const start = T0 + 100;
  const first = await getLeaderboard(store, { token: ani.token, now: start });
  assert.equal(first.boards.find((board) => board.id === 'wins').top[0].name, 'Ani');

  await seedPlayer(store, 'Cid', profileWith({ wins: 99, losses: 1, collection: { [CARD.id]: 1 } }));
  const cached = await getLeaderboard(store, { token: ani.token, now: start + LEADERBOARD_CACHE_MS - 1 });
  assert.equal(cached.boards.find((board) => board.id === 'wins').top[0].name, 'Ani', 'cached result');

  const fresh = await getLeaderboard(store, { token: ani.token, now: start + LEADERBOARD_CACHE_MS + 1 });
  assert.equal(fresh.boards.find((board) => board.id === 'wins').top[0].name, 'Cid', 'fresh result after cache');
});

test('D1 store reads only the leaderboard fields from progress and usernames', async () => {
  const sqls = [];
  const rows = [
    {
      name_key: 'ani',
      name: 'Ani',
      record: JSON.stringify({ wins: 3, losses: 1 }),
      collection: JSON.stringify({ [CARD.id]: 1, 'sushi-loser': 1 }),
      levels: JSON.stringify({ [CARD.id]: 3 }),
      evolved: JSON.stringify({ [CARD.id]: 2 }),
    },
    { name_key: 'bad', name: 'Bad', record: 'not json', collection: null, levels: undefined, evolved: '' },
  ];
  const db = {
    prepare(sql) {
      sqls.push(sql);
      return {
        async run() {
          return { success: true };
        },
        async all() {
          return { results: rows };
        },
        async first() {
          return null;
        },
      };
    },
  };
  const store = d1Store(db);
  const list = await store.leaderboardRows();
  assert.equal(list.length, 2);
  assert.equal(list[0].nameKey, 'ani');
  assert.equal(list[0].record.wins, 3);
  assert.equal(list[0].collection[CARD.id], 1);
  assert.equal(list[0].levels[CARD.id], 3);
  assert.equal(list[0].evolved[CARD.id], 2);
  assert.deepEqual(list[1].record, {});
  assert.deepEqual(list[1].collection, {});
  const stats = leaderboardStats(list[0]);
  assert.equal(stats.cards, 1);
  assert.equal(stats.power, statsAt(CARD, 3, 2).attack + statsAt(CARD, 3, 2).health);
  const query = sqls.find((sql) => sql.includes('FROM progress p JOIN usernames u'));
  assert.ok(query, 'reads progress joined with usernames');
  assert.ok(query.includes("json_extract(p.data, '$.record')"));
  assert.ok(query.includes("json_extract(p.data, '$.collection')"));
  assert.ok(query.includes("json_extract(p.data, '$.levels')"));
  assert.ok(query.includes("json_extract(p.data, '$.evolved')"));
  assert.ok(!query.includes('INSERT') && !query.includes('UPDATE'), 'no second copy is stored');
});

// ---------------------------------------------------------------------------
// App hooks
// ---------------------------------------------------------------------------

test('the app has a Leaderboard tab, a phone-friendly list and the new offline cache', () => {
  const html = readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  assert.ok(html.includes('data-tab="leaderboard"'));
  assert.ok((html.match(/class="nav-btn"/g) || []).length <= 6, 'the bottom bar stays short (one line, 6 buttons)');
  assert.ok(css.includes('repeat(6, minmax(0, 1fr))'));
  assert.ok(main.includes('renderLeaderboard') && main.includes('loadLeaderboard'));
  assert.ok(main.includes('leaderboard-board') && main.includes('leaderboard-refresh'));
  assert.ok(main.includes('Your rank'));
  assert.ok(online.includes('/api/leaderboard?token='));
  assert.ok(css.includes('.lb-row') && css.includes('minmax(0, 1fr)'), 'rows fit a phone width');
  assert.ok(sw.includes('daily-rip-web-v54'));
  assert.ok(sw.includes("'js/leaderboard.js'"));
});
