// Generate batch 3 card records for Daily Rip: 1500 new normal cards
// (#1581 to #3080) across all eight tiers:
//   Common 400, Rare 400, Epic 300, Legendary 160, Mythic 80, Ancient 60,
//   Celestial 50, Divine 50.
// Deterministic. Writes tools/batch3_cards.json with base data and the fresh
// Stage 2 and Stage 3 names. Every name is new (no clash with any base,
// evolved or Ascended name already in the game).
import { writeFileSync } from 'node:fs';
import { CARDS } from '../app/js/cards.js';
import { EVOLVED_NAMES } from '../app/js/upgrade.js';

const LOW_ADJ = [
  'Acorn', 'Alpine', 'Amber', 'Ash', 'Aurel', 'Berry', 'Blaze', 'Bloom', 'Breezy', 'Bubble',
  'Butter', 'Cedar', 'Cherry', 'Cinder', 'Clover', 'Cloud', 'Cocoa', 'Coral', 'Cozy', 'Cream',
  'Crest', 'Crimson', 'Crystal', 'Daisy', 'Dawn', 'Dewy', 'Drift', 'Dune', 'Dusk', 'Dusty',
  'Echo', 'Elder', 'Ember', 'Fable', 'Feather', 'Fern', 'Flint', 'Fluffy', 'Frost', 'Gale',
  'Garden', 'Gentle', 'Gilded', 'Glimmer', 'Glacier', 'Gloam', 'Golden', 'Hazel', 'Honey', 'Indigo',
  'Ivory', 'Jade', 'Jasper', 'Jolly', 'Juniper', 'Kelpie', 'Leafy', 'Lemon', 'Lilac', 'Lotus',
  'Lucky', 'Lunar', 'Magma', 'Maple', 'Marsh', 'Meadow', 'Mellow', 'Mint', 'Mire', 'Misty',
  'Mochi', 'Moon', 'Mossy', 'Muddy', 'Nectar', 'Noble', 'Nutmeg', 'Oatmeal', 'Ochre', 'Olive',
  'Onyx', 'Opal', 'Orange', 'Peach', 'Pearl', 'Pebble', 'Pebbly', 'Pepper', 'Petal', 'Pine',
  'Plum', 'Polar', 'Puddle', 'Pumpkin', 'Quartz', 'Rain', 'Raspberry', 'Rime', 'Rose', 'Rust',
  'Saffron', 'Sage', 'Sandy', 'Sapphire', 'Scarlet', 'Shade', 'Silver', 'Snowy', 'Soft', 'Solar',
  'Spice', 'Spruce', 'Star', 'Strawberry', 'Storm', 'Sugar', 'Sunny', 'Tea', 'Thistle', 'Thorn',
  'Tide', 'Topaz', 'Twilight', 'Umber', 'Velvet', 'Verdant', 'Vesper', 'Violet', 'Warm', 'Wild',
  'Willow', 'Wisp', 'Woolly', 'Zephyr', 'Zircon',
];

const MID_ADJ = [
  'Arcane', 'Astral', 'Auric', 'Beryl', 'Blazing', 'Brave', 'Celadon', 'Charged', 'Citrine', 'Crowned',
  'Dazzling', 'Deep', 'Fabled', 'Fierce', 'Flare', 'Frostbound', 'Garnet', 'Gleaming', 'Granite', 'Heroic',
  'Highland', 'Iron', 'Keen', 'Lively', 'Majestic', 'Marble', 'Mighty', 'Moonlit', 'Mystic', 'Nimbus',
  'Obsidian', 'Opaline', 'Royal', 'Ruby', 'Rune', 'Sable', 'Shining', 'Sigil', 'Sky', 'Sovereign',
  'Spirit', 'Stalwart', 'Steel', 'Stellar', 'Tempest', 'Thunder', 'Titan', 'Vale', 'Vigil', 'Warden',
  'Winged',
];

