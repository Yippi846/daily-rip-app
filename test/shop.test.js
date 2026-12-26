// Tests for the coin shop: packs and odds, variants, extra rips, prices,
// server-side checks (coins, replay, no free variants), double spend, sync,
// D1 tables and the UI hooks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, RARITIES, getCard, isSpecialCard } from '../app/js/cards.js';
import { defaultProfile, mergeProfiles, normalizeProfile } from '../app/js/profile.js';
import { effectiveCard } from '../app/js/upgrade.js';
import {
  SHOP_EXTRA_RIP_COST,
  SHOP_PACKS,
  SHOP_VARIANTS,
  VARIANT_STYLES,
  getShopPack,
  getShopVariant,
  normalizePurchaseId,
  normalizeVariantStyle,
  packOddsText,
  rollShopPack,
  variantRank,
} from '../app/js/shop.js';
import {
  buyShopExtraRips,
  buyShopPack,
  buyShopVariant,
  d1Store,
  getAccountProgress,
  handleOnlineRequest,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
  swapTradeCards,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'queen1977!';
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const CARD = 'nibbles-sock-goblin';

function profileWith({ coins = 0, collection = {}, variants = {} } = {}) {
  const base = defaultProfile();
  return normalizeProfile({
    ...base,
    collection,
    variants,
    coins,
    coinsEarned: coins,
    coinsSpent: 0,
  });
}

async function newAccount(store, name, progress) {
  const account = await signUpAccount(store, { name, password: PASSWORD, now: T0 });
  assert.equal(account.ok, true);
  const saved = await saveAccountProgress(store, { token: account.token, progress, now: T0 + 1 });
  assert.equal(saved.ok, true);
  return account;
}

// ---------------------------------------------------------------------------
// Pure shop rules
// ---------------------------------------------------------------------------

test('the shop has seven packs with rising prices, odds that add to 100 and a rarity or better', () => {
  assert.equal(SHOP_PACKS.length, 7);
  assert.deepEqual(SHOP_PACKS.map((pack) => pack.id), ['common', 'rare', 'epic', 'mythic', 'ancient', 'celestial', 'divine']);
  for (let i = 1; i < SHOP_PACKS.length; i += 1) {
    assert.ok(SHOP_PACKS[i].cost > SHOP_PACKS[i - 1].cost, 'prices go up');
  }
  for (const pack of SHOP_PACKS) {
    const total = Object.values(pack.odds).reduce((sum, n) => sum + n, 0);
    assert.equal(total, 100, `${pack.id} odds add to 100`);
    const keys = Object.keys(pack.odds);
    assert.ok(keys.every((rarity) => RARITIES.includes(rarity)), 'only normal rarities');
    assert.ok(keys.includes(pack.id), 'pack gives its own rarity');
    assert.ok(keys.indexOf(pack.id) === 0, 'own rarity is the first listed');
    assert.ok(pack.cost > 0);
    const text = packOddsText(pack);
    for (const rarity of keys) assert.ok(text.includes(`${rarity[0].toUpperCase()}${rarity.slice(1)} ${pack.odds[rarity]}%`));
  }
  assert.deepEqual(SHOP_VARIANTS.map((v) => v.id), ['gold', 'holo']);
  assert.ok(SHOP_VARIANTS[1].cost > SHOP_VARIANTS[0].cost);
  assert.ok(SHOP_EXTRA_RIP_COST > 0);
  assert.equal(getShopPack('common').id, 'common');
  assert.equal(getShopPack('nope'), undefined);
  assert.equal(getShopVariant('gold').id, 'gold');
  assert.equal(getShopVariant('nope'), undefined);
});

test('every shop pack gives only normal cards of the allowed rarities, never a special card', () => {
  const rng = seededRng(4242);
  const seenByPack = new Map(SHOP_PACKS.map((pack) => [pack.id, new Set()]));
  for (let i = 0; i < 6000; i += 1) {
    const pack = SHOP_PACKS[i % SHOP_PACKS.length];
    const rolled = rollShopPack(pack.id, rng);
    assert.ok(rolled, 'pack rolled');
    assert.equal(rolled.pack.id, pack.id);
    assert.equal(isSpecialCard(rolled.card), false, 'no special card');
    assert.ok(!['untouchable', 'joke'].includes(rolled.card.rarity));
    assert.ok(NORMAL_CARDS.includes(rolled.card));
    assert.ok(pack.odds[rolled.card.rarity] > 0, `${rolled.card.rarity} allowed in ${pack.id}`);
    assert.ok(RARITIES.indexOf(rolled.card.rarity) >= RARITIES.indexOf(pack.id), 'rarity or better');
    assert.equal(rolled.rarity, rolled.card.rarity);
    seenByPack.get(pack.id).add(rolled.card.rarity);
  }
  // Common pack can give all four rarities. Rare and epic never give common.
  assert.deepEqual([...seenByPack.get('common')].sort(), ['common', 'rare', 'epic', 'legendary'].sort());
  assert.equal(seenByPack.get('rare').has('common'), false);
  assert.equal(seenByPack.get('rare').has('rare'), true);
  assert.equal(seenByPack.get('epic').has('common'), false);
  assert.equal(seenByPack.get('epic').has('rare'), false);
  assert.equal(seenByPack.get('epic').has('epic'), true);
  assert.equal(rollShopPack('missing', rng), null);
});

test('purchase ids and variant styles are checked strictly', () => {
  assert.equal(normalizePurchaseId('pack_abc123'), 'pack_abc123');
  assert.equal(normalizePurchaseId('short'), null);
  assert.equal(normalizePurchaseId('bad id with spaces'), null);
  assert.equal(normalizePurchaseId('x'.repeat(81)), null);
  assert.equal(normalizePurchaseId(null), null);
  assert.equal(normalizeVariantStyle('gold'), 'gold');
  assert.equal(normalizeVariantStyle('holo'), 'holo');
  assert.equal(normalizeVariantStyle('diamond'), null);
  assert.ok(variantRank('holo') > variantRank('gold'));
  assert.equal(variantRank('unknown'), -1);
  assert.deepEqual(VARIANT_STYLES, ['gold', 'holo']);
});

// ---------------------------------------------------------------------------
// Variants in the profile
// ---------------------------------------------------------------------------

test('profile variants keep normal cards only, merge by best style and never change stats', () => {
  const raw = profileWith({
    coins: 0,
    collection: { [CARD]: 2, 'sushi-loser': 1 },
    variants: { [CARD]: 'gold', 'sushi-loser': 'holo', 'not-a-card': 'gold', 'mochi-moth': 'diamond' },
  });
  assert.deepEqual(raw.variants, { [CARD]: 'gold' });

  const plain = profileWith({ collection: { [CARD]: 2 } });
  const gold = profileWith({ collection: { [CARD]: 2 }, variants: { [CARD]: 'gold' } });
  const holo = profileWith({ collection: { [CARD]: 2 }, variants: { [CARD]: 'holo' } });
  for (const p of [plain, gold, holo]) {
    const card = effectiveCard(p, CARD);
    assert.equal(card.attack, getCard(CARD).attack);
    assert.equal(card.health, getCard(CARD).health);
    assert.equal(card.level, 1);
    assert.equal(card.stage, 1);
  }

  const merged = mergeProfiles(gold, holo);
  assert.equal(merged.variants[CARD], 'holo');
  assert.equal(mergeProfiles(holo, gold).variants[CARD], 'holo');
  assert.equal(mergeProfiles(plain, plain).variants[CARD], undefined);

  // A trade moves cards, never variants.
  const giver = profileWith({ collection: { [CARD]: 1 }, variants: { [CARD]: 'holo' } });
  const receiver = profileWith({ collection: { 'mochi-moth': 1 } });
  const swapped = swapTradeCards(giver, receiver, CARD, 'mochi-moth', T0);
  assert.equal(swapped.giver.variants[CARD], 'holo', 'variant stays on the account, not in the trade');
  assert.equal(swapped.receiver.variants[CARD], undefined);
  assert.equal(swapped.receiver.collection[CARD], 1);
});

// ---------------------------------------------------------------------------
// Server checks: packs
// ---------------------------------------------------------------------------

test('a pack costs coins, adds one card, and a replayed purchase id is refused', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Buyer', profileWith({ coins: 100 }));
  const rng = seededRng(7);
  const bought = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'pack_first_1',
    now: T0 + 10,
    rng,
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, 40);
  assert.equal(bought.cardId, bought.card.id);
  assert.equal(isSpecialCard(bought.card), false);
  assert.equal(bought.isNew, true);
  assert.equal(bought.progress.coins, 60);
  assert.equal(bought.progress.coinsSpent, 40);
  assert.equal(bought.progress.collection[bought.cardId], 1);

  // Same purchase id again: refused, no second card, no second charge.
  const replay = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'pack_first_1',
    now: T0 + 11,
    rng: seededRng(99),
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.error, 'purchase_used');
  const afterReplay = await getAccountProgress(store, { token: account.token, now: T0 + 12 });
  assert.equal(afterReplay.progress.coins, 60);
  assert.equal(afterReplay.progress.coinsSpent, 40);
  assert.deepEqual(afterReplay.progress.collection, { [bought.cardId]: 1 });

  // Same seeded roll with a new purchase id: duplicate adds a copy.
  const again = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'pack_second_2',
    now: T0 + 13,
    rng: seededRng(7),
  });
  assert.equal(again.ok, true);
  assert.equal(again.cardId, bought.cardId);
  assert.equal(again.isNew, false);
  assert.equal(again.duplicate, true);
  assert.equal(again.progress.coins, 20);
  assert.equal(again.progress.collection[bought.cardId], 2);
  assert.equal(await store.getShopSpend('buyer'), 80);
});

