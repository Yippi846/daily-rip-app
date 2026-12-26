// Tests for the four new rarity tiers above Legendary (1.22.0):
// Mythic, Ancient, Celestial and Divine. Shop-only packs, costs, stats,
// colours, binder filters, achievements and leaderboard counts.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE_RARITIES,
  CARDS,
  NORMAL_CARDS,
  RARITIES,
  RARITY_INFO,
  getCard,
  isSpecialCard,
  rollPack,
  rollRarity,
} from '../app/js/cards.js';
import { seededRng, utc } from './helpers.js';
import { SHOP_PACKS, getShopPack, packOddsText, rollShopPack } from '../app/js/shop.js';
import {
  EVOLVE_COST,
  EVOLVE_STAGE3_COST,
  EVOLVE_COPIES,
  MAX_LEVEL,
  UPGRADE_COST,
  evolveCard,
  evolveCostFor,
  statsAt,
  upgradeCard,
  upgradeCostFor,
} from '../app/js/upgrade.js';
import { applyAction, createBattle } from '../app/js/game.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';
import { BINDER_TOTAL, binderNumber, binderSummary } from '../app/js/binder.js';
import { TOTAL_CARDS } from '../app/js/leaderboard.js';
import { ACHIEVEMENTS, achievementValues, newlyEarned } from '../app/js/achievements.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEW_TIERS = ['mythic', 'ancient', 'celestial', 'divine'];
const NEW_TIER_COUNTS = { mythic: 140, ancient: 105, celestial: 90, divine: 85 };
const EXPECTED_COLORS = { mythic: '#ff4f7b', ancient: '#64d96b', celestial: '#22e0e6', divine: '#ffffff' };
const A = 'user-a';
const B = 'user-b';

function rich(extra = {}) {
  return normalizeProfile({
    ...defaultProfile(),
    coins: 99999,
    coinsEarned: 99999,
    coinsSpent: 0,
    ...extra,
  });
}

test('four new tiers sit above Legendary in order with clear flat colours', () => {
  assert.deepEqual(RARITIES, [...BASE_RARITIES, ...NEW_TIERS]);
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const seen = new Set();
  for (const tier of NEW_TIERS) {
    const info = RARITY_INFO[tier];
    assert.equal(info.label, tier[0].toUpperCase() + tier.slice(1));
    assert.ok(Number.isInteger(info.color), `${tier} colour is a number`);
    const hex = `#${info.color.toString(16).padStart(6, '0')}`;
    assert.equal(hex, EXPECTED_COLORS[tier], `${tier} colour`);
    assert.ok(!seen.has(hex), `${tier} colour is distinct`);
    seen.add(hex);
    assert.ok(css.includes(`--${tier}: ${hex};`), `${tier} CSS variable`);
    assert.ok(css.includes(`.r-${tier} { --rc: var(--${tier}); }`), `${tier} CSS class`);
  }
});

test('new tier cards: 140 Mythic, 105 Ancient, 90 Celestial and 85 Divine, own art and valid IDs', () => {
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(CARDS.length, 3087);
  const ids = new Set();
  for (const tier of NEW_TIERS) {
    const list = NORMAL_CARDS.filter((card) => card.rarity === tier);
    assert.equal(list.length, NEW_TIER_COUNTS[tier], `${tier} has its full count`);
    for (const card of list) {
      assert.ok(!ids.has(card.id), `${card.id} unique`);
      ids.add(card.id);
      assert.equal(getCard(card.id).rarity, tier);
      for (const rel of [`images/cards/${card.id}.jpg`, `images/evolved/${card.id}.jpg`, `images/evolved3/${card.id}.jpg`]) {
        assert.ok(existsSync(path.join(root, 'app', rel)), `${rel} exists`);
      }
    }
  }
  assert.equal(ids.size, 420);
  assert.equal(BINDER_TOTAL, 3080);
  assert.equal(TOTAL_CARDS, 3080);
});

