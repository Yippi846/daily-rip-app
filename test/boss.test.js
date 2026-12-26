import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOSS_CROWN_CARD_ID,
  BOSS_REWARD_CARD_IDS,
  BOSS_REWARD_RARITY,
  CARDS,
  NORMAL_CARDS,
  RARITIES,
  getCard,
  isSpecialCard,
} from '../app/js/cards.js';
import {
  BOSS_EXTRA_TRY_COST,
  BOSS_EXTRA_TRY_MAX,
  BOSS_FIGHT_COOLDOWN_MS,
  BOSS_FREE_TRIES,
  BOSS_JOIN_COINS,
  BOSS_MAX_HP,
  BOSS_PLACE_COINS,
  BOSS_POOL,
  BOSS_REWARD_CARD,
  BOSS_REWARD_CARD_NAME,
  BOSS_REWARD_PLACES,
  BOSS_TEAM_SIZE,
  BOSS_TIERS,
  bossForWeek,
  bossRewardCard,
  bossRewardsFor,
  simulateBossFight,
  weekForTime,
} from '../app/js/boss.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';
import { BINDER_TOTAL, binderNumber } from '../app/js/binder.js';
import {
  buyBossTry,
  fightBoss,
  getAccountProgress,
  getBossStatus,
  handleOnlineRequest,
  memoryStore,
  processBoss,
  saveAccountProgress,
  signUpAccount,
  usernameKey,
} from '../app/js/online-core.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'boss-pass-11';
// Monday 21 December 2026, 12:00 UTC (inside week 2026-12-21).
const T0 = Date.UTC(2026, 11, 21, 12, 0, 0);
const NEXT_WEEK = Date.UTC(2026, 11, 28, 12, 0, 0);
const DAY0 = '2026-12-21';

// Strong cards from the high tiers for test teams (all different cards).
function pickTeam(rarities, skip = []) {
  const used = new Set(skip);
  const team = [];
  for (const rarity of rarities) {
    const card = NORMAL_CARDS.find((c) => c.rarity === rarity && !used.has(c.id));
    if (!card) throw new Error(`no unused ${rarity} card`);
    used.add(card.id);
    team.push(card.id);
  }
  return team;
}
const TEAM_A = pickTeam(['divine', 'divine', 'celestial']);
const TEAM_B = pickTeam(['divine', 'celestial', 'ancient'], TEAM_A);
const TEAM_C = pickTeam(['mythic', 'mythic', 'mythic'], [...TEAM_A, ...TEAM_B]);

function bossProfile(team = TEAM_A, extra = {}) {
  const base = defaultProfile();
  const collection = { ...base.collection };
  for (const id of new Set([...team, ...TEAM_A, ...TEAM_B, ...TEAM_C])) collection[id] = 1;
  return {
    ...base,
    collection,
    coins: 1000,
    coinsEarned: 1000,
    ...extra,
  };
}

async function newPlayer(store, name, { team, now = T0 - 1000, extra = {} } = {}) {
  const account = await signUpAccount(store, { name, password: PASSWORD, now: now - 500 });
  assert.equal(account.ok, true, `sign up ${name}`);
  const saved = await saveAccountProgress(store, {
    token: account.token,
    progress: bossProfile(team, extra),
    now,
  });
  assert.equal(saved.ok, true, `save ${name}`);
  return account;
}

// ---------------------------------------------------------------------------
// Rules: week, boss pick, fight simulation, rewards
// ---------------------------------------------------------------------------

test('boss weeks are UTC weeks: Monday 00:00 UTC to Sunday 23:59:59 UTC', () => {
  const monday = weekForTime(Date.UTC(2026, 11, 21, 0, 0, 0));
  assert.equal(monday.key, '2026-12-21');
  assert.equal(monday.index, 0);
  assert.equal(monday.startsAt, Date.UTC(2026, 11, 21, 0, 0, 0));
  assert.equal(monday.endsAt, Date.UTC(2026, 11, 28, 0, 0, 0));
  assert.equal(monday.daysLeft, 7);
  // Sunday 23:59:59 UTC is still the same week.
  const sunday = weekForTime(Date.UTC(2026, 11, 27, 23, 59, 59));
  assert.equal(sunday.key, '2026-12-21');
  assert.equal(sunday.daysLeft, 1);
  // One second later the next week starts with a new key.
  const next = weekForTime(Date.UTC(2026, 11, 28, 0, 0, 0));
  assert.equal(next.key, '2026-12-28');
  assert.equal(next.index, 1);
  assert.equal(next.startsAt, sunday.endsAt);
  // Every moment of the week maps to the same key.
  for (let d = 0; d < 7; d += 1) {
    const t = Date.UTC(2026, 11, 21 + d, 13, 37, 11);
    assert.equal(weekForTime(t).key, '2026-12-21');
  }
});

