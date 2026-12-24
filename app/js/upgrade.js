// Card upgrades and evolution rules for Daily Rip.
// Pure functions over a profile object. The caller loads and saves the profile.
//
// - Every normal card starts at level 1. Coins raise it up to level 5.
//   Each level above 1 adds +1 attack and +1 health.
// - A card can be evolved at any level when the player has 3 copies of it and
//   enough coins. Evolving takes the 3 copies and turns them into 1 evolved
//   card. The evolved form has a new name and new artwork, and +4 attack and
//   +4 health (+2 base evolve gain and +2 extra evolve bonus). It keeps its
//   level, its rarity, its ability and its moves.
// - The four Untouchable band cards never change: no levels, no evolution.
// - Upgrades are kept per card (all copies of a card share the same form).

import { NORMAL_CARDS, RARITIES, getCard } from './cards.js';

export const MAX_LEVEL = 5;
export const LEVEL_GAIN = 1; // attack and health per level above 1
export const EVOLVE_COPIES = 3; // copies needed to evolve a card
// Attack and health for the evolved form: +2 base gain plus +2 extra bonus = +4.
export const EVOLVE_GAIN = 2;
export const EVOLVE_EXTRA_GAIN = 2;
export const EVOLVE_BONUS = EVOLVE_GAIN + EVOLVE_EXTRA_GAIN;
export const EVOLVED_DIR = 'images/evolved';

// Coins to go from level L to level L + 1: cost = base * L.
export const UPGRADE_COST = { common: 15, rare: 20, epic: 30, legendary: 40 };
// Coins to evolve a card (3 copies are also needed).
export const EVOLVE_COST = { common: 80, rare: 120, epic: 200, legendary: 300 };