test('a pack purchase without enough coins is refused and changes nothing', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Poor', profileWith({ coins: 10 }));
  const result = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'pack_poor_1',
    now: T0 + 10,
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'not_enough_coins');
  assert.equal(ONLINE_MESSAGES.not_enough_coins, 'Not enough coins.');
  const state = await getAccountProgress(store, { token: account.token, now: T0 + 11 });
  assert.equal(state.progress.coins, 10);
  assert.equal(state.progress.coinsSpent, 0);
  assert.deepEqual(state.progress.collection, {});
  assert.equal(await store.getShopSpend('poor'), 0, 'failed buy leaves no spend row');

  const zero = await newAccount(store, 'Zero', profileWith({ coins: 0 }));
  const noCoins = await buyShopPack(store, {
    token: zero.token,
    packId: 'epic',
    purchaseId: 'pack_zero_1',
    now: T0 + 10,
  });
  assert.equal(noCoins.ok, false);
  assert.equal(noCoins.error, 'not_enough_coins');

  const badPack = await buyShopPack(store, {
    token: account.token,
    packId: 'free-pack',
    purchaseId: 'pack_bad_1',
    now: T0 + 12,
  });
  assert.equal(badPack.error, 'bad_item');
  const badId = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'x',
    now: T0 + 13,
  });
  assert.equal(badId.error, 'bad_purchase');
  const noToken = await buyShopPack(store, {
    token: 'nope',
    packId: 'common',
    purchaseId: 'pack_notoken_1',
    now: T0 + 14,
  });
  assert.equal(noToken.error, 'bad_session');
});

