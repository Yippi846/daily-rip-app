import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARDS,
  NORMAL_CARDS,
  PACK_SIZE,
  RARITIES,
  RARITY_INFO,
  SPECIAL_CARD_IDS,
  SPECIAL_CARDS,
  SPECIAL_RARITY,
  SUSHI_CARD_ID,
  SUSHI_RARITY,
  JOKE_CARDS,
  UNTOUCHABLE_ID,
  getCard,
  isSpecialCard,
  rollCard,
  rollPack,
  rollRarity,
} from '../app/js/cards.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Fair stat bands per rarity: attack + health stays inside the band.
const POWER_BANDS = {
  common: [22, 24],
  rare: [29, 30],
  epic: [34, 35],
  legendary: [40, 42],
};

// Allowed ability values per rarity.
const ABILITY_VALUES = {
  common: { heal: [2, 3], boost: [2], shield: [2], stun: [0], drain: [1] },
  rare: { heal: [3], boost: [3], shield: [3], stun: [0], drain: [2] },
  epic: { heal: [4], boost: [4], shield: [4], stun: [0], drain: [3] },
  legendary: { heal: [5], boost: [4, 5], shield: [5], stun: [0], drain: [4] },
};

const RARITY_COUNTS = { common: 180, rare: 150, epic: 110, legendary: 60 };

// Attack and health ranges per rarity (unchanged from the original 100 cards).
const STAT_RANGES = {
  common: { attack: [4, 6], health: [16, 20] },
  rare: { attack: [7, 8], health: [21, 23] },
  epic: { attack: [9, 11], health: [24, 26] },
  legendary: { attack: [11, 13], health: [28, 30] },
};
const FIRST_CARD_COUNT = 100; // the original 100 cards, kept unchanged
const NEW_CARD_COUNT = 400;

test('card catalog has 500 normal cards, 4 special Untouchable cards and 1 joke card', () => {
  assert.equal(CARDS.length, 505);
  assert.equal(NORMAL_CARDS.length, 500);
  assert.equal(SPECIAL_CARDS.length, 4);
  const ids = new Set();
  const names = new Set();
  for (const card of CARDS) {
    assert.ok(!ids.has(card.id), `duplicate id ${card.id}`);
    ids.add(card.id);
    assert.ok(!names.has(card.name), `duplicate name ${card.name}`);
    names.add(card.name);
    assert.ok(card.name && card.emoji && card.ability?.name && card.ability?.text, `card ${card.id} is missing text`);
    assert.ok(
      RARITIES.includes(card.rarity) || card.rarity === SPECIAL_RARITY || card.rarity === SUSHI_RARITY,
      `card ${card.id} has bad rarity`,
    );
    if (card.rarity === SUSHI_RARITY) continue;
    assert.ok(Number.isInteger(card.attack) && card.attack > 0, `card ${card.id} attack`);
    assert.ok(Number.isInteger(card.health) && card.health > 0, `card ${card.id} health`);
    assert.ok(
      ['heal', 'boost', 'shield', 'stun', 'drain', 'untouchable'].includes(card.ability.type),
      `card ${card.id} has unknown ability type`,
    );
    assert.equal(card.image, `images/cards/${card.id}.jpg`, `card ${card.id} image path`);
  }
  assert.equal(getCard(CARDS[0].id), CARDS[0]);
  assert.equal(getCard('not-a-card'), undefined);
  // Special cards are the four band cards plus the Sushi joke card. None can be ripped.
  assert.deepEqual(CARDS.filter(isSpecialCard).map((card) => card.id).sort(), [...SPECIAL_CARD_IDS, SUSHI_CARD_ID].sort());
  assert.equal(JOKE_CARDS.length, 1);
  assert.equal(JOKE_CARDS[0].id, SUSHI_CARD_ID);
});

test('rarity pools match the planned counts', () => {
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (const card of NORMAL_CARDS) counts[card.rarity] += 1;
  assert.deepEqual(counts, RARITY_COUNTS);
  assert.equal(Object.values(counts).reduce((sum, n) => sum + n, 0), 500);
});

