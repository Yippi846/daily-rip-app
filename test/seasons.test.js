import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARDS,
  NORMAL_CARDS,
  RARITIES,
  SEASON_CROWN_CARD_ID,
  SEASON_REWARD_CARD_IDS,
  SEASON_REWARD_RARITY,
  getCard,
  isSpecialCard,
} from '../app/js/cards.js';
import {
  SEASON_NAMES,
  mergeSeasons,
  normalizeSeasons,
  seasonEndsText,
  seasonForNumber,
  seasonForTime,
  seasonLabel,
  seasonRewardPlaceLabel,
  seasonWinners,
} from '../app/js/seasons.js';
import {
  defaultProfile,
  catalogRows,
  mergeProfiles,
  normalizeProfile,
  recordBattle,
} from '../app/js/profile.js';
import { BINDER_TOTAL, binderNumber, binderSummary } from '../app/js/binder.js';
import { buildSeasonLeaderboard, leaderboardStats } from '../app/js/leaderboard.js';
import {
  addFriend,
  createTradeOffer,
  d1Store,
  getAccountProgress,
  getLeaderboard,
  memoryStore,
  processSeasons,
  saveAccountProgress,
  sendGift,
  signInAccount,
  signUpAccount,
} from '../app/js/online-core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'season-pass-1';
const DEC = Date.UTC(2026, 11, 20, 0, 0, 0); // Season 1, 12 days left
const JAN1 = Date.UTC(2027, 0, 1, 0, 0, 0); // Season 2 starts
const JAN2 = Date.UTC(2027, 0, 2, 0, 0, 0);
const CROWN = SEASON_CROWN_CARD_ID;

function withSeason(wins, losses, extra = {}) {
  const base = defaultProfile();
  return {
    ...base,
    ...extra,
    seasons: { '2026-12': { wins, losses } },
  };
}

test('UTC calendar months: Season 1 is December 2026, rollover is the 1st at 00:00 UTC', () => {
  const start = seasonForTime(Date.UTC(2026, 11, 1, 0, 0, 0));
  assert.deepEqual(
    { key: start.key, number: start.number, name: start.name, daysLeft: start.daysLeft },
    { key: '2026-12', number: 1, name: 'Frostfall', daysLeft: 31 },
  );
  assert.equal(seasonLabel(start), 'Season 1 · Frostfall');
  assert.equal(seasonEndsText(start), 'Season 1 ends in 31 days');

  const dec20 = seasonForTime(DEC);
  assert.equal(dec20.key, '2026-12');
  assert.equal(dec20.daysLeft, 12);
  assert.equal(seasonEndsText(dec20), 'Season 1 ends in 12 days');

  const lastSecond = seasonForTime(Date.UTC(2026, 11, 31, 23, 59, 59));
  assert.equal(lastSecond.key, '2026-12');
  assert.equal(lastSecond.daysLeft, 1);
  assert.equal(seasonEndsText(lastSecond), 'Season 1 ends in 1 day');

  const jan = seasonForTime(JAN1);
  assert.deepEqual(
    { key: jan.key, number: jan.number, name: jan.name, daysLeft: jan.daysLeft },
    { key: '2027-01', number: 2, name: 'Emberrise', daysLeft: 31 },
  );
  assert.equal(seasonForNumber(1).key, '2026-12');
  assert.equal(seasonForNumber(13).key, '2027-12');
  assert.equal(seasonForNumber(13).name, 'Frostfall');
  assert.equal(seasonForNumber(14).name, 'Emberrise');
  assert.equal(SEASON_NAMES.length, 12);
  assert.equal(seasonRewardPlaceLabel(1), '1st');
  assert.equal(seasonRewardPlaceLabel(2), '2nd');
  assert.equal(seasonRewardPlaceLabel(3), '3rd');
  assert.equal(seasonForTime(Date.UTC(2026, 0, 1)).number, 1);
  assert.equal(seasonForTime(Date.UTC(2028, 0, 1)).number, 14);
  assert.equal(seasonForTime(Date.UTC(2028, 0, 1)).key, '2028-01');
});