test('the boss comes from the high tiers, has its own name, look, moves and a big HP pool', () => {
  assert.deepEqual(BOSS_TIERS, ['divine', 'celestial', 'ancient', 'mythic']);
  assert.equal(BOSS_POOL.length, 420);
  assert.ok(BOSS_POOL.every((card) => BOSS_TIERS.includes(card.rarity)));
  assert.ok(BOSS_MAX_HP >= 2000, 'boss HP is far above a normal card');

  const def = bossForWeek(T0);
  assert.equal(def.week.key, '2026-12-21');
  const b = def.boss;
  assert.ok(BOSS_TIERS.includes(b.rarity), 'boss is from a high tier');
  assert.equal(b.baseName, getCard(b.cardId).name);
  assert.notEqual(b.name, b.baseName, 'boss has its own title');
  assert.ok(b.name.startsWith(b.baseName));
  assert.equal(b.image, `images/ascended/${b.cardId}.jpg`, 'boss uses the Ascended look');
  assert.ok(existsSync(path.join(root, 'app', b.image)), 'boss picture exists');
  assert.equal(b.health, BOSS_MAX_HP);
  assert.ok(b.attack >= 20, 'boss attack is boosted');
  assert.equal(b.isBoss, true);
  assert.equal(b.moves.length, 2);
  assert.equal(b.moves[0].id, 'boss-strike');
  assert.equal(b.moves[1].id, 'boss-roar');
  const species = b.baseName.split(' ')[0];
  assert.equal(b.moves[0].name, `${species} Strike`);
  assert.equal(b.moves[1].name, `${species} Roar`);
  assert.ok(b.moves[0].bonus >= 7 && b.moves[1].boost >= 6);

  // Same week gives the same boss on every device.
  assert.deepEqual(bossForWeek(T0 + 3 * 86400000).boss, b);
  // Next week gives a new boss.
  const nextBoss = bossForWeek(T0 + 7 * 86400000).boss;
  assert.notEqual(nextBoss.cardId, b.cardId);
  assert.notEqual(nextBoss.name, b.name);
  // The boss changes every week for a long run.
  const seen = new Set();
  for (let w = 0; w < 60; w += 1) seen.add(bossForWeek(T0 + w * 7 * 86400000).boss.cardId);
  assert.equal(seen.size, 60, 'a new boss each week across the whole pool');
});

test('simulateBossFight: 3 cards fight in order, damage equals boss HP lost, boss can be defeated', () => {
  const def = bossForWeek(T0);
  const boss = def.boss;
  const full = simulateBossFight({
    team: TEAM_A,
    boss,
    bossHp: BOSS_MAX_HP,
    playerName: 'Ani',
    now: T0,
    rng: seededRng(7),
  });
  assert.equal(full.team.length, BOSS_TEAM_SIZE);
  assert.ok(full.damage > 0, 'the team deals damage');
  assert.equal(full.bossHp + full.damage, BOSS_MAX_HP, 'damage equals the HP taken off the boss');
  assert.equal(full.bossMaxHp, BOSS_MAX_HP);
  assert.ok(full.steps.length > 0, 'there are replay steps');
  assert.ok(full.log.length > 0, 'there is a battle log');
  assert.ok(Array.isArray(full.duels));
  // The log uses the boss moves and never gives the player a normal win line.
  assert.ok(full.log.some((line) => line.includes(boss.name)), 'boss name is in the log');
  assert.ok(full.log.some((line) => line.includes(`${boss.moves[0].name}`) || line.includes(boss.name)));
  // Every step carries the fighters for the client replay and effects.
  for (const step of full.steps) {
    assert.ok(step.players && step.players.player && step.players.boss);
    assert.equal(step.players.boss.max_hp, BOSS_MAX_HP);
  }

  // When the boss has little HP left, a team finishes it and the HP stops at 0.
  const finish = simulateBossFight({
    team: TEAM_A,
    boss,
    bossHp: 5,
    playerName: 'Ani',
    now: T0,
    rng: seededRng(11),
  });
  assert.equal(finish.winner, 'player');
  assert.equal(finish.bossHp, 0);
  assert.equal(finish.damage, 5, 'damage is capped at the boss HP left');
  assert.ok(finish.steps[finish.steps.length - 1].status === 'finished');

  // A weak team of one low card deals less and takes damage from the boss.
  const weak = ['common', 'common', 'common'].map(
    (rarity) => NORMAL_CARDS.filter((card) => card.rarity === rarity)[0].id,
  );
  const weakFight = simulateBossFight({
    team: weak,
    boss,
    bossHp: BOSS_MAX_HP,
    playerName: 'Weak',
    now: T0,
    rng: seededRng(13),
  });
  assert.ok(weakFight.damage < full.damage, 'a weak team deals less damage');
  assert.equal(weakFight.bossHp + weakFight.damage, BOSS_MAX_HP);
  assert.ok(weakFight.steps.some((step) => step.players.player.max_hp < weakFight.steps[0].players.player.max_hp || step.players.player.hp < step.players.player.max_hp || weakFight.log.some((line) => line.includes('knocked out'))), 'the boss hits back');
});