test('stats stay in a fair band per rarity; the special card is far stronger', () => {
  for (const card of NORMAL_CARDS) {
    const [min, max] = POWER_BANDS[card.rarity];
    const power = card.attack + card.health;
    assert.ok(power >= min && power <= max, `${card.id} (${card.rarity}) has power ${power}, expected ${min}-${max}`);
  }
  for (const special of SPECIAL_CARDS) {
    assert.equal(special.rarity, SPECIAL_RARITY);
    assert.equal(special.attack, 3939, `${special.id} attack`);
    assert.equal(special.health, 3939, `${special.id} health`);
    assert.ok(special.attack + special.health > POWER_BANDS.legendary[1], 'stronger than any legendary');
  }
});

test('every normal card has more health than before, so a normal battle needs at least 3 turns', () => {
  const oldHealth = {
    common: [4, 8],
    rare: [7, 9],
    epic: [9, 11],
    legendary: [12, 14],
  };
  let maxAttack = 0;
  let minHealth = Infinity;
  for (const card of NORMAL_CARDS) {
    const [, oldMax] = oldHealth[card.rarity];
    assert.ok(card.health > oldMax, `${card.id} health ${card.health} must be higher than the old max ${oldMax}`);
    maxAttack = Math.max(maxAttack, card.attack);
    minHealth = Math.min(minHealth, card.health);
  }
  assert.ok(minHealth > maxAttack, `lowest health ${minHealth} must be above highest attack ${maxAttack}`);
  assert.ok(minHealth >= 16, 'lowest health is at least 16');
  // Higher rarity is clearly stronger on average.
  const avgPower = (rarity) => {
    const cards = NORMAL_CARDS.filter((card) => card.rarity === rarity);
    return cards.reduce((sum, card) => sum + card.attack + card.health, 0) / cards.length;
  };
  assert.ok(avgPower('common') < avgPower('rare'));
  assert.ok(avgPower('rare') < avgPower('epic'));
  assert.ok(avgPower('epic') < avgPower('legendary'));
});

test('ability values fit the rarity and the text matches the value', () => {
  for (const card of NORMAL_CARDS) {
    const allowed = ABILITY_VALUES[card.rarity][card.ability.type];
    assert.ok(allowed.includes(card.ability.value), `${card.id} ${card.ability.type} value ${card.ability.value}`);
    const { type, value, text } = card.ability;
    const expected = {
      heal: `Heal ${value} HP.`,
      boost: `Next attack deals +${value} damage.`,
      shield: `Gain ${value} shield.`,
      stun: 'The enemy skips their next turn.',
      drain: `Deal ${value} damage and heal ${value} HP.`,
    }[type];
    assert.equal(text, expected, `${card.id} ability text`);
  }
  for (const special of SPECIAL_CARDS) {
    assert.equal(special.ability.name, 'Untouchable');
    assert.equal(special.ability.type, 'untouchable');
  }
});

test('every card has its own picture file, and it is a small JPEG', () => {
  const imageDir = path.join(root, 'app', 'images', 'cards');
  assert.ok(existsSync(imageDir), 'app/images/cards is missing');
  let total = 0;
  for (const card of CARDS) {
    const file = path.join(root, 'app', card.image);
    assert.ok(existsSync(file), `missing image ${card.image}`);
    const info = statSync(file);
    assert.ok(info.isFile(), `${card.image} is not a file`);
    assert.ok(info.size > 1000, `${card.image} is too small (${info.size} bytes)`);
    assert.ok(info.size < 50000, `${card.image} is too big (${info.size} bytes)`);
    total += info.size;
    const head = readFileSync(file).subarray(0, 3);
    assert.deepEqual([...head], [0xff, 0xd8, 0xff], `${card.image} is not a JPEG`);
  }
  // The four special cards use real 256x256 photographs.
  for (const special of SPECIAL_CARDS) {
    const bytes = readFileSync(path.join(root, 'app', special.image));
    let dims = null;
    for (let i = 2; i < bytes.length - 9; i += 1) {
      if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
        dims = { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
        break;
      }
    }
    assert.deepEqual(dims, { width: 256, height: 256 }, `${special.image} is 256x256`);
  }
  // Keep the whole picture set light for phone downloads.
  assert.ok(total < 12 * 1024 * 1024, `card pictures are too heavy: ${total} bytes`);
  assert.equal(readdirSync(imageDir).length, CARDS.length, 'no extra or missing image files');
});