test('season wins are counted per UTC month, merge safely, and old saves get an empty map', () => {
  const old = { record: { wins: 4, losses: 1 } };
  assert.deepEqual(normalizeProfile(old).seasons, {});

  let profile = defaultProfile();
  profile = recordBattle(profile, { won: true, now: Date.UTC(2026, 11, 5, 12) });
  profile = recordBattle(profile, { won: true, now: Date.UTC(2026, 11, 31, 23, 59) });
  profile = recordBattle(profile, { won: false, now: Date.UTC(2026, 11, 31, 23, 59) });
  assert.deepEqual(profile.seasons['2026-12'], { wins: 2, losses: 1 });
  profile = recordBattle(profile, { won: true, now: JAN1 });
  assert.deepEqual(profile.seasons['2026-12'], { wins: 2, losses: 1 });
  assert.deepEqual(profile.seasons['2027-01'], { wins: 1, losses: 0 });
  assert.equal(profile.record.wins, 3);
  assert.equal(profile.record.losses, 1);

  assert.deepEqual(normalizeSeasons({ bad: 1, '2026-13': { wins: 3 }, '2026-12': { wins: 2, losses: -1 } }), {
    '2026-12': { wins: 2, losses: 0 },
  });
  assert.deepEqual(
    mergeSeasons(
      { '2026-12': { wins: 5, losses: 1 } },
      { '2026-12': { wins: 3, losses: 4 }, '2027-01': { wins: 1, losses: 0 } },
    ),
    {
      '2026-12': { wins: 5, losses: 4 },
      '2027-01': { wins: 1, losses: 0 },
    },
  );
  const merged = mergeProfiles(
    { ...defaultProfile(), seasons: { '2026-12': { wins: 5, losses: 1 } } },
    { ...defaultProfile(), seasons: { '2026-12': { wins: 3, losses: 4 }, '2027-01': { wins: 2, losses: 0 } } },
  );
  assert.deepEqual(merged.seasons['2026-12'], { wins: 5, losses: 4 });
  assert.deepEqual(merged.seasons['2027-01'], { wins: 2, losses: 0 });
});

test('seasonal boards count only current-season wins; the all-time board is kept as a second board', () => {
  const players = [
    { nameKey: 'alpha', name: 'Alpha', wins: 5, losses: 1, cards: 2, power: 100, seasons: { '2026-12': { wins: 5, losses: 1 } } },
    { nameKey: 'bravo', name: 'Bravo', wins: 9, losses: 0, cards: 7, power: 900, seasons: { '2026-12': { wins: 3, losses: 0 } } },
    { nameKey: 'charlie', name: 'Charlie', wins: 2, losses: 2, cards: 1, power: 50, seasons: { '2026-12': { wins: 2, losses: 2 } } },
    { nameKey: 'delta', name: 'Delta', wins: 10, losses: 0, cards: 20, power: 2000, seasons: { '2026-12': { wins: 0, losses: 2 } } },
  ];
  const seasonal = buildSeasonLeaderboard(players, 'alpha', 'Alpha', '2026-12');
  const wins = seasonal.boards.find((b) => b.id === 'wins');
  assert.deepEqual(
    wins.top.map((row) => [row.name, row.wins, row.rank]),
    [
      ['Alpha', 5, 1],
      ['Bravo', 3, 2],
      ['Charlie', 2, 3],
    ],
  );
  assert.equal(wins.top.some((row) => row.name === 'Delta'), false);
  assert.equal(wins.me.rank, 1);
  for (const id of ['cards', 'power']) {
    const board = seasonal.boards.find((b) => b.id === id);
    assert.equal(board.top.some((row) => row.name === 'Delta'), false);
    assert.deepEqual(board.top.map((row) => row.name).sort(), ['Alpha', 'Bravo', 'Charlie']);
  }
  assert.equal(buildSeasonLeaderboard(players, 'delta', 'Delta', '2026-12').boards[0].me.rank, null);
  const next = buildSeasonLeaderboard(players, 'alpha', 'Alpha', '2027-01');
  assert.equal(next.boards[0].top.length, 0);
  assert.equal(next.boards[0].me.rank, null);
  const winners = seasonWinners(players, '2026-12');
  assert.deepEqual(
    winners.map((w) => [w.place, w.name, w.wins]),
    [
      [1, 'Alpha', 5],
      [2, 'Bravo', 3],
      [3, 'Charlie', 2],
    ],
  );
  assert.deepEqual(seasonWinners(players, '2027-01'), []);
});