test('boss rewards: top damage gets the crown and top 3 coins; everyone who joined gets coins', () => {
  const card = getCard(BOSS_CROWN_CARD_ID);
  assert.equal(card.rarity, BOSS_REWARD_RARITY);
  assert.equal(card.name, 'Boss Crown');
  assert.equal(BOSS_REWARD_CARD, BOSS_CROWN_CARD_ID);
  assert.equal(bossRewardCard().id, BOSS_CROWN_CARD_ID);
  assert.ok(BOSS_REWARD_CARD_IDS.includes(BOSS_CROWN_CARD_ID));
  assert.equal(card.image, 'images/cards/boss-crown.jpg');
  const art = path.join(root, 'app', 'images', 'cards', 'boss-crown.jpg');
  assert.ok(existsSync(art) && statSync(art).size > 1000, 'boss crown picture exists');
  const bytes = readFileSync(art);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], 'boss crown picture is a JPEG');
  // Special card like the Season Crown: outside the normal set, untradable/ungiftable.
  assert.equal(CARDS.length, 3087);
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(BINDER_TOTAL, 3080);
  assert.ok(!RARITIES.includes(BOSS_REWARD_RARITY));
  assert.equal(isSpecialCard(card), true);
  assert.equal(isSpecialCard(getCard(TEAM_A[0])), false);
  assert.match(binderNumber(card), /^#S\d+$/);

  const rows = [
    { nameKey: 'alpha', name: 'Alpha', damage: 900, best: 400, fights: 4 },
    { nameKey: 'bravo', name: 'Bravo', damage: 900, best: 500, fights: 3 },
    { nameKey: 'charlie', name: 'Charlie', damage: 500, best: 300, fights: 2 },
    { nameKey: 'delta', name: 'Delta', damage: 100, best: 100, fights: 1 },
    { nameKey: 'echo', name: 'Echo', damage: 0, best: 0, fights: 0 },
  ];
  const rewards = bossRewardsFor(rows);
  assert.equal(rewards.length, 4, 'players who never joined get nothing');
  // Tie on total damage: the higher best single fight ranks first.
  assert.deepEqual(
    rewards.map((r) => [r.place, r.name, r.coins, r.cardId]),
    [
      [1, 'Bravo', BOSS_JOIN_COINS + BOSS_PLACE_COINS[0], BOSS_CROWN_CARD_ID],
      [2, 'Alpha', BOSS_JOIN_COINS + BOSS_PLACE_COINS[1], null],
      [3, 'Charlie', BOSS_JOIN_COINS + BOSS_PLACE_COINS[2], null],
      [4, 'Delta', BOSS_JOIN_COINS, null],
    ],
  );
  assert.equal(BOSS_REWARD_PLACES, 3);
  assert.deepEqual(BOSS_PLACE_COINS, [300, 150, 75]);
  assert.equal(BOSS_JOIN_COINS, 25);
  // Coins stay small: one crown winner gets 325 coins a week at most, no per-fight coins.
  const topCoins = Math.max(...rewards.map((r) => r.coins));
  assert.equal(topCoins, 325);
  assert.ok(BOSS_FREE_TRIES + BOSS_EXTRA_TRY_MAX <= 10, 'tries per day are limited');
});

// ---------------------------------------------------------------------------
// Server checks in D1 / memory store
// ---------------------------------------------------------------------------

test('server: 5 free tries a day, the 6th is refused, extra tries cost 50 coins up to 5 a day', async () => {
  const store = memoryStore();
  const ani = await newPlayer(store, 'Ani', { team: TEAM_A });
  const first = await getBossStatus(store, { token: ani.token, now: T0 });
  assert.equal(first.ok, true);
  assert.equal(first.week.key, '2026-12-21');
  assert.equal(first.bossHp, BOSS_MAX_HP);
  assert.equal(first.state, 'open');
  assert.equal(first.joined, 0);
  assert.equal(first.me.triesLeft, BOSS_FREE_TRIES);
  assert.equal(first.me.triesMax, BOSS_FREE_TRIES);
  assert.equal(first.me.best, 0);
  assert.deepEqual(first.top, []);
  assert.equal(first.rewards.crownCard.id, BOSS_CROWN_CARD_ID);
  assert.equal(first.rewards.joinCoins, BOSS_JOIN_COINS);
  assert.equal(first.rewards.places.length, 3);

  let now = T0;
  let expectedDamage = 0;
  let bestDamage = 0;
  for (let i = 0; i < BOSS_FREE_TRIES; i += 1) {
    const res = await fightBoss(store, {
      token: ani.token,
      cardIds: TEAM_A,
      fightId: `boss-free-${i}`,
      now,
      rng: seededRng(100 + i),
    });
    assert.equal(res.ok, true, `fight ${i} works`);
    assert.equal(res.duplicate, undefined);
    assert.ok(res.damage > 0, 'server rolls the damage itself');
    assert.equal(res.status.me.triesLeft, BOSS_FREE_TRIES - i - 1);
    assert.equal(res.status.bossHp, BOSS_MAX_HP - (expectedDamage + res.damage));
    assert.equal(res.status.me.damage, expectedDamage + res.damage);
    assert.ok(Array.isArray(res.steps) && res.steps.length > 0, 'the server sends the replay');
    expectedDamage += res.damage;
    bestDamage = Math.max(bestDamage, res.damage);
    now += BOSS_FIGHT_COOLDOWN_MS + 1000;
  }
  const afterFive = await getBossStatus(store, { token: ani.token, now });
  assert.equal(afterFive.me.triesLeft, 0);
  assert.equal(afterFive.me.best, bestDamage);
  assert.equal(afterFive.joined, 1);
  assert.equal(afterFive.top.length, 1);
  assert.equal(afterFive.top[0].name, 'Ani');
  assert.equal(afterFive.top[0].me, true);

  // The 6th free try is refused; damage and tries do not change.
  const sixth = await fightBoss(store, {
    token: ani.token,
    cardIds: TEAM_A,
    fightId: 'boss-free-6',
    now,
    rng: seededRng(1),
  });
  assert.equal(sixth.ok, false);
  assert.equal(sixth.error, 'boss_no_tries');
  const still = await getBossStatus(store, { token: ani.token, now });
  assert.equal(still.bossHp, BOSS_MAX_HP - expectedDamage);
  assert.equal(still.me.triesLeft, 0);

  // Buying an extra try costs 50 coins and gives one more fight.
  const beforeCoins = (await getAccountProgress(store, { token: ani.token, now })).progress.coins;
  const bought = await buyBossTry(store, { token: ani.token, purchaseId: 'boss-buy-0001', now });
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, BOSS_EXTRA_TRY_COST);
  assert.equal(bought.cost, 50);
  assert.equal(bought.status.me.triesLeft, 1);
  assert.equal(bought.status.me.extraTries, 1);
  assert.equal(bought.progress.coins, beforeCoins - 50);
  // The same purchase id cannot be used again.
  const replay = await buyBossTry(store, { token: ani.token, purchaseId: 'boss-buy-0001', now });
  assert.equal(replay.ok, false);
  assert.equal(replay.error, 'purchase_used');
  // Use the bought try.
  now += 10;
  const extra = await fightBoss(store, {
    token: ani.token,
    cardIds: TEAM_A,
    fightId: 'boss-extra-1',
    now,
    rng: seededRng(33),
  });
  assert.equal(extra.ok, true);
  assert.equal(extra.status.me.triesLeft, 0);
  assert.equal(extra.status.me.extraTries, 1);

  // Up to 5 extra tries a day; the 6th purchase is refused.
  for (let i = 2; i <= BOSS_EXTRA_TRY_MAX; i += 1) {
    const more = await buyBossTry(store, {
      token: ani.token,
      purchaseId: `boss-buy-000${i}`,
      now: now + 10,
    });
    assert.equal(more.ok, true, `extra try ${i}`);
    assert.equal(more.status.me.extraTries, i);
  }
  const tooMany = await buyBossTry(store, {
    token: ani.token,
    purchaseId: 'boss-buy-0006',
    now: now + 20,
  });
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.error, 'boss_tries_max');

  // A new UTC day gives 5 free tries again; the total damage of the week stays.
  const nextDay = Date.UTC(2026, 11, 22, 0, 30, 0);
  const tomorrow = await getBossStatus(store, { token: ani.token, now: nextDay });
  assert.equal(tomorrow.me.triesLeft, BOSS_FREE_TRIES);
  assert.equal(tomorrow.me.damage, expectedDamage + extra.damage);
  assert.equal(tomorrow.me.fights, BOSS_FREE_TRIES + 1);
});

