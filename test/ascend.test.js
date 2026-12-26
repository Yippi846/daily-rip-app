import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, getCard, SPECIAL_CARDS } from '../app/js/cards.js';
import {
  defaultProfile,
  mergeProfiles,
  normalizeProfile,
  ownedCardsByPower,
} from '../app/js/profile.js';
import {
  ASCEND_COPIES,
  ASCEND_COST,
  ASCEND_STAGE,
  ASCEND_STATS,
  EVOLVE_COPIES,
  EVOLVE_COST,
  EVOLVE_STAGE_GAIN,
  EVOLVE_STAGE3_COST,
  EVOLVE_STAGES,
  MAX_STAGE,
  ascendedName,
  ascendCard,
  cardProgress,
  effectiveCard,
  evolveCard,
  evolvedImage,
  evolvedName,
  normalizeStage,
  statsAt,
  upgradeSpend,
} from '../app/js/upgrade.js';
import { binderSummary } from '../app/js/binder.js';
import { ACHIEVEMENTS, achievementValues, newlyEarned } from '../app/js/achievements.js';
import { leaderboardStats } from '../app/js/leaderboard.js';
import { createBattle, applyAction } from '../app/js/game.js';
import {
  getAccountProgress,
  giftCard,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
  swapTradeCards,
} from '../app/js/online-core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'];
const EXPECTED_COST = { common: 200, rare: 300, epic: 400, legendary: 600, mythic: 1500, ancient: 2200, celestial: 3000, divine: 4500 };
const EXPECTED_STATS = {
  common: { attack: 70, health: 90 },
  rare: { attack: 76, health: 100 },
  epic: { attack: 82, health: 112 },
  legendary: { attack: 90, health: 126 },
  mythic: { attack: 99, health: 142 },
  ancient: { attack: 108, health: 160 },
  celestial: { attack: 118, health: 180 },
  divine: { attack: 130, health: 205 },
};
const rich = (extra = {}) => normalizeProfile({ ...defaultProfile(), coins: 9999, coinsEarned: 9999, ...extra });
const stage3 = (id, extra = {}) => rich({ collection: { [id]: 3 }, evolved: { [id]: 3 }, ...extra });
const stage4 = (id, extra = {}) => rich({ collection: { [id]: 1 }, evolved: { [id]: 4 }, ...extra });

test('ascend rules: Stage 4 above Stage 3, 3 copies, kept costs and stats per tier', () => {
  assert.equal(EVOLVE_STAGES, 3);
  assert.equal(ASCEND_STAGE, 4);
  assert.equal(MAX_STAGE, 4);
  assert.equal(ASCEND_COPIES, 3);
  assert.deepEqual(ASCEND_COST, EXPECTED_COST);
  assert.deepEqual(ASCEND_STATS, EXPECTED_STATS);
  for (const rarity of RARITIES) {
    const card = NORMAL_CARDS.find((c) => c.rarity === rarity);
    const s4 = statsAt(card, 1, 4);
    const s3 = statsAt(card, 1, 3);
    assert.deepEqual(s4, EXPECTED_STATS[rarity], `${rarity} stage 4 base stats`);
    assert.ok(s4.attack >= 70, `${rarity} ascended attack is at least 70`);
    assert.ok(s4.health > s3.health, `${card.id} ascended health ${s4.health} > stage 3 health ${s3.health}`);
    assert.ok(s4.attack > s3.attack, `${card.id} ascended attack ${s4.attack} > stage 3 attack ${s3.attack}`);
  }
  // Divine is clearly the strongest tier, and every tier rises above the one below.
  for (let i = 1; i < RARITIES.length; i += 1) {
    const weaker = EXPECTED_STATS[RARITIES[i - 1]];
    const stronger = EXPECTED_STATS[RARITIES[i]];
    assert.ok(stronger.attack > weaker.attack, `${RARITIES[i]} attack > ${RARITIES[i - 1]}`);
    assert.ok(stronger.health > weaker.health, `${RARITIES[i]} health > ${RARITIES[i - 1]}`);
  }
  const divine = EXPECTED_STATS.divine;
  for (const rarity of RARITIES) {
    if (rarity === 'divine') continue;
    assert.ok(divine.attack > EXPECTED_STATS[rarity].attack);
    assert.ok(divine.health > EXPECTED_STATS[rarity].health);
  }
  // Levels add +1/+1 at stage 4, like every other stage.
  const card = getCard('nibbles-sock-goblin');
  for (let level = 1; level <= 5; level += 1) {
    const s = statsAt(card, level, 4);
    assert.deepEqual(s, { attack: 70 + level - 1, health: 90 + level - 1 });
  }
  assert.deepEqual(evolvedImage(card.id, 4), `images/ascended/${card.id}.jpg`);
});