let HIGH_ADJ = [
  'Abyssal', 'Aether', 'Ancient', 'Apex', 'Ascendant', 'Aureate', 'Celestial', 'Chronos', 'Cosmic', 'Divine',
  'Eclipse', 'Empyreal', 'Eternal', 'Exalted', 'Flame', 'Glory', 'Godspark', 'Halo', 'Heavenly', 'Immortal',
  'Infinite', 'Luminous', 'Mythic', 'Nebula', 'Nova', 'Oracle', 'Paragon', 'Primal', 'Radiant', 'Regal',
  'Sacred', 'Sanctum', 'Seraphic', 'Starforged', 'Sunforged', 'Throne', 'Transcendent', 'Void', 'Worldheart', 'Zodiac',
  'Frostborn', 'Glorious', 'Hallow', 'Herald', 'Moonborn', 'Night', 'Phoenix', 'Prism', 'Quantum', 'Soul',
  'Stormborn', 'Vesper', 'World', 'Dragon', 'Blazing', 'Dawn', 'Golden', 'Solar', 'Star', 'Sun',
  'Rune', 'Shining', 'Obsidian', 'Titan', 'Tempest', 'Fabled', 'Sacred', 'Crowned',
];
const ALL_ADJ = [...new Set([...LOW_ADJ, ...MID_ADJ, ...HIGH_ADJ])];
HIGH_ADJ = [...new Set(HIGH_ADJ)];

// Real creature / thing with its emoji. Every species here has verified,
// upright, correct painted art: the 29 creatures painted in 1.29.0 and the 20
// new creatures painted for batch 3 (tools/fresh_art and tools/fresh_art3).
const SPECIES = [
  // 1.29.0 fresh painted creatures
  ['Bison', '🦬'], ['Calf', '🐄'], ['Colt', '🐎'], ['Crane', '🦩'], ['Dolphin', '🐬'],
  ['Donkey', '🫏'], ['Eagle', '🦅'], ['Falcon', '🦅'], ['Foal', '🐴'], ['Giraffe', '🦒'],
  ['Heron', '🦩'], ['Hippo', '🦛'], ['Jaguar', '🐆'], ['Leopard', '🐆'], ['Lobster', '🦞'],
  ['Marmot', '🐿️'], ['Marten', '🦡'], ['Meerkat', '🦫'], ['Moose', '🫎'], ['Mule', '🫏'],
  ['Ocelot', '🐆'], ['Platypus', '🦆'], ['Pony', '🐴'], ['Robin', '🐦'], ['Shark', '🦈'],
  ['Stoat', '🦡'], ['Vole', '🐁'], ['Walrus', '🦭'], ['Wren', '🐦'],
  // 20 new creatures painted for batch 3
  ['Anteater', '🦡'], ['Armadillo', '🦡'], ['Capybara', '🦫'], ['Chameleon', '🦎'], ['Dragonfly', '🪰'],
  ['Ladybug', '🐞'], ['Lemur', '🐒'], ['Manatee', '🐋'], ['Narwhal', '🐋'], ['Ostrich', '🐦'],
  ['Pangolin', '🦔'], ['Peacock', '🦚'], ['Porcupine', '🦔'], ['Puffin', '🐦'], ['Quokka', '🦘'],
  ['Seahorse', '🐠'], ['Skunk', '🦨'], ['Starfish', '⭐'], ['Wombat', '🐻'], ['Yak', '🐂'],
];

export const NEW_CREATURES = ['Puffin', 'Capybara', 'Peacock', 'Seahorse', 'Lemur', 'Armadillo',
  'Pangolin', 'Narwhal', 'Starfish', 'Ladybug', 'Dragonfly', 'Chameleon', 'Quokka', 'Wombat',
  'Manatee', 'Ostrich', 'Yak', 'Skunk', 'Porcupine', 'Anteater'];

const GRAND = ['Narwhal', 'Peacock', 'Starfish', 'Manatee', 'Wombat', 'Quokka', 'Lemur',
  'Capybara', 'Yak', 'Ostrich', 'Jaguar', 'Leopard', 'Ocelot', 'Eagle', 'Falcon', 'Shark',
  'Dolphin', 'Hippo', 'Moose', 'Marten', 'Stoat', 'Walrus', 'Pangolin', 'Anteater', 'Porcupine',
  'Puffin', 'Seahorse', 'Chameleon', 'Armadillo'];