test('new tiers have capped stat jumps, high power and no one-hit battles', () => {
  const bands = { mythic: [46, 48], ancient: [52, 54], celestial: [58, 60], divine: [64, 66] };
  for (const [tier, [min, max]] of Object.entries(bands)) {
    for (const card of NORMAL_CARDS.filter((c) => c.rarity === tier)) {
      const power = card.attack + card.health;
      assert.ok(power >= min && power <= max, `${card.id} power ${power} in ${min}-${max}`);
      assert.ok(card.attack <= 15, `${card.id} base attack capped at 15`);
      assert.ok(card.health >= 34, `${card.id} health is high`);
      const s3 = statsAt(card, 1, 3);
      assert.ok(s3.attack <= 23, `${card.id} stage 3 attack <= 23`);
    }
  }
  const divine = NORMAL_CARDS.filter((c) => c.rarity === 'divine');
  const maxDivine = Math.max(...divine.map((c) => c.attack + c.health + 16));
  const maxLegendary = Math.max(...NORMAL_CARDS.filter((c) => c.rarity === 'legendary').map((c) => c.attack + c.health + 16));
  assert.ok(maxDivine > maxLegendary + 15, `fully evolved Divine (${maxDivine}) is far above Legendary (${maxLegendary})`);
  assert.equal(maxDivine, 82);
});

test('fully evolved Divine is strong but loses when its player passes', () => {
  const divine = NORMAL_CARDS.filter((c) => c.rarity === 'divine').sort((a, b) => (b.attack + b.health) - (a.attack + a.health))[0];
  const common = NORMAL_CARDS.find((c) => c.rarity === 'common');
  const cardFor = (card, stage) => ({ ...card, ...statsAt(card, 1, stage), stage, evolved: stage > 1 });
  const battle = createBattle({
    id: 'zero-play',
    channelId: null,
    challenger: { userId: A, name: 'Divine', card: cardFor(divine, 3) },
    opponent: { userId: B, name: 'Common', card: cardFor(common, 1) },
    now: utc('2026-07-01T12:00:00Z'),
  });
  let guard = 0;
  while (battle.status === 'active' && guard < 100) {
    guard += 1;
    if (battle.turn === A) applyAction(battle, A, 'pass');
    else applyAction(battle, B, 'attack');
  }
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, B, 'a Divine card wins nothing when its owner never attacks');
  assert.ok(battle.turns >= 3, 'the battle lasts at least 3 turns');
});

test('new tier costs rise above Legendary; stage 3 is double; upgrades cost more per level', () => {
  const tiers = [...BASE_RARITIES, ...NEW_TIERS];
  for (let i = 1; i < tiers.length; i += 1) {
    const low = tiers[i - 1];
    const high = tiers[i];
    assert.ok(UPGRADE_COST[high] > UPGRADE_COST[low], `${high} upgrade costs more than ${low}`);
    assert.ok(EVOLVE_COST[high] > EVOLVE_COST[low], `${high} evolve costs more than ${low}`);
    assert.ok(EVOLVE_STAGE3_COST[high] > EVOLVE_STAGE3_COST[low], `${high} stage 3 costs more than ${low}`);
  }
  for (const tier of NEW_TIERS) {
    assert.equal(EVOLVE_STAGE3_COST[tier], EVOLVE_COST[tier] * 2, `${tier} stage 3 cost is double`);
    const card = NORMAL_CARDS.find((c) => c.rarity === tier);
    assert.equal(evolveCostFor(card, 1), EVOLVE_COST[tier]);
    assert.equal(evolveCostFor(card, 2), EVOLVE_STAGE3_COST[tier]);
    for (let level = 1; level < MAX_LEVEL; level += 1) {
      assert.equal(upgradeCostFor(card, level), UPGRADE_COST[tier] * level);
      if (level < MAX_LEVEL - 1) assert.ok(upgradeCostFor(card, level + 1) > upgradeCostFor(card, level), `${tier} upgrade rises per level`);
    }
    // Full chain: level 5 + both evolutions spends the expected coins and keeps one stage 3 card.
    let profile = rich({ collection: { [card.id]: EVOLVE_COPIES * 2 - 1 } });
    for (let level = 1; level < MAX_LEVEL; level += 1) {
      const res = upgradeCard(profile, card.id);
      assert.equal(res.ok, true, `${card.id} level ${level + 1}`);
      profile = res.profile;
    }
    const ev1 = evolveCard(profile, card.id);
    assert.equal(ev1.ok, true);
    const ev2 = evolveCard(ev1.profile, card.id);
    assert.equal(ev2.ok, true);
    assert.equal(ev2.profile.evolved[card.id], 3);
    assert.equal(ev2.profile.collection[card.id], 1);
    const spent = 99999 - ev2.profile.coins;
    assert.equal(spent, UPGRADE_COST[tier] * 10 + EVOLVE_COST[tier] + EVOLVE_STAGE3_COST[tier]);
  }
});