// Evolved names for the 100 normal cards. The four band cards are not here.
export const EVOLVED_NAMES = {
  // Common
  'nibbles-sock-goblin': 'Nibbles, Sock Overlord',
  'mochi-moth': 'Divine Mochi Moth',
  'pebble-penguin': 'Glacier Penguin',
  'burp-frog': 'Thunder Burp Frog',
  'sleepy-snail': 'Dreamshell Snail',
  'bubble-bee': 'Bubblecomb Bee',
  'puddle-duck': 'Pondstorm Duck',
  'crumb-pigeon': 'Skyfeast Pigeon',
  'mossy-turtle': 'Ancient Moss Turtle',
  'dizzy-bat': 'Sonic Dizzy Bat',
  'nibble-rabbit': 'Moonlit Carrot Rabbit',
  'sandy-hermit': 'Dune King Hermit',
  'puddle-squid': 'Tidecaller Squid',
  'woolly-sheep': 'Stormcloud Sheep',
  'acorn-squirrel': 'Oakheart Squirrel',
  'sticky-gecko': 'Gale Gecko',
  'peeping-chick': 'Dawnsong Chick',
  'grumpy-goat': 'Mountain Rampage Goat',
  'bubble-goldfish': 'Pearl Bubble Goldfish',
  'snoozy-sloth': 'Elder Dream Sloth',
  'hop-hop-joey': 'Boomer Joey',
  'muddy-piglet': 'Truffle Titan Piglet',
  'clucky-hen': 'Golden Clucky Hen',
  'bramble-hedgehog': 'Thornlord Hedgehog',
  'dust-bunny': 'Duststorm Bunny',
  'lantern-firefly': 'Beacon Firefly',
  'snow-pup': 'Blizzard Pup',
  'cocoa-mouse': 'Cocoa Baron Mouse',
  'moss-froglet': 'Swampcaller Froglet',
  'twig-stick-bug': 'Ironwood Stick Bug',
  'pocket-hamster': 'Colossal Pocket Hamster',
  'tiny-octo': 'Krakenlet Octo',
  'marshmallow-mole': 'Marshmallow Mountain Mole',
  'puddle-newt': 'Emerald Puddle Newt',
  'candy-crab': 'Candyclaw Crab',
  'sleepy-koala': 'Eucalyptus Guardian Koala',
  // Rare
  'crumpet-corgi': 'Royal Crumpet Corgi',
  'sir-waffles': 'Lord Waffles the Syrup Knight',
  'gremlin-toaster': 'Inferno Gremlin Toaster',
  'spaghetti-cat': 'Spaghetti Empress Cat',
  'blobfish-baron': 'Abyssal Blobfish Baron',
  'ember-fox': 'Blaze Ember Fox',
  'frost-ferret': 'Glacier Frost Ferret',
  'cactus-cowboy': 'Cactus Sheriff',
  'lava-llama': 'Magma Llama',
  'storm-jellyfish': 'Tempest Jellyfish',
  'mango-monkey': 'Mango King Monkey',
  'disco-worm': 'Disco Inferno Worm',
  'knight-owl': 'Paladin Owl',
  'pirate-parrot': 'Captain Plunder Parrot',
  'ninja-noodle': 'Noodle Shadow Master',
  'bamboo-panda': 'Bamboo Sage Panda',
  'cannon-shrimp': 'Cannonball Shrimp',
  'magnet-mouse': 'Magnetron Mouse',
  'boulder-badger': 'Boulderbreaker Badger',
  'salsa-snake': 'Fiesta Salsa Snake',
  'bubblegum-yeti': 'Bubblegum Avalanche Yeti',
  'trumpet-elephant': 'Orchestra Trumpet Elephant',
  'coconut-crab': 'Coconut Colossus Crab',
  'zigzag-zebra': 'Lightning Zigzag Zebra',
  'potion-possum': 'Alchemist Potion Possum',
  'rocket-raccoon': 'Cosmic Rocket Raccoon',
  'sushi-seal': 'Master Chef Sushi Seal',
  'tornado-toucan': 'Hurricane Toucan',
  'honey-badger': 'Honeycomb Badger King',
  'lantern-lizard': 'Festival Lantern Lizard',
  // Epic
  'thunder-hamster': 'Thunderstorm Hamster',
  'capsule-dragon': 'Mecha Capsule Dragon',
  'ghost-pickle': 'Phantom Ghost Pickle',
  'cuddle-kraken': 'Elder Cuddle Kraken',
  'volcano-tortoise': 'Erupting Volcano Tortoise',
  'ice-queen-owl': 'Frost Empress Owl',
  'storm-dragon': 'Tempest Storm Dragon',
  'crystal-unicorn': 'Prism Crystal Unicorn',
  'shadow-panther': 'Phantom Shadow Panther',
  'golden-griffin': 'Solar Golden Griffin',
  'mecha-gorilla': 'Titan Mecha Gorilla',
  'coral-leviathan': 'Coral Titan Leviathan',
  'sandworm-sultan': 'Dune Emperor Sandworm',
  'plasma-phoenix': 'Supernova Plasma Phoenix',
  'mushroom-monarch': 'Eternal Mushroom Monarch',
  'comet-cheetah': 'Galaxy Comet Cheetah',
  'deep-sea-angler': 'Abyss Deep Sea Angler',
  'clockwork-crab': 'Grand Clockwork Crab',
  'dream-tapir': 'Dreamweaver Tapir',
  'thunder-rhino': 'Thunderstorm Rhino',
  'frost-golem': 'Glacier Frost Golem',
  'toxic-toad': 'Venom King Toad',
  // Legendary
  'orbit-otter': 'Galactic Orbit Otter',
  'rainbow-axolotl': 'Prismatic Rainbow Axolotl',
  'king-gummy': 'Emperor Gummy',
  'star-whale': 'Cosmic Star Whale',
  'solar-lion': 'Sunfire Solar Lion',
  'lunar-wolf': 'Eclipse Lunar Wolf',
  'elder-phoenix': 'Immortal Elder Phoenix',
  'abyss-dragon': 'Void Abyss Dragon',
  'world-turtle': 'Infinity World Turtle',
  'celestial-stag': 'Astral Celestial Stag',
  'chaos-kitty': 'Omnipotent Chaos Kitty',
  'aurora-serpent': 'Polaris Aurora Serpent',
};

