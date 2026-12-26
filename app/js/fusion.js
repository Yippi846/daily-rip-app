// Card fusion and card nicknames for Daily Rip.
// Pure functions shared by the app and the online service (server checks every rule).
//
// Fusion rules:
// - Both cards must be normal cards owned by the player and at max level (level 5).
// - The two copies are used up (2 copies of the same card, or 1 copy of each card).
// - The result's tier goes up one step where possible (Common up to Divine; Divine stays
//   Divine with a stat boost).
// - Same card: the result keeps that card with boosted stats and a "Refined" mark.
// - Different cards: a new fused card with combined stats and one move (ability) from
//   each parent.
// - Fused cards are bonus cards: they are never in packs, cannot be traded or gifted and
//   cannot be fused again. They are stored in the player's own save.

import { RARITIES, getCard } from './cards.js';
import { MAX_LEVEL, canUpgrade, effectiveCard } from './upgrade.js';

export const FUSION_COST = 500;
export const FUSION_MAX = 300;
export const REFINED_ATTACK_BONUS = 2;
export const REFINED_HEALTH_BONUS = 4;
export const NICKNAME_MAX = 16;
export const FUSION_ID_PREFIX = 'fusion-';
export const FUSION_ID_RE = /^fusion-[a-z0-9-]{4,48}$/;

const ABILITY_TYPES = ['heal', 'boost', 'shield', 'stun', 'drain'];
const IMAGE_RE = /^images\/(cards|evolved|evolved3|ascended)\/[a-z0-9-]+\.jpg$/;

/** True when an id belongs to a fused card (never a catalog card). */
export function isFusionId(id) {
  return typeof id === 'string' && id.startsWith(FUSION_ID_PREFIX);
}

/** One rarity step up, capped at Divine. */
export function nextRarity(rarity) {
  const at = RARITIES.indexOf(rarity);
  if (at < 0) return 'common';
  return RARITIES[Math.min(RARITIES.length - 1, at + 1)] || RARITIES[RARITIES.length - 1];
}

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanAbility(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = ABILITY_TYPES.includes(raw.type) ? raw.type : null;
  if (!type) return null;
  const name = cleanText(raw.name, 40);
  const text = cleanText(raw.text, 120);
  if (!name || !text) return null;
  const value = Math.max(0, Math.min(999, Math.floor(Number(raw.value) || 0)));
  return { name, type, value, text };
}

/** Clean one fused card from a save. Returns null when it is not valid. */
export function normalizeFusionCard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!FUSION_ID_RE.test(id)) return null;
  const kind = raw.kind === 'refined' ? 'refined' : raw.kind === 'fused' ? 'fused' : null;
  if (!kind) return null;
  const rarity = RARITIES.includes(raw.rarity) ? raw.rarity : null;
  if (!rarity) return null;
  const name = cleanText(raw.name, 64);
  if (!name) return null;
  const attack = Math.floor(Number(raw.attack));
  const health = Math.floor(Number(raw.health));
  if (!Number.isFinite(attack) || attack < 1 || attack > 999) return null;
  if (!Number.isFinite(health) || health < 1 || health > 999) return null;
  const ability = cleanAbility(raw.ability);
  if (!ability) return null;
  const secondAbility = raw.secondAbility ? cleanAbility(raw.secondAbility) : null;
  const image = typeof raw.image === 'string' && IMAGE_RE.test(raw.image) ? raw.image : '';
  if (!image) return null;
  const parentsRaw = Array.isArray(raw.parents) ? raw.parents : [];
  const parents = parentsRaw.slice(0, 2).map((value) => (typeof value === 'string' ? value : ''));
  if (parents.length !== 2 || !parents[0] || !parents[1]) return null;
  const parentNamesRaw = Array.isArray(raw.parentNames) ? raw.parentNames : [];
  const parentNames = [0, 1].map((index) => cleanText(parentNamesRaw[index] ?? parents[index], 64));
  const emoji = cleanText(raw.emoji, 8) || '🧬';
  const createdAt = Math.max(0, Math.floor(Number(raw.createdAt) || 0));
  return {
    id,
    kind,
    name,
    emoji,
    rarity,
    attack,
    health,
    ability,
    secondAbility,
    image,
    parents,
    parentNames,
    refined: kind === 'refined',
    fused: true,
    untradable: true,
    createdAt,
  };
}