const ABILITIES = {
  common: {
    types: { heal: [2, 3], boost: [2], shield: [2], stun: [0], drain: [1] },
    words: ['Nip', 'Pounce', 'Snack', 'Puff', 'Ward', 'Snap', 'Siphon', 'Dew', 'Pebble', 'Nudge'],
  },
  rare: {
    types: { heal: [3], boost: [3], shield: [3], stun: [0], drain: [2] },
    words: ['Strike', 'Gust', 'Bulwark', 'Bind', 'Drain', 'Dazzle', 'Fury', 'Spell', 'Vow', 'Flash'],
  },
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

// Stats inside each tier's existing band (power = attack + health):
// Common 22-28, Rare 29-33, Epic 34-35, Legendary 40-42, Mythic 46-48,
// Ancient 52-54, Celestial 58-60, Divine 64-66.
const STATS = {
  common: [[4, 18], [5, 17], [5, 18], [6, 16], [4, 19], [6, 17], [5, 19], [4, 20], [6, 18], [5, 20],
    [7, 18], [6, 19], [7, 19], [4, 21], [6, 20], [5, 21], [7, 20], [6, 21], [5, 22], [7, 21], [6, 22]],
  rare: [[7, 22], [7, 23], [8, 21], [8, 22], [8, 23], [9, 21], [8, 24], [9, 22], [7, 24], [9, 23],
    [7, 25], [8, 25], [9, 24]],
  epic: [[9, 25], [9, 26], [10, 24], [10, 25], [11, 24]],
  legendary: [[11, 29], [11, 30], [12, 28], [12, 29], [12, 30], [13, 28], [13, 29]],
  mythic: [[12, 34], [12, 35], [12, 36], [13, 34], [13, 35], [14, 34]],
  ancient: [[13, 39], [13, 40], [13, 41], [14, 39], [14, 40], [15, 39]],
  celestial: [[13, 45], [13, 46], [14, 44], [14, 45], [14, 46], [15, 44], [15, 45]],
  divine: [[14, 50], [14, 51], [14, 52], [15, 49], [15, 50], [15, 51]],
};
const BANDS = {
  common: [22, 28], rare: [29, 33], epic: [34, 35], legendary: [40, 42],
  mythic: [46, 48], ancient: [52, 54], celestial: [58, 60], divine: [64, 66],
};
const ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'];
const COUNTS = { common: 400, rare: 400, epic: 300, legendary: 160, mythic: 80, ancient: 60, celestial: 50, divine: 50 };
const ADJ_FOR = {
  common: LOW_ADJ, rare: LOW_ADJ, epic: MID_ADJ, legendary: MID_ADJ,
  mythic: HIGH_ADJ, ancient: HIGH_ADJ, celestial: HIGH_ADJ, divine: HIGH_ADJ,
};
const TYPES = {
  common: ['heal', 'boost', 'shield', 'stun', 'drain'],
  rare: ['heal', 'boost', 'shield', 'stun', 'drain'],
  epic: ['drain', 'boost', 'shield', 'heal', 'stun'],
  legendary: ['boost', 'heal', 'drain', 'shield', 'stun'],
  mythic: ['drain', 'shield', 'boost', 'heal', 'stun'],
  ancient: ['heal', 'drain', 'shield', 'boost', 'stun'],
  celestial: ['shield', 'heal', 'boost', 'drain', 'stun'],
  divine: ['drain', 'heal', 'boost', 'shield', 'stun'],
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
const rng = makeRng(20261226);
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const EMOJI = new Map(SPECIES);
const SPECIES_NAMES = SPECIES.map(([s]) => s);
const grandSet = new Set(GRAND);

// Pools of pairs per tier adjective pool, shuffled deterministically.
const pairPools = new Map();
function pairsFor(adjList, speciesNames) {
  const key = adjList.length + ':' + speciesNames.length;
  if (!pairPools.has(key)) {
    const pairs = [];
    for (const adj of adjList) for (const sp of speciesNames) pairs.push([adj, sp]);
    pairPools.set(key, shuffle(pairs));
  }
  return pairPools.get(key);
}

const baseNames = [];
function pickBase(rarity) {
  const adjList = ADJ_FOR[rarity];
  const high = ['mythic', 'ancient', 'celestial', 'divine'].includes(rarity);
  const speciesNames = high ? GRAND : SPECIES_NAMES;
  const pairs = pairsFor(adjList, speciesNames);
  for (const [adj, sp] of pairs) {
    const name = `${adj} ${sp}`;
    const lower = name.toLowerCase();
    if (takenLower.has(lower)) continue;
    takenLower.add(lower);
    return { name, adj, species: sp };
  }
  throw new Error('ran out of base names for ' + rarity);
}

function pickEvolved(baseName, rarity) {
  const baseTokens = new Set(baseName.toLowerCase().split(/\s+/));
  const start = Math.floor(rng() * ALL_ADJ.length);
  const sstart = Math.floor(rng() * SPECIES_NAMES.length);
  for (let i = 0; i < ALL_ADJ.length; i += 1) {
    const adj = ALL_ADJ[(start + i) % ALL_ADJ.length];
    for (let j = 0; j < SPECIES_NAMES.length; j += 1) {
      const sp = SPECIES_NAMES[(sstart + j) % SPECIES_NAMES.length];
      const name = `${adj} ${sp}`;
      const lower = name.toLowerCase();
      if (takenLower.has(lower)) continue;
      if (baseTokens.has(adj.toLowerCase()) || baseTokens.has(sp.toLowerCase())) continue;
      if (lower.includes(baseName.toLowerCase())) continue;
      takenLower.add(lower);
      return name;
    }
  }
  throw new Error('ran out of evolved names for ' + baseName);
}

// Avoid repeating the same species too many times in a row in a tier.
const cards = [];
let statIndex = 0;
for (const rarity of ORDER) {
  let lastSpecies = '';
  let repeat = 0;
  for (let n = 0; n < COUNTS[rarity]; n += 1) {
    let picked = pickBase(rarity);
    // If the same species came up more than 4 times in a row, skip to another.
    let tries = 0;
    while (picked.species === lastSpecies && repeat >= 4 && tries < 30) {
      picked = pickBase(rarity);
      tries += 1;
    }
    repeat = picked.species === lastSpecies ? repeat + 1 : 1;
    lastSpecies = picked.species;
    const { name, adj, species } = picked;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const emoji = EMOJI.get(species);
    const [attack, health] = STATS[rarity][statIndex % STATS[rarity].length];
    statIndex += 1;
    const type = TYPES[rarity][n % TYPES[rarity].length];
    const values = ABILITIES[rarity].types[type];
    const value = values[(n + statIndex) % values.length];
    const words = ABILITIES[rarity].words;
    const abilityName = `${adj} ${words[(n * 3 + statIndex) % words.length]}`;
    const stage2 = pickEvolved(name, rarity);
    const stage3 = pickEvolved(name, rarity);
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
if (cards.length !== 1500) throw new Error('expected 1500 cards, got ' + cards.length);
if (ids.size !== 1500) throw new Error('duplicate ids ' + ids.size);
if (names.size !== 1500) throw new Error('duplicate names ' + names.size);
const stageNames = new Set();
for (const c of cards) {
  if (!/^[a-z0-9-]+$/.test(c.id)) throw new Error('bad id ' + c.id);
  if (!EMOJI.get(c.name.split(' ').pop())) throw new Error('no emoji for ' + c.name);
  const [min, max] = BANDS[c.rarity];
  const p = c.attack + c.health;
  if (p < min || p > max) throw new Error(`${c.rarity} power ${c.id} ${p}`);
  for (const s of [2, 3]) {
    const nm = c.evolved[s].toLowerCase();
    if (stageNames.has(nm)) throw new Error('duplicate stage name ' + nm);
    stageNames.add(nm);
    if (nm === c.name.toLowerCase()) throw new Error('stage equals base ' + nm);
  }
}

writeFileSync(new URL('./batch3_cards.json', import.meta.url), JSON.stringify(cards, null, 1));
console.log('cards generated:', cards.length, ORDER.map((r) => `${r} ${cards.filter((c) => c.rarity === r).length}`).join(', '));
console.log('first:', cards[0].id, '| last:', cards[cards.length - 1].id);
console.log('stage names unique:', stageNames.size);
