// Player profile: the local save data for Daily Rip.
// Pure functions over a plain object. The caller loads and saves it.

import { CARDS, RARITIES, getCard } from './cards.js';
import { BATTLE_REWARD, DEFAULT_USER, openRip, ripStatus } from './game.js';

export const PROFILE_VERSION = 1;

export function defaultProfile() {
  return {
    version: PROFILE_VERSION,
    name: 'Player',
    coins: 0,
    extraRips: 0,
    lastRipDay: null,
    collection: {},
    record: { wins: 0, losses: 0, streak: 0, bestStreak: 0 },
  };
}

/** Turn loaded data (or null) into a safe profile object. */
export function normalizeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;

  const collection = {};
  if (raw.collection && typeof raw.collection === 'object') {
    for (const card of CARDS) {
      const qty = Math.floor(Number(raw.collection[card.id]));
      if (Number.isFinite(qty) && qty > 0) collection[card.id] = qty;
    }
  }

  const record = raw.record && typeof raw.record === 'object' ? raw.record : {};
  const wins = Math.max(0, Math.floor(Number(record.wins) || 0));
  const losses = Math.max(0, Math.floor(Number(record.losses) || 0));
  const streak = Math.max(0, Math.floor(Number(record.streak) || 0));
  const bestStreak = Math.max(streak, Math.floor(Number(record.bestStreak) || 0));

  const lastRipDay =
    typeof raw.lastRipDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastRipDay)
      ? raw.lastRipDay
      : null;

  return {
    version: PROFILE_VERSION,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 24) : 'Player',
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    extraRips: Math.max(0, Math.floor(Number(raw.extraRips) || 0)),
    lastRipDay,
    collection,
    record: { wins, losses, streak, bestStreak },
  };
}

/** The game rules use the bot's field names. Convert between the two. */
function toUser(profile) {
  return {
    last_rip_day: profile.lastRipDay,
    extra_rips: profile.extraRips,
    coins: profile.coins,
  };
}

/** Daily rip status for a profile (free rip, extra rips, reset time). */
export function profileRipStatus(profile, now = new Date()) {
  return ripStatus(toUser(profile), now);
}

/**
 * Open a pack for the profile. Pure: returns the new profile plus the cards.
 * Free rip first, then extra rips. Returns { ok: false, reason: 'no_rips' } when
 * there is nothing to open.
 */
export function openRipForProfile(profile, now = new Date(), rng = Math.random) {
  const current = normalizeProfile(profile);
  const result = openRip(toUser(current), now, rng);
  if (!result.ok) return { ok: false, reason: result.reason, profile: current, cards: [] };

  const newCardIds = [];
  for (const card of result.cards) {
    if (!current.collection[card.id] && !newCardIds.includes(card.id)) newCardIds.push(card.id);
  }

  const collection = { ...current.collection };
  for (const card of result.cards) {
    collection[card.id] = (collection[card.id] ?? 0) + 1;
  }

  const next = {
    ...current,
    collection,
    lastRipDay: result.user.last_rip_day,
    extraRips: result.user.extra_rips,
  };

  return {
    ok: true,
    profile: next,
    cards: result.cards,
    newCardIds,
    usedExtra: result.used_extra,
  };
}

/**
 * Save the result of one battle.
 * `outcome` is { won, reward = true }. A win gives 25 coins and 1 extra rip
 * when `reward` is true. Pass-and-play battles use reward: false.
 */
export function recordBattle(profile, { won, reward = true }) {
  const current = normalizeProfile(profile);
  const record = { ...current.record };
  let coins = current.coins;
  let extraRips = current.extraRips;

  if (won) {
    record.wins += 1;
    record.streak += 1;
    record.bestStreak = Math.max(record.bestStreak, record.streak);
    if (reward) {
      coins += BATTLE_REWARD.coins;
      extraRips += BATTLE_REWARD.extraRips;
    }
  } else {
    record.losses += 1;
    record.streak = 0;
  }

  return { ...current, record, coins, extraRips };
}

/** Owned cards, best rarity first, then by name. */
export function collectionRows(profile) {
  const current = normalizeProfile(profile);
  return CARDS.filter((card) => current.collection[card.id] > 0)
    .map((card) => ({ card, quantity: current.collection[card.id] }))
    .sort((a, b) => {
      const rarity = RARITIES.indexOf(b.card.rarity) - RARITIES.indexOf(a.card.rarity);
      return rarity !== 0 ? rarity : a.card.name.localeCompare(b.card.name);
    });
}

/** All cards in the catalog with the owned quantity (0 when not owned). */
export function catalogRows(profile) {
  const current = normalizeProfile(profile);
  return CARDS.map((card) => ({ card, quantity: current.collection[card.id] ?? 0 }));
}

/** Sort owned cards from strongest to weakest. */
export function ownedCardsByPower(profile) {
  const current = normalizeProfile(profile);
  return Object.keys(current.collection)
    .map((id) => getCard(id))
    .filter(Boolean)
    .sort(
      (a, b) =>
        b.attack + b.health - (a.attack + a.health) ||
        b.attack - a.attack ||
        a.name.localeCompare(b.name),
    );
}

/** The strongest owned card, or null when the collection is empty. */
export function strongestCard(profile) {
  return ownedCardsByPower(profile)[0] ?? null;
}

/** Total copies of every card. */
export function totalCards(profile) {
  const current = normalizeProfile(profile);
  return Object.values(current.collection).reduce((sum, qty) => sum + qty, 0);
}

export { BATTLE_REWARD, DEFAULT_USER };