test('two buys at the same time cannot spend the same coins twice', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Racer', profileWith({ coins: 100 }));
  const [a, b] = await Promise.all([
    buyShopPack(store, { token: account.token, packId: 'rare', purchaseId: 'race_one_1', now: T0 + 10 }),
    buyShopPack(store, { token: account.token, packId: 'rare', purchaseId: 'race_two_2', now: T0 + 10 }),
  ]);
  const wins = [a, b].filter((r) => r.ok);
  const loses = [a, b].filter((r) => !r.ok);
  assert.equal(wins.length, 1, 'exactly one buy wins');
  assert.equal(loses.length, 1, 'the other buy fails');
  assert.equal(loses[0].error, 'not_enough_coins');
  const state = await getAccountProgress(store, { token: account.token, now: T0 + 11 });
  assert.equal(state.progress.coins, 0);
  assert.equal(state.progress.coinsSpent, 100);
  assert.equal(Object.keys(state.progress.collection).length, 1);
  assert.equal(await store.getShopSpend('racer'), 100);
});

// ---------------------------------------------------------------------------
// Server checks: variants and extra rips
// ---------------------------------------------------------------------------

test('a variant needs an owned normal card, is bought once and can upgrade gold to holo', async () => {
  const store = memoryStore();
  const account = await newAccount(
    store,
    'Styler',
    profileWith({ coins: 500, collection: { [CARD]: 1, 'sushi-loser': 1 } }),
  );
  const before = await getAccountProgress(store, { token: account.token, now: T0 + 2 });
  const statsBefore = effectiveCard(before.progress, CARD);

  const unowned = await buyShopVariant(store, {
    token: account.token,
    cardId: 'mochi-moth',
    style: 'gold',
    purchaseId: 'var_unowned_1',
    now: T0 + 10,
  });
  assert.equal(unowned.error, 'card_not_owned');

  for (const cardId of ['sushi-loser', 'freddie-mercury']) {
    const special = await buyShopVariant(store, {
      token: account.token,
      cardId,
      style: 'gold',
      purchaseId: `var_special_${cardId}`,
      now: T0 + 11,
    });
    assert.equal(special.error, 'card_not_variantable', `${cardId} has no variant`);
  }
  const badCard = await buyShopVariant(store, {
    token: account.token,
    cardId: 'not-a-card',
    style: 'gold',
    purchaseId: 'var_badcard_1',
    now: T0 + 12,
  });
  assert.equal(badCard.error, 'bad_item');
  const badStyle = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'diamond',
    purchaseId: 'var_badstyle_1',
    now: T0 + 13,
  });
  assert.equal(badStyle.error, 'bad_item');

  const gold = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'var_gold_1',
    now: T0 + 14,
  });
  assert.equal(gold.ok, true);
  assert.equal(gold.cost, 80);
  assert.equal(gold.style, 'gold');
  assert.equal(gold.progress.variants[CARD], 'gold');
  assert.equal(gold.progress.coins, 420);
  assert.equal(gold.progress.coinsSpent, 80);

  // Stats and health are the same after the variant.
  const statsAfter = effectiveCard(gold.progress, CARD);
  assert.equal(statsAfter.attack, statsBefore.attack);
  assert.equal(statsAfter.health, statsBefore.health);
  assert.equal(statsAfter.level, statsBefore.level);
  assert.equal(statsAfter.stage, statsBefore.stage);

  const replay = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'var_gold_1',
    now: T0 + 15,
  });
  assert.equal(replay.error, 'purchase_used');

  const sameAgain = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'var_gold_2',
    now: T0 + 16,
  });
  assert.equal(sameAgain.error, 'variant_owned');
  assert.equal(await store.getShopSpend('styler'), 80);

  const holo = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'holo',
    purchaseId: 'var_holo_1',
    now: T0 + 17,
  });
  assert.equal(holo.ok, true);
  assert.equal(holo.cost, 150);
  assert.equal(holo.progress.variants[CARD], 'holo');
  assert.equal(holo.progress.coins, 270);

  const downgrade = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'var_gold_3',
    now: T0 + 18,
  });
  assert.equal(downgrade.error, 'variant_owned');
  assert.equal(await store.getShopSpend('styler'), 230);

  const poor = await newAccount(store, 'NoCoins', profileWith({ coins: 5, collection: { [CARD]: 1 } }));
  const noCoins = await buyShopVariant(store, {
    token: poor.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'var_poor_1',
    now: T0 + 19,
  });
  assert.equal(noCoins.error, 'not_enough_coins');
});

