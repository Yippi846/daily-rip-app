// Generate Half B card records for Daily Rip: 500 new normal cards (#1081 to #1580)
// across the higher tiers: 250 Epic, 150 Legendary, 40 Mythic, 25 Ancient,
// 20 Celestial and 15 Divine, each inside its existing power band. Deterministic.
// Writes tools/half_b_cards.json with base data and evolved stage names.
import { writeFileSync } from 'node:fs';
import { CARDS } from '../app/js/cards.js';
import { EVOLVED_NAMES } from '../app/js/upgrade.js';

const ADJ = [
  'Amber', 'Ash', 'Aurel', 'Bramble', 'Cinder', 'Coral', 'Crest', 'Crystal', 'Dawn', 'Dune',
  'Dusk', 'Elder', 'Ember', 'Fern', 'Flint', 'Frost', 'Gale', 'Gilded', 'Glacier', 'Glimmer',
  'Gloam', 'Haze', 'Hollow', 'Indigo', 'Ivory', 'Jade', 'Jasper', 'Kelpie', 'Lotus', 'Lucent',
  'Lunar', 'Magma', 'Mire', 'Moon', 'Moss', 'Nectar', 'Noble', 'Obsidian', 'Ochre', 'Onyx',
  'Opal', 'Pearl', 'Petal', 'Prism', 'Quartz', 'Radiant', 'Rime', 'Rose', 'Rune', 'Sable',
  'Saffron', 'Sage', 'Sapphire', 'Scarlet', 'Shade', 'Silver', 'Solar', 'Soothe', 'Spectral',
  'Spruce', 'Star', 'Storm', 'Sun', 'Thistle', 'Thorn', 'Tide', 'Topaz', 'Twilight', 'Umber',
  'Velvet', 'Verdant', 'Vesper', 'Violet', 'Wild', 'Willow', 'Wisp', 'Zenith', 'Zephyr', 'Blaze',
  'Beryl', 'Citrine', 'Garnet', 'Mist', 'Nimbus', 'Polar', 'Pyre', 'Rain', 'Rust', 'Snow',
  'Spirit', 'Titan', 'Vale', 'Wren', 'Zircon', 'Aurora', 'Bloom', 'Cloud', 'Drift', 'Echo',
];

const SPECIES = [
  ['Otter', '🦦'], ['Fox', '🦊'], ['Owl', '🦉'], ['Bunny', '🐰'], ['Frog', '🐸'],
  ['Snail', '🐌'], ['Bee', '🐝'], ['Duck', '🦆'], ['Pigeon', '🐦'], ['Turtle', '🐢'],
  ['Bat', '🦇'], ['Crab', '🦀'], ['Squid', '🦑'], ['Sheep', '🐑'], ['Squirrel', '🐿️'],
  ['Gecko', '🦎'], ['Chick', '🐤'], ['Goat', '🐐'], ['Fish', '🐠'], ['Sloth', '🦥'],
  ['Joey', '🦘'], ['Piglet', '🐷'], ['Hen', '🐔'], ['Hedgehog', '🦔'], ['Firefly', '🪲'],
  ['Puppy', '🐶'], ['Mouse', '🐭'], ['Koala', '🐨'], ['Corgi', '🐕'], ['Hamster', '🐹'],
  ['Mole', '🦫'], ['Newt', '🦎'], ['Penguin', '🐧'], ['Possum', '🐁'], ['Tapir', '🐗'],
  ['Platypus', '🦆'], ['Lynx', '🐈'], ['Stag', '🦌'], ['Wolf', '🐺'], ['Bear', '🐻'],
  ['Panda', '🐼'], ['Tiger', '🐯'], ['Lion', '🦁'], ['Rhino', '🦏'], ['Hippo', '🦛'],
  ['Giraffe', '🦒'], ['Zebra', '🦓'], ['Camel', '🐫'], ['Llama', '🦙'], ['Moose', '🫎'],
  ['Bison', '🦬'], ['Walrus', '🦭'], ['Seal', '🦭'], ['Whale', '🐋'], ['Shark', '🦈'],
  ['Dolphin', '🐬'], ['Octopus', '🐙'], ['Lobster', '🦞'], ['Shrimp', '🦐'], ['Toucan', '🦜'],
  ['Parrot', '🦜'], ['Swan', '🦢'], ['Crane', '🦩'], ['Raven', '🐦‍⬛'], ['Falcon', '🦅'],
  ['Eagle', '🦅'], ['Heron', '🦩'], ['Wren', '🐦'], ['Robin', '🐦'], ['Marmot', '🐿️'],
  ['Badger', '🦡'], ['Ferret', '🦦'], ['Meerkat', '🦫'], ['Ocelot', '🐆'], ['Cheetah', '🐆'],
  ['Leopard', '🐆'], ['Jaguar', '🐆'], ['Panther', '🐈‍⬛'], ['Ram', '🐏'], ['Lamb', '🐑'],
  ['Calf', '🐄'], ['Foal', '🐴'], ['Colt', '🐎'], ['Pony', '🐴'], ['Mule', '🫏'],
  ['Donkey', '🫏'], ['Boar', '🐗'], ['Marten', '🦡'], ['Stoat', '🦡'], ['Vole', '🐁'],
];