test('all 500 normal cards are valid, unique and inside their rarity ranges', () => {
  assert.equal(NORMAL_CARDS.length, FIRST_CARD_COUNT + NEW_CARD_COUNT);
  assert.equal(NORMAL_CARDS.length, 500);
  const ids = new Set();
  const names = new Set();
  for (const card of NORMAL_CARDS) {
    assert.ok(/^[a-z0-9-]+$/.test(card.id), `bad id ${card.id}`);
    assert.ok(!ids.has(card.id), `duplicate id ${card.id}`);
    ids.add(card.id);
    assert.ok(card.name && typeof card.name === 'string', `missing name on ${card.id}`);
    assert.ok(!names.has(card.name), `duplicate name ${card.name}`);
    names.add(card.name);
    const [minAtk, maxAtk] = STAT_RANGES[card.rarity].attack;
    const [minHp, maxHp] = STAT_RANGES[card.rarity].health;
    assert.ok(Number.isInteger(card.attack) && card.attack >= minAtk && card.attack <= maxAtk,
      `${card.id} (${card.rarity}) attack ${card.attack} outside ${minAtk}-${maxAtk}`);
    assert.ok(Number.isInteger(card.health) && card.health >= minHp && card.health <= maxHp,
      `${card.id} (${card.rarity}) health ${card.health} outside ${minHp}-${maxHp}`);
    const allowed = ABILITY_VALUES[card.rarity][card.ability.type];
    assert.ok(allowed.includes(card.ability.value), `${card.id} ability value`);
    assert.ok(card.emoji && card.ability.name && card.ability.text, `${card.id} missing text`);
    assert.equal(card.moves, undefined, `${card.id} must keep the normal one-ability format`);
  }
  assert.equal(ids.size, 500);
  assert.equal(names.size, 500);
  // The 400 new cards keep the same rarity proportions as the old 100.
  for (const rarity of RARITIES) {
    const oldCount = { common: 36, rare: 30, epic: 22, legendary: 12 }[rarity];
    const newCount = NORMAL_CARDS.filter((card) => card.rarity === rarity).length;
    assert.equal(newCount, RARITY_COUNTS[rarity], `${rarity} count`);
    assert.ok(RARITY_COUNTS[rarity] > oldCount, `${rarity} grew`);
  }
  // The original 100 card ids are still present.
  assert.equal(getCard('nibbles-sock-goblin').name, 'Nibbles the Sock Goblin');
  assert.equal(getCard('aurora-serpent').rarity, 'legendary');
});

test('no two normal cards share the same picture file or bytes', () => {
  const seen = new Set();
  for (const card of NORMAL_CARDS) {
    const bytes = readFileSync(path.join(root, 'app', card.image));
    const hash = createHash('sha256').update(bytes).digest('hex');
    assert.ok(!seen.has(hash), `duplicate art for ${card.id}`);
    seen.add(hash);
  }
  assert.equal(seen.size, NORMAL_CARDS.length);
});

test('the offline cache lists all card pictures and core files', () => {
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  for (const card of CARDS) {
    assert.ok(sw.includes(card.image), `sw.js does not cache ${card.image}`);
  }
  assert.ok(sw.includes('styles.css'));
  assert.ok(sw.includes('js/main.js'));
});

test('every rarity has cards and weights add up', () => {
  for (const rarity of RARITIES) {
    assert.ok(CARDS.some((card) => card.rarity === rarity), `no cards for ${rarity}`);
    const info = RARITY_INFO[rarity];
    assert.ok(info.weight > 0);
    assert.ok(info.lateWeight >= 0);
  }
  assert.equal(RARITY_INFO.common.weight + RARITY_INFO.rare.weight + RARITY_INFO.epic.weight + RARITY_INFO.legendary.weight, 100);
  assert.equal(RARITY_INFO.common.lateWeight, 0, 'last card in a pack must never be common');
  assert.equal(RARITY_INFO.rare.lateWeight + RARITY_INFO.epic.lateWeight + RARITY_INFO.legendary.lateWeight, 100);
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
  const seenIds = new Set();
  for (let i = 0; i < 500; i += 1) {
    const pack = rollPack(rng);
    assert.equal(pack.length, PACK_SIZE);
    for (const card of pack) {
      assert.ok(getCard(card.id), 'pack card must come from the catalog');
      seenIds.add(card.id);
    }
    assert.notEqual(pack[2].rarity, 'common', 'the third card is never Common');
    for (let j = 1; j < pack.length; j += 1) {
      assert.ok(
        RARITIES.indexOf(pack[j - 1].rarity) <= RARITIES.indexOf(pack[j].rarity),
        'pack must be sorted by rarity',
      );
    }
  }
  assert.ok(seenIds.size > 60, 'packs should draw from the whole catalog');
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