test('server: bad team, unowned cards, fast repeat, bad fight id and client damage are refused', async () => {
  const store = memoryStore();
  const ani = await newPlayer(store, 'Ani', { team: TEAM_A });
  const cal = await signUpAccount(store, { name: 'Cal', password: PASSWORD, now: T0 - 500 });
  assert.equal(cal.ok, true);
  // Cal owns only 2 cards: cannot fight yet.
  const twoCards = { ...defaultProfile(), collection: { ...defaultProfile().collection, [TEAM_A[0]]: 1, [TEAM_A[1]]: 1 } };
  await saveAccountProgress(store, { token: cal.token, progress: twoCards, now: T0 - 400 });

  const badId = await fightBoss(store, { token: ani.token, cardIds: TEAM_A, fightId: 'bad id!', now: T0 });
  assert.equal(badId.ok, false);
  assert.equal(badId.error, 'bad_fight');
  const noId = await fightBoss(store, { token: ani.token, cardIds: TEAM_A, fightId: '', now: T0 });
  assert.equal(noId.error, 'bad_fight');

  const two = await fightBoss(store, { token: ani.token, cardIds: TEAM_A.slice(0, 2), fightId: 'boss-a1', now: T0 });
  assert.equal(two.error, 'bad_team');
  const dupes = await fightBoss(store, {
    token: ani.token,
    cardIds: [TEAM_A[0], TEAM_A[0], TEAM_A[1]],
    fightId: 'boss-a2',
    now: T0,
  });
  assert.equal(dupes.error, 'bad_team');
  const unowned = await fightBoss(store, {
    token: ani.token,
    cardIds: [TEAM_A[0], TEAM_A[1], NORMAL_CARDS[NORMAL_CARDS.length - 1].id],
    fightId: 'boss-a3',
    now: T0,
  });
  assert.equal(unowned.ok, false);
  assert.ok(['bad_card', 'bad_team'].includes(unowned.error), 'unowned card is refused');
  // A card the account does not own is refused even if it is a real card.
  const notOwned = NORMAL_CARDS.find((card) => !TEAM_A.includes(card.id) && !TEAM_B.includes(card.id));
  const unowned2 = await fightBoss(store, {
    token: ani.token,
    cardIds: [TEAM_A[0], TEAM_A[1], notOwned.id],
    fightId: 'boss-a4',
    now: T0,
  });
  assert.equal(unowned2.ok, false);
  assert.ok(['bad_card', 'bad_team'].includes(unowned2.error));

  const notEnough = await fightBoss(store, { token: cal.token, cardIds: TEAM_A, fightId: 'boss-c1', now: T0 });
  assert.equal(notEnough.ok, false);
  assert.equal(notEnough.error, 'need_three_cards');

  // Client numbers are ignored: extra fields like damage / bossHp are not used.
  const first = await fightBoss(store, {
    token: ani.token,
    cardIds: TEAM_A,
    fightId: 'boss-ok-1',
    now: T0,
    rng: seededRng(21),
    damage: 999999,
    bossHp: 0,
    me: { damage: 999999 },
  });
  assert.equal(first.ok, true);
  assert.ok(first.damage > 0 && first.damage < 500, 'damage comes from the server fight only');
  assert.equal(first.bossHp, BOSS_MAX_HP - first.damage);
  assert.notEqual(first.bossHp, 0);

  // A second fight that comes too fast is refused with the rate-limit error.
  const fast = await fightBoss(store, {
    token: ani.token,
    cardIds: TEAM_A,
    fightId: 'boss-ok-2',
    now: T0 + 1000,
    rng: seededRng(23),
  });
  assert.equal(fast.ok, false);
  assert.equal(fast.error, 'boss_too_fast');
  const afterFast = await getBossStatus(store, { token: ani.token, now: T0 + 1100 });
  assert.equal(afterFast.me.damage, first.damage);
  assert.equal(afterFast.me.triesLeft, BOSS_FREE_TRIES - 1, 'a refused fight uses no try');

  // Same fight id again: no new damage, no new try used.
  const again = await fightBoss(store, {
    token: ani.token,
    cardIds: TEAM_A,
    fightId: 'boss-ok-1',
    now: T0 + BOSS_FIGHT_COOLDOWN_MS + 1000,
    rng: seededRng(22),
  });
  assert.equal(again.ok, true);
  assert.equal(again.duplicate, true);
  assert.equal(again.damage, first.damage);
  const status = await getBossStatus(store, { token: ani.token, now: T0 + BOSS_FIGHT_COOLDOWN_MS + 2000 });
  assert.equal(status.me.damage, first.damage, 'replayed fight adds no damage');
  assert.equal(status.me.triesLeft, BOSS_FREE_TRIES - 1, 'replayed fight uses no try');
});