const ABILITIES = {
  epic: {
    types: { heal: [4], boost: [4], shield: [4], stun: [0], drain: [3] },
    words: ['Strike', 'Ward', 'Surge', 'Bind', 'Drain', 'Dazzle', 'Fury', 'Spell', 'Vow', 'Flash'],
  },
  legendary: {
    types: { heal: [5], boost: [4, 5], shield: [5], stun: [0], drain: [4] },
    words: ['Roar', 'Aegis', 'Tempest', 'Chain', 'Reap', 'Blaze', 'Crest', 'Oath', 'Spark', 'Crown'],
  },
  mythic: {
    types: { heal: [6], boost: [6], shield: [6], stun: [0], drain: [5] },
    words: ['Myth', 'Bulwark', 'Cyclone', 'Fetter', 'Leech', 'Prism', 'Rage', 'Rune', 'Pact', 'Nova'],
  },
  ancient: {
    types: { heal: [7], boost: [7], shield: [7], stun: [0], drain: [6] },
    words: ['Relic', 'Bastion', 'Maelstrom', 'Seal', 'Toll', 'Ember', 'Wrath', 'Sigil', 'Edict', 'Dawn'],
  },
  celestial: {
    types: { heal: [9], boost: [8], shield: [9], stun: [0], drain: [8] },
    words: ['Halo', 'Orbit', 'Comet', 'Equinox', 'Eclipse', 'Luster', 'Chorus', 'Star', 'Glimmer', 'Zenith'],
  },
  divine: {
    types: { heal: [12], boost: [10], shield: [12], stun: [0], drain: [10] },
    words: ['Judgment', 'Radiance', 'Sanctum', 'Ascend', 'Requiem', 'Glory', 'Miracle', 'Throne', 'Light', 'Grace'],
  },
};

function textFor(type, value) {
  return {
    heal: `Heal ${value} HP.`,
    boost: `Next attack deals +${value} damage.`,
    shield: `Gain ${value} shield.`,
    stun: 'The enemy skips their next turn.',
    drain: `Deal ${value} damage and heal ${value} HP.`,
  }[type];
}