test('a device cannot grant itself variants through a progress save', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Cheater', profileWith({ coins: 100, collection: { [CARD]: 1 } }));
  const forged = profileWith({
    coins: 100,
    collection: { [CARD]: 1 },
    variants: { [CARD]: 'holo', 'mochi-moth': 'gold' },
  });
  const saved = await saveAccountProgress(store, {
    token: account.token,
    progress: forged,
    now: T0 + 10,
  });
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.progress.variants, {}, 'nothing from the device');

  // A real shop variant stays after later saves, and the device cannot change it.
  const bought = await buyShopVariant(store, {
    token: account.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'var_real_1',
    now: T0 + 11,
  });
  assert.equal(bought.ok, true);
  const later = await saveAccountProgress(store, {
    token: account.token,
    progress: profileWith({ coins: 100, collection: { [CARD]: 1 }, variants: { [CARD]: 'holo' } }),
    now: T0 + 12,
  });
  assert.equal(later.progress.variants[CARD], 'gold', 'server variant kept, forged holo ignored');
  assert.equal(later.progress.coins, 20, 'shop coins are still spent');
});

test('a save from before a shop purchase cannot give the shop coins back', async () => {
  const store = memoryStore();
  const stale = profileWith({ coins: 100 });
  const account = await newAccount(store, 'Stale', stale);
  const bought = await buyShopPack(store, {
    token: account.token,
    packId: 'common',
    purchaseId: 'pack_stale_1',
    now: T0 + 10,
    rng: seededRng(5),
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.progress.coins, 60);
  const saved = await saveAccountProgress(store, {
    token: account.token,
    progress: stale,
    now: T0 + 11,
  });
  assert.equal(saved.ok, true);
  assert.equal(saved.progress.coins, 60);
  assert.equal(saved.progress.coinsSpent, 40);
  assert.equal(saved.progress.collection[bought.cardId], 1);
});

test('extra rips cost a fixed price and a replay is refused', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'Ripper', profileWith({ coins: 120 }));
  const bought = await buyShopExtraRips(store, {
    token: account.token,
    purchaseId: 'rip_buy_1',
    now: T0 + 10,
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, SHOP_EXTRA_RIP_COST);
  assert.equal(bought.progress.coins, 120 - SHOP_EXTRA_RIP_COST);
  assert.equal(bought.progress.extraRips, 1);
  assert.equal(bought.progress.ripsEarned, 1);
  assert.equal(bought.progress.coinsSpent, SHOP_EXTRA_RIP_COST);

  const replay = await buyShopExtraRips(store, {
    token: account.token,
    purchaseId: 'rip_buy_1',
    now: T0 + 11,
  });
  assert.equal(replay.error, 'purchase_used');
  const state = await getAccountProgress(store, { token: account.token, now: T0 + 12 });
  assert.equal(state.progress.coins, 70);
  assert.equal(state.progress.extraRips, 1);

  await saveAccountProgress(store, {
    token: account.token,
    progress: profileWith({ coins: 10 }),
    now: T0 + 12,
  });
  const poorAccount = await newAccount(store, 'RipPoor', profileWith({ coins: 10 }));
  const poor = await buyShopExtraRips(store, {
    token: poorAccount.token,
    purchaseId: 'rip_poor_1',
    now: T0 + 13,
  });
  assert.equal(poor.error, 'not_enough_coins');
  const noToken = await buyShopExtraRips(store, { token: 'nope', purchaseId: 'rip_notoken_1', now: T0 + 14 });
  assert.equal(noToken.error, 'bad_session');
});

