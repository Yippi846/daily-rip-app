// Generate Half A card records for Daily Rip: 500 new normal cards (#581 to #1080),
// 250 Common and 250 Rare, each at the top of its tier. Deterministic.
// Writes tools/half_a_cards.json with base data and evolved stage names.
import { writeFileSync } from 'node:fs';
import { NORMAL_CARDS, CARDS } from '../app/js/cards.js';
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
  common: {
    types: { heal: [2, 3], boost: [2], shield: [2], stun: [0], drain: [1] },
    words: ['Nip', 'Pounce', 'Snack', 'Puff', 'Ward', 'Snap', 'Siphon', 'Dew', 'Pebble', 'Nudge'],
  },
  rare: {
    types: { heal: [3], boost: [3], shield: [3], stun: [0], drain: [2] },
    words: ['Strike', 'Gust', 'Bulwark', 'Bind', 'Drain', 'Dazzle', 'Fury', 'Spell', 'Vow', 'Flash'],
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
const taken = new Set();
const takenLower = new Set();
const reserve = (name) => {
  const lower = name.toLowerCase();
  if (takenLower.has(lower)) return;
  takenLower.add(lower);
  taken.add(name);
};
for (const card of CARDS) reserve(card.name);
for (const names of Object.values(EVOLVED_NAMES)) {
  reserve(names[2]);
  reserve(names[3]);
  reserve(`${names[3]}, Ascended`);
}

// Deterministic order: shuffle ADJ x SPECIES pairs with a fixed RNG.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rng = makeRng(20261226);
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
    const [adj, species] = pairs[(i * 7 + baseNames.length * 13) % pairs.length];
    const name = `${adj} ${species}`;
    const lower = name.toLowerCase();
    if (takenLower.has(lower)) continue;
    if (lower.includes(baseName.toLowerCase())) continue;
    const tokens = lower.split(/\s+/);
    if (tokens.some((t) => baseTokens.has(t))) continue;
    takenLower.add(lower);
    taken.add(name);
    return name;
  }
  throw new Error('ran out of evolved names for ' + baseName);
}

// Stats: top-of-tier bands. Common 27-28 total (atk 6-7, hp 21-22), Rare 31-33 (atk 8-9, hp 23-25).
const STATS = {
  common: [[6, 21], [6, 22], [7, 21]],
  rare: [[8, 23], [8, 24], [8, 25], [9, 23], [9, 24]],
};
const TYPES = {
  common: ['heal', 'boost', 'shield', 'stun', 'drain'],
  rare: ['heal', 'boost', 'shield', 'stun', 'drain'],
};

const cards = [];
const counts = { common: 250, rare: 250 };
let statIndex = 0;
for (const rarity of ['common', 'rare']) {
  for (let n = 0; n < counts[rarity]; n += 1) {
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
  if (takenLower.has(c.name.toLowerCase()) && !names.has(c.name)) throw new Error('name clash ' + c.name);
  const p = c.attack + c.health;
  if (c.rarity === 'common' && (p < 26 || p > 28)) throw new Error('common power ' + c.id + ' ' + p);
  if (c.rarity === 'rare' && (p < 31 || p > 33)) throw new Error('rare power ' + c.id + ' ' + p);
}

writeFileSync(new URL('./half_a_cards.json', import.meta.url), JSON.stringify(cards, null, 1));
console.log('cards generated:', cards.length, 'common', cards.filter((c) => c.rarity === 'common').length, 'rare', cards.filter((c) => c.rarity === 'rare').length);
console.log('sample:', cards[0], cards[250]);