test('the Season Crown card is a special season reward that stays out of the 3080 count', () => {
  const card = getCard(CROWN);
  assert.ok(card);
  assert.equal(card.name, 'Season Crown');
  assert.equal(card.rarity, SEASON_REWARD_RARITY);
  assert.equal(card.rarity, 'season');
  assert.equal(card.attack, 24);
  assert.equal(card.health, 36);
  assert.equal(card.ability.name, 'Victory Lap');
  assert.equal(card.ability.type, 'heal');
  assert.equal(card.ability.value, 5);
  assert.equal(card.image, 'images/cards/season-crown.jpg');
  assert.ok(existsSync(path.join(root, 'app', card.image)));
  assert.deepEqual(SEASON_REWARD_CARD_IDS, [CROWN]);
  assert.equal(CARDS.length, 3087);
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(RARITIES.includes('season'), false);
  assert.equal(isSpecialCard(card), true);
  assert.equal(leaderboardStats({ collection: { [CROWN]: 1 } }).cards, 0);
  assert.equal(binderNumber(card), '#S6');

  const plain = defaultProfile();
  assert.equal(catalogRows(plain).some((row) => row.card.id === CROWN), false);
  assert.equal(binderSummary(plain).ownedCount, 0);
  assert.equal(BINDER_TOTAL, 3080);
  const owner = {
    ...plain,
    collection: { ...plain.collection, [CROWN]: 1, 'star-whale': 1 },
  };
  assert.equal(catalogRows(owner).some((row) => row.card.id === CROWN), true);
  assert.equal(binderSummary(owner).ownedCount, 1);
  assert.equal(binderSummary(owner).total, 3080);
});