/** True when the card can be upgraded and evolved (the 100 normal cards). */
export function canUpgrade(card) {
  return (
    Boolean(card) &&
    RARITIES.includes(card.rarity) &&
    Object.prototype.hasOwnProperty.call(EVOLVED_NAMES, card.id)
  );
}

export function evolvedName(cardId) {
  return EVOLVED_NAMES[cardId] || null;
}

export function evolvedImage(cardId) {
  return `${EVOLVED_DIR}/${cardId}.jpg`;
}

export function clampLevel(raw) {
  const level = Math.floor(Number(raw));
  if (!Number.isFinite(level) || level < 1) return 1;
  return Math.min(MAX_LEVEL, level);
}

/**
 * Clean the upgrade maps of a save. Only the 100 normal cards are kept.
 * An evolved card keeps its level. Band cards never have upgrades.
 */
export function normalizeUpgrades(rawLevels, rawEvolved) {
  const levels = {};
  const evolved = {};
  const levelsIn = rawLevels && typeof rawLevels === 'object' ? rawLevels : {};
  const evolvedIn = rawEvolved && typeof rawEvolved === 'object' ? rawEvolved : {};
  for (const card of NORMAL_CARDS) {
    const isEvolved = evolvedIn[card.id] === true;
    const level = clampLevel(levelsIn[card.id]);
    if (level > 1 || isEvolved) levels[card.id] = level;
    if (isEvolved) evolved[card.id] = true;
  }
  return { levels, evolved };
}

/** Level (1 to 5) and evolved flag of one card in a profile. */
export function upgradesFor(profile, cardId) {
  const card = getCard(cardId);
  if (!canUpgrade(card)) return { level: 1, evolved: false };
  const level = clampLevel(profile && profile.levels ? profile.levels[cardId] : 1);
  const evolved = Boolean(profile && profile.evolved && profile.evolved[cardId] === true);
  return { level, evolved };
}

/** Attack and health of a card at a level, normal or evolved. */
export function statsAt(card, level = 1, evolved = false) {
  const gain = (clampLevel(level) - 1) * LEVEL_GAIN + (evolved ? EVOLVE_BONUS : 0);
  return { attack: card.attack + gain, health: card.health + gain };
}

/** Coins to go from `level` to the next level, or null when it is maxed or special. */
export function upgradeCostFor(card, level = 1) {
  if (!canUpgrade(card)) return null;
  const lv = clampLevel(level);
  if (lv >= MAX_LEVEL) return null;
  return UPGRADE_COST[card.rarity] * lv;
}

/** Coins to evolve a normal card, or null for a band card. */
export function evolveCostFor(card) {
  if (!canUpgrade(card)) return null;
  return EVOLVE_COST[card.rarity];
}

/**
 * Everything the screens need to show one card for a profile:
 * level, evolved form, real stats, next level stats and the coin costs.
 */
export function cardProgress(profile, cardId) {
  const card = getCard(cardId);
  if (!card) return null;
  const upgradable = canUpgrade(card);
  const { level, evolved } = upgradable ? upgradesFor(profile, cardId) : { level: 1, evolved: false };
  const stats = statsAt(card, level, evolved);
  const next = upgradable && level < MAX_LEVEL ? statsAt(card, level + 1, evolved) : null;
  const upgradeCost = upgradable && level < MAX_LEVEL ? upgradeCostFor(card, level) : null;
  const copies = Math.max(0, Math.floor(Number(profile && profile.collection ? profile.collection[cardId] : 0) || 0));
  const copiesNeeded = Math.max(0, EVOLVE_COPIES - copies);
  const canEvolve = upgradable && !evolved && copies >= EVOLVE_COPIES;
  const evolveCost = upgradable && !evolved ? evolveCostFor(card) : null;
  return {
    card,
    level,
    evolved,
    upgradable,
    maxLevel: MAX_LEVEL,
    copies,
    copiesNeeded,
    evolveCopies: EVOLVE_COPIES,
    attack: stats.attack,
    health: stats.health,
    baseAttack: card.attack,
    baseHealth: card.health,
    nextAttack: next ? next.attack : null,
    nextHealth: next ? next.health : null,
    upgradeCost,
    evolveCost,
    canEvolve,
    name: evolved ? EVOLVED_NAMES[card.id] : card.name,
    image: evolved ? evolvedImage(card.id) : card.image,
  };
}

