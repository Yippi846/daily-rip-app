import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARDS,
  PACK_SIZE,
  RARITIES,
  RARITY_INFO,
  getCard,
  rollCard,
  rollPack,
  rollRarity,
} from '../app/js/cards.js';
import { seededRng } from './helpers.js';

test('card catalog is valid', () => {
  assert.ok(CARDS.length >= 16, 'expected at least 16 cards');
  const ids = new Set();
  for (const card of CARDS) {
    assert.ok(!ids.has(card.id), `duplicate id ${card.id}`);
    ids.add(card.id);
    assert.ok(card.name && card.emoji && card.ability?.name && card.ability?.text, `card ${card.id} is missing text`);
    assert.ok(RARITIES.includes(card.rarity), `card ${card.id} has bad rarity`);
    assert.ok(Number.isInteger(card.attack) && card.attack > 0, `card ${card.id} attack`);
    assert.ok(Number.isInteger(card.health) && card.health > 0, `card ${card.id} health`);
    assert.ok(
      ['heal', 'boost', 'shield', 'stun', 'drain'].includes(card.ability.type),
      `card ${card.id} has unknown ability type`,
    );
  }
  assert.equal(getCard(CARDS[0].id), CARDS[0]);
  assert.equal(getCard('not-a-card'), undefined);
});

test('every rarity has cards and weights add up', () => {
  for (const rarity of RARITIES) {
    assert.ok(CARDS.some((card) => card.rarity === rarity), `no cards for ${rarity}`);
    const info = RARITY_INFO[rarity];
    assert.ok(info.weight > 0);
    assert.ok(info.lateWeight >= 0);
  }
  assert.equal(RARITY_INFO.common.lateWeight, 0, 'last card in a pack must never be common');
});

test('rollRarity respects the weighted table and can return every rarity', () => {
  const rng = seededRng(1);
  const seen = new Set();
  for (let i = 0; i < 2000; i += 1) seen.add(rollRarity(rng));
  assert.deepEqual([...seen].sort(), [...RARITIES].sort());
});

test('rollRarity with late=true never picks common', () => {
  const rng = seededRng(2);
  for (let i = 0; i < 2000; i += 1) {
    assert.notEqual(rollRarity(rng, { late: true }), 'common');
  }
});

test('rollPack returns 3 cards sorted from lowest to highest rarity', () => {
  const rng = seededRng(3);
  for (let i = 0; i < 500; i += 1) {
    const pack = rollPack(rng);
    assert.equal(pack.length, PACK_SIZE);
    for (const card of pack) assert.ok(getCard(card.id), 'pack card must come from the catalog');
    for (let j = 1; j < pack.length; j += 1) {
      assert.ok(
        RARITIES.indexOf(pack[j - 1].rarity) <= RARITIES.indexOf(pack[j].rarity),
        'pack must be sorted by rarity',
      );
    }
  }
});

test('rollCard with a fixed rarity always returns that rarity', () => {
  const rng = seededRng(4);
  for (const rarity of RARITIES) {
    for (let i = 0; i < 50; i += 1) {
      assert.equal(rollCard(rng, { rarity }).rarity, rarity);
    }
  }
});

test('pack odds: commons are most common, legendaries are rare', () => {
  const rng = seededRng(5);
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
  const packs = 3000;
  for (let i = 0; i < packs; i += 1) {
    for (const card of rollPack(rng)) counts[card.rarity] += 1;
  }
  const total = packs * PACK_SIZE;
  assert.ok(counts.common / total > 0.3, `common share too low: ${counts.common / total}`);
  assert.ok(counts.common / total < 0.5, `common share too high: ${counts.common / total}`);
  assert.ok(counts.legendary / total > 0.03, `legendary share too low: ${counts.legendary / total}`);
  assert.ok(counts.legendary / total < 0.12, `legendary share too high: ${counts.legendary / total}`);
});
