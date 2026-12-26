// Card upgrades and evolution rules for Daily Rip.
// Pure functions over a profile object. The caller loads and saves the profile.
//
// - Every normal card starts at stage 1 and level 1. Coins raise its level up
//   to level 5. Each level above 1 adds +1 attack and +1 health.
// - Every normal card has 3 evolution stages: stage 1 (the base card), stage 2
//   and stage 3. Each evolution step needs 3 copies of the card and coins. It
//   turns the 3 copies into 1 card of the next stage and takes the coins.
// - Above stage 3 is the Ascended step (stage 4). It needs 3 copies of the same
//   stage 3 card and coins. It turns those 3 copies into 1 Ascended card with
//   its own name, ascended art and a much higher, tier-based attack and health.
// - Evolution stages 2 and 3 add +4 attack and +4 health each. The Ascended
//   card uses the ASCEND_STATS table for its tier instead (Common 70/90 up to
//   Divine 130/205); levels still add +1 attack and +1 health each.
// - Every form has its own name and picture (stage 2: images/evolved, stage 3:
//   images/evolved3, Ascended: images/ascended). The four Untouchable band cards
//   and the Sushi card never change: no levels, no evolution, no Ascend.
// - Upgrades are kept per card (all copies of a card share the same stage).

import { NORMAL_CARDS, RARITIES, getCard } from './cards.js';

export const MAX_LEVEL = 5;
export const LEVEL_GAIN = 1; // attack and health per level above 1
export const EVOLVE_COPIES = 3; // copies needed for each evolution step
export const EVOLVE_STAGES = 3; // stage 1, stage 2, stage 3 (the three evolution forms)
export const ASCEND_STAGE = 4; // Ascended sits above stage 3
export const MAX_STAGE = ASCEND_STAGE;
// Each evolution stage adds +4 attack and +4 health over the stage before it.
export const EVOLVE_STAGE_GAIN = 4;
export const STAGE_GAINS = {
  2: { attack: EVOLVE_STAGE_GAIN, health: EVOLVE_STAGE_GAIN },
  3: { attack: EVOLVE_STAGE_GAIN * 2, health: EVOLVE_STAGE_GAIN * 2 },
};
export const STAGE_GAIN = (stage) => {
  const s = Math.max(1, Math.min(EVOLVE_STAGES, Math.floor(Number(stage)) || 1));
  return { attack: (s - 1) * EVOLVE_STAGE_GAIN, health: (s - 1) * EVOLVE_STAGE_GAIN };
};
export const EVOLVED_DIR = 'images/evolved';
export const EVOLVED3_DIR = 'images/evolved3';
export const ASCENDED_DIR = 'images/ascended';

// Ascend: 3 copies of the same Stage 3 card and coins turn into 1 Ascended card.
export const ASCEND_COPIES = 3;
// Coins for the Ascend step, by rarity. Chosen from Ani's list; the economy
// check keeps every number (3 Stage 3 cards already cost 9 base copies and the
// earlier evolve coins, so these prices fit the curve).
export const ASCEND_COST = {
  common: 200,
  rare: 300,
  epic: 400,
  legendary: 600,
  mythic: 1500,
  ancient: 2200,
  celestial: 3000,
  divine: 4500,
};
// Base Ascended stats by rarity, before the +1 per level above level 1.
// Common starts at the requested 70 attack. Every tier rises, with Divine the
// strongest card in the game. Health is well above the same card at stage 3,
// so an Ascended card outlasts stage 3 in battle.
export const ASCEND_ATTACK = {
  common: 70,
  rare: 76,
  epic: 82,
  legendary: 90,
  mythic: 99,
  ancient: 108,
  celestial: 118,
  divine: 130,
};
export const ASCEND_HEALTH = {
  common: 90,
  rare: 100,
  epic: 112,
  legendary: 126,
  mythic: 142,
  ancient: 160,
  celestial: 180,
  divine: 205,
};
export const ASCEND_STATS = Object.fromEntries(
  Object.keys(ASCEND_ATTACK).map((rarity) => [
    rarity,
    { attack: ASCEND_ATTACK[rarity], health: ASCEND_HEALTH[rarity] },
  ]),
);