// ---------------------------------------------------------------------------
// HTTP routes, D1 adapter, UI hooks
// ---------------------------------------------------------------------------

test('the shop HTTP routes buy a pack, a variant and extra rips', async () => {
  const store = memoryStore();
  const account = await newAccount(store, 'HttpBuy', profileWith({ coins: 300, collection: { [CARD]: 1 } }));
  const post = (url, body) =>
    handleOnlineRequest(
      new Request(`https://daily-rip.test${url}`, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
      store,
      { now: () => T0 + 10, rng: seededRng(11) },
    );
  const packRes = await post('/api/shop/pack', {
    token: account.token,
    packId: 'rare',
    purchaseId: 'http_pack_1',
  });
  assert.equal(packRes.status, 200);
  const packBody = await packRes.json();
  assert.equal(packBody.ok, true);
  assert.equal(packBody.cost, 100);
  assert.equal(packBody.progress.coins, 200);

  const variantRes = await post('/api/shop/variant', {
    token: account.token,
    cardId: CARD,
    style: 'gold',
    purchaseId: 'http_var_1',
  });
  assert.equal(variantRes.status, 200);
  const variantBody = await variantRes.json();
  assert.equal(variantBody.ok, true);
  assert.equal(variantBody.progress.variants[CARD], 'gold');
  assert.equal(variantBody.progress.coins, 120);

  const ripRes = await post('/api/shop/rips', { token: account.token, purchaseId: 'http_rip_1' });
  assert.equal(ripRes.status, 200);
  const ripBody = await ripRes.json();
  assert.equal(ripBody.ok, true);
  assert.equal(ripBody.progress.coins, 120 - SHOP_EXTRA_RIP_COST);
  assert.equal(ripBody.progress.extraRips, 1);

  const replayRes = await post('/api/shop/pack', {
    token: account.token,
    packId: 'rare',
    purchaseId: 'http_pack_1',
  });
  assert.equal(replayRes.status, 400);
  assert.equal((await replayRes.json()).error, 'purchase_used');

  const noSession = await post('/api/shop/rips', { token: 'bad', purchaseId: 'http_rip_2' });
  assert.equal(noSession.status, 401);
  assert.equal((await noSession.json()).error, 'bad_session');
});

test('the d1 store keeps shop purchases, spend and compare-and-set progress', async () => {
  const progress = new Map();
  const purchases = new Map();
  const keyOf = (key, purchaseId) => `${key}|${purchaseId}`;
  const db = {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async run() {
          if (sql.startsWith('CREATE TABLE') || sql.startsWith('CREATE INDEX')) return { success: true };
          if (sql.startsWith('INSERT OR IGNORE INTO shop_purchases')) {
            const [key, purchaseId, item, cost, created] = stmt.args;
            const k = keyOf(key, purchaseId);
            if (purchases.has(k)) return { meta: { changes: 0 } };
            purchases.set(k, { purchase_id: purchaseId, item, cost, created_at: created, name_key: key });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM shop_purchases')) {
            const [key, purchaseId] = stmt.args;
            return { meta: { changes: purchases.delete(keyOf(key, purchaseId)) ? 1 : 0 } };
          }
          if (sql.startsWith('INSERT OR IGNORE INTO progress')) {
            const [key, data, updated] = stmt.args;
            if (progress.has(key)) return { meta: { changes: 0 } };
            progress.set(key, { data, updated });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE progress SET data = ?, updated_at = ? WHERE name_key = ? AND data = ?')) {
            const [data, updated, key, expected] = stmt.args;
            const row = progress.get(key);
            if (!row || row.data !== expected) return { meta: { changes: 0 } };
            progress.set(key, { data, updated });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          return { results: [] };
        },
        async first() {
          if (sql.startsWith('SELECT COALESCE(SUM(cost), 0) AS total FROM shop_purchases WHERE name_key = ?')) {
            const key = stmt.args[0];
            let total = 0;
            for (const row of purchases.values()) if (row.name_key === key) total += Number(row.cost) || 0;
            return { total };
          }
          if (sql.startsWith('SELECT data, updated_at FROM progress WHERE name_key = ?')) {
            const row = progress.get(stmt.args[0]);
            return row ? { data: row.data, updated_at: row.updated } : null;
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
  const store = d1Store(db);
  await store.init();
  assert.equal(await store.claimShopPurchase('ani', 'buy_1', 'pack:common', 40, 1000), true);
  assert.equal(await store.claimShopPurchase('ani', 'buy_1', 'pack:common', 40, 1001), false, 'replay loses');
  assert.equal(await store.getShopSpend('ani'), 40);
  assert.equal(await store.getShopSpend('other'), 0);
  await store.deleteShopPurchase('ani', 'buy_1');
  assert.equal(await store.getShopSpend('ani'), 0);

  assert.equal(await store.getProgressRaw('ani'), null);
  const empty = profileWith({ coins: 25 });
  assert.equal(await store.putProgressIf('ani', null, empty, 2000), true);
  assert.equal(await store.putProgressIf('ani', null, empty, 2001), false, 'second insert loses');
  const raw = await store.getProgressRaw('ani');
  const next = profileWith({ coins: 10 });
  assert.equal(await store.putProgressIf('ani', raw.data, next, 3000), true);
  assert.equal(await store.putProgressIf('ani', raw.data, empty, 3001), false, 'stale compare loses');
  assert.equal(JSON.parse((await store.getProgressRaw('ani')).data).coins, 10);
});

test('the shop UI, schema, cache, version and messages are present in the app', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  const index = readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');

  for (const fn of ['buyPack', 'buyVariant', 'buyExtraRips']) assert.ok(online.includes(fn), fn);
  for (const key of ['bad_item', 'not_enough_coins', 'purchase_used', 'bad_purchase', 'variant_owned', 'card_not_variantable']) {
    assert.ok(online.includes(`${key}:`), `online message ${key}`);
    assert.ok(ONLINE_MESSAGES[key], `message text ${key}`);
  }
  assert.ok(index.includes('data-tab="shop"'), 'shop tab button');
  assert.ok(main.includes("case 'shop-pack'"));
  assert.ok(main.includes("case 'shop-variant'"));
  assert.ok(main.includes("case 'shop-rip'"));
  assert.ok(main.includes("case 'shop-done'"));
  assert.ok(main.includes('data-action="shop-pack"'));
  assert.ok(main.includes('data-action="shop-variant"'));
  assert.ok(main.includes('data-action="shop-rip"'));
  assert.ok(main.includes('packOddsText'), 'odds shown under each pack');
  assert.ok(main.includes('shopBuyPack') && main.includes('shopBuyVariant') && main.includes('shopBuyExtraRips'));
  assert.ok(main.includes('function renderShop()'));
  assert.ok(main.includes("newPurchaseId('pack')"));
  assert.ok(main.includes("newPurchaseId('variant')"));
  assert.ok(main.includes("newPurchaseId('rip')"));
  assert.ok(main.includes('v-${style}') && main.includes('v-${variant}'), 'variant classes on cards');
  assert.ok(sw.includes("'js/shop.js'"), 'shop rules cached for offline use');
  assert.ok(css.includes('repeat(6, minmax(0, 1fr))'), 'six calm nav buttons fit');
  assert.ok(css.includes('.shop-pack') && css.includes('.shop-odds') && css.includes('.v-gold') && css.includes('.v-holo'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS shop_purchases'));
  assert.ok(schema.includes('PRIMARY KEY (name_key, purchase_id)'));
  assert.ok(readFileSync(path.join(root, 'app', 'version.json'), 'utf8').includes('1.41.0'));
});