test('server: all players share one HP pool; the boss dies at 0 HP and rewards are paid once', async () => {
  const store = memoryStore();
  const ani = await newPlayer(store, 'Ani', { team: TEAM_A });
  const sushi = await newPlayer(store, 'Sushi', { team: TEAM_B });
  const chad = await newPlayer(store, 'Chad', { team: TEAM_C });

  const f1 = await fightBoss(store, { token: ani.token, cardIds: TEAM_A, fightId: 'ani-1', now: T0, rng: seededRng(31) });
  assert.equal(f1.ok, true);
  const f2 = await fightBoss(store, { token: sushi.token, cardIds: TEAM_B, fightId: 'sushi-1', now: T0 + 100, rng: seededRng(32) });
  assert.equal(f2.ok, true);
  const f3 = await fightBoss(store, { token: chad.token, cardIds: TEAM_C, fightId: 'chad-1', now: T0 + 200, rng: seededRng(33) });
  assert.equal(f3.ok, true);

  const shared = await getBossStatus(store, { token: ani.token, now: T0 + 300 });
  assert.equal(shared.bossHp, BOSS_MAX_HP - f1.damage - f2.damage - f3.damage, 'all damage hits one shared pool');
  assert.equal(shared.joined, 3);
  assert.deepEqual(shared.top.map((row) => row.name), ['Ani', 'Sushi', 'Chad'].sort((a, b) => {
    const rowA = shared.top.find((r) => r.name === a);
    const rowB = shared.top.find((r) => r.name === b);
    return rowB.damage - rowA.damage || rowB.best - rowA.best || a.localeCompare(b);
  }), 'top list is ranked by damage');
  assert.equal(shared.top[0].damage >= shared.top[1].damage, true);
  assert.equal(shared.top[1].damage >= shared.top[2].damage, true);
  assert.equal(shared.top.reduce((sum, row) => sum + row.damage, 0), f1.damage + f2.damage + f3.damage);
  assert.equal(shared.state, 'open');

  const aniBefore = (await getAccountProgress(store, { token: ani.token, now: T0 + 300 })).progress;
  const sushiBefore = (await getAccountProgress(store, { token: sushi.token, now: T0 + 300 })).progress;
  const chadBefore = (await getAccountProgress(store, { token: chad.token, now: T0 + 300 })).progress;
  assert.equal(aniBefore.collection[BOSS_CROWN_CARD_ID], undefined, 'the crown is hidden until won');
  assert.equal(sushiBefore.collection[BOSS_CROWN_CARD_ID], undefined);

  // Force the shared HP low, then the next fight defeats the boss and closes the week.
  const weekKey = weekForTime(T0).key;
  const row = store.bossWeeks.get(weekKey);
  row.hp = 1;
  const closeTime = T0 + BOSS_FIGHT_COOLDOWN_MS + 3000;
  const finisher = await fightBoss(store, {
    token: chad.token,
    cardIds: TEAM_C,
    fightId: 'chad-2',
    now: closeTime,
    rng: seededRng(34),
  });
  assert.equal(finisher.ok, true);
  assert.equal(finisher.damage, 1, 'damage stops at the boss HP left');
  assert.equal(finisher.bossHp, 0);
  assert.equal(finisher.state, 'defeated');

  const closed = await getBossStatus(store, { token: ani.token, now: closeTime + 10 });
  assert.equal(closed.state, 'defeated');
  assert.equal(closed.week.closed, true);
  assert.equal(closed.bossHp, 0);
  assert.ok(closed.winner, 'the top damage dealer is shown as the winner');
  const winnerName = closed.top[0].name;
  const losers = closed.top.slice(1).map((r) => r.name);

  // Rewards in the table: one row per player for the week.
  const rewards = await store.listBossRewardsForWeek(weekKey);
  assert.equal(rewards.length, 3, 'one reward per player who joined');
  const byName = Object.fromEntries(rewards.map((r) => [r.name, r]));
  assert.equal(byName[winnerName].place, 1);
  assert.equal(byName[winnerName].coins, BOSS_JOIN_COINS + BOSS_PLACE_COINS[0]);
  assert.equal(byName[winnerName].cardId, BOSS_CROWN_CARD_ID);
  for (const name of losers) {
    assert.ok(byName[name], `${name} has a reward`);
    assert.notEqual(byName[name].cardId, BOSS_CROWN_CARD_ID, 'only the top dealer gets the crown');
    assert.ok(byName[name].coins >= BOSS_JOIN_COINS);
  }
  assert.equal(rewards.every((r) => r.paid === 1), true, 'all rewards are paid');

  // The crown and coins are now in the winner's account; the others get coins only.
  const accounts = { Ani: ani, Sushi: sushi, Chad: chad };
  const before = { Ani: aniBefore, Sushi: sushiBefore, Chad: chadBefore };
  for (const [name, account] of Object.entries(accounts)) {
    const now = (await getAccountProgress(store, { token: account.token, now: closeTime + 20 })).progress;
    const reward = byName[name];
    const delta = reward ? reward.coins : 0;
    assert.equal(now.coins, before[name].coins + delta, `${name} gets the right coins`);
    if (name === winnerName) {
      assert.equal(now.collection[BOSS_CROWN_CARD_ID], 1, 'winner has the Boss Crown card');
      assert.equal((now.coinsEarned || 0), (before[name].coinsEarned || 0) + delta);
    } else {
      assert.equal(now.collection[BOSS_CROWN_CARD_ID], undefined, `${name} has no crown`);
    }
  }

  // A closed week refuses new fights; another processBoss call pays nothing twice.
  const late = await fightBoss(store, { token: ani.token, cardIds: TEAM_A, fightId: 'ani-late', now: closeTime + 30 });
  assert.equal(late.ok, false);
  assert.equal(late.error, 'boss_closed');
  await processBoss(store, closeTime + 40);
  const again = await store.listBossRewardsForWeek(weekKey);
  assert.equal(again.length, 3, 'no double reward rows');
  const winnerAccount = accounts[winnerName];
  const winnerNow = (await getAccountProgress(store, { token: winnerAccount.token, now: closeTime + 50 })).progress;
  assert.equal(winnerNow.coins, before[winnerName].coins + byName[winnerName].coins, 'coins are paid once');
  assert.equal(winnerNow.collection[BOSS_CROWN_CARD_ID], 1);

  // Next week opens a new boss and shows the past week in the Boss tab data.
  const nextWeek = await getBossStatus(store, { token: ani.token, now: NEXT_WEEK });
  assert.equal(nextWeek.week.key, '2026-12-28');
  assert.equal(nextWeek.bossHp, BOSS_MAX_HP);
  assert.equal(nextWeek.joined, 0);
  assert.notEqual(nextWeek.boss.cardId, closed.boss.cardId);
  assert.equal(nextWeek.pastWeeks.length, 1);
  assert.equal(nextWeek.pastWeeks[0].weekKey, weekKey);
  assert.equal(nextWeek.pastWeeks[0].state, 'defeated');
  assert.equal(nextWeek.pastWeeks[0].winner, winnerName);
  assert.equal(nextWeek.pastWeeks[0].top3[0].name, winnerName);
  assert.ok(nextWeek.pastWeeks[0].myReward, 'my reward is shown in past weeks');
});