test('lazy rollover awards the top 3 once, strips forged cards, and keeps history', async () => {
  const store = memoryStore();
  const alpha = await signUpAccount(store, { name: 'Alpha', password: PASSWORD, now: Date.UTC(2026, 11, 2) });
  const bravo = await signUpAccount(store, { name: 'Bravo', password: PASSWORD, now: Date.UTC(2026, 11, 2) });
  const charlie = await signUpAccount(store, { name: 'Charlie', password: PASSWORD, now: Date.UTC(2026, 11, 2) });
  const delta = await signUpAccount(store, { name: 'Delta', password: PASSWORD, now: Date.UTC(2026, 11, 2) });
  const baseCollection = { 'nibbles-sock-goblin': 1, 'star-whale': 1 };
  const saves = [
    [alpha.token, 5, 1, 5, 1, baseCollection],
    [bravo.token, 3, 0, 9, 0, { 'nibbles-sock-goblin': 1 }],
    [charlie.token, 2, 2, 2, 2, { 'star-whale': 1 }],
    [delta.token, 0, 2, 10, 0, { ...baseCollection, [CROWN]: 1 }],
  ];
  for (const [token, sw, sl, rw, rl, collection] of saves) {
    const progress = withSeason(sw, sl, {
      collection: { ...defaultProfile().collection, ...collection },
      record: { wins: rw, losses: rl, streak: 0, bestStreak: 0 },
    });
    const saved = await saveAccountProgress(store, { token, progress, now: Date.UTC(2026, 11, 3) });
    assert.equal(saved.ok, true);
  }
  const deltaBefore = await getAccountProgress(store, { token: delta.token, now: DEC });
  assert.equal(deltaBefore.progress.collection[CROWN], undefined);

  const mid = await getLeaderboard(store, { token: alpha.token, now: DEC });
  assert.equal(mid.ok, true);
  assert.deepEqual(
    { key: mid.season.key, number: mid.season.number, name: mid.season.name },
    { key: '2026-12', number: 1, name: 'Frostfall' },
  );
  assert.equal(mid.season.endsInText, 'Season 1 ends in 12 days');
  const midWins = mid.seasonalBoards.find((b) => b.id === 'wins');
  assert.deepEqual(
    midWins.top.map((row) => [row.name, row.wins]),
    [
      ['Alpha', 5],
      ['Bravo', 3],
      ['Charlie', 2],
    ],
  );
  assert.equal(midWins.top.some((row) => row.name === 'Delta'), false);
  const allWins = mid.boards.find((b) => b.id === 'wins');
  assert.equal(allWins.top[0].name, 'Delta');
  assert.equal(allWins.top[0].wins, 10);
  const midCards = mid.seasonalBoards.find((b) => b.id === 'cards');
  assert.equal(midCards.top.some((row) => row.name === 'Delta'), false);
  assert.equal(mid.pastSeasons.length, 0);
  assert.deepEqual(mid.mySeasonRewards, []);
  assert.equal((await getAccountProgress(store, { token: alpha.token, now: DEC })).progress.collection[CROWN], undefined);

  const signin = await signInAccount(store, { name: 'Alpha', password: PASSWORD, now: JAN1 });
  assert.equal(signin.ok, true);
  const alphaToken = signin.token;
  const after = await getLeaderboard(store, { token: alphaToken, now: JAN1 });
  assert.equal(after.ok, true);
  assert.deepEqual(
    { key: after.season.key, number: after.season.number, name: after.season.name },
    { key: '2027-01', number: 2, name: 'Emberrise' },
  );
  assert.equal(after.season.endsInText, 'Season 2 ends in 31 days');
  assert.equal(after.seasonalBoards.find((b) => b.id === 'wins').top.length, 0);
  assert.equal(after.boards.find((b) => b.id === 'wins').top[0].name, 'Delta');
  assert.equal(after.pastSeasons.length, 1);
  assert.deepEqual(
    after.pastSeasons[0].winners.map((w) => [w.place, w.name, w.wins]),
    [
      [1, 'Alpha', 5],
      [2, 'Bravo', 3],
      [3, 'Charlie', 2],
    ],
  );
  assert.equal(after.mySeasonRewards.length, 1);
  assert.equal(after.mySeasonRewards[0].place, 1);
  assert.equal(after.mySeasonRewards[0].cardId, CROWN);
  assert.equal(after.mySeasonRewards[0].seasonNumber, 1);
  assert.equal(after.mySeasonRewards[0].seasonName, 'Frostfall');

  const rewards = await store.listAllSeasonRewards();
  assert.equal(rewards.length, 3);
  assert.deepEqual(
    rewards.map((r) => [r.place, r.name, r.wins, r.cardId]),
    [
      [1, 'Alpha', 5, CROWN],
      [2, 'Bravo', 3, CROWN],
      [3, 'Charlie', 2, CROWN],
    ],
  );
  const seasonRow = await store.getSeason('2026-12');
  assert.ok(seasonRow && seasonRow.finalizedAt === JAN1);

  for (const [token, expectedPlace] of [
    [alphaToken, 1],
    [bravo.token, 2],
    [charlie.token, 3],
  ]) {
    const loaded = await getAccountProgress(store, { token, now: JAN1 });
    assert.equal(loaded.progress.collection[CROWN], 1);
    const board = await getLeaderboard(store, { token, now: JAN1 });
    assert.equal(board.mySeasonRewards.length, 1);
    assert.equal(board.mySeasonRewards[0].place, expectedPlace);
    assert.equal(binderSummary(loaded.progress).total, 3080);
  }
  const deltaAfter = await getAccountProgress(store, { token: delta.token, now: JAN1 });
  assert.equal(deltaAfter.progress.collection[CROWN], undefined);
  const deltaBoard = await getLeaderboard(store, { token: delta.token, now: JAN1 });
  assert.deepEqual(deltaBoard.mySeasonRewards, []);

  const again = await processSeasons(store, JAN2);
  assert.equal(again.changed, false);
  await getLeaderboard(store, { token: alphaToken, now: JAN2 });
  assert.equal((await store.listAllSeasonRewards()).length, 3);
  assert.deepEqual((await store.getSeason('2026-12')).finalizedAt, JAN1);
  assert.equal((await getAccountProgress(store, { token: alphaToken, now: JAN2 })).progress.collection[CROWN], 1);

  await addFriend(store, { token: alphaToken, name: 'Delta', now: JAN2 + 1 });
  await addFriend(store, { token: delta.token, name: 'Alpha', now: JAN2 + 2 });
  const trade = await createTradeOffer(store, {
    token: alphaToken,
    name: 'Delta',
    giveCard: CROWN,
    wantCard: 'star-whale',
    now: JAN2 + 3,
  });
  assert.equal(trade.ok, false);
  assert.equal(trade.error, 'card_not_tradable');
  const gift = await sendGift(store, {
    token: alphaToken,
    name: 'Delta',
    cardId: CROWN,
    giftId: 'gift_season_crown_1',
    now: JAN2 + 4,
  });
  assert.equal(gift.ok, false);
  assert.equal(gift.error, 'card_not_giftable');

  const forged = withSeason(0, 0, { collection: { ...defaultProfile().collection, [CROWN]: 1, 'star-whale': 1 } });
  const forgedSave = await saveAccountProgress(store, { token: delta.token, progress: forged, now: JAN2 + 5 });
  assert.equal(forgedSave.ok, true);
  const deltaLoaded = await getAccountProgress(store, { token: delta.token, now: JAN2 + 5 });
  assert.equal(deltaLoaded.progress.collection[CROWN], undefined);
});