test('all 3080 normal cards have unique Ascended names and distinct ascended JPEG art', () => {
  const names = new Set();
  const otherNames = new Set();
  const hashes = new Set();
  const stage3Hashes = new Set();
  for (const card of NORMAL_CARDS) {
    const name = ascendedName(card.id);
    assert.equal(name, `${evolvedName(card.id, 3)}, Ascended`);
    assert.ok(name.endsWith(', Ascended'));
    assert.ok(!names.has(name.toLowerCase()), `${name} is unique`);
    names.add(name.toLowerCase());
    otherNames.add(evolvedName(card.id, 2).toLowerCase());
    otherNames.add(evolvedName(card.id, 3).toLowerCase());
    assert.equal(evolvedName(card.id, 4), name);
    const image = evolvedImage(card.id, 4);
    assert.equal(image, `images/ascended/${card.id}.jpg`);
    const file = path.join(root, 'app', image);
    assert.ok(existsSync(file), `${card.id} ascended art exists`);
    const bytes = readFileSync(file);
    assert.ok(statSync(file).size > 1000 && statSync(file).size < 50000, `${card.id} ascended art size`);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${card.id} ascended art is a JPEG`);
    const h = createHash('sha256').update(bytes).digest('hex');
    assert.ok(!hashes.has(h), `${card.id} ascended art is unique`);
    hashes.add(h);
    const h3 = createHash('sha256')
      .update(readFileSync(path.join(root, 'app', evolvedImage(card.id, 3))))
      .digest('hex');
    stage3Hashes.add(h3);
    assert.notEqual(h, h3, `${card.id} ascended art differs from stage 3 art`);
  }
  assert.equal(names.size, 3080);
  assert.equal(otherNames.size, 6160);
  assert.equal(hashes.size, 3080);
  for (const name of names) assert.ok(!otherNames.has(name), `${name} is a fresh Ascended name`);
  for (const h of hashes) assert.ok(!stage3Hashes.has(h));
});

test('the 4 Queen cards and Sushi stay special and cannot be ascended', () => {
  const specials = [...SPECIAL_CARDS, getCard('sushi-loser')];
  for (const card of specials) {
    assert.equal(ascendedName(card.id), null, `${card.id} has no Ascended name`);
    assert.equal(evolvedName(card.id, 4), null);
    const profile = rich({ collection: { [card.id]: 3 }, evolved: { [card.id]: 3 } });
    const info = cardProgress(profile, card.id);
    assert.equal(info.upgradable, false);
    assert.equal(info.ascended, false);
    assert.equal(info.ascendCost, null);
    assert.equal(ascendCard(profile, card.id).error, 'cannot_ascend');
    assert.ok(!existsSync(path.join(root, 'app', 'images', 'ascended', `${card.id}.jpg`)));
  }
  for (const card of SPECIAL_CARDS) {
    assert.equal(card.attack, 3939);
    assert.equal(card.health, 3939);
    assert.equal(ascendCard(rich(), card.id).error, 'cannot_ascend');
  }
  // Sushi's real 0.1 health is not touched by Ascended stats.
  assert.equal(statsAt(getCard('sushi-loser'), 1, 1).health, 0.1);
});

test('ascendCard uses 3 Stage 3 copies and coins, keeps level/ability/moves and gives the new name/art/stats', () => {
  for (const rarity of RARITIES) {
    const card = NORMAL_CARDS.find((c) => c.rarity === rarity);
    const start = normalizeProfile(
      rich({
        collection: { [card.id]: 5 },
        evolved: { [card.id]: 3 },
        levels: { [card.id]: 3 },
      }),
    );
    const info = cardProgress(start, card.id);
    assert.equal(info.stage, 3);
    assert.equal(info.ascended, false);
    assert.equal(info.ascendCost, EXPECTED_COST[rarity]);
    assert.equal(info.ascendCopies, 3);
    assert.equal(info.ascendCopiesNeeded, 0);
    assert.equal(info.ascendName, ascendedName(card.id));
    assert.equal(info.ascendAttack, EXPECTED_STATS[rarity].attack + 2);
    assert.equal(info.ascendHealth, EXPECTED_STATS[rarity].health + 2);
    assert.equal(info.canAscend, true);

    const out = ascendCard(start, card.id);
    assert.equal(out.ok, true, `${card.id} ascends`);
    assert.equal(out.cost, EXPECTED_COST[rarity]);
    assert.equal(out.stage, 4);
    assert.equal(out.fromStage, 3);
    assert.equal(out.level, 3, 'level is kept');
    assert.equal(out.name, `${evolvedName(card.id, 3)}, Ascended`);
    assert.equal(out.copies, 3, '3 copies are used, 1 Ascended card remains (5 - 3 + 1 = 3)');
    assert.equal(out.profile.collection[card.id], 3);
    assert.equal(out.profile.evolved[card.id], 4);
    assert.equal(out.profile.levels[card.id], 3);
    assert.equal(out.profile.coins, start.coins - EXPECTED_COST[rarity]);
    assert.equal(out.profile.coinsSpent, start.coinsSpent + EXPECTED_COST[rarity]);
    assert.equal(out.profile.coins, out.profile.coinsEarned - out.profile.coinsSpent);
    assert.equal(out.attack, EXPECTED_STATS[rarity].attack + 2);
    assert.equal(out.health, EXPECTED_STATS[rarity].health + 2);

    const after = cardProgress(out.profile, card.id);
    assert.equal(after.stage, 4);
    assert.equal(after.ascended, true);
    assert.equal(after.evolved, true);
    assert.equal(after.name, out.name);
    assert.equal(after.image, `images/ascended/${card.id}.jpg`);
    assert.equal(after.attack, out.attack);
    assert.equal(after.health, out.health);
    assert.equal(after.ascendCost, null);
    assert.equal(after.nextStage, null);

    const eff = effectiveCard(out.profile, card.id);
    assert.equal(eff.name, out.name);
    assert.equal(eff.image, `images/ascended/${card.id}.jpg`);
    assert.equal(eff.stage, 4);
    assert.equal(eff.ascended, true);
    assert.equal(eff.attack, out.attack);
    assert.equal(eff.health, out.health);
    assert.equal(eff.ability.name, card.ability.name);
    assert.equal(eff.moves, card.moves);

    // Stage 4 is the final form: no more evolve/ascend.
    assert.equal(ascendCard(out.profile, card.id).error, 'max_stage');
    assert.equal(evolveCard(out.profile, card.id).error, 'max_stage');
    // Stage 4 can still level up.
    const lvInfo = cardProgress({ ...out.profile, collection: { [card.id]: 3 } }, card.id);
    const levelBase = { common: 15, rare: 20, epic: 30, legendary: 40, mythic: 60, ancient: 90, celestial: 130, divine: 180 }[rarity];
    assert.equal(lvInfo.upgradeCost, levelBase * 3, 'level 3 -> 4 costs base * 3');
  }
  // Exactly 3 copies turn into exactly 1 Ascended card.
  const card = getCard('nibbles-sock-goblin');
  const exactly = stage3(card.id, { collection: { [card.id]: 3 } });
  const out = ascendCard(exactly, card.id);
  assert.equal(out.ok, true);
  assert.equal(out.profile.collection[card.id], 1);
  assert.equal(out.copies, 1);
  assert.equal(statsAt(card, 1, 4).attack, 70);
  assert.equal(statsAt(card, 1, 4).health, 90);
});

test('ascend errors: needs Stage 3, needs 3 copies, needs coins, and changes nothing on error', () => {
  const card = NORMAL_CARDS.find((c) => c.rarity === 'legendary');
  for (const stage of [1, 2]) {
    const profile = rich({ collection: { [card.id]: 3 }, evolved: { [card.id]: stage } });
    const res = ascendCard(profile, card.id);
    assert.equal(res.ok, false);
    assert.equal(res.error, 'not_stage3');
    assert.equal(res.profile, undefined);
  }
  const shortCopies = stage3(card.id, { collection: { [card.id]: 2 } });
  assert.equal(cardProgress(shortCopies, card.id).canAscend, false);
  assert.equal(cardProgress(shortCopies, card.id).ascendCopiesNeeded, 1);
  const short = ascendCard(shortCopies, card.id);
  assert.equal(short.ok, false);
  assert.equal(short.error, 'not_enough_copies');
  assert.equal(short.ascend, true);
  assert.equal(short.needed, 1);
  assert.equal(short.copies, 2);
  assert.equal(short.cost, 600);
  assert.equal(short.profile, undefined);
  assert.equal(shortCopies.collection[card.id], 2);
  assert.equal(shortCopies.evolved[card.id], 3);

  const lowProfile = normalizeProfile({
    ...defaultProfile(),
    collection: { [card.id]: 3 },
    evolved: { [card.id]: 3 },
    coins: 100,
    coinsEarned: 5000,
    coinsSpent: 4900,
  });
  assert.equal(lowProfile.coins, 100);
  const noCoins = ascendCard(lowProfile, card.id);
  assert.equal(noCoins.ok, false);
  assert.equal(noCoins.error, 'not_enough_coins');
  assert.equal(noCoins.cost, 600);
  assert.equal(noCoins.profile, undefined);
  assert.equal(lowProfile.coins, 100, 'coins do not change');
  assert.equal(lowProfile.collection[card.id], 3, 'copies stay when coins are short');
  assert.equal(lowProfile.evolved[card.id], 3, 'stage stays when coins are short');
});

test('ascended saves load, merge and keep stage 4 without giving back spent copies or coins', () => {
  const card = getCard('nibbles-sock-goblin');
  const oldSave = { ...defaultProfile(), coins: 500, coinsEarned: 500, collection: { [card.id]: 3 }, evolved: { [card.id]: 3 } };
  const loaded3 = normalizeProfile(oldSave);
  assert.equal(loaded3.evolved[card.id], 3);
  assert.equal(ascendCard(loaded3, card.id).ok, true, 'old stage 3 save can ascend');

  const ascended = normalizeProfile({
    ...defaultProfile(),
    coins: 1000,
    coinsEarned: 1000,
    collection: { [card.id]: 1 },
    evolved: { [card.id]: 4 },
    levels: { [card.id]: 2 },
  });
  assert.equal(ascended.evolved[card.id], 4);
  assert.equal(ascended.coinsSpent, upgradeSpend(ascended));
  // 80 + 160 + 200 + 15 = 455 spent on up to level 2 and Ascended.
  assert.equal(ascended.coinsSpent, EVOLVE_COST.common + EVOLVE_STAGE3_COST.common + ASCEND_COST.common + 15);
  assert.equal(ascended.coins, 1000 - 455);
  assert.equal(normalizeStage(4), 4);

  // Old stage 3 save merged with a newer Ascended save keeps stage 4 and its copies.
  const merged = mergeProfiles(loaded3, ascended);
  assert.equal(merged.evolved[card.id], 4);
  assert.equal(merged.collection[card.id], 1);
  assert.equal(merged.levels[card.id], 2);
  assert.ok(merged.coinsSpent >= upgradeSpend(merged));
  assert.equal(merged.coins, merged.coinsEarned - merged.coinsSpent);

  // Stage 4 save round-trips through JSON.
  const round = normalizeProfile(JSON.parse(JSON.stringify(ascended)));
  assert.equal(round.evolved[card.id], 4);
  assert.equal(cardProgress(round, card.id).name, `${evolvedName(card.id, 3)}, Ascended`);
});

test('binder filters Ascended cards, searches the new name and keeps the x of 3080 count', () => {
  const card = getCard('nibbles-sock-goblin');
  const profile = normalizeProfile({
    ...defaultProfile(),
    collection: { [card.id]: 1, [NORMAL_CARDS[1].id]: 3 },
    evolved: { [card.id]: 4, [NORMAL_CARDS[1].id]: 2 },
  });
  const all = binderSummary(profile);
  assert.equal(all.total, 3080);
  assert.equal(all.shown, 3080);
  assert.equal(all.ownedCount, 2);
  const asc = binderSummary(profile, { stage: '4' });
  assert.equal(asc.total, 3080);
  assert.equal(asc.ownedCount, 2, 'owned count stays for the full normal collection');
  assert.equal(asc.rows.length, 1);
  assert.equal(asc.rows[0].card.id, card.id);
  assert.equal(asc.rows[0].stage, 4);
  assert.equal(asc.rows[0].ascended, true);
  assert.equal(asc.rows[0].evolved, true);
  const byName = binderSummary(profile, { query: 'ascended' });
  assert.equal(byName.rows.length, 1);
  assert.equal(byName.rows[0].card.id, card.id);
  assert.equal(binderSummary(profile, { query: evolvedName(card.id, 4) }).rows.length, 1);
  // Stage 2/3 rows are not marked as ascended.
  assert.equal(binderSummary(profile, { stage: '2' }).rows[0].ascended, false);

  // Full 3080-card collection still shows 3080 of 3080 with Ascended cards inside.
  const fullCollection = Object.fromEntries(NORMAL_CARDS.map((c) => [c.id, 1]));
  const fullEvolved = Object.fromEntries(NORMAL_CARDS.map((c) => [c.id, c.id === card.id ? 4 : 1]));
  const full = binderSummary({ ...defaultProfile(), collection: fullCollection, evolved: fullEvolved });
  assert.equal(full.total, 3080);
  assert.equal(full.ownedCount, 3080);
  assert.equal(full.rows.filter((row) => row.ascended).length, 1);
});

test('leaderboard power and owned card power use Ascended stats; achievement unlocks', () => {
  const card = getCard('nibbles-sock-goblin'); // common; base power 10 + 10? use statsAt below
  const base = normalizeProfile({ ...defaultProfile(), collection: { [card.id]: 1 } });
  const asc = normalizeProfile({ ...defaultProfile(), collection: { [card.id]: 1 }, evolved: { [card.id]: 4 } });
  const baseStats = leaderboardStats(base);
  const ascStats = leaderboardStats(asc);
  assert.equal(baseStats.cards, 1);
  assert.equal(ascStats.cards, 1);
  const s4 = statsAt(card, 1, 4);
  const s1 = statsAt(card, 1, 1);
  assert.equal(ascStats.power, s4.attack + s4.health);
  assert.equal(baseStats.power, s1.attack + s1.health);
  assert.ok(ascStats.power > baseStats.power + 100);

  const strongestBase = NORMAL_CARDS.reduce((best, c) => (statsAt(c, 1, 3).attack + statsAt(c, 1, 3).health > statsAt(best, 1, 3).attack + statsAt(best, 1, 3).health ? c : best));
  const both = normalizeProfile({
    ...defaultProfile(),
    collection: { [card.id]: 1, [strongestBase.id]: 1 },
    evolved: { [card.id]: 4, [strongestBase.id]: 3 },
  });
  assert.equal(ownedCardsByPower(both)[0].id, card.id, 'Ascended common outranks the strongest stage 3 card');

  const badge = ACHIEVEMENTS.find((a) => a.id === 'ascended');
  assert.ok(badge, 'Ascended achievement exists');
  assert.equal(badge.target, 1);
  assert.equal(achievementValues(base).ascended, 0);
  assert.equal(achievementValues(asc).ascended, 1);
  assert.ok(!newlyEarned(base, {}, []).includes('ascended'));
  assert.ok(newlyEarned(asc, {}, []).includes('ascended'));
});

test('trading and gifting carry Ascended cards with their name, art, stats and stage', () => {
  const card = getCard('nibbles-sock-goblin');
  const giver = normalizeProfile({
    ...defaultProfile(),
    collection: { [card.id]: 2 },
    evolved: { [card.id]: 4 },
    levels: { [card.id]: 2 },
  });
  const receiver = normalizeProfile({ ...defaultProfile(), collection: { [NORMAL_CARDS[1].id]: 1 } });
  const wantId = NORMAL_CARDS[1].id;

  // Gift one Ascended copy; sender keeps one copy and stage 4, receiver gets stage 4.
  const gifted = giftCard(giver, receiver, card.id, T0);
  assert.equal(gifted.sender.collection[card.id], 1);
  assert.equal(gifted.sender.evolved[card.id], 4, 'sender keeps stage 4 while a copy remains');
  assert.equal(gifted.receiver.collection[card.id], 1);
  assert.equal(gifted.receiver.evolved[card.id], 4, 'receiver gets the Ascended form');
  assert.equal(gifted.receiver.levels[card.id], 2);
  assert.equal(
    effectiveCard(gifted.receiver, card.id).name,
    `${evolvedName(card.id, 3)}, Ascended`,
  );
  assert.equal(effectiveCard(gifted.receiver, card.id).image, 'images/ascended/nibbles-sock-goblin.jpg');

  // Trade the Ascended copy for another card; the form follows the card.
  const traded = swapTradeCards(gifted.sender, receiver, card.id, wantId, T0 + 100);
  assert.equal(traded.giver.collection[card.id], undefined);
  assert.equal(traded.giver.evolved[card.id], undefined, 'stage 4 leaves with the last copy');
  assert.equal(traded.receiver.collection[card.id], 1);
  assert.equal(traded.receiver.evolved[card.id], 4);
  assert.equal(cardProgress(traded.receiver, card.id).stage, 4);
  assert.equal(traded.receiver.evolved[wantId], undefined, 'the stage 1 card received stays stage 1');
  assert.equal(cardProgress(traded.receiver, card.id).attack, statsAt(card, 2, 4).attack);
});

test('the account service saves Ascended cards and online battles use the Ascended form', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: 'queen1977!', now: T0 });
  assert.equal(created.ok, true);
  const card = getCard('nibbles-sock-goblin');
  const start = normalizeProfile(
    rich({ collection: { [card.id]: 3 }, evolved: { [card.id]: 3 }, levels: { [card.id]: 2 } }),
  );
  const out = ascendCard(start, card.id);
  assert.equal(out.ok, true);
  const saved = await saveAccountProgress(store, { token: created.token, progress: out.profile, now: T0 + 10 });
  assert.equal(saved.ok, true);
  assert.equal(saved.progress.evolved[card.id], 4);
  assert.equal(saved.progress.collection[card.id], 1);
  const loaded = await getAccountProgress(store, { token: created.token, now: T0 + 20 });
  assert.equal(loaded.progress.evolved[card.id], 4);
  const online = effectiveCard(loaded.progress, card.id);
  assert.equal(online.stage, 4);
  assert.equal(online.ascended, true);
  assert.equal(online.name, 'Shade Empress, Ascended');
  assert.equal(online.image, 'images/ascended/nibbles-sock-goblin.jpg');
  assert.equal(online.attack, 71);
  assert.equal(online.health, 91);
  // A stale stage 3 save cannot undo the Ascended form.
  const stale = await saveAccountProgress(store, { token: created.token, progress: start, now: T0 + 30 });
  assert.equal(stale.progress.evolved[card.id], 4);
  assert.equal(stale.progress.collection[card.id], 1);
});

test('Ascended battle cap: a full-health normal card is never knocked out in one hit, but Ascended still wins fast', () => {
  const card = getCard('nibbles-sock-goblin');
  const p4 = stage4(card.id, { levels: { [card.id]: 5 } });
  const ascCard = effectiveCard(p4, card.id); // 74 attack, 94 health
  const tank = getCard('nibbles-sock-goblin'); // low health stage 1 target
  const tankCard = effectiveCard(normalizeProfile({ ...defaultProfile(), collection: { [tank.id]: 1 } }), tank.id);

  const battle = createBattle({
    id: 'b-ascend-cap',
    challenger: { userId: 'a', name: 'A', card: ascCard },
    opponent: { userId: 'b', name: 'B', card: tankCard },
    now: new Date(T0),
  });
  assert.ok(ascCard.attack >= tankCard.health, 'the raw hit would be a one-hit KO');
  assert.equal(tankCard.health >= 2, true);
  assert.equal(applyAction(battle, 'a', 'attack').ok, true);
  assert.equal(battle.status, 'active', 'no one-turn battle');
  assert.equal(battle.players.b.hp, 1, 'the hit leaves 1 HP');
  assert.equal(battle.turns, 1);
  assert.equal(applyAction(battle, 'b', 'pass').ok, true);
  assert.equal(applyAction(battle, 'a', 'attack').ok, true);
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, 'a');
  assert.equal(battle.turns, 3, 'Ascended wins on its second hit (3 turns with a pass between)');
  assert.ok(battle.turns <= 5, 'Ascended wins fast');

  // Even the strongest Divine Ascended does not end a battle on the first move.
  const divineCard = NORMAL_CARDS.find((c) => c.rarity === 'divine');
  const divine = effectiveCard(stage4(divineCard.id, { levels: { [divineCard.id]: 5 } }), divineCard.id);
  const b2 = createBattle({
    id: 'b-divine-cap',
    challenger: { userId: 'a', name: 'A', card: divine },
    opponent: { userId: 'b', name: 'B', card: tankCard },
    now: new Date(T0),
  });
  applyAction(b2, 'a', 'attack');
  assert.equal(b2.status, 'active');
  assert.equal(b2.players.b.hp, 1);

  // Ascended vs Ascended: fast but not one-turn, and the Divine side wins quickly.
  const commonAsc = effectiveCard(stage4(card.id), card.id);
  const b3 = createBattle({
    id: 'b-ascend-vs',
    challenger: { userId: 'a', name: 'A', card: divine },
    opponent: { userId: 'b', name: 'B', card: commonAsc },
    now: new Date(T0),
  });
  let moves = 0;
  while (b3.status === 'active' && moves < 20) {
    moves += 1;
    assert.equal(applyAction(b3, b3.turn, 'attack').ok, true);
  }
  assert.equal(b3.status, 'finished');
  assert.equal(b3.winner_id, 'a');
  assert.ok(moves >= 3 && moves <= 5, `Divine Ascended vs common Ascended took ${moves} turns`);

  // Sushi's 0.1 health is unchanged and Sushi still loses to a normal hit.
  const sushi = getCard('sushi-loser');
  const b4 = createBattle({
    id: 'b-sushi',
    challenger: { userId: 'a', name: 'A', card: commonAsc },
    opponent: { userId: 'b', name: 'B', card: sushi },
    now: new Date(T0),
  });
  assert.equal(b4.players.b.max_hp, 0.1);
  applyAction(b4, 'a', 'attack');
  assert.equal(b4.status, 'finished');
  assert.equal(b4.players.b.hp, 0);
});

test('the UI and rules explain Ascend, show the warning and marker, and handle old stage counts', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  for (const snippet of [
    'data-action="ascend"',
    '✦ ASCENDED',
    'ascended-badge',
    '✦ Ascended into',
    'ASCEND_STATS',
    '70+ attack',
    'cannot be upgraded, evolved or ascended',
    'chip(\'stage\', \'4\', \'Ascended\'',
  ]) {
    assert.ok(main.includes(snippet), `main.js includes ${snippet}`);
  }
  assert.ok(css.includes('.ascended-badge') && css.includes('.binder-tile .ct-stage.is-ascended'));
  assert.ok(css.includes('.ascend-warning'));
  assert.ok(sw.includes('daily-rip-web-v52'));
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'ascended art is cached on first view');
  assert.ok(existsSync(path.join(root, 'app', 'images/ascended/nibbles-sock-goblin.jpg')));
  assert.equal((sw.match(/images\/ascended\//g) || []).length, 0, 'ascended images are not all pre-cached at install');
  assert.ok(existsSync(path.join(root, 'release-notes', '1.23.0.md')));
});