test('server: when the week ends with HP left, the week closes and rewards are paid', async () => {
  const store = memoryStore();
  const ani = await newPlayer(store, 'Ani', { team: TEAM_A });
  const bob = await newPlayer(store, 'Bob', { team: TEAM_B });
  const a1 = await fightBoss(store, { token: ani.token, cardIds: TEAM_A, fightId: 'w-ani-1', now: T0, rng: seededRng(41) });
  const b1 = await fightBoss(store, { token: bob.token, cardIds: TEAM_B, fightId: 'w-bob-1', now: T0 + 100, rng: seededRng(42) });
  assert.equal(a1.ok, true);
  assert.equal(b1.ok, true);
  const weekKey = weekForTime(T0).key;
  const aniBefore = (await getAccountProgress(store, { token: ani.token, now: T0 + 200 })).progress;

  // Before the week ends nothing is paid.
  assert.equal(await store.getBossReward(weekKey, usernameKey('Ani')), null);

  // After Sunday 23:59:59 UTC the week closes, even with boss HP left.
  const after = await getBossStatus(store, { token: ani.token, now: NEXT_WEEK });
  assert.equal(after.week.key, '2026-12-28');
  const oldWeek = await store.getBossWeek(weekKey);
  assert.ok(oldWeek.hp > 0, 'the boss still had HP');
  assert.ok(oldWeek.finalizedAt != null, 'the old week is finalized');
  assert.ok(oldWeek.winnerName);
  const rewards = await store.listBossRewardsForWeek(weekKey);
  assert.equal(rewards.length, 2);
  assert.equal(rewards.every((r) => r.paid === 1), true);
  const winner = rewards.find((r) => r.place === 1);
  const second = rewards.find((r) => r.place === 2);
  assert.equal(winner.cardId, BOSS_CROWN_CARD_ID);
  assert.equal(second.cardId, null);
  assert.equal(winner.coins, 325);
  assert.equal(second.coins, 25 + BOSS_PLACE_COINS[1]);
  const past = after.pastWeeks.find((w) => w.weekKey === weekKey);
  assert.equal(past.state, 'ended');
  assert.equal(past.top3.length, 2);
  assert.equal(past.myReward.place >= 1, true);

  // The crown was applied to the winner's saved account (and only the winner).
  const winnerAcc = winner.name === 'Ani' ? ani : bob;
  const loserAcc = winner.name === 'Ani' ? bob : ani;
  const winnerProgress = (await getAccountProgress(store, { token: winnerAcc.token, now: NEXT_WEEK + 10 })).progress;
  const loserProgress = (await getAccountProgress(store, { token: loserAcc.token, now: NEXT_WEEK + 10 })).progress;
  assert.equal(winnerProgress.collection[BOSS_CROWN_CARD_ID], 1);
  assert.equal(loserProgress.collection[BOSS_CROWN_CARD_ID], undefined);
  if (winner.name === 'Ani') {
    assert.equal(winnerProgress.coins, aniBefore.coins + winner.coins);
  }
  // Finalizing again does not pay twice.
  await processBoss(store, NEXT_WEEK + 20);
  const again = await store.listBossRewardsForWeek(weekKey);
  assert.equal(again.length, 2);
  const afterAgain = (await getAccountProgress(store, { token: ani.token, now: NEXT_WEEK + 30 })).progress;
  if (winner.name === 'Ani') assert.equal(afterAgain.coins, aniBefore.coins + winner.coins);
});

