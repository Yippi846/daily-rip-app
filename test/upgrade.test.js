import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, getCard, SPECIAL_CARDS } from '../app/js/cards.js';
import { defaultProfile, normalizeProfile, mergeProfiles } from '../app/js/profile.js';
import {
  MAX_LEVEL,
  EVOLVE_COPIES,
  EVOLVE_COST,
  EVOLVE_BONUS,
  EVOLVED_NAMES,
  UPGRADE_COST,
  canUpgrade,
  cardProgress,
  effectiveCard,
  evolveCard,
  upgradeCard,
  upgradeSpend,
} from '../app/js/upgrade.js';
import {
  getAccountProgress,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
} from '../app/js/online-core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rich = (extra = {}) => ({ ...defaultProfile(), coins: 9999, coinsEarned: 9999, ...extra });
const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);

test('all 500 normal cards can upgrade and evolve; band cards and Sushi cannot', () => {
  assert.equal(NORMAL_CARDS.length, 500);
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
  assert.equal(Object.keys(EVOLVED_NAMES).length, 500);
  assert.equal(EVOLVE_COPIES, 3);
  assert.equal(EVOLVE_BONUS, 4, 'existing +2 plus extra +2 bonus');
});

test('the 400 new cards upgrade and evolve with 3 copies and coins', () => {
  const newCards = NORMAL_CARDS.slice(100);
  assert.equal(newCards.length, 400, '400 new cards were added after the first 100');
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    const card = newCards.find((c) => c.rarity === rarity);
    assert.ok(card, `a new ${rarity} card exists`);
    const start = normalizeProfile(
      rich({ coins: 5000, coinsEarned: 5000, collection: { [card.id]: 3 } }),
    );
    const before = cardProgress(start, card.id);
    assert.equal(before.level, 1);
    assert.equal(before.canEvolve, true);
    assert.equal(before.evolveCost, EVOLVE_COST[rarity]);
    // Level up the new card with coins.
    const up = upgradeCard(start, card.id);
    assert.equal(up.ok, true);
    assert.equal(up.level, 2);
    assert.equal(up.attack, card.attack + 1);
    assert.equal(up.health, card.health + 1);
    assert.equal(up.profile.coins, 5000 - UPGRADE_COST[rarity]);
    // 3 copies + coins evolve the new card into its evolved form.
    const ev = evolveCard(up.profile, card.id);
    assert.equal(ev.ok, true);
    assert.equal(ev.cost, EVOLVE_COST[rarity]);
    assert.equal(ev.name, EVOLVED_NAMES[card.id]);
    assert.equal(ev.level, 2, 'the card keeps its level');
    assert.equal(ev.copies, 1, '3 copies become 1 evolved card');
    const info = cardProgress(ev.profile, card.id);
    assert.equal(info.evolved, true);
    assert.equal(info.level, 2);
    assert.equal(info.attack, card.attack + 1 + EVOLVE_BONUS);
    assert.equal(info.health, card.health + 1 + EVOLVE_BONUS);
    assert.equal(info.image, `images/evolved/${card.id}.jpg`);
    assert.equal(info.name, EVOLVED_NAMES[card.id]);
    const eff = effectiveCard(ev.profile, card.id);
    assert.equal(eff.name, EVOLVED_NAMES[card.id]);
    assert.equal(eff.ability.name, card.ability.name);
    assert.equal(eff.attack, info.attack);
    assert.equal(eff.health, info.health);
    // A save survives a JSON round trip with the new evolved card.
    const saved = normalizeProfile(JSON.parse(JSON.stringify(ev.profile)));
    assert.equal(saved.evolved[card.id], true);
    assert.equal(saved.collection[card.id], 1);
    assert.equal(saved.levels[card.id], 2);
  }
});

test('level costs and growth match the chosen rules', () => {
  const card = getCard('nibbles-sock-goblin'); // common
  let profile = rich({ collection: { [card.id]: EVOLVE_COPIES } });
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
  assert.equal(info.attack, card.attack + (MAX_LEVEL - 1) + EVOLVE_BONUS);
  assert.equal(info.health, card.health + (MAX_LEVEL - 1) + EVOLVE_BONUS);
  assert.equal(evolveCard(out.profile, card.id).error, 'already_evolved');
  const eff = effectiveCard(out.profile, card.id);
  assert.equal(eff.name, EVOLVED_NAMES[card.id]);
  assert.equal(eff.ability.name, card.ability.name);
  assert.equal(eff.moves, card.moves);
  assert.equal(eff.attack, info.attack);
  assert.equal(eff.health, info.health);
});

