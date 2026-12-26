// Card catalog and pack rolling for Daily Rip.
// 3080 creatures with original, free-to-use pictures, plus five special cards:
// Freddie Mercury, Brian May, Roger Taylor and John Deacon (rarity "untouchable"),
// owned only by the username Freddie_Mercury.
// Their pictures are free-licensed photographs (see README.md, "Photo credits").
// Every card has a picture at images/cards/<id>.jpg (see the image field).

// Normal rarities from lowest to highest. The four tiers above Legendary
// (Mythic, Ancient, Celestial and Divine) come only from their shop packs.
export const RARITIES = [
  'common',
  'rare',
  'epic',
  'legendary',
  'mythic',
  'ancient',
  'celestial',
  'divine',
];

// The four original rarities. Free daily rips and the original shop packs use these only.
export const BASE_RARITIES = ['common', 'rare', 'epic', 'legendary'];

// Special rarity: never in packs, rewards or computer picks. Not part of RARITIES.
export const SPECIAL_RARITY = 'untouchable';
export const UNTOUCHABLE_ID = 'freddie-mercury';
export const SPECIAL_CARD_IDS = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon'];

// The Sushi joke card. Only the username Sushi gets it (from the online service).
// It is never in packs, rewards or computer picks.
export const SUSHI_USERNAME = 'Sushi';
export const SUSHI_RARITY = 'joke';
export const SUSHI_CARD_ID = 'sushi-loser';
export const ALL_SPECIAL_CARD_IDS = [...SPECIAL_CARD_IDS, SUSHI_CARD_ID];

// The monthly season reward card. Only the top 3 players of a finished season
// get it (from the online service), and nobody can trade, gift, upgrade or pack-pull it.
export const SEASON_REWARD_RARITY = 'season';
export const SEASON_CROWN_CARD_ID = 'season-crown';
export const SEASON_REWARD_CARD_IDS = [SEASON_CROWN_CARD_ID];

// The weekly boss reward card. Only the top damage dealer of a finished boss
// week gets it (from the online service). It is untradable, ungiftable, cannot
// be upgraded and stays out of the 3080 card count.
export const BOSS_REWARD_RARITY = 'boss';
export const BOSS_CROWN_CARD_ID = 'boss-crown';
export const BOSS_REWARD_CARD_IDS = [BOSS_CROWN_CARD_ID];

// `weight` is used for the first two cards in a pack.
// `lateWeight` is used for the last card, which never comes out common.
export const RARITY_INFO = {
  common: { label: 'Common', color: 0x95a5a6, weight: 62, lateWeight: 0 },
  rare: { label: 'Rare', color: 0x3498db, weight: 25, lateWeight: 55 },
  epic: { label: 'Epic', color: 0x9b59b6, weight: 10, lateWeight: 35 },
  legendary: { label: 'Legendary', color: 0xf1c40f, weight: 3, lateWeight: 10 },
  mythic: { label: 'Mythic', color: 0xff4f7b, weight: 0, lateWeight: 0 },
  ancient: { label: 'Ancient', color: 0x64d96b, weight: 0, lateWeight: 0 },
  celestial: { label: 'Celestial', color: 0x22e0e6, weight: 0, lateWeight: 0 },
  divine: { label: 'Divine', color: 0xffffff, weight: 0, lateWeight: 0 },
  untouchable: { label: 'Untouchable', color: 0xffd700, weight: 0, lateWeight: 0 },
  joke: { label: 'Loser', color: 0xff4d6d, weight: 0, lateWeight: 0 },
  season: { label: 'Season', color: 0xffd23f, weight: 0, lateWeight: 0 },
  boss: { label: 'Boss', color: 0xffd84d, weight: 0, lateWeight: 0 },
};

export const PACK_SIZE = 3;

// Rarity pools: 830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic,
// 105 Ancient, 90 Celestial, 85 Divine = 3080 cards.
// Stats stay in a fair band per rarity (attack + health):
//   Common 22-24 (new #581-#830: 27-28), Rare 29-30 (new #831-#1080: 31-33),
//   Epic 34-35, Legendary 40-42, Mythic 46-48, Ancient 52-54, Celestial 58-60, Divine 64-66.
//   Batch 3 (#1581-#3080) stays inside the same bands.
// Each new tier adds only +6 total power over the tier below it, so battles stay fair.
// Attack caps at 15 base (23 at stage 3) so no normal battle can end in one hit.
// Attack and health are higher than in 1.12.1. Every normal card has at least
// 16 health, so a normal battle cannot end before move 3 (fastest case).
const CARD_IMAGE_BASE = 'images/cards/';

// The full card list lives in cards-data.js as compact rows (about 333 KB, 53 KB
// over the wire). Node tests load it at import through the top-level await
// below. The browser loads it after the first screen with loadCardCatalog(),
// so the first open does not wait for the full catalog.
export const NORMAL_CARD_COUNT = 3080;
export const CARD_DATA_FILE = 'js/cards-data.js';
export let CARDS = [];
export let NORMAL_CARDS = [];
export let SPECIAL_CARDS = [];
export let JOKE_CARDS = [];
export let CARD_IDS = [];
let byId = new Map();
let byRarity = new Map();
let catalogReady = false;

function rowToCard(row) {
  const card = {
    id: row[0],
    name: row[1],
    emoji: row[2],
    rarity: row[3],
    attack: row[4],
    health: row[5],
  };
  if (row[8]) card.loser = true;
  card.ability = { name: row[6][0], type: row[6][1], value: row[6][2], text: row[6][3] };
  if (row[7]) card.moves = row[7];
  card.image = `${CARD_IMAGE_BASE}${card.id}.jpg`;
  return card;
}

/** Fill the card lists from compact rows. Used by loadCardCatalog() and the Worker. */
export function setCatalog(rows) {
  if (catalogReady && CARDS.length === rows.length) return CARDS;
  CARDS = rows.map(rowToCard);
  byId = new Map(CARDS.map((card) => [card.id, card]));
  byRarity = new Map(RARITIES.map((rarity) => [rarity, CARDS.filter((card) => card.rarity === rarity)]));
  NORMAL_CARDS = CARDS.filter((card) => RARITIES.includes(card.rarity));
  SPECIAL_CARDS = CARDS.filter((card) => card.rarity === SPECIAL_RARITY);
  JOKE_CARDS = CARDS.filter((card) => card.rarity === SUSHI_RARITY);
  CARD_IDS = CARDS.map((card) => card.id);
  catalogReady = true;
  return CARDS;
}

/** True once the full card list is in memory. */
export function isCatalogReady() {
  return catalogReady;
}

let catalogPromise = null;

/** Browser: fetch the full card list once. Called after the first screen. */
export function loadCardCatalog() {
  if (catalogReady) return Promise.resolve(CARDS);
  if (!catalogPromise) {
    catalogPromise = import('./cards-data.js')
      .then((data) => setCatalog(data.CARD_ROWS))
      .catch((error) => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}

// Node (tests and tools): load the full card list before importers run.
if (typeof window === 'undefined' && typeof self === 'undefined') {
  const data = await import('./cards-data.js');
  setCatalog(data.CARD_ROWS);
}

/** True for cards that are not in the packs: band cards, Sushi, the Season Crown and the Boss Crown. */
export function isSpecialCard(card) {
  return (
    Boolean(card) &&
    (card.rarity === SPECIAL_RARITY ||
      card.rarity === SUSHI_RARITY ||
      card.rarity === SEASON_REWARD_RARITY ||
      card.rarity === BOSS_REWARD_RARITY)
  );
}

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