test('shop has one pack per new tier at the right price with odds adding to 100', () => {
  const expected = {
    mythic: { cost: 500, odds: { mythic: 80, ancient: 14, celestial: 5, divine: 1 } },
    ancient: { cost: 900, odds: { ancient: 82, celestial: 14, divine: 4 } },
    celestial: { cost: 1400, odds: { celestial: 88, divine: 12 } },
    divine: { cost: 2200, odds: { divine: 100 } },
  };
  for (const [tier, want] of Object.entries(expected)) {
    const pack = getShopPack(tier);
    assert.ok(pack, `${tier} pack exists`);
    assert.equal(pack.cost, want.cost);
    assert.deepEqual(pack.odds, want.odds);
    assert.equal(Object.values(pack.odds).reduce((a, b) => a + b, 0), 100);
    assert.ok(packOddsText(pack).length > 0, `${tier} pack shows odds`);
    for (const key of Object.keys(pack.odds)) {
      assert.ok(RARITIES.indexOf(key) >= RARITIES.indexOf(tier), `${tier} pack only gives ${tier} or better`);
    }
  }
  // Existing packs are unchanged.
  assert.equal(getShopPack('common').cost, 40);
  assert.equal(getShopPack('rare').cost, 100);
  assert.equal(getShopPack('epic').cost, 220);
  assert.equal(SHOP_PACKS.length, 7);

  const rng = seededRng(21);
  const seen = Object.fromEntries(NEW_TIERS.map((tier) => [tier, new Set()]));
  for (const tier of NEW_TIERS) {
    for (let i = 0; i < 400; i += 1) {
      const rolled = rollShopPack(tier, rng);
      assert.ok(rolled && rolled.card, `${tier} pack gives one card`);
      assert.equal(rolled.rarity, rolled.card.rarity);
      assert.ok(RARITIES.indexOf(rolled.card.rarity) >= RARITIES.indexOf(tier), `${tier} pack gives its own tier or better`);
      assert.ok(getCard(rolled.card.id));
      seen[tier].add(rolled.card.id);
    }
    assert.ok(seen[tier].size > 5, `${tier} pack draws from its whole pool`);
  }
  // Mythic pack can also give the higher tiers over enough rolls.
  const mythicRarities = new Set();
  for (let i = 0; i < 1500; i += 1) mythicRarities.add(rollShopPack('mythic', rng).card.rarity);
  assert.deepEqual([...mythicRarities].sort(), [...NEW_TIERS].sort());
  // The other three base packs never give a new tier.
  for (const pack of ['common', 'rare', 'epic']) {
    for (let i = 0; i < 1000; i += 1) {
      const rolled = rollShopPack(pack, rng).card;
      assert.ok(BASE_RARITIES.includes(rolled.rarity), `${pack} pack never gives ${rolled.rarity}`);
      assert.ok(!NEW_TIERS.includes(rolled.rarity));
    }
  }
});

test('free daily rips and free rarity rolls never give the new tiers', () => {
  const rng = seededRng(31);
  for (let i = 0; i < 4000; i += 1) {
    const rarity = rollRarity(rng);
    assert.ok(BASE_RARITIES.includes(rarity), `free roll gave ${rarity}`);
  }
  for (let i = 0; i < 2000; i += 1) {
    for (const card of rollPack(rng)) assert.ok(BASE_RARITIES.includes(card.rarity), `free pack gave ${card.rarity}`);
  }
});