test('3 copies and coins evolve a card at any level, take the 3 copies and turn them into 1 evolved card', () => {
  const card = getCard('nibbles-sock-goblin'); // common, evolve cost 80
  const profile = normalizeProfile(
    rich({ coins: 200, coinsEarned: 200, collection: { [card.id]: 3 } }),
  );
  const before = cardProgress(profile, card.id);
  assert.equal(before.level, 1, 'level 5 is not needed');
  assert.equal(before.copies, 3);
  assert.equal(before.copiesNeeded, 0);
  assert.equal(before.canEvolve, true);
  assert.equal(before.evolveCost, EVOLVE_COST.common);

  const out = evolveCard(profile, card.id);
  assert.equal(out.ok, true);
  assert.equal(out.cost, 80);
  assert.equal(out.name, EVOLVED_NAMES[card.id]);
  assert.equal(out.level, 1);
  assert.equal(out.copies, 1, '3 copies become 1 evolved card');
  assert.equal(out.profile.coins, 120);
  assert.equal(out.profile.coinsSpent, 80);
  assert.equal(out.profile.collection[card.id], 1);
  assert.equal(out.profile.evolved[card.id], true);

  const info = cardProgress(out.profile, card.id);
  assert.equal(info.level, 1);
  assert.equal(info.evolved, true);
  assert.equal(info.copies, 1);
  assert.equal(info.attack, card.attack + EVOLVE_BONUS);
  assert.equal(info.health, card.health + EVOLVE_BONUS);
  assert.equal(info.image, `images/evolved/${card.id}.jpg`);
  const eff = effectiveCard(out.profile, card.id);
  assert.equal(eff.evolved, true);
  assert.equal(eff.name, EVOLVED_NAMES[card.id]);
  assert.equal(eff.image, `images/evolved/${card.id}.jpg`);
  assert.equal(eff.ability.name, card.ability.name);
  assert.equal(eff.moves, card.moves);
  assert.equal(eff.attack, card.attack + EVOLVE_BONUS);
  assert.equal(eff.health, card.health + EVOLVE_BONUS);

  // A mixed level mix keeps the highest level of the copies (the card level).
  const high = normalizeProfile(
    rich({ collection: { [card.id]: 3 }, levels: { [card.id]: 4 } }),
  );
  const outHigh = evolveCard(high, card.id);
  assert.equal(outHigh.ok, true);
  assert.equal(outHigh.level, 4);
  const highInfo = cardProgress(outHigh.profile, card.id);
  assert.equal(highInfo.level, 4);
  assert.equal(highInfo.attack, card.attack + 3 + EVOLVE_BONUS);
  assert.equal(highInfo.health, card.health + 3 + EVOLVE_BONUS);

  // An evolved card below level 5 stays below level 5 after loading a save.
  const saved = normalizeProfile(JSON.parse(JSON.stringify(out.profile)));
  assert.equal(saved.evolved[card.id], true);
  assert.equal(saved.levels[card.id], 1);
  assert.equal(saved.collection[card.id], 1);
  assert.equal(cardProgress(saved, card.id).evolved, true);
  assert.equal(cardProgress(saved, card.id).level, 1);
});

test('evolve needs 3 copies and enough coins; upgrade needs enough coins', () => {
  const card = NORMAL_CARDS.find((c) => c.rarity === 'legendary');
  const poor = { ...defaultProfile(), coins: 1, coinsEarned: 1 };

  // Short copies: 2 copies is not enough, even with many coins.
  const twoCopies = rich({ collection: { [card.id]: 2 } });
  assert.equal(cardProgress(twoCopies, card.id).canEvolve, false);
  assert.equal(cardProgress(twoCopies, card.id).copiesNeeded, 1);
  const short = evolveCard(twoCopies, card.id);
  assert.equal(short.ok, false);
  assert.equal(short.error, 'not_enough_copies');
  assert.equal(short.needed, 1);
  assert.equal(short.copies, 2);
  assert.equal(evolveCard(poor, card.id).error, 'not_enough_copies');

  // Short coins: 3 copies but 1 coin short of the evolve cost.
  const threeCopies = rich({ collection: { [card.id]: 3 } });
  const low = { ...threeCopies, coins: EVOLVE_COST.legendary - 1 };
  const noCoins = evolveCard(low, card.id);
  assert.equal(noCoins.ok, false);
  assert.equal(noCoins.error, 'not_enough_coins');
  assert.equal(noCoins.cost, EVOLVE_COST.legendary);
  assert.equal(low.collection[card.id], 3, 'copies stay when coins are short');
  assert.equal(low.evolved[card.id], undefined);

  assert.equal(upgradeCard(poor, card.id).error, 'not_enough_coins');

  // Total cost to level 5 for each rarity: base * (1 + 2 + 3 + 4) = base * 10.
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    const sample = NORMAL_CARDS.find((c) => c.rarity === rarity);
    assert.equal(upgradeSpend({ levels: { [sample.id]: 5 }, evolved: {} }), UPGRADE_COST[rarity] * 10);
    assert.equal(upgradeSpend({ levels: { [sample.id]: 5 }, evolved: { [sample.id]: true } }), UPGRADE_COST[rarity] * 10 + EVOLVE_COST[rarity]);
    assert.equal(upgradeSpend({ levels: {}, evolved: { [sample.id]: true } }), EVOLVE_COST[rarity]);
  }
});