// Coins to go from level L to level L + 1: cost = base * L.
export const UPGRADE_COST = { common: 15, rare: 20, epic: 30, legendary: 40, mythic: 60, ancient: 90, celestial: 130, divine: 180 };
// Coins for an evolution step (3 copies are also needed).
// Stage 1 -> stage 2:
export const EVOLVE_COST = { common: 80, rare: 120, epic: 200, legendary: 300, mythic: 450, ancient: 700, celestial: 1000, divine: 1500 };
// Stage 2 -> stage 3:
export const EVOLVE_STAGE3_COST = { common: 160, rare: 240, epic: 400, legendary: 600, mythic: 900, ancient: 1400, celestial: 2000, divine: 3000 };
// Coins per target stage.
export const EVOLVE_COSTS = { 2: EVOLVE_COST, 3: EVOLVE_STAGE3_COST };

// The evolved names table is big, so it is loaded from evolved-names.js.
// The browser calls loadEvolvedNames() just after the first screen. Tests and
// the online service call it (or setEvolvedNames) before they need names.
let evolvedNames = {};

/** Set the evolved names table (from evolved-names.js). */
export function setEvolvedNames(names) {
  evolvedNames = names && typeof names === 'object' ? names : {};
  return evolvedNames;
}

let evolvedNamesJob = null;

/** Load the evolved names table once. Safe to call many times. */
export async function loadEvolvedNames() {
  if (Object.keys(evolvedNames).length > 0) return evolvedNames;
  if (!evolvedNamesJob) {
    evolvedNamesJob = import('./evolved-names.js')
      .then((mod) => {
        setEvolvedNames(mod && mod.EVOLVED_NAMES);
        return evolvedNames;
      })
      .catch(() => ({}));
  }
  return evolvedNamesJob;
}

// Node tests and scripts get the names at import time so every call is sync.
// The browser has window and loads them after the first screen; the Worker
// sets them from online-core.js.
if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions && process.versions.node) {
  await loadEvolvedNames();
}

/** True when the card can be upgraded and evolved (the 3080 normal cards). */
export function canUpgrade(card) {
  // Every card of a normal rarity has evolved names (see evolved-names.js).
  // This does not depend on the names table being loaded yet.
  return Boolean(card) && RARITIES.includes(card.rarity) && Boolean(getCard(card.id));
}

/** A stage number: true (old saves) counts as stage 2; anything else is 1 to 4. */
export function normalizeStage(raw) {
  if (raw === true) return 2;
  const stage = Math.floor(Number(raw));
  if (!Number.isFinite(stage) || stage < 2) return 1;
  return Math.min(MAX_STAGE, stage);
}

export function clampStage(raw) {
  return normalizeStage(raw);
}

/** The name of a card at stage 2, stage 3 or Ascended (stage 4), or null. */
export function evolvedName(cardId, stage = 2) {
  const names = evolvedNames[cardId];
  if (!names) return null;
  const s = normalizeStage(stage);
  if (s === ASCEND_STAGE) return names[3] ? `${names[3]}, Ascended` : null;
  return names[s] || null;
}

/** The Ascended name of a card (stage 4), or null for special cards. */
export function ascendedName(cardId) {
  return evolvedName(cardId, ASCEND_STAGE);
}

/** The picture of a card at a stage: base, stage 2, stage 3 or Ascended. */
export function evolvedImage(cardId, stage = 2) {
  const s = normalizeStage(stage);
  if (s === ASCEND_STAGE) return `${ASCENDED_DIR}/${cardId}.jpg`;
  if (s >= 3) return `${EVOLVED3_DIR}/${cardId}.jpg`;
  if (s === 2) return `${EVOLVED_DIR}/${cardId}.jpg`;
  return `images/cards/${cardId}.jpg`;
}

