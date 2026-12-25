// Coin shop rules. Pure functions shared by the app and the online service.
// Packs only give normal cards (never the band cards or the Sushi card).

import { RARITIES, RARITY_INFO, isSpecialCard, rollCard } from './cards.js';

// Each pack gives one card of the pack rarity or better. Odds add up to 100.
// The four new tiers above Legendary come only from these shop packs.
export const SHOP_PACKS = [
  {
    id: 'common',
    name: 'Common pack',
    cost: 40,
    odds: { common: 70, rare: 22, epic: 7, legendary: 1 },
  },
  {
    id: 'rare',
    name: 'Rare pack',
    cost: 100,
    odds: { rare: 75, epic: 20, legendary: 5 },
  },
  {
    id: 'epic',
    name: 'Epic pack',
    cost: 220,
    odds: { epic: 85, legendary: 15 },
  },
  {
    id: 'mythic',
    name: 'Mythic pack',
    cost: 500,
    odds: { mythic: 80, ancient: 14, celestial: 5, divine: 1 },
  },
  {
    id: 'ancient',
    name: 'Ancient pack',
    cost: 900,
    odds: { ancient: 82, celestial: 14, divine: 4 },
  },
  {
    id: 'celestial',
    name: 'Celestial pack',
    cost: 1400,
    odds: { celestial: 88, divine: 12 },
  },
  {
    id: 'divine',
    name: 'Divine pack',
    cost: 2200,
    odds: { divine: 100 },
  },
];

// Art styles for a card the player already owns. A variant is only a border:
// it never changes attack, health, level or stage, and it is not a card.
export const SHOP_VARIANTS = [
  { id: 'gold', name: 'Gold border', cost: 80 },
  { id: 'holo', name: 'Holo border', cost: 150 },
];

export const VARIANT_STYLES = SHOP_VARIANTS.map((variant) => variant.id);

// One extra rip costs a fixed number of coins.
export const SHOP_EXTRA_RIP_COST = 50;

// A purchase id is made by the app for each buy, so a replayed request is refused.
export const PURCHASE_ID_MIN = 6;
export const PURCHASE_ID_MAX = 80;

export function getShopPack(packId) {
  return SHOP_PACKS.find((pack) => pack.id === packId);
}

export function getShopVariant(style) {
  return SHOP_VARIANTS.find((variant) => variant.id === style);
}

/** Rank of a variant style: holo is better than gold. -1 for an unknown style. */
export function variantRank(style) {
  return VARIANT_STYLES.indexOf(style);
}

/** A valid variant style, or null. */
export function normalizeVariantStyle(raw) {
  const style = String(raw ?? '');
  return VARIANT_STYLES.includes(style) ? style : null;
}

/** Short text with the odds under a pack, for example: Common 70% · Rare 22% ... */
export function packOddsText(pack) {
  const odds = pack && pack.odds ? pack.odds : {};
  return RARITIES.filter((rarity) => odds[rarity] > 0)
    .map((rarity) => `${RARITY_INFO[rarity].label} ${odds[rarity]}%`)
    .join(' · ');
}

function pickPackRarity(pack, rng) {
  const entries = RARITIES.filter((rarity) => pack.odds[rarity] > 0).map((rarity) => [
    rarity,
    pack.odds[rarity],
  ]);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng() * total;
  for (const [rarity, weight] of entries) {
    roll -= weight;
    if (roll < 0) return rarity;
  }
  return entries[entries.length - 1][0];
}

/**
 * Roll one shop pack. Returns { pack, card, rarity } or null for a bad pack id.
 * Only normal cards can come out: special cards are always skipped.
 */
export function rollShopPack(packId, rng = Math.random) {
  const pack = getShopPack(packId);
  if (!pack) return null;
  for (let tries = 0; tries < 20; tries += 1) {
    const rarity = pickPackRarity(pack, rng);
    const card = rollCard(rng, { rarity });
    if (card && !isSpecialCard(card) && RARITIES.includes(card.rarity)) {
      return { pack, card, rarity: card.rarity };
    }
  }
  return null;
}

/** Check a purchase id made by the app: 6 to 80 letters, numbers, _ or -. */
export function normalizePurchaseId(raw) {
  const id = String(raw ?? '').trim();
  if (id.length < PURCHASE_ID_MIN || id.length > PURCHASE_ID_MAX) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
  return id;
}
