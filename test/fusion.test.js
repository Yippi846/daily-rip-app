// Tests for card fusion and card nicknames: pure rules, saves, server checks,
// D1-style purchase safety, untradable fused cards, battles and UI hooks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, NORMAL_CARDS, RARITIES, getCard } from '../app/js/cards.js';
import {
  binderSummary,
  BINDER_TOTAL,
} from '../app/js/binder.js';
import {
  FUSION_COST,
  NICKNAME_MAX,
  REFINED_ATTACK_BONUS,
  REFINED_HEALTH_BONUS,
  fuseCards,
  fusionPlan,
  isFusionId,
  mergeNicknames,
  nextRarity,
  nicknameFor,
  normalizeFusionCard,
  normalizeFusionCard as normalizeFusion,
  normalizeFusions,
  normalizeNickname,
  setNickname,
} from '../app/js/fusion.js';
import {
  defaultProfile,
  mergeProfiles,
  normalizeProfile,
  ownedCardsByPower,
} from '../app/js/profile.js';
import { canUpgrade, effectiveCard, statsAt } from '../app/js/upgrade.js';
import { applyAction, createBattle, sideCard } from '../app/js/game.js';
import {
  addFriend,
  createRoom,
  createTradeOffer,
  getAccountProgress,
  getFriendCollection,
  handleOnlineRequest,
  joinRoom,
  memoryStore,
  performFusion,
  pickCard,
  saveAccountProgress,
  sendGift,
  signUpAccount,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'fusion123';
const T0 = Date.UTC(2026, 11, 26, 12, 0, 0);
const A = 'nibbles-sock-goblin';
const B = 'mochi-moth';

const normals = NORMAL_CARDS;
const CARD_RARE = normals.find((card) => card.rarity === 'rare');
const CARD_DIVINE = normals.find((card) => card.id !== CARD_RARE.id && card.rarity === 'divine');
const CARD_DIVINE_2 = normals.find(
  (card) => card.rarity === 'divine' && card.id !== CARD_DIVINE.id && card.id !== CARD_RARE.id,
);
const CARD_EPIC = normals.find((card) => card.rarity === 'epic');
const CARD_LEGEND = normals.find((card) => card.rarity === 'legendary');

function profileWith({
  coins = 0,
  collection = {},
  levels = {},
  evolved = {},
  fusions = [],
  nicknames = {},
  nicknameStamps = {},
} = {}) {
  // Level-up spending is part of normalizeProfile's coin ledger, so earn enough
  // extra and mark it spent to leave exactly `coins` in the wallet.
  return normalizeProfile({
    ...defaultProfile(),
    collection,
    levels,
    evolved,
    fusions,
    nicknames,
    nicknameStamps,
    coins,
    coinsEarned: coins + 5000,
    coinsSpent: 5000,
  });
}

function maxed(cardId, extra = {}) {
  return { collection: { [cardId]: 1, ...(extra.collection || {}) }, levels: { [cardId]: 5, ...(extra.levels || {}) } };
}

test('normal cards can fuse only at level 5, when owned, and special cards never', () => {
  const lowLevel = profileWith({ coins: 1000, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 4, [B]: 5 } });
  assert.equal(fusionPlan(lowLevel, A, B).error, 'need_max_level');
  const notOwned = profileWith({ coins: 1000, collection: { [A]: 1 }, levels: { [A]: 5, [B]: 5 } });
  assert.equal(fusionPlan(notOwned, A, B).error, 'card_not_owned');
  const oneCopy = profileWith({ coins: 1000, collection: { [A]: 1 }, levels: { [A]: 5 } });
  assert.equal(fusionPlan(oneCopy, A, A).error, 'need_two_copies');
  const special = profileWith({
    coins: 1000,
    collection: { 'sushi-loser': 1, [A]: 1 },
    levels: { [A]: 5 },
  });
  assert.equal(fusionPlan(special, 'sushi-loser', A).error, 'cannot_fuse_special');
  assert.equal(fusionPlan(profileWith({ coins: 1000 }), '', '').error, 'need_two_cards');
});

