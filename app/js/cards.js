// Card catalog and pack rolling for Daily Rip.
// All creatures and art (emoji) are original and free to use.
// Card data is reused from Yippi846/daily-rip.

export const RARITIES = ['common', 'rare', 'epic', 'legendary'];

// `weight` is used for the first two cards in a pack.
// `lateWeight` is used for the last card, which never comes out common.
export const RARITY_INFO = {
  common: { label: 'Common', color: 0x95a5a6, weight: 62, lateWeight: 0 },
  rare: { label: 'Rare', color: 0x3498db, weight: 25, lateWeight: 55 },
  epic: { label: 'Epic', color: 0x9b59b6, weight: 10, lateWeight: 35 },
  legendary: { label: 'Legendary', color: 0xf1c40f, weight: 3, lateWeight: 10 },
};

export const PACK_SIZE = 3;

export const CARDS = [
  // ---------- Common ----------
  {
    id: 'nibbles-sock-goblin',
    name: 'Nibbles the Sock Goblin',
    emoji: '🧦',
    rarity: 'common',
    attack: 3,
    health: 6,
    ability: { name: 'Snack Attack', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'mochi-moth',
    name: 'Mochi Moth',
    emoji: '🦋',
    rarity: 'common',
    attack: 2,
    health: 7,
    ability: { name: 'Dust Puff', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'pebble-penguin',
    name: 'Pebble Penguin',
    emoji: '🐧',
    rarity: 'common',
    attack: 3,
    health: 6,
    ability: { name: 'Belly Slide', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'burp-frog',
    name: 'Burp Frog',
    emoji: '🐸',
    rarity: 'common',
    attack: 3,
    health: 5,
    ability: { name: 'Big Burp', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'sleepy-snail',
    name: 'Sleepy Snail',
    emoji: '🐌',
    rarity: 'common',
    attack: 2,
    health: 8,
    ability: { name: 'Nap Time', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'bubble-bee',
    name: 'Bubble Bee',
    emoji: '🐝',
    rarity: 'common',
    attack: 4,
    health: 4,
    ability: { name: 'Sticky Buzz', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },

  // ---------- Rare ----------
  {
    id: 'crumpet-corgi',
    name: 'Crumpet Corgi',
    emoji: '🐕',
    rarity: 'rare',
    attack: 4,
    health: 8,
    ability: { name: 'Zoomies', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'sir-waffles',
    name: 'Sir Waffles',
    emoji: '🧇',
    rarity: 'rare',
    attack: 4,
    health: 9,
    ability: { name: 'Syrup Shield', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'gremlin-toaster',
    name: 'Gremlin Toaster',
    emoji: '🍞',
    rarity: 'rare',
    attack: 5,
    health: 7,
    ability: { name: 'Crumb Shot', type: 'drain', value: 2, text: 'Deal 2 damage and heal 2 HP.' },
  },
  {
    id: 'spaghetti-cat',
    name: 'Spaghetti Cat',
    emoji: '🍝',
    rarity: 'rare',
    attack: 4,
    health: 8,
    ability: { name: 'Noodle Lasso', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'blobfish-baron',
    name: 'Blobfish Baron',
    emoji: '🐟',
    rarity: 'rare',
    attack: 5,
    health: 7,
    ability: { name: 'Soggy Hug', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },

  // ---------- Epic ----------
  {
    id: 'thunder-hamster',
    name: 'Thunder Hamster',
    emoji: '⚡',
    rarity: 'epic',
    attack: 6,
    health: 9,
    ability: { name: 'Static Zap', type: 'drain', value: 3, text: 'Deal 3 damage and heal 3 HP.' },
  },
  {
    id: 'capsule-dragon',
    name: 'Capsule Dragon',
    emoji: '🐉',
    rarity: 'epic',
    attack: 6,
    health: 10,
    ability: { name: 'Toy Flame', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'ghost-pickle',
    name: 'Ghost Pickle',
    emoji: '🥒',
    rarity: 'epic',
    attack: 5,
    health: 10,
    ability: { name: 'Spooky Brine', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'cuddle-kraken',
    name: 'Cuddle Kraken',
    emoji: '🐙',
    rarity: 'epic',
    attack: 5,
    health: 11,
    ability: { name: 'Eight Hugs', type: 'heal', value: 4, text: 'Heal 4 HP.' },
  },

  // ---------- Legendary ----------
  {
    id: 'orbit-otter',
    name: 'Orbit Otter',
    emoji: '🦦',
    rarity: 'legendary',
    attack: 7,
    health: 12,
    ability: { name: 'Gravity Belly', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'rainbow-axolotl',
    name: 'Rainbow Axolotl',
    emoji: '🌈',
    rarity: 'legendary',
    attack: 6,
    health: 13,
    ability: { name: 'Regrow Tail', type: 'heal', value: 5, text: 'Heal 5 HP.' },
  },
  {
    id: 'king-gummy',
    name: 'King Gummy',
    emoji: '👑',
    rarity: 'legendary',
    attack: 8,
    health: 12,
    ability: { name: 'Gummy Trap', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'star-whale',
    name: 'Star Whale',
    emoji: '🐋',
    rarity: 'legendary',
    attack: 7,
    health: 14,
    ability: { name: 'Deep Hug', type: 'shield', value: 5, text: 'Gain 5 shield.' },
  },
];

const byId = new Map(CARDS.map((card) => [card.id, card]));
const byRarity = new Map(
  RARITIES.map((rarity) => [rarity, CARDS.filter((card) => card.rarity === rarity)]),
);

export const CARD_IDS = CARDS.map((card) => card.id);

/** Get a card by id. Returns undefined when the id is unknown. */
export function getCard(id) {
  return byId.get(id);
}

/** Pick a rarity using the given weights. */
function pickWeighted(entries, rng) {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll < 0) return key;
  }
  return entries[entries.length - 1][0];
}

/** Roll a rarity. `late` uses the boosted weights for the last card in a pack. */
export function rollRarity(rng = Math.random, { late = false } = {}) {
  const entries = RARITIES.map((rarity) => [
    rarity,
    late ? RARITY_INFO[rarity].lateWeight : RARITY_INFO[rarity].weight,
  ]);
  return pickWeighted(entries, rng);
}

/** Roll one random card, optionally of a fixed rarity. */
export function rollCard(rng = Math.random, { rarity } = {}) {
  const pool = byRarity.get(rarity ?? rollRarity(rng));
  const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[index];
}

/**
 * Roll a pack of 3 cards. The first two cards use normal odds.
 * The third card is never common (boosted odds).
 * The pack is sorted from lowest to highest rarity, so the best card is revealed last.
 */
export function rollPack(rng = Math.random) {
  const cards = [];
  for (let i = 0; i < PACK_SIZE; i += 1) {
    const rarity = rollRarity(rng, { late: i === PACK_SIZE - 1 });
    cards.push(rollCard(rng, { rarity }));
  }
  return cards.sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity));
}