/** Coins to go from `level` to the next level, or null when it is maxed or special. */
export function upgradeCostFor(card, level = 1) {
  if (!canUpgrade(card)) return null;
  const lv = clampLevel(level);
  if (lv >= MAX_LEVEL) return null;
  return UPGRADE_COST[card.rarity] * lv;
}

/** Coins to go from one evolution stage to the next, or null at stage 3 or Ascended. */
export function evolveCostFor(card, stage = 1) {
  if (!canUpgrade(card)) return null;
  const current = normalizeStage(stage);
  const next = current + 1;
  if (current >= EVOLVE_STAGES || next > EVOLVE_STAGES) return null;
  return EVOLVE_COSTS[next][card.rarity];
}

/** Coins for the Ascend step (stage 3 -> Ascended), or null for other stages/special cards. */
export function ascendCostFor(card, stage = EVOLVE_STAGES) {
  if (!canUpgrade(card)) return null;
  if (normalizeStage(stage) !== EVOLVE_STAGES) return null;
  return ASCEND_COST[card.rarity];
}

export function clampLevel(raw) {
  const level = Math.floor(Number(raw));
  if (!Number.isFinite(level) || level < 1) return 1;
  return Math.min(MAX_LEVEL, level);
}

/**
 * Clean the upgrade maps of a save. Only the 3080 normal cards are kept.
 * `evolved` keeps the stage number (2, 3 or 4 = Ascended). An old save with
 * `true` counts as stage 2. Band cards and Sushi never have upgrades.
 */
export function normalizeUpgrades(rawLevels, rawEvolved) {
  const levels = {};
  const evolved = {};
  const levelsIn = rawLevels && typeof rawLevels === 'object' ? rawLevels : {};
  const evolvedIn = rawEvolved && typeof rawEvolved === 'object' ? rawEvolved : {};
  if (NORMAL_CARDS.length === 0) {
    // Card list not loaded yet (first screen): keep saved upgrades as they are.
    for (const [id, rawValue] of Object.entries(levelsIn)) {
      const stage = normalizeStage(evolvedIn[id]);
      const level = clampLevel(rawValue);
      if (level > 1 || stage > 1) levels[id] = level;
      if (stage > 1) evolved[id] = stage;
    }
    for (const [id, rawValue] of Object.entries(evolvedIn)) {
      if (levels[id] !== undefined) continue;
      const stage = normalizeStage(rawValue);
      if (stage > 1) {
        levels[id] = 1;
        evolved[id] = stage;
      }
    }
    return { levels, evolved };
  }
  for (const card of NORMAL_CARDS) {
    const stage = normalizeStage(evolvedIn[card.id]);
    const level = clampLevel(levelsIn[card.id]);
    if (level > 1 || stage > 1) levels[card.id] = level;
    if (stage > 1) evolved[card.id] = stage;
  }
  return { levels, evolved };
}

/** Level (1 to 5), stage (1 to 4), evolved and ascended flags of one card in a profile. */
export function upgradesFor(profile, cardId) {
  const card = getCard(cardId);
  if (!canUpgrade(card)) return { level: 1, stage: 1, evolved: false, ascended: false };
  const level = clampLevel(profile && profile.levels ? profile.levels[cardId] : 1);
  const raw = profile && profile.evolved ? profile.evolved[cardId] : 1;
  const stage = normalizeStage(raw);
  return { level, stage, evolved: stage > 1, ascended: stage === ASCEND_STAGE };
}

/** Attack and health of a card at a level and stage (true counts as stage 2). */
export function statsAt(card, level = 1, stage = 1) {
  const levelGain = (clampLevel(level) - 1) * LEVEL_GAIN;
  const s = normalizeStage(stage);
  if (s === ASCEND_STAGE) {
    const base = ASCEND_STATS[card.rarity] || ASCEND_STATS.common;
    return { attack: base.attack + levelGain, health: base.health + levelGain };
  }
  const gain = levelGain + (s - 1) * EVOLVE_STAGE_GAIN;
  return { attack: card.attack + gain, health: card.health + gain };
}