test('new tiers follow normal trade and gift rules; only Sushi and the Queen cards stay special', () => {
  for (const tier of NEW_TIERS) {
    const card = NORMAL_CARDS.find((c) => c.rarity === tier);
    // No special marker fields: these cards are ordinary normal cards.
    assert.equal(card.special, undefined);
    assert.equal(card.untradable, undefined);
    assert.equal(card.ungiftable, undefined);
    assert.ok(!['untouchable', 'joke'].includes(card.rarity));
  }
  const specials = CARDS.filter((card) => !RARITIES.includes(card.rarity));
  assert.deepEqual(specials.map((card) => card.id).sort(), ['brian-may', 'boss-crown', 'freddie-mercury', 'john-deacon', 'roger-taylor', 'season-crown', 'sushi-loser'].sort());
  // Trade/gift rules use the same special-card helper; new tier cards are not special.
  for (const card of NORMAL_CARDS.filter((c) => NEW_TIERS.includes(c.rarity))) {
    assert.equal(isSpecialCard(card), false, `${card.id} is tradable and giftable`);
  }
  const server = readFileSync(path.join(root, 'app', 'js', 'online-core.js'), 'utf8');
  assert.ok(server.includes('isSpecialCard'), 'trade and gift rules check the special-card helper');
  assert.ok(server.includes('card_not_tradable') && server.includes('card_not_giftable'), 'special card trade/gift errors stay');
});

test('binder shows x of 3080 owned and filters each new rarity', () => {
  const sample = Object.fromEntries(NEW_TIERS.map((tier) => [NORMAL_CARDS.find((c) => c.rarity === tier).id, 1]));
  const profile = { ...defaultProfile(), collection: sample };
  const all = binderSummary(profile);
  assert.equal(all.total, 3080);
  assert.equal(all.ownedCount, 4);
  assert.equal(all.shown, 3080);
  assert.equal(binderNumber(NORMAL_CARDS[3079]), '#3080');
  for (const tier of NEW_TIERS) {
    const rows = binderSummary(profile, { rarity: tier });
    assert.equal(rows.total, 3080, 'total stays 3080 when filtered');
    assert.equal(rows.rows.length, NEW_TIER_COUNTS[tier], `${tier} filter shows all its cards`);
    assert.ok(rows.rows.every((row) => row.card.rarity === tier));
    assert.equal(rows.rows.filter((row) => row.owned).length, 1);
    assert.equal(rows.ownedCount, 4, 'owned count stays the full normal collection');
  }
});

test('achievements include new tier pull badges and the 3080 binder target', () => {
  assert.equal(ACHIEVEMENTS.length, 26);
  for (const id of ['mythic-pull', 'celestial-pull', 'divine-pull']) {
    const badge = ACHIEVEMENTS.find((a) => a.id === id);
    assert.ok(badge, `${id} exists`);
    assert.equal(badge.target, 1);
  }
  const allBinder = ACHIEVEMENTS.find((a) => a.id === 'cards-500');
  assert.equal(allBinder.target, 3080);
  assert.match(allBinder.description, /3080/);
  const sample = Object.fromEntries(NEW_TIERS.map((tier) => [NORMAL_CARDS.find((c) => c.rarity === tier).id, 1]));
  const values = achievementValues({ ...defaultProfile(), collection: sample });
  assert.equal(values.mythic, 1);
  assert.equal(values.celestial, 1);
  assert.equal(values.divine, 1);
  assert.equal(values.cards, 4);
  const earned = newlyEarned({ ...defaultProfile(), collection: sample }, {}, []);
  assert.ok(earned.includes('mythic-pull'));
  assert.ok(earned.includes('celestial-pull'));
  assert.ok(earned.includes('divine-pull'));
});

test('new Half B higher-tier cards come from the right tier packs', () => {
  const newIds = new Set(NORMAL_CARDS.slice(1080, 1580).map((card) => card.id));
  assert.equal(newIds.size, 500, 'cards #1081 to #1580 are the new Half B cards');
  const rng = seededRng(77);
  for (const pack of SHOP_PACKS) {
    const seenNew = new Set();
    for (let i = 0; i < 4000; i += 1) {
      const rolled = rollShopPack(pack.id, rng);
      assert.ok(rolled && rolled.card, `${pack.id} pack rolled`);
      if (newIds.has(rolled.card.id)) seenNew.add(rolled.card.id);
    }
    assert.ok(seenNew.size > 0, `${pack.id} pack gives new Half B cards from its pool`);
  }
});