test('server: Sushi boss fights do not change Sushi daily pulls and lock rules', async () => {
  const store = memoryStore();
  const sushi = await newPlayer(store, 'Sushi', { team: TEAM_A });
  const key = usernameKey('Sushi');
  assert.equal((await store.getDailyPulls(key, DAY0)).pulls, 0);
  const f = await fightBoss(store, { token: sushi.token, cardIds: TEAM_A, fightId: 'sushi-pull-1', now: T0, rng: seededRng(51) });
  assert.equal(f.ok, true);
  // Boss fights never count as daily pulls and never touch the pull table.
  assert.equal((await store.getDailyPulls(key, DAY0)).pulls, 0);
  // Sushi's special card stays untouchable and outside packs.
  assert.equal(isSpecialCard(getCard('sushi-loser')), true);
  // The boss crown is not a Sushi card and does not unlock Sushi rules.
  const status = await getBossStatus(store, { token: sushi.token, now: T0 + 10 });
  assert.equal(status.ok, true);
  assert.equal((await store.getDailyPulls(key, DAY0)).pulls, 0);
});

test('HTTP routes: GET /api/boss, POST /api/boss/fight and POST /api/boss/try with safe status codes', async () => {
  const store = memoryStore();
  const ani = await newPlayer(store, 'Ani', { team: TEAM_A });
  let now = T0;
  const call = (method, route, body) =>
    handleOnlineRequest(
      new Request(`https://daily-rip.test${route}`, {
        method,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      }),
      store,
      { now: () => now, rng: seededRng(61) },
    );

  const anon = await call('GET', '/api/boss');
  assert.equal(anon.status, 401);
  assert.equal((await anon.json()).error, 'bad_session');

  const badBody = await call('POST', '/api/boss/fight', { token: ani.token, cardIds: TEAM_A, fightId: 'bad id' });
  assert.equal(badBody.status, 400);
  assert.equal((await badBody.json()).error, 'bad_fight');

  const statusRes = await call('GET', `/api/boss?token=${encodeURIComponent(ani.token)}`);
  assert.equal(statusRes.status, 200);
  const status = await statusRes.json();
  assert.equal(status.ok, true);
  assert.equal(status.bossHp, BOSS_MAX_HP);
  assert.ok(status.boss.name);

  const fightRes = await call('POST', '/api/boss/fight', {
    token: ani.token,
    cardIds: TEAM_A,
    fightId: 'http-1',
    damage: 999999,
  });
  assert.equal(fightRes.status, 200);
  const fight = await fightRes.json();
  assert.equal(fight.ok, true);
  assert.ok(fight.damage > 0 && fight.damage < 500, 'client damage is ignored over HTTP too');
  assert.ok(Array.isArray(fight.steps));
  assert.equal(fight.status.bossHp, BOSS_MAX_HP - fight.damage);

  // Too fast: 429 with the rate-limit error.
  now += 500;
  const fast = await call('POST', '/api/boss/fight', { token: ani.token, cardIds: TEAM_A, fightId: 'http-2' });
  assert.equal(fast.status, 429);
  assert.equal((await fast.json()).error, 'boss_too_fast');

  // Buy a try over HTTP.
  const buy = await call('POST', '/api/boss/try', { token: ani.token, purchaseId: 'http-buy-0001' });
  assert.equal(buy.status, 200);
  const bought = await buy.json();
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, 50);
  assert.equal(bought.status.me.extraTries, 1);

  // No token on POST gives 401.
  const noToken = await call('POST', '/api/boss/try', { purchaseId: 'http-buy-0002' });
  assert.equal(noToken.status, 401);
});

test('D1 schema, adapter methods and cache hooks for the boss tables are present', () => {
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  const core = readFileSync(path.join(root, 'app', 'js', 'online-core.js'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  for (const table of ['boss_weeks', 'boss_damage', 'boss_fights', 'boss_tries', 'boss_rewards']) {
    assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `schema has ${table}`);
    assert.ok(core.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `worker ready() creates ${table}`);
    assert.ok(core.includes(`FROM ${table}`) || core.includes(`INTO ${table}`), `worker uses ${table}`);
  }
  assert.ok(schema.includes('CREATE INDEX IF NOT EXISTS boss_rewards_name ON boss_rewards (name_key)'));
  assert.ok(schema.includes('PRIMARY KEY (week_key, name_key)'));
  // Shared HP and rewards are updated with server-side SQL only.
  assert.ok(core.includes('UPDATE boss_weeks SET hp = MAX(0, hp - ?) WHERE week_key = ?'));
  assert.ok(core.includes('INSERT OR IGNORE INTO boss_fights'));
  assert.ok(core.includes('INSERT OR IGNORE INTO boss_rewards'));
  assert.ok(core.includes('SELECT DISTINCT card_id FROM boss_rewards'));
  assert.ok(core.includes("path === '/api/boss'"));
  assert.ok(core.includes("path === '/api/boss/fight'"));
  assert.ok(core.includes("path === '/api/boss/try'"));
  assert.ok(core.includes("boss_too_fast: 'Boss fights are coming in too fast. Wait a few seconds.'"));
  // Offline cache: new files and version.
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v53';"));
  assert.ok(sw.includes("'js/boss.js'"));
  assert.ok(existsSync(path.join(root, 'app', 'images/cards/boss-crown.jpg')), 'boss crown art exists');
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'boss art is cached on first view');
  // Normal card count is unchanged by the special boss card.
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(CARDS.length, 3087);
});