test('an empty season finalizes with no winners and no reward card', async () => {
  const store = memoryStore();
  const solo = await signUpAccount(store, { name: 'Solo', password: PASSWORD, now: Date.UTC(2026, 11, 4) });
  await saveAccountProgress(store, {
    token: solo.token,
    progress: withSeason(0, 3, { collection: { ...defaultProfile().collection, 'star-whale': 1 } }),
    now: Date.UTC(2026, 11, 5),
  });
  const after = await getLeaderboard(store, { token: solo.token, now: JAN1 });
  assert.equal(after.season.number, 2);
  assert.equal(after.pastSeasons.length, 1);
  assert.deepEqual(after.pastSeasons[0].winners, []);
  assert.deepEqual(await store.listAllSeasonRewards(), []);
  assert.deepEqual(after.mySeasonRewards, []);
  const loaded = await getAccountProgress(store, { token: solo.token, now: JAN1 });
  assert.equal(loaded.progress.collection[CROWN], undefined);
});

test('D1 schema, adapter methods and UI hooks for seasons are present', async () => {
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS seasons'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS season_rewards'));
  assert.ok(schema.includes('PRIMARY KEY (season_key, place)'));
  assert.ok(schema.includes('UNIQUE (season_key, name_key)'));

  const sqls = [];
  const db = {
    prepare(sql) {
      sqls.push(sql);
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async run() {
          return { meta: { changes: 1 } };
        },
        async first() {
          if (sql.startsWith('SELECT season_key, number, name, starts_at, ends_at, finalized_at FROM seasons')) {
            return { season_key: '2026-12', number: 1, name: 'Frostfall', starts_at: 1, ends_at: 2, finalized_at: null };
          }
          return null;
        },
        async all() {
          if (sql.startsWith('SELECT season_key, number, name, starts_at, ends_at, finalized_at FROM seasons')) {
            return {
              results: [
                { season_key: '2026-12', number: 1, name: 'Frostfall', starts_at: 1, ends_at: 2, finalized_at: null },
              ],
            };
          }
          if (sql.startsWith('SELECT season_key, place, name_key, name, wins, card_id, awarded_at FROM season_rewards')) {
            return {
              results: [
                { season_key: '2026-12', place: 1, name_key: 'alpha', name: 'Alpha', wins: 5, card_id: CROWN, awarded_at: 10 },
              ],
            };
          }
          if (sql.startsWith('SELECT DISTINCT card_id FROM season_rewards')) {
            return { results: [{ card_id: CROWN }] };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
  const store = d1Store(db);
  await store.init();
  assert.ok(sqls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS seasons')));
  assert.ok(sqls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS season_rewards')));
  const season = await store.getSeason('2026-12');
  assert.equal(season.number, 1);
  assert.equal(season.name, 'Frostfall');
  await store.putSeason({ seasonKey: '2026-12', number: 1, name: 'Frostfall', startsAt: 1, endsAt: 2, finalizedAt: 3 });
  assert.ok(sqls.some((sql) => sql.startsWith('INSERT INTO seasons') && sql.includes('ON CONFLICT(season_key)')));
  const claimed = await store.claimSeasonReward({
    seasonKey: '2026-12',
    place: 1,
    nameKey: 'alpha',
    name: 'Alpha',
    wins: 5,
    cardId: CROWN,
    awardedAt: 10,
  });
  assert.equal(claimed, true);
  assert.ok(sqls.some((sql) => sql.startsWith('INSERT OR IGNORE INTO season_rewards')));
  const rewards = await store.listAllSeasonRewards();
  assert.equal(rewards.length, 1);
  assert.equal(rewards[0].name, 'Alpha');
  assert.deepEqual(await store.getRewardCardIds('alpha'), [CROWN]);
  await store.leaderboardRows();
  const query = sqls.find((sql) => sql.includes('FROM progress p JOIN usernames u'));
  assert.ok(query.includes("json_extract(p.data, '$.seasons')"));

  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  for (const snippet of [
    'data-action="leaderboard-scope"',
    'This season',
    'All time',
    'seasonEndsText',
    'seasonLabel',
    'Past seasons',
    'No one played.',
    'grantSeasonRewardCards',
    'mySeasonRewards',
    'TOP 3',
    'SEASON_REWARD_RARITY',
  ]) {
    assert.ok(main.includes(snippet), `main.js includes ${snippet}`);
  }
  for (const snippet of ['.season-banner', '.season-badge', '.season-card', '.r-season', '.season-winner']) {
    assert.ok(css.includes(snippet), `styles.css includes ${snippet}`);
  }
  assert.ok(sw.includes('daily-rip-web-v53'));
  assert.ok(sw.includes("'js/seasons.js'"));
  assert.ok(existsSync(path.join(root, 'app', 'images/cards/season-crown.jpg')), 'season crown art exists');
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'season art is cached on first view');
});