/**
 * Everything the screens need to show one card for a profile:
 * level, stage, real stats, next level stats and the coin costs.
 */
export function cardProgress(profile, cardId) {
  const card = getCard(cardId);
  if (!card) return null;
  const upgradable = canUpgrade(card);
  const { level, stage } = upgradable
    ? upgradesFor(profile, cardId)
    : { level: 1, stage: 1 };
  const evolved = stage > 1;
  const ascended = stage === ASCEND_STAGE;
  const stats = statsAt(card, level, stage);
  const next = upgradable && level < MAX_LEVEL ? statsAt(card, level + 1, stage) : null;
  const upgradeCost = upgradable && level < MAX_LEVEL ? upgradeCostFor(card, level) : null;
  const copies = Math.max(0, Math.floor(Number(profile && profile.collection ? profile.collection[cardId] : 0) || 0));
  const copiesNeeded = Math.max(0, EVOLVE_COPIES - copies);
  const nextStage = upgradable && stage < EVOLVE_STAGES ? stage + 1 : null;
  const canEvolve = Boolean(nextStage) && copies >= EVOLVE_COPIES;
  const evolveCost = nextStage ? evolveCostFor(card, stage) : null;
  const ascendReady = upgradable && stage === EVOLVE_STAGES;
  const ascendCost = ascendReady ? ascendCostFor(card, stage) : null;
  const ascendStats = ascendReady ? statsAt(card, level, ASCEND_STAGE) : null;
  const ascendCopiesNeeded = Math.max(0, ASCEND_COPIES - copies);
  const canAscend = ascendReady && copies >= ASCEND_COPIES;
  return {
    card,
    level,
    stage,
    maxStage: MAX_STAGE,
    evolved,
    ascended,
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
    nextStage,
    evolveName: nextStage ? evolvedName(cardId, nextStage) : null,
    canEvolve,
    ascendStage: ASCEND_STAGE,
    ascendCopies: ASCEND_COPIES,
    ascendCopiesNeeded,
    ascendCost,
    ascendName: ascendReady ? ascendedName(cardId) : null,
    canAscend,
    ascendAttack: ascendStats ? ascendStats.attack : null,
    ascendHealth: ascendStats ? ascendStats.health : null,
    name: (evolved ? evolvedName(cardId, stage) : null) || card.name,
    image: evolved ? evolvedImage(cardId, stage) : card.image,
  };
}

/**
 * The card object used in a battle, for pickers and for online play:
 * the stage name and picture, the real attack and health, the stage number
 * and the same ability (or moves) as the card.
 */
export function effectiveCard(profile, cardId) {
  // Fused cards are bonus cards stored in the save, not in the fixed card list.
  if (!getCard(cardId)) {
    const list = profile && Array.isArray(profile.fusions) ? profile.fusions : [];
    for (const fused of list) {
      if (fused && fused.id === cardId) {
        return { ...fused, level: 1, stage: 1, evolved: false, ascended: false };
      }
    }
  }
  const info = cardProgress(profile, cardId);
  if (!info) return undefined;
  return {
    ...info.card,
    name: info.name,
    image: info.image,
    attack: info.attack,
    health: info.health,
    level: info.level,
    stage: info.stage,
    evolved: info.evolved,
    ascended: info.ascended,
  };
}

export const battleCard = effectiveCard;

/** Spend one level upgrade with coins. Returns { ok, profile, cost, ... } or { ok: false, error }. */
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
 * Spend 3 copies and coins to evolve a card to its next stage (1 -> 2 or
 * 2 -> 3). The 3 copies become 1 card of the next stage, so the collection
 * count goes down by 2. The card keeps its level. Returns
 * { ok, profile, cost, name, stage, level, copies } or { ok: false, error }.
 */
