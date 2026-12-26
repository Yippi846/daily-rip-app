// Computer opponent logic for single-player battles.
// Pure functions: no DOM, no storage. Easy to test with a seeded rng.

import { BASE_RARITIES, NORMAL_CARDS, getCard } from './cards.js';
import { createBattle, sideCard } from './game.js';

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy', blurb: 'Makes mistakes and passes sometimes.' },
  { id: 'normal', label: 'Normal', blurb: 'A fair fight.' },
  { id: 'hard', label: 'Hard', blurb: 'Strong cards and clever moves.' },
];

export const AI_ID = 'cpu';
export const PLAYER_ID = 'p1';

/**
 * Setup for a quick rematch against the computer.
 * Keeps the same difficulty and the same player card (if it is still owned).
 */
export function rematchSetup(setup, ownedCardIds = []) {
  const owned = (ownedCardIds || []).filter((id) => typeof id === 'string' && Boolean(id));
  const known = DIFFICULTIES.some((d) => d.id === setup?.difficulty);
  const difficulty = known ? setup.difficulty : 'normal';
  const cardId = owned.includes(setup?.p1CardId) ? setup.p1CardId : (owned[0] ?? null);
  return { mode: 'ai', difficulty, p1CardId: cardId };
}

/**
 * Start a brand new battle against the computer for a rematch.
 * Returns { ok, setup, battle } or { ok: false, error: 'no_cards' }.
 */
export function createRematchBattle({
  setup,
  ownedCardIds = [],
  playerName = 'You',
  playerCard = null,
  now = new Date(),
  rng = Math.random,
  id,
}) {
  const next = rematchSetup(setup, ownedCardIds);
  if (!next.p1CardId) return { ok: false, error: 'no_cards', setup: next };
  const difficulty = DIFFICULTIES.find((d) => d.id === next.difficulty) ?? DIFFICULTIES[1];
  // The player fights with the real card from their collection (level and
  // evolved form). Without one, the catalog card is used.
  const card = playerCard && playerCard.id === next.p1CardId ? playerCard : getCard(next.p1CardId);
  const battle = createBattle({
    id: id ?? `b-${new Date(now).getTime()}`,
    channelId: null,
    challenger: { userId: PLAYER_ID, name: playerName || 'You', card },
    opponent: { userId: AI_ID, name: `CPU · ${difficulty.label}`, card: pickAiCard(difficulty.id, rng) },
    now,
  });
  return { ok: true, setup: next, battle };
}

function otherSide(battle, id) {
  const otherId = battle.order.find((other) => other !== id);
  return battle.players[otherId];
}

function pick(list, rng) {
  const index = Math.min(list.length - 1, Math.floor(rng() * list.length));
  return list[index];
}

function cardPower(card) {
  return card.attack + card.health;
}

// The computer uses the original 500 cards (Common to Legendary). The new
// shop-only tiers are for players; keeping them out of the CPU pool keeps battles fair.
let aiCardsCache = null;
let aiCardsCount = -1;
function aiCards() {
  if (!aiCardsCache || aiCardsCount !== NORMAL_CARDS.length) {
    aiCardsCache = NORMAL_CARDS.filter((card) => BASE_RARITIES.includes(card.rarity));
    aiCardsCount = NORMAL_CARDS.length;
  }
  return aiCardsCache;
}

/** Pick the computer's card for a difficulty. */
export function pickAiCard(difficulty = 'normal', rng = Math.random) {
  // aiCards() has the original four-rarity cards only. The Untouchable card is never picked.
  const cards = aiCards();
  if (difficulty === 'easy') {
    const pool = cards.filter((card) => cardPower(card) <= 24);
    return pick(pool, rng);
  }
  if (difficulty === 'hard') {
    const pool = cards.filter((card) => cardPower(card) >= 34);
    return pick(pool, rng);
  }
  return pick(cards, rng);
}