test('two different level 5 cards fuse into a stronger fused card with both moves', () => {
  const profile = profileWith({ coins: 700, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const plan = fusionPlan(profile, A, B);
  assert.equal(plan.ok, true);
  assert.equal(plan.cost, FUSION_COST);
  assert.equal(plan.same, false);
  const a = getCard(A);
  const b = getCard(B);
  const effA = statsAt(a, 5, 1);
  const effB = statsAt(b, 5, 1);
  assert.equal(plan.card.attack, effA.attack + effB.attack);
  assert.equal(plan.card.health, effA.health + effB.health);
  assert.equal(plan.card.rarity, nextRarity(a.rarity));
  assert.equal(plan.card.kind, 'fused');
  assert.equal(plan.card.fused, true);
  assert.equal(plan.card.refined, false);
  assert.equal(plan.card.ability.name, a.ability.name);
  assert.equal(plan.card.secondAbility.name, b.ability.name);
  assert.ok(plan.card.name.includes(a.name) && plan.card.name.includes(b.name));

  const fused = fuseCards(profile, { cardA: A, cardB: B, id: 'fusion-test-ab', now: T0 });
  assert.equal(fused.ok, true);
  assert.equal(fused.profile.coins, 200);
  assert.equal(fused.profile.coinsSpent, profile.coinsSpent + FUSION_COST);
  assert.equal(fused.profile.fusions.length, 1);
  assert.equal(fused.profile.collection[A], undefined, 'copy A is used up');
  assert.equal(fused.profile.collection[B], undefined, 'copy B is used up');
  assert.equal(fused.profile.levels[A], undefined, 'level entry is cleaned');
  assert.equal(fused.profile.levels[B], undefined);
  assert.equal(fused.card.id, 'fusion-test-ab');
  assert.ok(isFusionId(fused.card.id));
  assert.equal(getCard(fused.card.id), undefined, 'fused cards stay out of the fixed card list');
  assert.equal(CARDS.some((card) => card.id === fused.card.id), false);
});

test('same card fusion makes a Refined card with a tier up and boosted stats', () => {
  const card = getCard(A);
  const profile = profileWith({ coins: 600, collection: { [A]: 2 }, levels: { [A]: 5 } });
  const effective = statsAt(card, 5, 1);
  const fused = fuseCards(profile, { cardA: A, cardB: A, id: 'fusion-test-aa', now: T0 });
  assert.equal(fused.ok, true);
  assert.equal(fused.same, true);
  assert.equal(fused.card.refined, true);
  assert.equal(fused.card.kind, 'refined');
  assert.equal(fused.card.name, effectiveCard(profile, A).name);
  assert.equal(fused.card.rarity, nextRarity(card.rarity));
  assert.equal(fused.card.attack, effective.attack + REFINED_ATTACK_BONUS);
  assert.equal(fused.card.health, effective.health + REFINED_HEALTH_BONUS);
  assert.equal(fused.card.ability.name, card.ability.name);
  assert.equal(fused.card.secondAbility, null);
  assert.equal(fused.profile.collection[A], undefined, 'both copies are used up');
  assert.equal(fused.profile.fusions.length, 1);
  assert.equal(fused.profile.coins, 100);
});

test('tier goes up one step and Divine stays Divine with a stat boost', () => {
  assert.equal(nextRarity('common'), 'rare');
  assert.equal(nextRarity('legendary'), 'mythic');
  assert.equal(nextRarity('celestial'), 'divine');
  assert.equal(nextRarity('divine'), 'divine');
  const common = profileWith({ coins: 500, collection: { [A]: 2 }, levels: { [A]: 5 } });
  assert.equal(fusionPlan(common, A, A).card.rarity, 'rare');

  const profile = profileWith({
    coins: 2000,
    collection: { [CARD_DIVINE.id]: 2, [CARD_DIVINE_2.id]: 1 },
    levels: { [CARD_DIVINE.id]: 5, [CARD_DIVINE_2.id]: 5 },
  });
  const refined = fusionPlan(profile, CARD_DIVINE.id, CARD_DIVINE.id);
  assert.equal(refined.ok, true);
  assert.equal(refined.card.rarity, 'divine');
  assert.ok(refined.card.attack > statsAt(CARD_DIVINE, 5, 1).attack);
  const mixed = fusionPlan(profile, CARD_DIVINE.id, CARD_DIVINE_2.id);
  assert.equal(mixed.ok, true);
  assert.equal(mixed.card.rarity, 'divine');
  assert.equal(mixed.card.attack, statsAt(CARD_DIVINE, 5, 1).attack + statsAt(CARD_DIVINE_2, 5, 1).attack);
});

test('a fusion needs 500 coins and a valid new id, and the profile is not changed on error', () => {
  const poor = profileWith({ coins: 499, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const result = fuseCards(poor, { cardA: A, cardB: B, id: 'fusion-test-poor', now: T0 });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'not_enough_coins');
  assert.equal(poor.coins, 499);
  assert.equal(poor.fusions.length, 0);
  const rich = profileWith({ coins: 600, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  assert.equal(fuseCards(rich, { cardA: A, cardB: B, id: 'bad id', now: T0 }).error, 'bad_fusion');
  assert.equal(fuseCards(rich, { cardA: A, cardB: B, id: 'fusion-test-1', now: T0 }).ok, true);
});

test('fused cards cannot be fused again, are untradable bonus cards and work in battles', () => {
  const profile = profileWith({
    coins: 2000,
    collection: { [A]: 2, [B]: 1, [CARD_RARE.id]: 1 },
    levels: { [A]: 5, [B]: 5, [CARD_RARE.id]: 5 },
  });
  const fused = fuseCards(profile, { cardA: A, cardB: B, id: 'fusion-abc-123', now: T0 });
  assert.equal(fused.ok, true);
  const next = normalizeProfile(fused.profile);
  assert.equal(fusionPlan(next, fused.card.id, A).error, 'cannot_fuse_fused');
  assert.equal(fusionPlan(next, A, fused.card.id).error, 'cannot_fuse_fused');
  assert.equal(fused.card.untradable, true);

  // Binder: fused cards are bonus rows and do not add to the 1580 set count.
  const summary = binderSummary(next, {});
  assert.equal(summary.total, BINDER_TOTAL);
  const normalOwned = Object.keys(next.collection).length;
  assert.equal(summary.ownedCount, normalOwned);
  assert.equal(summary.bonusCount, 1);
  const bonus = summary.rows.find((row) => row.fused);
  assert.ok(bonus);
  assert.equal(bonus.card.id, fused.card.id);
  assert.equal(bonus.card.refined, false);
  assert.equal(bonus.owned, true);
  const foundByNick = binderSummary(next, { query: 'fusion friend' });
  assert.equal(foundByNick.rows.length, 0);

  // Battle picker: strongest card can be a fused card; it works as a battle card.
  const owned = ownedCardsByPower(next);
  assert.ok(owned.some((card) => card.id === fused.card.id));
  const battleCard = effectiveCard(next, fused.card.id);
  assert.equal(battleCard.attack, fused.card.attack);
  assert.equal(battleCard.health, fused.card.health);
  const foe = getCard(CARD_RARE.id);
  const battle = createBattle({
    id: 'b-fusion-test',
    challenger: { userId: 'p1', name: 'You', card: battleCard },
    opponent: { userId: 'cpu', name: 'CPU', card: foe },
    now: new Date(T0),
  });
  assert.equal(sideCard(battle.players.p1).secondAbility.name, fused.card.secondAbility.name);
  const firstAbility = applyAction(battle, 'p1', 'ability');
  assert.equal(firstAbility.ok, true);
  assert.equal(battle.players.p1.ability_used, true);
  // The second move from the other parent can be used once per battle.
  battle.turn = 'p1';
  const secondAbility = applyAction(battle, 'p1', 'ability2');
  assert.equal(secondAbility.ok, true);
  assert.equal(battle.players.p1.ability2_used, true);
  battle.turn = 'p1';
  const again = applyAction(battle, 'p1', 'ability2');
  assert.equal(again.ok, false, 'the second move cannot be used twice');
});

test('fused cards are stored in the save and merged without duplicates', () => {
  const profile = profileWith({ coins: 1000, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const fused = fuseCards(profile, { cardA: A, cardB: B, id: 'fusion-merge-1', now: T0 });
  const stored = normalizeProfile(fused.profile);
  assert.equal(stored.fusions.length, 1);
  assert.equal(stored.fusions[0].id, 'fusion-merge-1');
  const again = mergeProfiles(stored, stored);
  assert.equal(again.fusions.length, 1, 'merging the same save twice keeps one fused card');
  const otherDevice = mergeProfiles(profile, stored);
  assert.equal(otherDevice.fusions.length, 1);
  const bad = normalizeFusions([{ id: 'fusion-x', name: 'Bad', rarity: 'divine', attack: 99, health: 99 }]);
  assert.equal(bad.length, 0, 'broken fused card data is dropped');
  assert.equal(normalizeFusionCard(null), null);
  // reset (empty save) clears fused cards and nicknames
  const empty = normalizeProfile(defaultProfile());
  assert.equal(empty.fusions.length, 0);
  assert.equal(empty.nicknames && Object.keys(empty.nicknames).length, 0);
});

// ---------------------------------------------------------------------------
// Nicknames
// ---------------------------------------------------------------------------

test('nicknames are plain text, trimmed and 1 to 16 characters', () => {
  assert.equal(NICKNAME_MAX, 16);
  assert.equal(normalizeNickname('  Fluffy  '), 'Fluffy');
  assert.equal(normalizeNickname('  <b>Fluffy</b>  '), 'b Fluffy /b');
  assert.equal(normalizeNickname('a\u0000b\tc'), 'a b c');
  assert.equal(normalizeNickname('abcdefghijklmnopqrstuvwxyz'), 'abcdefghijklmnop');
  assert.equal(normalizeNickname('   '), '');
  assert.equal(normalizeNickname(null), '');
});

test('a nickname can be set on any owned card, reset with empty, and never changes the real name', () => {
  const card = getCard(A);
  const profile = profileWith({ coins: 0, collection: { [A]: 1 } });
  assert.equal(getCard(A).name, card.name, 'the fixed card list never changes');
  const set = setNickname(profile, A, '  Fluffy  ', T0);
  assert.equal(set.ok, true);
  assert.equal(set.nickname, 'Fluffy');
  const stored = normalizeProfile(set.profile);
  assert.equal(nicknameFor(stored, A), 'Fluffy');
  assert.equal(getCard(A).name, card.name);
  const cleared = setNickname(stored, A, '', T0 + 1000);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.reset, true);
  assert.equal(nicknameFor(normalizeProfile(cleared.profile), A), '');

  const notOwned = profileWith({ coins: 0, collection: {} });
  assert.equal(setNickname(notOwned, A, 'Nope').error, 'card_not_owned');
  assert.equal(setNickname(profile, 'not-a-card', 'Nope').error, 'unknown_card');
});

test('nicknames follow the owner save, merge by time stamp and keep a cleared nickname cleared', () => {
  const profile = profileWith({
    coins: 1000,
    collection: { [A]: 1, [B]: 1, [CARD_RARE.id]: 1 },
    levels: { [A]: 5, [B]: 5 },
  });
  const fused = normalizeProfile(fuseCards(profile, { cardA: A, cardB: B, id: 'fusion-nick-1', now: T0 }).profile);
  const nickFused = setNickname(fused, 'fusion-nick-1', 'Buddy', T0 + 10);
  assert.equal(nickFused.ok, true);
  const withNick = normalizeProfile(nickFused.profile);
  assert.equal(nicknameFor(withNick, 'fusion-nick-1'), 'Buddy');

  const older = normalizeProfile(setNickname(withNick, CARD_RARE.id, 'Old', T0 + 5).profile);
  const newer = normalizeProfile(setNickname(withNick, CARD_RARE.id, 'New', T0 + 20).profile);
  const merged = mergeProfiles(older, newer);
  assert.equal(merged.nicknames[CARD_RARE.id], 'New');
  const mergedBack = mergeProfiles(newer, older);
  assert.equal(mergedBack.nicknames[CARD_RARE.id], 'New', 'the newer stamp wins either way');
  const cleared = normalizeProfile(setNickname(newer, CARD_RARE.id, '', T0 + 30).profile);
  const mergeCleared = mergeProfiles(newer, cleared);
  assert.equal(mergeCleared.nicknames[CARD_RARE.id], undefined, 'a cleared nickname is not brought back');
  const direct = mergeNicknames({ nicknames: { x: 'a' }, nicknameStamps: { x: 5 } }, { nicknames: { x: 'b' }, nicknameStamps: { x: 4 } });
  assert.equal(direct.nicknames.x, 'a');
});

// ---------------------------------------------------------------------------
// Server checks (memory store, same rules as D1)
// ---------------------------------------------------------------------------

async function newAccount(store, name, progress) {
  const account = await signUpAccount(store, { name, password: PASSWORD, now: T0 });
  assert.equal(account.ok, true);
  const saved = await saveAccountProgress(store, { token: account.token, progress, now: T0 + 1 });
  assert.equal(saved.ok, true);
  return account;
}

test('server fusion checks every rule, takes 500 coins and stores the fused card', async () => {
  const store = memoryStore();
  const profile = profileWith({ coins: 800, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const ani = await newAccount(store, 'AniFuse', profile);
  const result = await performFusion(store, {
    token: ani.token,
    cardA: A,
    cardB: B,
    purchaseId: 'fuse_server_1',
    now: T0 + 5,
    rng: seededRng(3),
  });
  assert.equal(result.ok, true);
  assert.equal(result.cost, FUSION_COST);
  assert.equal(result.progress.coins, 300);
  assert.equal(result.progress.fusions.length, 1);
  assert.equal(result.progress.collection[A], undefined);
  assert.equal(result.progress.collection[B], undefined);
  assert.equal(getCard(result.fusion.id), undefined);
  assert.equal(result.fusion.kind, 'fused');

  // The same purchase id cannot fuse twice.
  const replay = await performFusion(store, {
    token: ani.token,
    cardA: A,
    cardB: B,
    purchaseId: 'fuse_server_1',
    now: T0 + 6,
    rng: seededRng(4),
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.error, 'purchase_used');
  const after = await getAccountProgress(store, { token: ani.token, now: T0 + 7 });
  assert.equal(after.progress.fusions.length, 1);
  assert.equal(after.progress.coins, 300);
});

test('server checks level, copies, fused-again, special and coin rules itself', async () => {
  const store = memoryStore();
  const low = profileWith({ coins: 900, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 4, [B]: 5 } });
  const lowAcc = await newAccount(store, 'LowLevel', low);
  const r1 = await performFusion(store, { token: lowAcc.token, cardA: A, cardB: B, purchaseId: 'fuse_low_1', now: T0 + 2 });
  assert.equal(r1.error, 'need_max_level');

  const poor = profileWith({ coins: 100, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const poorAcc = await newAccount(store, 'PoorFuse', poor);
  const r2 = await performFusion(store, { token: poorAcc.token, cardA: A, cardB: B, purchaseId: 'fuse_poor_1', now: T0 + 2 });
  assert.equal(r2.error, 'not_enough_coins');

  const single = profileWith({ coins: 900, collection: { [A]: 1 }, levels: { [A]: 5 } });
  const singleAcc = await newAccount(store, 'SingleFuse', single);
  const r3 = await performFusion(store, { token: singleAcc.token, cardA: A, cardB: A, purchaseId: 'fuse_single_1', now: T0 + 2 });
  assert.equal(r3.error, 'need_two_copies');

  const special = profileWith({ coins: 900, collection: { 'sushi-loser': 1, [A]: 1 }, levels: { [A]: 5 } });
  const specialAcc = await newAccount(store, 'Sushi', special);
  const r4 = await performFusion(store, { token: specialAcc.token, cardA: 'sushi-loser', cardB: A, purchaseId: 'fuse_special_1', now: T0 + 2 });
  assert.equal(r4.error, 'cannot_fuse_special');

  // A fused card cannot be fused again, even by its owner.
  const okProfile = profileWith({ coins: 900, collection: { [A]: 1, [B]: 1, [CARD_RARE.id]: 1 }, levels: { [A]: 5, [B]: 5, [CARD_RARE.id]: 5 } });
  const okAcc = await newAccount(store, 'FuseAgain', okProfile);
  const first = await performFusion(store, { token: okAcc.token, cardA: A, cardB: B, purchaseId: 'fuse_again_1', now: T0 + 2, rng: seededRng(5) });
  assert.equal(first.ok, true);
  const second = await performFusion(store, {
    token: okAcc.token,
    cardA: first.fusion.id,
    cardB: CARD_RARE.id,
    purchaseId: 'fuse_again_2',
    now: T0 + 3,
  });
  assert.equal(second.error, 'cannot_fuse_fused');

  const noAuth = await performFusion(store, { token: 'bad', cardA: A, cardB: B, purchaseId: 'fuse_noauth_1', now: T0 + 2 });
  assert.equal(noAuth.error, 'bad_session');
});

test('a save from a device cannot add or remove fused cards; nicknames do sync', async () => {
  const store = memoryStore();
  const profile = profileWith({ coins: 900, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const ani = await newAccount(store, 'Forger', profile);
  const fused = await performFusion(store, { token: ani.token, cardA: A, cardB: B, purchaseId: 'fuse_forge_1', now: T0 + 4, rng: seededRng(6) });
  assert.equal(fused.ok, true);
  const fakeFusion = {
    id: 'fusion-fake-1',
    kind: 'fused',
    name: 'Fake Card',
    emoji: '🧬',
    rarity: 'divine',
    attack: 900,
    health: 900,
    ability: { name: 'Hack', type: 'heal', value: 99, text: 'Heal 99 HP.' },
    secondAbility: null,
    image: 'images/cards/nibbles-sock-goblin.jpg',
    parents: [A, B],
    parentNames: ['A', 'B'],
    refined: false,
    fused: true,
    untradable: true,
    createdAt: T0,
  };
  const withNick = normalizeProfile(setNickname({ ...profile, fusions: [fakeFusion] }, A, 'My Pal', T0 + 10).profile);
  const saved = await saveAccountProgress(store, { token: ani.token, progress: withNick, now: T0 + 11 });
  assert.equal(saved.ok, true);
  assert.equal(saved.progress.fusions.length, 1, 'only the server fused card is kept');
  assert.equal(saved.progress.fusions[0].id, fused.fusion.id);
  assert.equal(saved.progress.nicknames[A], 'My Pal');
  const again = await getAccountProgress(store, { token: ani.token, now: T0 + 12 });
  assert.equal(again.progress.fusions[0].id, fused.fusion.id);
  assert.equal(again.progress.nicknames[A], 'My Pal');
});

test('a stale save cannot bring back cards used in a fusion, but new copies are kept', async () => {
  const store = memoryStore();
  const base = profileWith({ coins: 1500, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const ani = await newAccount(store, 'FuseMerge', base);
  const fused = await performFusion(store, {
    token: ani.token,
    cardA: A,
    cardB: B,
    purchaseId: 'fuse_merge_1',
    now: T0 + 4,
    rng: seededRng(7),
  });
  assert.equal(fused.ok, true);
  // A device that was offline before the fusion still has both cards and no stamp.
  const savedStale = await saveAccountProgress(store, { token: ani.token, progress: base, now: T0 + 10 });
  assert.equal(savedStale.ok, true);
  assert.equal(savedStale.progress.collection[A], undefined);
  assert.equal(savedStale.progress.collection[B], undefined);
  assert.equal(savedStale.progress.fusions.length, 1);
  // A forged newer stamp cannot bypass the consumption.
  const forged = normalizeProfile({
    ...base,
    collection: { [A]: 5, [B]: 5 },
    fusedStamps: { [A]: T0 + 999999, [B]: T0 + 999999 },
  });
  const savedForged = await saveAccountProgress(store, { token: ani.token, progress: forged, now: T0 + 11 });
  assert.equal(savedForged.ok, true);
  assert.equal(savedForged.progress.collection[A], undefined);
  assert.equal(savedForged.progress.collection[B], undefined);
  // The client merge of the old local save with the server result drops the cards.
  const serverProgress = normalizeProfile(fused.progress);
  const mergedClient = mergeProfiles(base, serverProgress);
  assert.equal(mergedClient.collection[A], undefined);
  assert.equal(mergedClient.collection[B], undefined);
  assert.equal(mergedClient.fusions.length, 1);
  // A new copy pulled after the fusion is kept and syncs.
  const withNewCopy = normalizeProfile({
    ...serverProgress,
    collection: { ...serverProgress.collection, [A]: 1 },
  });
  assert.equal(withNewCopy.fusedStamps[A], serverProgress.fusedStamps[A]);
  const savedNew = await saveAccountProgress(store, { token: ani.token, progress: withNewCopy, now: T0 + 12 });
  assert.equal(savedNew.ok, true);
  assert.equal(savedNew.progress.collection[A], 1);
  assert.equal(savedNew.progress.collection[B], undefined);
});

test('the fusion HTTP route works, refuses replays and needs a session', async () => {
  const store = memoryStore();
  const profile = profileWith({ coins: 600, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const ani = await newAccount(store, 'HttpFuse', profile);
  const post = (body) =>
    handleOnlineRequest(
      new Request('https://daily-rip.test/api/fusion', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
      store,
      { now: () => T0 + 20, rng: seededRng(9) },
    );
  const res = await post({ token: ani.token, cardA: A, cardB: B, purchaseId: 'http_fuse_1' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.cost, FUSION_COST);
  assert.equal(body.progress.coins, 100);
  assert.equal(body.progress.fusions.length, 1);
  const replay = await post({ token: ani.token, cardA: A, cardB: B, purchaseId: 'http_fuse_1' });
  assert.equal(replay.status, 400);
  assert.equal((await replay.json()).error, 'purchase_used');
  const noToken = await post({ token: 'wrong', cardA: A, cardB: B, purchaseId: 'http_fuse_2' });
  assert.equal(noToken.status, 401);
  assert.equal((await noToken.json()).error, 'bad_session');
});

test('fused cards cannot be traded, gifted or asked for in a trade', async () => {
  const store = memoryStore();
  const aniProfile = profileWith({ coins: 900, collection: { [A]: 1, [B]: 1 }, levels: { [A]: 5, [B]: 5 } });
  const bobProfile = profileWith({ coins: 0, collection: { [CARD_EPIC.id]: 1 } });
  const ani = await newAccount(store, 'AniTrade', aniProfile);
  const bob = await newAccount(store, 'BobTrade', bobProfile);
  await addFriend(store, { token: ani.token, name: 'BobTrade', now: T0 + 2 });
  await addFriend(store, { token: bob.token, name: 'AniTrade', now: T0 + 2 });
  const fused = await performFusion(store, { token: ani.token, cardA: A, cardB: B, purchaseId: 'fuse_trade_1', now: T0 + 3, rng: seededRng(10) });
  assert.equal(fused.ok, true);
  const fusedId = fused.fusion.id;

  const offer = await createTradeOffer(store, {
    token: ani.token,
    name: 'BobTrade',
    giveCard: fusedId,
    wantCard: CARD_EPIC.id,
    now: T0 + 4,
  });
  assert.equal(offer.error, 'fusion_not_tradable');
  assert.equal(ONLINE_MESSAGES.fusion_not_tradable, 'Fused cards cannot be traded.');

  const gift = await sendGift(store, {
    token: ani.token,
    name: 'BobTrade',
    cardId: fusedId,
    giftId: 'gift_fuse_1',
    now: T0 + 5,
  });
  assert.equal(gift.error, 'fusion_not_giftable');

  const friendCards = await getFriendCollection(store, { token: bob.token, name: 'AniTrade', now: T0 + 6 });
  assert.equal(friendCards.ok, true);
  const ids = friendCards.cards.map((item) => item.id);
  assert.equal(ids.includes(fusedId), false, 'fused cards are not offered in trades');
  assert.equal(ids.includes(A), false);
  assert.equal(ids.includes(B), false);
});

test('online teams can use a fused card and keep its nickname on the card snapshot', async () => {
  const store = memoryStore();
  const third = normals.find(
    (card) => card.id !== A && card.id !== B && card.rarity === 'common' && card.id !== 'pebble-penguin',
  );
  const aniProfile = profileWith({
    coins: 900,
    collection: { [A]: 1, [B]: 1, 'pebble-penguin': 1, [third.id]: 1 },
    levels: { [A]: 5, [B]: 5 },
  });
  const bobProfile = profileWith({
    coins: 0,
    collection: { 'burp-frog': 1, 'sleepy-snail': 1, 'bubble-bee': 1 },
  });
  const ani = await newAccount(store, 'AniTeam', aniProfile);
  const bob = await newAccount(store, 'BobTeam', bobProfile);
  const fused = await performFusion(store, { token: ani.token, cardA: A, cardB: B, purchaseId: 'fuse_team_1', now: T0 + 3, rng: seededRng(11) });
  assert.equal(fused.ok, true);
  const fusedId = fused.fusion.id;
  const withNick = await saveAccountProgress(store, {
    token: ani.token,
    progress: normalizeProfile(setNickname(fused.progress, fusedId, 'Team Star', T0 + 4).profile),
    now: T0 + 5,
  });
  assert.equal(withNick.ok, true);
  const host = await createRoom(store, { name: 'AniTeam', now: T0 + 6, rng: seededRng(12) });
  assert.equal(host.ok, true);
  const guest = await joinRoom(store, { code: host.code, name: 'BobTeam', now: T0 + 7, rng: seededRng(13) });
  assert.equal(guest.ok, true);
  const hostPick = await pickCard(store, {
    code: host.code,
    token: host.token,
    cardIds: [fusedId, 'pebble-penguin', third.id],
    now: T0 + 8,
    rng: seededRng(14),
  });
  assert.equal(hostPick.ok, true);
  const guestPick = await pickCard(store, {
    code: host.code,
    token: guest.token,
    cardIds: ['burp-frog', 'sleepy-snail', 'bubble-bee'],
    now: T0 + 9,
    rng: seededRng(15),
  });
  assert.equal(guestPick.ok, true);
  const after = await getAccountProgress(store, { token: ani.token, now: T0 + 10 });
  assert.deepEqual(after.progress.onlineTeam, [fusedId, 'pebble-penguin', third.id]);
});

// ---------------------------------------------------------------------------
// UI hooks and version
// ---------------------------------------------------------------------------

test('1.42.0 adds the Fusion tab, nickname fields and the new offline cache', () => {
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const html = read('app/index.html');
  const main = read('app/js/main.js');
  const css = read('app/styles.css');
  const sw = read('app/sw.js');
  const online = read('app/js/online.js');
  assert.ok(html.includes('data-tab="fusion"'));
  assert.ok(html.includes('data-tab="shop"'));
  assert.ok((html.match(/class="nav-btn"/g) || []).length <= 6, 'the bottom bar stays short (one line, 6 buttons)');
  assert.ok(css.includes('repeat(6, minmax(0, 1fr))'));
  assert.ok(css.includes('overflow-x: hidden'));
  assert.ok(css.includes('#FFD84D'));
  assert.ok(main.includes('function renderFusion') && main.includes('function fusionConfirm'));
  assert.ok(main.includes('data-action="fusion-pick"') && main.includes('data-action="fusion-confirm"'));
  assert.ok(main.includes('showFusionRevealOverlay') && main.includes('playFusionFx'));
  assert.ok(main.includes('id="nickInput"') && main.includes('nickname-save') && main.includes('nickname-clear'));
  assert.ok(main.includes('function saveNickname'));
  assert.ok(main.includes('ct-nick') && main.includes('cf-nick') && main.includes('pc-nick') && main.includes('f-nick'));
  assert.ok(main.includes("case 'ability2'") || main.includes("data-action=\"ability2\""));
  assert.ok(online.includes("call('POST', '/api/fusion'"));
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v54';"));
  assert.ok(sw.includes("'js/fusion.js'"));
  assert.ok(read('app/version.json').includes('1.42.0'));
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.42.0'"));
  assert.ok(read('package.json').includes('"version": "1.42.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 14200'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.42.0"'));
  assert.ok(read('ios/App/App.xcodeproj/project.pbxproj').includes('CURRENT_PROJECT_VERSION = 14200;'));
  assert.ok(read('ios/App/App.xcodeproj/project.pbxproj').includes('MARKETING_VERSION = 1.42.0;'));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.42.0.md')));
});
