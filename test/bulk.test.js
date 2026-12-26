import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, RARITIES } from '../app/js/cards.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';
import {
  SHOP_BULK_SIZES,
  SHOP_PACKS,
  bestShopCard,
  groupShopCards,
  shopBulkCost,
  shopBulkDiscount,
} from '../app/js/shop.js';
import {
  buyShopPack,
  claimRipPulls,
  getAccountProgress,
  handleOnlineRequest,
  memoryStore,
  saveAccountProgress,
  signInAccount,
  signUpAccount,
  unlockAccount,
  usernameKey,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'bulkpass1';
const T0 = Date.UTC(2026, 11, 26, 12, 0, 0);
const DAY0 = '2026-12-26';

function profileWith({ coins = 0 } = {}) {
  const base = defaultProfile();
  return normalizeProfile({
    ...base,
    coins,
    coinsEarned: coins,
    coinsSpent: 0,
    lastRipDay: DAY0,
  });
}

async function newAccount(store, name, coins) {
  const account = await signUpAccount(store, { name, password: PASSWORD, now: T0 });
  assert.equal(account.ok, true);
  const saved = await saveAccountProgress(store, {
    token: account.token,
    progress: profileWith({ coins }),
    now: T0,
  });
  assert.equal(saved.ok, true);
  return account;
}

test('bulk prices: 1 normal, 5 is 5% off and 10 is 10% off for every pack', () => {
  assert.deepEqual(SHOP_BULK_SIZES, [1, 5, 10]);
  assert.equal(shopBulkDiscount(1), 0);
  assert.equal(shopBulkDiscount(5), 5);
  assert.equal(shopBulkDiscount(10), 10);
  const expected = {
    common: { 1: 40, 5: 190, 10: 360 },
    rare: { 1: 100, 5: 475, 10: 900 },
    epic: { 1: 220, 5: 1045, 10: 1980 },
    mythic: { 1: 500, 5: 2375, 10: 4500 },
    ancient: { 1: 900, 5: 4275, 10: 8100 },
    celestial: { 1: 1400, 5: 6650, 10: 12600 },
    divine: { 1: 2200, 5: 10450, 10: 19800 },
  };
  for (const pack of SHOP_PACKS) {
    for (const qty of SHOP_BULK_SIZES) {
      const cost = shopBulkCost(pack.cost, qty);
      assert.equal(Number.isInteger(cost), true, `${pack.id} x${qty} is a whole number`);
      assert.equal(cost, expected[pack.id][qty], `${pack.id} x${qty}`);
      if (qty === 5) assert.ok(cost < pack.cost * 5, '5 packs cost less than 5 singles');
      if (qty === 10) assert.ok(cost < pack.cost * 10, '10 packs cost less than 10 singles');
    }
  }
  assert.equal(shopBulkCost(40, 2), null, 'unsupported count has no price');
});

test('bulk summary helpers find the best card and group the rest by rarity', () => {
  const common = NORMAL_CARDS.find((card) => card.rarity === 'common');
  const rare = NORMAL_CARDS.find((card) => card.rarity === 'rare');
  const epic = NORMAL_CARDS.find((card) => card.rarity === 'epic');
  const cards = [
    { card: common, cardId: common.id, rarity: 'common', isNew: true },
    { card: epic, cardId: epic.id, rarity: 'epic', isNew: true },
    { card: common, cardId: common.id, rarity: 'common', isNew: false },
    { card: rare, cardId: rare.id, rarity: 'rare', isNew: false },
  ];
  const best = bestShopCard(cards);
  assert.equal(best.card.id, epic.id, 'epic is the best pull');
  const groups = groupShopCards(cards);
  assert.deepEqual(groups.map((group) => group.rarity), ['epic', 'rare', 'common']);
  assert.equal(groups[2].cards.length, 1, 'same card is grouped once');
  assert.equal(groups[2].cards[0].count, 2, 'copies are counted');
  assert.equal(groups[2].cards[0].isNew, true, 'new flag is kept for the group');
  assert.ok(RARITIES.includes(epic.rarity));
});

test('one bulk purchase opens 10 packs, charges once and a replay changes nothing', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'BulkBuyer', 360);
  const bought = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'bulk_ten_1',
    count: 10,
    now: T0 + 10,
    rng: seededRng(21),
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, 360);
  assert.equal(bought.count, 10);
  assert.equal(bought.cards.length, 10);
  assert.equal(bought.cardsAdded, 10);
  assert.equal(bought.discountPercent, 10);
  assert.ok(bought.bestCard);
  const sum = Object.values(bought.progress.collection).reduce((total, n) => total + n, 0);
  assert.equal(sum, 10, '10 cards were added');
  assert.equal(bought.progress.coins, 0, 'exact coins are enough and never go negative');
  assert.equal(bought.progress.coinsSpent, 360, 'coins are charged once');
  assert.equal(await store.getShopSpend(usernameKey('BulkBuyer')), 360);

  // Same purchase id again: no second charge and no second set of cards.
  const replay = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'bulk_ten_1',
    count: 10,
    now: T0 + 20,
    rng: seededRng(22),
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.error, 'purchase_used');
  const after = await getAccountProgress(store, { token: account.token, now: T0 + 30 });
  assert.equal(after.progress.coins, 0);
  assert.equal(after.progress.coinsSpent, 360);
  assert.deepEqual(after.progress.collection, bought.progress.collection);
  assert.equal(await store.getShopSpend(usernameKey('BulkBuyer')), 360);
});