// Every existing name is reserved: base names, special names, stage names and ascended names.
const takenLower = new Set();
const reserve = (name) => takenLower.add(name.toLowerCase());
for (const card of CARDS) reserve(card.name);
for (const names of Object.values(EVOLVED_NAMES)) {
  reserve(names[2]);
  reserve(names[3]);
  reserve(`${names[3]}, Ascended`);
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rng = makeRng(20261227);
const pairs = [];
for (const adj of ADJ) {
  for (const [species] of SPECIES) pairs.push([adj, species]);
}
for (let i = pairs.length - 1; i > 0; i -= 1) {
  const j = Math.floor(rng() * (i + 1));
  [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
}

const usedTokens = new Set();
const baseNames = [];
function pickBase() {
  for (const [adj, species] of pairs) {
    const name = `${adj} ${species}`;
    if (takenLower.has(name.toLowerCase())) continue;
    if (usedTokens.has(name.toLowerCase())) continue;
    usedTokens.add(name.toLowerCase());
    return { name, adj, species };
  }
  throw new Error('ran out of base names');
}

function pickEvolved(baseName) {
  const baseTokens = new Set(baseName.toLowerCase().split(/\s+/));
  for (let i = 0; i < pairs.length; i += 1) {
    const [adj, species] = pairs[(i * 11 + baseNames.length * 17) % pairs.length];
    const name = `${adj} ${species}`;
    const lower = name.toLowerCase();
    if (takenLower.has(lower)) continue;
    if (usedTokens.has(lower)) continue;
    if (lower.includes(baseName.toLowerCase())) continue;
    const tokens = lower.split(/\s+/);
    if (tokens.some((t) => baseTokens.has(t))) continue;
    takenLower.add(lower);
    usedTokens.add(lower);
    return name;
  }
  throw new Error('ran out of evolved names for ' + baseName);
}

// Existing tier bands: Epic 34-35, Legendary 40-42, Mythic 46-48,
// Ancient 52-54, Celestial 58-60, Divine 64-66.
const STATS = {
  epic: [[9, 25], [9, 26], [10, 24], [10, 25], [11, 24]],
  legendary: [[11, 29], [11, 30], [12, 28], [12, 29], [12, 30], [13, 28], [13, 29]],
  mythic: [[12, 34], [12, 35], [12, 36], [13, 34], [13, 35], [14, 34]],
  ancient: [[13, 39], [13, 40], [13, 41], [14, 39], [14, 40], [15, 39]],
  celestial: [[13, 45], [13, 46], [14, 44], [14, 45], [14, 46], [15, 44], [15, 45]],
  divine: [[14, 50], [14, 51], [14, 52], [15, 49], [15, 50], [15, 51]],
};
const BANDS = {
  epic: [34, 35],
  legendary: [40, 42],
  mythic: [46, 48],
  ancient: [52, 54],
  celestial: [58, 60],
  divine: [64, 66],
};
const ORDER = ['epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'];
const COUNTS = { epic: 250, legendary: 150, mythic: 40, ancient: 25, celestial: 20, divine: 15 };
const TYPES = {
  epic: ['drain', 'boost', 'shield', 'heal', 'stun'],
  legendary: ['boost', 'heal', 'drain', 'shield', 'stun'],
  mythic: ['drain', 'shield', 'boost', 'heal', 'stun'],
  ancient: ['heal', 'drain', 'shield', 'boost', 'stun'],
  celestial: ['shield', 'heal', 'boost', 'drain', 'stun'],
  divine: ['drain', 'heal', 'boost', 'shield', 'stun'],
};

const cards = [];
let statIndex = 0;
for (const rarity of ORDER) {
  for (let n = 0; n < COUNTS[rarity]; n += 1) {
    const { name, adj, species } = pickBase();
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const emoji = SPECIES.find(([s]) => s === species)[1];
    const [attack, health] = STATS[rarity][statIndex % STATS[rarity].length];
    statIndex += 1;
    const type = TYPES[rarity][n % TYPES[rarity].length];
    const values = ABILITIES[rarity].types[type];
    const value = values[(n + statIndex) % values.length];
    const words = ABILITIES[rarity].words;
    const abilityName = `${adj} ${words[(n * 3 + statIndex) % words.length]}`;
    const stage2 = pickEvolved(name);
    const stage3 = pickEvolved(name);
    baseNames.push(name);
    cards.push({
      id,
      name,
      emoji,
      rarity,
      attack,
      health,
      ability: { name: abilityName, type, value, text: textFor(type, value) },
      evolved: { 2: stage2, 3: stage3 },
    });
  }
}

// Checks.
const ids = new Set(cards.map((c) => c.id));
const names = new Set(cards.map((c) => c.name));
if (ids.size !== 500) throw new Error('duplicate ids ' + ids.size);
if (names.size !== 500) throw new Error('duplicate names ' + names.size);
for (const c of cards) {
  if (!/^[a-z0-9-]+$/.test(c.id)) throw new Error('bad id ' + c.id);
  const [min, max] = BANDS[c.rarity];
  const p = c.attack + c.health;
  if (p < min || p > max) throw new Error(`${c.rarity} power ${c.id} ${p}`);
}

writeFileSync(new URL('./half_b_cards.json', import.meta.url), JSON.stringify(cards, null, 1));
console.log('cards generated:', cards.length, ORDER.map((r) => `${r} ${cards.filter((c) => c.rarity === r).length}`).join(', '));
console.log('sample:', cards[0].id, cards[cardIndex(cards, 'legendary')].id, cards[cards.length - 1].id);
function cardIndex(list, rarity) {
  return list.findIndex((c) => c.rarity === rarity);
}