test('boss UI hooks: Boss tab, flat black + yellow style, replay, try button and reward card', () => {
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const html = read('app/index.html');
  const main = read('app/js/main.js');
  const css = read('app/styles.css');
  const online = read('app/js/online.js');
  const sw = read('app/sw.js');

  assert.ok(html.includes('data-tab="boss"'));
  assert.ok(html.includes('>Weekly boss</b>') && html.includes('data-tab="boss"'), 'Weekly boss is in the Fight menu');
  assert.ok((html.match(/class="nav-btn"/g) || []).length <= 6, 'the bottom bar stays short (one line, 6 buttons)');
  assert.ok(css.includes('repeat(6, minmax(0, 1fr))'));
  assert.ok(css.includes('overflow-x: hidden'));
  for (const text of ['.boss-hero', '.boss-art', '.boss-hp-bar', '.boss-reward-card', '.boss-crown-art', '#FFD84D', 'repeat(6, minmax(0, 1fr))', '#view[data-tab="boss"] .btn.primary', 'overflow-wrap: anywhere']) {
    assert.ok(css.includes(text), `styles.css includes ${text}`);
  }
  for (const text of [
    'function renderBoss',
    'function loadBoss',
    'function bossConfirmFight',
    'function beginBossReplay',
    'function playBossStep',
    'function showBossStepFx',
    'function finishBossReplay',
    'function bossBuyTry',
    'function grantBossRewardCards',
    'data-action="boss-fight-start"',
    'data-action="boss-fight-confirm"',
    'data-action="boss-buy-try"',
    'data-action="boss-team-toggle"',
    'data-action="boss-team-up"',
    'data-action="boss-team-down"',
    'data-action="boss-team-remove"',
    'data-action="boss-refresh"',
    'data-action="boss-back"',
    "if (tab === 'boss') loadBoss();",
    "else if (tab === 'boss') renderBoss();",
    'Top 10 damage',
    'Buy 1 more try',
    'Shared boss HP',
    'Players joined',
    'Your best damage',
    'Your tries left',
    'BOSS_REWARD_CARD_NAME',
    'BOSS_CROWN_CARD_ID',
    'BOSS_REWARD_RARITY',
    'BOSS_REWARD_CARD_IDS',
    'playHitFx(',
    'boss-card',
    'boss-crown',
  ]) {
    assert.ok(main.includes(text), `main.js includes ${text}`);
  }
  assert.ok(online.includes("call('GET', `/api/boss?token="));
  assert.ok(online.includes("call('POST', '/api/boss/fight'"));
  assert.ok(online.includes("call('POST', '/api/boss/try'"));
  for (const msg of ['bad_fight', 'boss_closed', 'boss_no_tries', 'boss_too_fast', 'boss_tries_max']) {
    assert.ok(online.includes(`${msg}:`), `online.js has message ${msg}`);
  }
  assert.ok(main.includes('ONLINE_MESSAGES.boss_closed'));
  assert.ok(main.includes('ONLINE_MESSAGES.bad_team'));
  assert.ok(sw.includes("'js/boss.js'"));
  // Version 1.41.0 in every place.
  assert.ok(read('app/version.json').includes('1.41.0'));
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.41.0'"));
  assert.ok(read('package.json').includes('"version": "1.41.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 14100'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.41.0"'));
  const ios = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal((ios.match(/CURRENT_PROJECT_VERSION = 14100;/g) || []).length, 2);
  assert.equal((ios.match(/MARKETING_VERSION = 1\.41\.0;/g) || []).length, 2);
  // Release notes and README cover the boss event.
  const notes = read('release-notes/1.37.0.md');
  for (const text of ['weekly boss', 'Boss tab', 'Boss Crown', 'daily-rip-web-v49', '/api/boss/fight', '5 free tries', 'Top 3', '25 coins']) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const readme = read('README.md');
  for (const text of ['1.41.0', 'weekly boss battle', 'Boss Crown', 'daily-rip-web-v53', 'test/boss.test.js']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
});

test('boss crown card works with the profile and collection helpers', () => {
  const profile = normalizeProfile({ ...defaultProfile(), collection: { ...defaultProfile().collection, [BOSS_CROWN_CARD_ID]: 1 } });
  assert.equal(profile.collection[BOSS_CROWN_CARD_ID], 1);
  const card = getCard(BOSS_CROWN_CARD_ID);
  assert.equal(card.rarity, BOSS_REWARD_RARITY);
  assert.ok(card.ability && card.ability.name && card.ability.text);
  assert.ok(Number.isInteger(card.attack) && Number.isInteger(card.health));
  assert.equal(BOSS_REWARD_CARD_NAME, 'Boss Crown');
  assert.equal(BOSS_REWARD_CARD, BOSS_CROWN_CARD_ID);
});