/** Clean the fused cards list of a save: valid cards only, no duplicate ids. */
export function normalizeFusions(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    const card = normalizeFusionCard(entry);
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    out.push(card);
    if (out.length >= FUSION_MAX) break;
  }
  return out;
}

/** A fused card owned by this profile, or null. */
export function fusionFor(profile, cardId) {
  if (!profile || !Array.isArray(profile.fusions)) return null;
  for (const card of profile.fusions) {
    if (card && card.id === cardId) return card;
  }
  return null;
}

/** Every fused card in the profile (bonus cards, never part of the 1580 set). */
export function fusionsFor(profile) {
  return normalizeFusions(profile && profile.fusions);
}

/** A catalog card or a fused card of this profile. */
export function cardFromProfile(profile, cardId) {
  return getCard(cardId) || fusionFor(profile, cardId);
}

/** True when the profile owns at least one copy of the card (normal or fused). */
export function ownsCard(profile, cardId) {
  if (getCard(cardId)) return ((profile && profile.collection ? profile.collection[cardId] : 0) || 0) > 0;
  return Boolean(fusionFor(profile, cardId));
}

// ---------------------------------------------------------------------------
// Nicknames
// ---------------------------------------------------------------------------

/** Plain-text nickname: trimmed, control characters and angle brackets removed, max 16 chars. */
export function normalizeNickname(raw) {
  if (raw === null || raw === undefined) return '';
  const text = String(raw)
    .replace(/[\u0000-\u001f\u007f-\u009f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(text).slice(0, NICKNAME_MAX).join('').trim();
}

/** Clean nickname maps of a save. Only owned card ids and fused card ids are kept. */
export function normalizeNicknames(rawNames, rawStamps, allowedIds = null) {
  const names = {};
  const stamps = {};
  if (!rawNames || typeof rawNames !== 'object') return { nicknames: names, nicknameStamps: stamps };
  const allowed = allowedIds instanceof Set ? allowedIds : null;
  const stampIn = rawStamps && typeof rawStamps === 'object' ? rawStamps : {};
  for (const key of Object.keys(rawNames)) {
    const id = String(key);
    if (allowed && !allowed.has(id)) continue;
    const text = normalizeNickname(rawNames[key]);
    if (!text) continue;
    names[id] = text;
    const stamp = Math.max(0, Math.floor(Number(stampIn[id]) || 0));
    stamps[id] = Math.max(1, stamp);
  }
  if (rawStamps && typeof rawStamps === 'object') {
    for (const key of Object.keys(rawStamps)) {
      const id = String(key);
      if (allowed && !allowed.has(id)) continue;
      if (stamps[id]) continue;
      const stamp = Math.floor(Number(rawStamps[id]) || 0);
      if (stamp > 0) stamps[id] = stamp;
    }
  }
  return { nicknames: names, nicknameStamps: stamps };
}

/** The nickname of a card on this profile, or '' for the normal name. */
export function nicknameFor(profile, cardId) {
  const map = profile && profile.nicknames && typeof profile.nicknames === 'object' ? profile.nicknames : null;
  if (!map) return '';
  const value = map[cardId];
  return typeof value === 'string' ? value : '';
}

/**
 * Give one owned card a nickname, or clear it with an empty value.
 * Returns { ok: true, nickname, reset, profile } or { ok: false, error }.
 */
export function setNickname(profile, cardId, raw, now = Date.now()) {
  const id = typeof cardId === 'string' ? cardId : '';
  const base = getCard(id);
  const fused = base ? null : fusionFor(profile, id);
  if (!base && !fused) return { ok: false, error: 'unknown_card' };
  const owned = base ? ((profile && profile.collection ? profile.collection[id] : 0) || 0) > 0 : true;
  if (!owned) return { ok: false, error: 'card_not_owned' };
  const text = normalizeNickname(raw);
  const nicknames = { ...(profile && profile.nicknames ? profile.nicknames : {}) };
  const nicknameStamps = { ...(profile && profile.nicknameStamps ? profile.nicknameStamps : {}) };
  if (text) nicknames[id] = text;
  else delete nicknames[id];
  const stamp = Math.max(
    Math.floor(Number(now) || 0),
    Math.floor(Number(nicknameStamps[id]) || 0) + 1,
  );
  nicknameStamps[id] = stamp;
  return {
    ok: true,
    nickname: text,
    reset: !text,
    profile: { ...profile, nicknames, nicknameStamps },
  };
}

/** Combine two saves' nicknames: the newer time stamp wins; an empty nickname stays cleared. */
export function mergeNicknames(left, right) {
  const leftNames = (left && left.nicknames) || {};
  const leftStamps = (left && left.nicknameStamps) || {};
  const rightNames = (right && right.nicknames) || {};
  const rightStamps = (right && right.nicknameStamps) || {};
  const nicknames = {};
  const nicknameStamps = {};
  const keys = new Set([
    ...Object.keys(leftNames),
    ...Object.keys(leftStamps),
    ...Object.keys(rightNames),
    ...Object.keys(rightStamps),
  ]);
  for (const id of keys) {
    const l = typeof leftNames[id] === 'string' ? leftNames[id] : '';
    const r = typeof rightNames[id] === 'string' ? rightNames[id] : '';
    const ls = Math.floor(Number(leftStamps[id]) || 0);
    const rs = Math.floor(Number(rightStamps[id]) || 0);
    const useRight = rs > ls || (rs === ls && !l && r);
    const text = useRight ? r : l;
    const stamp = Math.max(ls, rs);
    if (text) nicknames[id] = text;
    if (stamp > 0) nicknameStamps[id] = stamp;
  }
  return { nicknames, nicknameStamps };
}

// ---------------------------------------------------------------------------
// Fusion
// ---------------------------------------------------------------------------

function buildFusionCard(profile, aId, bId, id, now) {
  const a = getCard(aId);
  const b = getCard(bId);
  const ea = effectiveCard(profile, aId) || a;
  const eb = effectiveCard(profile, bId) || b;
  const same = aId === bId;
  const topRarity = RARITIES.indexOf(a.rarity) >= RARITIES.indexOf(b.rarity) ? a.rarity : b.rarity;
  const rarity = nextRarity(same ? a.rarity : topRarity);
  const attack = same ? ea.attack + REFINED_ATTACK_BONUS : ea.attack + eb.attack;
  const health = same ? ea.health + REFINED_HEALTH_BONUS : ea.health + eb.health;
  const bHigher = RARITIES.indexOf(eb.rarity) > RARITIES.indexOf(ea.rarity);
  const image = same ? ea.image : bHigher ? eb.image : ea.image;
  return {
    id,
    kind: same ? 'refined' : 'fused',
    name: same ? ea.name : `${ea.name} + ${eb.name}`.slice(0, 64),
    emoji: ea.emoji || '🧬',
    rarity,
    attack,
    health,
    ability: { ...ea.ability },
    secondAbility: same ? null : eb.ability ? { ...eb.ability } : null,
    image,
    parents: [aId, bId],
    parentNames: [ea.name, eb.name],
    refined: same,
    fused: true,
    untradable: true,
    createdAt: Math.max(0, Math.floor(Number(now) || 0)),
  };
}

/**
 * Check the fusion rules for two cards on a profile and build the result preview.
 * Does not check coins and does not change the profile. Returns
 * { ok: true, cost, same, refined, card } or { ok: false, error }.
 */
export function fusionPlan(profile, cardA, cardB, now = Date.now()) {
  const aId = typeof cardA === 'string' ? cardA : '';
  const bId = typeof cardB === 'string' ? cardB : '';
  if (!aId || !bId) return { ok: false, error: 'need_two_cards' };
  if (isFusionId(aId) || isFusionId(bId)) return { ok: false, error: 'cannot_fuse_fused' };
  const a = getCard(aId);
  const b = getCard(bId);
  if (!a || !b) return { ok: false, error: 'unknown_card' };
  if (!canUpgrade(a) || !canUpgrade(b)) return { ok: false, error: 'cannot_fuse_special' };
  const collection = profile && profile.collection ? profile.collection : {};
  const levels = profile && profile.levels ? profile.levels : {};
  const same = aId === bId;
  if (same) {
    if ((Number(collection[aId]) || 0) < 2) return { ok: false, error: 'need_two_copies' };
  } else if ((Number(collection[aId]) || 0) < 1 || (Number(collection[bId]) || 0) < 1) {
    return { ok: false, error: 'card_not_owned' };
  }
  if ((Number(levels[aId]) || 1) !== MAX_LEVEL) return { ok: false, error: 'need_max_level', card: aId };
  if ((Number(levels[bId]) || 1) !== MAX_LEVEL) return { ok: false, error: 'need_max_level', card: bId };
  const card = buildFusionCard(profile, aId, bId, 'fusion-preview', now);
  return { ok: true, cost: FUSION_COST, same, refined: same, card };
}

/**
 * Fuse two cards on a profile: consume the copies and coins and add the new fused card.
 * Pure. Returns { ok: true, profile, cost, card, same, refined } or { ok: false, error }.
 */
export function fuseCards(profile, { cardA, cardB, id, now = Date.now() } = {}) {
  const plan = fusionPlan(profile, cardA, cardB, now);
  if (!plan.ok) return plan;
  const coins = Math.max(0, Math.floor(Number(profile && profile.coins) || 0));
  if (coins < FUSION_COST) {
    return { ok: false, error: 'not_enough_coins', cost: FUSION_COST, coins };
  }
  const fusionId = typeof id === 'string' ? id : '';
  if (!FUSION_ID_RE.test(fusionId) || fusionFor(profile, fusionId)) {
    return { ok: false, error: 'bad_fusion' };
  }
  const aId = cardA;
  const bId = cardB;
  const same = aId === bId;
  const collection = { ...(profile.collection || {}) };
  const levels = { ...(profile.levels || {}) };
  const evolved = { ...(profile.evolved || {}) };
  const take = (cardId, count) => {
    const left = Math.max(0, (Number(collection[cardId]) || 0) - count);
    if (left > 0) {
      collection[cardId] = left;
    } else {
      delete collection[cardId];
      delete levels[cardId];
      delete evolved[cardId];
    }
  };
  if (same) take(aId, 2);
  else {
    take(aId, 1);
    take(bId, 1);
  }
  const card = {
    ...plan.card,
    id: fusionId,
    createdAt: Math.max(0, Math.floor(Number(now) || 0)),
  };
  const fusions = [...(Array.isArray(profile.fusions) ? profile.fusions : []), card];
  // Mark the consumed cards as changed at this time so an older save from
  // another device cannot bring them back when saves merge.
  const changedAt = Math.max(1, Math.floor(Number(now) || 0));
  const fusedStamps = { ...(profile.fusedStamps || {}) };
  fusedStamps[aId] = Math.max(fusedStamps[aId] || 0, changedAt);
  if (!same) fusedStamps[bId] = Math.max(fusedStamps[bId] || 0, changedAt);
  return {
    ok: true,
    cost: FUSION_COST,
    same,
    refined: same,
    card,
    profile: {
      ...profile,
      coins: coins - FUSION_COST,
      coinsSpent: (Number(profile.coinsSpent) || 0) + FUSION_COST,
      collection,
      levels,
      evolved,
      fusions,
      fusedStamps,
    },
  };
}
