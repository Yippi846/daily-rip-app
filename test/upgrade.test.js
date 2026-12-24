import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, NORMAL_CARDS, getCard, SPECIAL_CARDS } from '../app/js/cards.js';
import { defaultProfile, normalizeProfile, mergeProfiles } from '../app/js/profile.js';
import {
  MAX_LEVEL,
  EVOLVE_COST,
  EVOLVED_NAMES,
  UPGRADE_COST,
  canUpgrade,
  cardProgress,
  effectiveCard,
  evolveCard,
  upgradeCard,
  upgradeSpend,
} from '../app/js/upgrade.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rich = (extra = {}) => ({ ...defaultProfile(), coins: 9999, coinsEarned: 9999, ...extra });

test('all 100 normal cards can upgrade and evolve; band cards and Sushi cannot', () => {
  assert.equal(NORMAL_CARDS.length, 100);
  for (const card of NORMAL_CARDS) {
    assert.equal(canUpgrade(card), true, `${card.id} upgradable`);
    assert.ok(EVOLVED_NAMES[card.id], `${card.id} has an evolved name`);
    assert.ok(existsSync(path.join(root, 'app', 'images', 'evolved', `${card.id}.jpg`)), `${card.id} evolved art`);
  }
  for (const card of SPECIAL_CARDS) {
    assert.equal(canUpgrade(card), false, `${card.id} is untouchable`);
    assert.equal(EVOLVED_NAMES[card.id], undefined);
    assert.equal(card.attack, 3939);
    assert.equal(card.health, 3939);
    assert.equal(upgradeCard(rich(), card.id).error, 'cannot_upgrade');
    assert.equal(evolveCard(rich(), card.id).error, 'cannot_evolve');
  }
  assert.equal(canUpgrade(getCard('sushi-loser')), false);
  assert.equal(Object.keys(EVOLVED_NAMES).length, 100);
});

test('level costs and growth match the chosen rules', () => {
  const card = getCard('nibbles-sock-goblin'); // common
  let profile = rich();
  let expectedCoins = 9999;
  for (let level = 1; level < MAX_LEVEL; level += 1) {
    const info = cardProgress(profile, card.id);
    assert.equal(info.level, level);
    assert.equal(info.attack, card.attack + level - 1);
    assert.equal(info.health, card.health + level - 1);
    assert.equal(info.upgradeCost, UPGRADE_COST.common * level);
    const out = upgradeCard(profile, card.id);
    assert.equal(out.ok, true);
    expectedCoins -= UPGRADE_COST.common * level;
    assert.equal(out.profile.coins, expectedCoins);
    assert.equal(out.profile.coinsSpent, 9999 - expectedCoins);
    profile = out.profile;
  }
  assert.equal(upgradeCard(profile, card.id).error, 'max_level');
  assert.equal(cardProgress(profile, card.id).upgradeCost, null);
  const out = evolveCard(profile, card.id);
  assert.equal(out.ok, true);
  assert.equal(out.cost, EVOLVE_COST.common);
  const info = cardProgress(out.profile, card.id);
  assert.equal(info.evolved, true);
  assert.equal(info.name, EVOLVED_NAMES[card.id]);
  assert.equal(info.attack, card.attack + (MAX_LEVEL - 1) + 2);
  assert.equal(info.health, card.health + (MAX_LEVEL - 1) + 2);
  assert.equal(evolveCard(out.profile, card.id).error, 'already_evolved');
  const eff = effectiveCard(out.profile, card.id);
  assert.equal(eff.name, EVOLVED_NAMES[card.id]);
  assert.equal(eff.ability.name, card.ability.name);
  assert.equal(eff.moves, card.moves);
  assert.equal(eff.attack, info.attack);
  assert.equal(eff.health, info.health);
});

test('evolve needs max level and enough coins; upgrade needs enough coins', () => {
  const card = NORMAL_CARDS.find((c) => c.rarity === 'legendary');
  const poor = { ...defaultProfile(), coins: 1, coinsEarned: 1 };
  assert.equal(upgradeCard(poor, card.id).error, 'not_enough_coins');
  assert.equal(evolveCard(poor, card.id).error, 'not_max_level');
  let profile = rich();
  for (let i = 1; i < MAX_LEVEL; i += 1) profile = upgradeCard(profile, card.id).profile;
  const low = { ...profile, coins: EVOLVE_COST.legendary - 1 };
  assert.equal(evolveCard(low, card.id).error, 'not_enough_coins');
  // Total cost to level 5 for each rarity: base * (1 + 2 + 3 + 4) = base * 10.
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    const sample = NORMAL_CARDS.find((c) => c.rarity === rarity);
    assert.equal(upgradeSpend({ levels: { [sample.id]: 5 }, evolved: {} }), UPGRADE_COST[rarity] * 10);
    assert.equal(upgradeSpend({ levels: { [sample.id]: 5 }, evolved: { [sample.id]: true } }), UPGRADE_COST[rarity] * 10 + EVOLVE_COST[rarity]);
  }
});

test('upgrades and evolutions save, reconcile and merge across devices', () => {
  const card = NORMAL_CARDS[0];
  let a = rich();
  for (let i = 1; i < MAX_LEVEL; i += 1) a = upgradeCard(a, card.id).profile;
  a = evolveCard(a, card.id).profile;
  const saved = normalizeProfile(JSON.parse(JSON.stringify(a)));
  assert.equal(saved.levels[card.id], MAX_LEVEL);
  assert.equal(saved.evolved[card.id], true);
  assert.equal(saved.coins, a.coins);
  assert.ok(saved.coinsSpent >= upgradeSpend(saved));

  // Offline edit: levels without coinsSpent must not create free coins.
  const forged = normalizeProfile({ ...defaultProfile(), coins: 0, coinsEarned: 0, coinsSpent: 0, levels: { [card.id]: MAX_LEVEL } });
  assert.equal(forged.coins, 0);
  assert.ok(forged.coinsSpent >= upgradeSpend(forged));

  // Two devices upgraded different cards; merge keeps both and pays for both.
  const base = { ...defaultProfile(), coins: 1000, coinsEarned: 1000 };
  const c1 = NORMAL_CARDS[0];
  const c2 = NORMAL_CARDS[1];
  const left = upgradeCard(base, c1.id).profile;
  const right = upgradeCard(base, c2.id).profile;
  const merged = mergeProfiles(left, right);
  assert.equal(merged.levels[c1.id], 2);
  assert.equal(merged.levels[c2.id], 2);
  assert.ok(merged.coins <= 1000 - upgradeSpend(merged));
  assert.equal(merged.coins, merged.coinsEarned - merged.coinsSpent);
  assert.ok(merged.coinsEarned >= upgradeSpend(merged));
});