/**
 * The card object used in a battle, for pickers and for online play:
 * the evolved name and picture, the real attack and health, and the same
 * ability (or moves) as the card.
 */
export function effectiveCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return undefined;
  return {
    ...info.card,
    name: info.name,
    image: info.image,
    attack: info.attack,
    health: info.health,
    level: info.level,
    evolved: info.evolved,
  };
}

export const battleCard = effectiveCard;

/** Spend one upgrade with coins. Returns { ok, profile, cost, ... } or { ok: false, error }. */
export function upgradeCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_upgrade' };
  if (info.level >= MAX_LEVEL) return { ok: false, error: 'max_level' };
  const cost = info.upgradeCost;
  if ((profile.coins || 0) < cost) return { ok: false, error: 'not_enough_coins', cost };
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    levels: { ...(profile.levels || {}), [cardId]: info.level + 1 },
  };
  return {
    ok: true,
    profile: next,
    cost,
    level: info.level + 1,
    attack: info.nextAttack,
    health: info.nextHealth,
  };
}

/**
 * Spend 3 copies and coins to evolve a card at any level. The 3 copies become
 * 1 evolved card, so the collection count goes down by 2. The card keeps its
 * level. Returns { ok, profile, cost, name, level, copies } or { ok: false, error }.
 */
export function evolveCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_evolve' };
  if (info.evolved) return { ok: false, error: 'already_evolved' };
  if (info.copies < EVOLVE_COPIES) {
    return {
      ok: false,
      error: 'not_enough_copies',
      copies: info.copies,
      needed: EVOLVE_COPIES - info.copies,
      cost: info.evolveCost,
    };
  }
  const cost = info.evolveCost;
  if ((profile.coins || 0) < cost) return { ok: false, error: 'not_enough_coins', cost };
  const copiesLeft = info.copies - EVOLVE_COPIES + 1;
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    collection: { ...(profile.collection || {}), [cardId]: copiesLeft },
    evolved: { ...(profile.evolved || {}), [cardId]: true },
  };
  return {
    ok: true,
    profile: next,
    cost,
    name: EVOLVED_NAMES[cardId],
    level: info.level,
    copies: copiesLeft,
  };
}

/** Total coins a save has spent on upgrades and evolutions. */
export function upgradeSpend(profile) {
  const levels = profile && profile.levels && typeof profile.levels === 'object' ? profile.levels : {};
  const evolved =
    profile && profile.evolved && typeof profile.evolved === 'object' ? profile.evolved : {};
  let total = 0;
  for (const card of NORMAL_CARDS) {
    const base = UPGRADE_COST[card.rarity];
    const level = clampLevel(levels[card.id]);
    if (level > 1) total += base * ((level * (level - 1)) / 2);
    if (evolved[card.id] === true) total += EVOLVE_COST[card.rarity];
  }
  return total;
}

/** Combine two saves: keep the higher level and the evolved form of each card. */
export function mergeUpgrades(left, right) {
  const a = normalizeUpgrades(left && left.levels, left && left.evolved);
  const b = normalizeUpgrades(right && right.levels, right && right.evolved);
  const levels = {};
  const evolved = {};
  for (const card of NORMAL_CARDS) {
    const isEvolved = a.evolved[card.id] === true || b.evolved[card.id] === true;
    const level = Math.max(a.levels[card.id] ?? 1, b.levels[card.id] ?? 1);
    if (level > 1 || isEvolved) levels[card.id] = level;
    if (isEvolved) evolved[card.id] = true;
  }
  return { levels, evolved };
}