export function evolveCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_evolve' };
  if (info.stage >= EVOLVE_STAGES) {
    return { ok: false, error: 'max_stage', stage: info.stage };
  }
  if (info.copies < EVOLVE_COPIES) {
    return {
      ok: false,
      error: 'not_enough_copies',
      copies: info.copies,
      needed: EVOLVE_COPIES - info.copies,
      cost: info.evolveCost,
      stage: info.stage,
      nextStage: info.stage + 1,
    };
  }
  const cost = info.evolveCost;
  if ((profile.coins || 0) < cost) {
    return { ok: false, error: 'not_enough_coins', cost, stage: info.stage, nextStage: info.stage + 1 };
  }
  const nextStage = info.stage + 1;
  const copiesLeft = info.copies - EVOLVE_COPIES + 1;
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    collection: { ...(profile.collection || {}), [cardId]: copiesLeft },
    evolved: { ...(profile.evolved || {}), [cardId]: nextStage },
  };
  const newStats = statsAt(info.card, info.level, nextStage);
  return {
    ok: true,
    profile: next,
    cost,
    name: info.evolveName,
    stage: nextStage,
    fromStage: info.stage,
    level: info.level,
    copies: copiesLeft,
    attack: newStats.attack,
    health: newStats.health,
  };
}

/**
 * Spend 3 Stage 3 copies and coins to Ascend a card (stage 3 -> stage 4).
 * The 3 copies become 1 Ascended card, so the collection count goes down by 2.
 * The card keeps its level, ability and moves. Returns
 * { ok, profile, cost, name, stage, level, copies, attack, health } or { ok: false, error }.
 */
export function ascendCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_ascend' };
  if (info.stage >= ASCEND_STAGE) return { ok: false, error: 'max_stage', stage: info.stage };
  if (info.stage !== EVOLVE_STAGES) {
    return { ok: false, error: 'not_stage3', stage: info.stage, nextStage: ASCEND_STAGE };
  }
  const cost = info.ascendCost;
  if (info.copies < ASCEND_COPIES) {
    return {
      ok: false,
      error: 'not_enough_copies',
      ascend: true,
      copies: info.copies,
      needed: ASCEND_COPIES - info.copies,
      cost,
      stage: info.stage,
      nextStage: ASCEND_STAGE,
    };
  }
  if ((profile.coins || 0) < cost) {
    return { ok: false, error: 'not_enough_coins', ascend: true, cost, stage: info.stage, nextStage: ASCEND_STAGE };
  }
  const copiesLeft = info.copies - ASCEND_COPIES + 1;
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    collection: { ...(profile.collection || {}), [cardId]: copiesLeft },
    evolved: { ...(profile.evolved || {}), [cardId]: ASCEND_STAGE },
  };
  const newStats = statsAt(info.card, info.level, ASCEND_STAGE);
  return {
    ok: true,
    profile: next,
    cost,
    name: info.ascendName,
    stage: ASCEND_STAGE,
    fromStage: info.stage,
    level: info.level,
    copies: copiesLeft,
    attack: newStats.attack,
    health: newStats.health,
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
    const stage = normalizeStage(evolved[card.id]);
    if (stage >= 2) total += EVOLVE_COST[card.rarity];
    if (stage >= 3) total += EVOLVE_STAGE3_COST[card.rarity];
    if (stage >= 4) total += ASCEND_COST[card.rarity];
  }
  return total;
}

/** Combine two saves: keep the higher level and the higher stage of each card. */
export function mergeUpgrades(left, right) {
  const a = normalizeUpgrades(left && left.levels, left && left.evolved);
  const b = normalizeUpgrades(right && right.levels, right && right.evolved);
  const levels = {};
  const evolved = {};
  for (const card of NORMAL_CARDS) {
    const stage = Math.max(a.evolved[card.id] ?? 1, b.evolved[card.id] ?? 1);
    const level = Math.max(a.levels[card.id] ?? 1, b.levels[card.id] ?? 1);
    if (level > 1 || stage > 1) levels[card.id] = level;
    if (stage > 1) evolved[card.id] = stage;
  }
  return { levels, evolved };
}