test('a double tap with the same purchase id cannot buy twice at the same time', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'DoubleTap', 1000);
  const args = {
    token: account.token,
    packId: 'rare',
    purchaseId: 'bulk_race_1',
    count: 5,
    now: T0 + 10,
    rng: seededRng(31),
  };
  const [a, b] = await Promise.all([
    buyShopPack(store, { ...args, rng: seededRng(31) }),
    buyShopPack(store, { ...args, rng: seededRng(32) }),
  ]);
  const wins = [a, b].filter((result) => result.ok);
  const loses = [a, b].filter((result) => !result.ok);
  assert.equal(wins.length, 1, 'one purchase wins');
  assert.equal(loses.length, 1, 'the double tap is refused');
  assert.equal(loses[0].error, 'purchase_used');
  assert.equal(wins[0].cost, 475);
  const state = await getAccountProgress(store, { token: account.token, now: T0 + 20 });
  assert.equal(state.progress.coins, 525, 'charged once at the 5-pack price');
  assert.equal(state.progress.coinsSpent, 475);
  const sum = Object.values(state.progress.collection).reduce((total, n) => total + n, 0);
  assert.equal(sum, 5, 'opened 5 cards once');
  assert.equal(await store.getShopSpend(usernameKey('DoubleTap')), 475);
});

test('a bulk buy without enough coins is refused with a clear message and changes nothing', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'ShortCoins', 359);
  const refused = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'bulk_short_1',
    count: 10,
    now: T0 + 10,
    rng: seededRng(41),
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'not_enough_coins');
  assert.equal(refused.message, 'Not enough coins.');
  assert.equal(ONLINE_MESSAGES.not_enough_coins, 'Not enough coins.');
  const state = await getAccountProgress(store, { token: account.token, now: T0 + 20 });
  assert.equal(state.progress.coins, 359, 'coins are untouched');
  assert.equal(state.progress.coinsSpent, 0);
  assert.deepEqual(state.progress.collection, {});
  assert.equal(await store.getShopSpend(usernameKey('ShortCoins')), 0);
  assert.equal((await store.getDailyPulls(usernameKey('ShortCoins'), DAY0)).pulls, 0);

  for (const count of [0, 2, 3, 11, -5]) {
    const bad = await buyShopPack(store, {
      token: account.token,
      packId: 'common',
      purchaseId: `bulk_bad_${count}`,
      count,
      now: T0 + 30,
    });
    assert.equal(bad.ok, false, `count ${count} is refused`);
    assert.equal(bad.error, 'bad_pack_count');
  }
});

test('a single pack still works with the normal price and result fields', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'SingleBuyer', 100);
  const bought = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'single_pack_1',
    now: T0 + 10,
    rng: seededRng(51),
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, 40);
  assert.equal(bought.cardId, bought.card.id);
  assert.equal(bought.progress.coins, 60);
  assert.equal(bought.cards.length, 1);
});

test('Sushi coin packs count as pulls and the 11th pull locks him', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Sushi', 50000);
  const key = usernameKey('Sushi');
  const ten = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'sushi_bulk_10',
    count: 10,
    now: T0 + 10,
    rng: seededRng(61),
  });
  assert.equal(ten.ok, true);
  assert.equal((await store.getDailyPulls(key, DAY0)).pulls, 10);
  assert.equal(await store.getAccountLock(key), null);

  const over = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'sushi_bulk_over',
    count: 1,
    now: T0 + 20,
    rng: seededRng(62),
  });
  assert.equal(over.ok, false);
  assert.equal(over.error, 'daily_pull_limit');
  assert.equal(over.message, 'Daily pull limit reached (10). Try again tomorrow.');
  assert.equal(over.locked, true);
  assert.ok(await store.getAccountLock(key));
  // The refused buy did not charge coins or add cards.
  const state = await getAccountProgress(store, { token: account.token, now: T0 + 30 });
  assert.equal(state.ok, false);
  assert.equal(state.error, 'account_locked');
  const saved = await store.getProgress(key);
  assert.equal(normalizeProfile(saved.profile).coins, 50000 - 360);

  const lockedSignIn = await signInAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 + 40 });
  assert.equal(lockedSignIn.ok, false);
  assert.equal(lockedSignIn.message, 'This account is locked.');
  assert.equal(await unlockAccount(store, 'Sushi'), true);
  const back = await signInAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 + 50 });
  assert.equal(back.ok, true);
});