test('upgrades and evolutions save, reconcile and merge across devices', () => {
  const card = NORMAL_CARDS[0];
  let a = rich({ collection: { [card.id]: 3 } });
  for (let i = 1; i < MAX_LEVEL; i += 1) a = upgradeCard(a, card.id).profile;
  a = evolveCard(a, card.id).profile;
  const saved = normalizeProfile(JSON.parse(JSON.stringify(a)));
  assert.equal(saved.levels[card.id], MAX_LEVEL);
  assert.equal(saved.evolved[card.id], true);
  assert.equal(saved.collection[card.id], 1);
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

  // A device that evolved a card keeps the evolved form when an older save syncs.
  const evolved = evolveCard(rich({ collection: { [c1.id]: 3 } }), c1.id).profile;
  const older = rich({ collection: { [c1.id]: 3 } });
  const both = mergeProfiles(evolved, older);
  assert.equal(both.evolved[c1.id], true);
  assert.equal(both.collection[c1.id], 1, 'an older save with 3 copies does not give back the copies that evolving took');
});

test('the account service saves the 3-copy evolve and online battles use the real evolved form', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: 'queen1977!', now: T0 });
  assert.equal(created.ok, true);
  const card = getCard('nibbles-sock-goblin'); // common, evolve cost 80
  const start = normalizeProfile(
    rich({ coins: 200, coinsEarned: 200, collection: { [card.id]: 3 }, levels: { [card.id]: 2 } }),
  );
  // normalizeProfile treats the level 2 upgrade cost (15) as spent.
  assert.equal(start.coins, 185);
  const out = evolveCard(start, card.id);
  assert.equal(out.ok, true);

  const saved = await saveAccountProgress(store, { token: created.token, progress: out.profile, now: T0 + 10 });
  assert.equal(saved.ok, true);
  assert.equal(saved.progress.evolved[card.id], true);
  assert.equal(saved.progress.collection[card.id], 1);
  assert.equal(saved.progress.levels[card.id], 2);
  assert.equal(saved.progress.coins, 105);
  assert.equal(store.progress.get('ani').profile.evolved[card.id], true);

  const loaded = await getAccountProgress(store, { token: created.token });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.progress.evolved[card.id], true);
  assert.equal(loaded.progress.collection[card.id], 1);
  assert.equal(loaded.progress.levels[card.id], 2);
  assert.equal(loaded.progress.coins, 105);

  // The server builds the online battle card from the saved progress.
  const online = effectiveCard(loaded.progress, card.id);
  assert.equal(online.evolved, true);
  assert.equal(online.level, 2);
  assert.equal(online.name, EVOLVED_NAMES[card.id]);
  assert.equal(online.image, `images/evolved/${card.id}.jpg`);
  assert.equal(online.attack, card.attack + 1 + EVOLVE_BONUS);
  assert.equal(online.health, card.health + 1 + EVOLVE_BONUS);
  assert.equal(online.ability.name, card.ability.name);
  assert.equal(online.moves, card.moves);

  // A stale offline save without the evolve does not undo the evolved form on the account.
  const stale = await saveAccountProgress(store, {
    token: created.token,
    progress: start,
    now: T0 + 20,
  });
  assert.equal(stale.progress.evolved[card.id], true);
  assert.equal(stale.progress.collection[card.id], 1, 'a stale save does not give back the evolved copies');
});