/** The best move the AI can find with simple forward thinking. */
function bestMove(battle, aiId) {
  const me = battle.players[aiId];
  const foe = otherSide(battle, aiId);
  const myCard = sideCard(me);
  const foeCard = sideCard(foe);
  const abilities = [];
  if (!me.ability_used && myCard.ability) abilities.push({ ability: myCard.ability, action: 'ability' });
  if (!me.ability2_used && myCard.secondAbility) abilities.push({ ability: myCard.secondAbility, action: 'ability2' });

  const boost = Number.isFinite(me.boost) ? me.boost : 0;
  const rawAttack = myCard.attack + boost;
  const attackDamage = Math.max(0, rawAttack - foe.shield);
  const attackKills = attackDamage >= foe.hp;

  // 0. Cards with named moves (the Untouchable band cards in online battles):
  //    finish with the strike move, or boost first with the power-up move.
  if (Array.isArray(myCard.moves) && myCard.moves.length > 0) {
    const strikeMove = myCard.moves.find((move) => move.type === 'strike');
    const boostMove = myCard.moves.find((move) => move.type === 'power-up');
    if (strikeMove) {
      const bonus = Number.isFinite(strikeMove.bonus) ? strikeMove.bonus : 0;
      const strikeDamage = Math.max(0, myCard.attack + bonus + boost - foe.shield);
      if (strikeDamage >= foe.hp) return `move:${strikeMove.id}`;
    }
    if (boostMove && boost === 0) return `move:${boostMove.id}`;
    if (strikeMove) return `move:${strikeMove.id}`;
    return `move:${myCard.moves[0].id}`;
  }

  // 1. Finish the foe now if an attack does it.
  if (attackKills) return 'attack';

  for (const entry of abilities) {
    const ability = entry.ability;
    const abilityAction = entry.action;
    const abilityDamage = Math.max(0, ability.value - foe.shield);

    if (ability.type === 'stun') {
      // A stun gives a free extra turn. Use it while the foe is not stunned.
      if (!foe.skip) return abilityAction;
    }

    if (ability.type === 'drain') {
      // Free damage that also heals. Use it when it finishes the foe, heals us
      // or gets through the shield.
      if (abilityDamage >= foe.hp) return abilityAction;
      if (me.hp < me.max_hp && abilityDamage > 0) return abilityAction;
      if (foe.shield < ability.value) return abilityAction;
    }

    if (ability.type === 'boost') {
      // Boost the next attack. Only when more damage is useful.
      if (foe.hp > attackDamage) return abilityAction;
    }

    if (ability.type === 'shield') {
      const foeHit = Math.max(1, foeCard.attack + foe.boost);
      if (me.shield === 0 && foeHit >= 2) return abilityAction;
    }

    if (ability.type === 'heal') {
      const missing = me.max_hp - me.hp;
      if (missing >= Math.min(2, ability.value)) return abilityAction;
    }
  }

  return 'attack';
}

function legalActions(battle, aiId) {
  const me = battle.players[aiId];
  const card = sideCard(me);
  if (card && Array.isArray(card.moves) && card.moves.length > 0) {
    return [...card.moves.map((move) => `move:${move.id}`), 'pass'];
  }
  const actions = ['attack', 'pass'];
  if (!me.ability_used) actions.push('ability');
  if (!me.ability2_used && card && card.secondAbility) actions.push('ability2');
  return actions;
}

function weightedPick(weights, rng) {
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng() * total;
  for (const [key, weight] of weights) {
    roll -= weight;
    if (roll < 0) return key;
  }
  return weights[weights.length - 1][0];
}

/**
 * Choose an action for the computer: 'attack', 'ability' or 'pass'.
 * Falls back to 'attack' if the battle does not allow the AI to act.
 */
export function chooseAiAction(battle, aiId = AI_ID, difficulty = 'normal', rng = Math.random) {
  if (battle.status !== 'active' || battle.turn !== aiId) return 'attack';
  const me = battle.players[aiId];
  const canAbility = !me.ability_used;
  const myCard = sideCard(me);

  // Cards with named moves: the auto-player picks one of the named moves.
  if (myCard && Array.isArray(myCard.moves) && myCard.moves.length > 0) {
    const moveActions = myCard.moves.map((move) => `move:${move.id}`);
    const all = [...moveActions, 'pass'];
    if (difficulty === 'easy') {
      const weights = moveActions.map((action) => [action, 45]);
      weights.push(['pass', 10]);
      return weightedPick(weights, rng);
    }
    const smart = bestMove(battle, aiId);
    if (difficulty === 'hard') return smart;
    if (rng() < 0.75) return smart;
    const others = all.filter((action) => action !== smart);
    return pick(others.length > 0 ? others : [smart], rng);
  }

  if (difficulty === 'easy') {
    const weights = [['attack', 55]];
    if (canAbility) weights.push(['ability', 30]);
    if (myCard && myCard.secondAbility && !me.ability2_used) weights.push(['ability2', 30]);
    weights.push(['pass', 15]);
    return weightedPick(weights, rng);
  }

  const smart = bestMove(battle, aiId);

  if (difficulty === 'hard') return smart;

  // Normal: usually smart, sometimes careless.
  if (rng() < 0.75) return smart;
  const actions = legalActions(battle, aiId).filter((action) => action !== smart);
  return pick(actions.length > 0 ? actions : [smart], rng);
}