test('Sushi rip pulls and coin packs share the same daily pull count', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Sushi', 50000);
  const key = usernameKey('Sushi');
  const rips = await claimRipPulls(store, { token: account.token, count: 7, now: T0 + 10 });
  assert.equal(rips.ok, true);
  assert.equal(rips.pulls, 7);

  const bulk = await buyShopPack(store, {
    token: account.token,
    packId: 'rare',
    purchaseId: 'sushi_mix_over',
    count: 5,
    now: T0 + 20,
    rng: seededRng(71),
  });
  assert.equal(bulk.ok, false);
  assert.equal(bulk.error, 'daily_pull_limit');
  assert.equal(bulk.message, 'Daily pull limit reached (10). Try again tomorrow.');
  assert.ok(await store.getAccountLock(key));
  const pulls = await store.getDailyPulls(key, DAY0);
  assert.equal(pulls.pulls, 7, 'the refused bulk buy is not counted');
  const saved = await store.getProgress(key);
  assert.equal(normalizeProfile(saved.profile).coins, 50000, 'no coins were charged');
});

test('Sushi can buy packs again on a new UTC day and a locked account cannot buy', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Sushi', 50000);
  const key = usernameKey('Sushi');
  const first = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'sushi_day1',
    count: 5,
    now: T0 + 10,
    rng: seededRng(81),
  });
  assert.equal(first.ok, true);
  const nextDay = Date.UTC(2026, 11, 27, 1, 0, 0);
  const second = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'sushi_day2',
    count: 5,
    now: nextDay,
    rng: seededRng(82),
  });
  assert.equal(second.ok, true);
  assert.equal((await store.getDailyPulls(key, '2026-12-27')).pulls, 5);

  await store.setAccountLock(key, 'manual', nextDay);
  const blocked = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'sushi_locked',
    count: 1,
    now: nextDay + 10,
    rng: seededRng(83),
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'account_locked');
  assert.equal(blocked.message, 'This account is locked.');
});

test('shop HTTP route accepts bulk count and returns the right errors', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'HttpBulk', 500);
  const post = async (body, now = T0 + 10) => {
    const request = new Request('https://daily-rip.test/api/shop/pack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return handleOnlineRequest(request, store, { now: () => now, rng: seededRng(91) });
  };
  let response = await post({
    token: account.token,
    packId: 'rare',
    purchaseId: 'http_bulk_1',
    count: 5,
  });
  assert.equal(response.status, 200);
  let data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.cost, 475);
  assert.equal(data.cards.length, 5);
  assert.equal(data.progress.coins, 25);

  response = await post({
    token: account.token,
    packId: 'rare',
    purchaseId: 'http_bulk_bad_count',
    count: 3,
  });
  assert.equal(response.status, 400);
  data = await response.json();
  assert.equal(data.error, 'bad_pack_count');
});

test('bulk UI hooks, flat black and yellow style, cache and version are present', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  for (const needle of [
    'shop-bulk-row',
    'shop-bulk-btn',
    'data-count',
    'shopBulkCost',
    'shopBulkDiscount',
    'showShopBulkRevealOverlay',
    'groupShopCards',
    'bestShopCard',
    'Best pull',
    'coins spent',
    'cards added',
    "newPurchaseId('pack')",
  ]) {
    assert.ok(main.includes(needle), `main.js has ${needle}`);
  }
  assert.ok(online.includes('buyPack') && online.includes('count'));
  assert.ok(css.includes('.shop-bulk-row') && css.includes('.shop-best-card'));
  assert.ok(css.includes('#FFD84D'), 'yellow bulk buttons');
  assert.ok(css.includes('background: #000'), 'flat black pack/panel');
  assert.ok(css.includes('@keyframes shop-shine'), 'best card shiny effect');
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr)'), 'one column at 320px');
  assert.ok(sw.includes("'js/shop.js'"));
  assert.ok(sw.includes("'daily-rip-web-v50'"));
  assert.ok(readFileSync(path.join(root, 'app', 'version.json'), 'utf8').includes('1.38.0'));
});
