// Pure game rules for Daily Rip. Nothing in this file touches Discord or SQLite.
// The database and bot layers call these functions and save the results.

import { getCard, rollPack } from './cards.js';

export const BATTLE_REWARD = { coins: 25, extraRips: 1 };
export const CHALLENGE_TTL_MS = 10 * 60 * 1000;
// Move limit for every battle. Two Untouchable cards cannot hurt each other,
// so a battle that reaches this many moves ends as a draw instead of going on forever.
export const MAX_BATTLE_TURNS = 60;
export const DEFAULT_USER = { last_rip_day: null, extra_rips: 0, coins: 0 };

/** The "day" for the daily rip limit. Days roll over at 00:00 UTC. */
export function dayKey(now = new Date()) {
  return new Date(now).toISOString().slice(0, 10);
}

/** Where a user stands with their daily rip. */
export function ripStatus(user, now = new Date()) {
  const today = dayKey(now);
  const row = { ...DEFAULT_USER, ...(user ?? {}) };
  const free = row.last_rip_day !== today;
  const extraRips = row.extra_rips;
  return { today, free, extraRips, canRip: free || extraRips > 0 };
}

/**
 * Open one pack. Pure: returns the cards and the updated user row, or a reason.
 * A free rip is used first when the daily rip is still available.
 * Otherwise one extra rip is spent.
 */
export function openRip(user, now = new Date(), rng = Math.random) {
  const status = ripStatus(user, now);
  if (!status.canRip) return { ok: false, reason: 'no_rips', today: status.today };
  const next = { ...DEFAULT_USER, ...(user ?? {}), last_rip_day: status.today };
  const usedExtra = !status.free;
  if (usedExtra) next.extra_rips -= 1;
  return { ok: true, cards: rollPack(rng), used_extra: usedExtra, user: next };
}

// ---------------------------------------------------------------------------
// Battles
// ---------------------------------------------------------------------------

function makeSide({ userId, name, card }) {
  return {
    user_id: String(userId),
    name,
    card_id: card.id,
    // Snapshot of the card used in this battle (level, evolved form, real stats).
    card: { ...card },
    hp: card.health,
    max_hp: card.health,
    boost: 0,
    shield: 0,
    skip: false,
    ability_used: false,
  };
}

/**
 * Create a new battle. Each side fights with one card at its full health.
 * `challenger` goes first.
 */
export function createBattle({
  id,
  channelId,
  challenger,
  opponent,
  now = new Date(),
}) {
  const first = makeSide(challenger);
  const second = makeSide(opponent);
  return {
    id,
    channel_id: channelId ?? null,
    status: 'active',
    turn: first.user_id,
    order: [first.user_id, second.user_id],
    players: { [first.user_id]: first, [second.user_id]: second },
    winner_id: null,
    rewarded: false,
    turns: 0,
    log: [],
    created_at: new Date(now).toISOString(),
  };
}

/**
 * The card of a battle side: the upgraded / evolved snapshot from the battle
 * setup, or the catalog card for older saves that have no snapshot.
 */
export function sideCard(side) {
  if (side && side.card && side.card.id === side.card_id) return side.card;
  return side ? getCard(side.card_id) : undefined;
}

/** The Untouchable card takes no damage and cannot be stunned or stopped. */
function isUntouchable(side) {
  const card = sideCard(side);
  return Boolean(card) && card.rarity === 'untouchable';
}

/** Heal a side without going over its max HP. Returns the HP healed. */
function healSide(side, amount) {
  const before = side.hp;
  side.hp = Math.min(side.max_hp, side.hp + Math.max(0, amount));
  return side.hp - before;
}

function opponentOf(battle, userId) {
  const id = battle.order.find((other) => other !== String(userId));
  return battle.players[id];
}

/**
 * Apply damage to a side. Shield soaks damage first and is used up.
 * Ascended cards hit hard, but one hit must never end a battle from full
 * health: when a hit would deal at least the target's full max HP to a
 * full-health card, it leaves 1 HP instead. The next hit can finish it.
 */
function hit(target, rawDamage, attackerCard = null) {
  let raw = Number.isFinite(rawDamage) ? Math.max(0, Math.floor(rawDamage)) : 0;
  const maxHp = Number.isFinite(target.max_hp) ? target.max_hp : 0;
  // The special Untouchable band cards keep their one-hit moves (3939 attack).
  // Normal cards (including Ascended) cannot end a battle in one hit from full health.
  const specialAttacker = Boolean(attackerCard && attackerCard.rarity === 'untouchable');
  if (!specialAttacker && maxHp >= 2 && target.hp >= maxHp && raw >= maxHp) {
    raw = Math.ceil(maxHp) - 1;
  }
  const shielded = Number.isFinite(target.shield) ? Math.max(0, target.shield) : 0;
  const blocked = Math.min(shielded, raw);
  target.shield = shielded - blocked;
  const dealt = raw - blocked;
  target.hp = Math.max(0, target.hp - dealt);
  return { dealt, blocked };
}

/** Find a named move on a card. Returns undefined for normal cards. */
export function getCardMove(card, moveId) {
  if (!card || !Array.isArray(card.moves)) return undefined;
  return card.moves.find((move) => move.id === moveId);
}

/**
 * End the current turn. If the next player is stunned, they skip their turn
 * and the current player goes again.
 */
function advanceTurn(battle, events) {
  const next = opponentOf(battle, battle.turn);
  if (next.skip) {
    next.skip = false;
    events.push(`${next.name} is stunned and skips their turn.`);
    return;
  }
  battle.turn = next.user_id;
}

/**
 * Play one action: 'attack', 'ability' or 'pass'.
 * The battle object is changed in place.
 * Returns { ok, events, error?, battle }. On error, nothing changes.
 */
export function applyAction(battle, userId, action) {
  const events = [];
  const uid = String(userId);

  if (battle.status !== 'active') {
    return { ok: false, error: 'This battle is already over.', events, battle };
  }
  const me = battle.players[uid];
  if (!me) {
    return { ok: false, error: 'You are not in this battle.', events, battle };
  }
  if (battle.turn !== uid) {
    return {
      ok: false,
      error: `It is ${battle.players[battle.turn].name}'s turn.`,
      events,
      battle,
    };
  }

  const foe = opponentOf(battle, uid);
  const card = sideCard(me);
  // Stun keeps the turn with the attacker, so the stunned player misses their next turn.
  let keepsTurn = false;

  if (action === 'attack') {
    const raw = card.attack + me.boost;
    const hadBoost = me.boost;
    me.boost = 0;
    if (raw < 0) {
      // Negative attack (the Sushi loser card, attack -99): heals the opponent instead.
      const healed = healSide(foe, -raw);
      events.push(
        `${card.emoji} ${me.name} attacks with ${card.name} for ${raw} damage. It heals ${foe.name} for ${healed} HP instead! ${foe.name} has ${foe.hp} HP left.`,
      );
    } else if (isUntouchable(foe)) {
      events.push(
        `${card.emoji} ${me.name} attacks with ${card.name} for ${raw} damage. ${foe.name} is Untouchable and takes no damage. ${foe.name} has ${foe.hp} HP left.`,
      );
    } else {
      const { dealt, blocked } = hit(foe, raw, card);
      let line = `${card.emoji} ${me.name} attacks with ${card.name} for ${dealt} damage`;
      if (hadBoost > 0) line += ` (includes +${hadBoost} boost)`;
      if (blocked > 0) line += ` (${blocked} blocked by shield)`;
      line += `. ${foe.name} has ${foe.hp} HP left.`;
      events.push(line);
    }
  } else if (action === 'ability' || action === 'ability2') {
    // Fused cards carry one move (ability) from each parent. Each move can be
    // used once per battle: 'ability' is the first, 'ability2' is the second.
    const second = action === 'ability2';
    const ability = second ? card.secondAbility : card.ability;
    if (!ability) {
      return { ok: false, error: `${card.name} has no second ability.`, events, battle };
    }
    const usedKey = second ? 'ability2_used' : 'ability_used';
    if (me[usedKey]) {
      return {
        ok: false,
        error: `${card.name}'s ability "${ability.name}" was already used this battle.`,
        events,
        battle,
      };
    }
    me[usedKey] = true;

    switch (ability.type) {
      case 'heal': {
        const before = me.hp;
        me.hp = Math.min(me.max_hp, me.hp + ability.value);
        events.push(
          `${card.emoji} ${me.name} uses ${ability.name} and heals ${me.hp - before} HP. ${me.name} has ${me.hp} HP.`,
        );
        break;
      }
      case 'boost': {
        me.boost += ability.value;
        events.push(
          `${card.emoji} ${me.name} uses ${ability.name}. Next attack deals +${me.boost} damage.`,
        );
        break;
      }
      case 'shield': {
        me.shield += ability.value;
        events.push(`${card.emoji} ${me.name} uses ${ability.name} and gains ${me.shield} shield.`);
        break;
      }
      case 'stun': {
        if (isUntouchable(foe)) {
          events.push(
            `${card.emoji} ${me.name} uses ${ability.name}. ${foe.name} is Untouchable and is not stunned!`,
          );
        } else {
          foe.skip = true;
          keepsTurn = true;
          events.push(`${card.emoji} ${me.name} uses ${ability.name}. ${foe.name} is stunned!`);
        }
        break;
      }
      case 'heal_foe': {
        // Joke ability: heals the opponent by the value (99 HP).
        const healed = healSide(foe, ability.value);
        events.push(
          `${card.emoji} ${me.name} uses ${ability.name}. It heals ${foe.name} for ${healed} HP! ${foe.name} has ${foe.hp} HP left.`,
        );
        break;
      }
      case 'drain': {
        const before = me.hp;
        me.hp = Math.min(me.max_hp, me.hp + ability.value);
        if (isUntouchable(foe)) {
          events.push(
            `${card.emoji} ${me.name} uses ${ability.name}. ${foe.name} is Untouchable and takes no damage. ${me.name} heals ${me.hp - before} HP. ${foe.name} has ${foe.hp} HP left.`,
          );
        } else {
          const { dealt, blocked } = hit(foe, ability.value, card);
          let line = `${card.emoji} ${me.name} uses ${ability.name} for ${dealt} damage`;
          if (blocked > 0) line += ` (${blocked} blocked by shield)`;
          line += ` and heals ${me.hp - before} HP. ${foe.name} has ${foe.hp} HP left.`;
          events.push(line);
        }
        break;
      }
      case 'untouchable': {
        // Passive: the band cards are always Untouchable. Using the ability is a taunt.
        events.push(
          `${card.emoji} ${me.name} uses ${ability.name}. No attack or ability can hurt or stop ${me.name}!`,
        );
        break;
      }
      default:
        throw new Error(`Unknown ability type: ${ability.type}`);
    }
  } else if (typeof action === 'string' && action.startsWith('move:')) {
    // Named moves (the four Untouchable band cards). Either move can be used on every turn.
    const moveId = action.slice('move:'.length);
    const move = getCardMove(card, moveId);
    if (!move) {
      return { ok: false, error: `${card.name} has no move "${moveId}".`, events, battle };
    }
    if (move.type === 'heal-foe') {
      const heal = Number.isFinite(move.heal) ? move.heal : 0;
      const healed = healSide(foe, heal);
      events.push(
        `${card.emoji} ${me.name} uses ${move.name}. It heals ${foe.name} for ${healed} HP! ${foe.name} has ${foe.hp} HP left.`,
      );
    } else if (move.type === 'strike') {
      const bonus = Number.isFinite(move.bonus) ? move.bonus : 0;
      const raw = card.attack + bonus + (Number.isFinite(me.boost) ? me.boost : 0);
      const hadBoost = me.boost;
      me.boost = 0;
      if (isUntouchable(foe)) {
        events.push(
          `${card.emoji} ${me.name} uses ${move.name} for ${raw} damage. ${foe.name} is Untouchable and takes no damage. ${foe.name} has ${foe.hp} HP left.`,
        );
      } else {
        const { dealt, blocked } = hit(foe, raw, card);
        let line = `${card.emoji} ${me.name} uses ${move.name} with ${card.name} for ${dealt} damage`;
        if (hadBoost > 0) line += ` (includes +${hadBoost} boost)`;
        if (bonus > 0) line += ` (includes +${bonus} move bonus)`;
        if (blocked > 0) line += ` (${blocked} blocked by shield)`;
        line += `. ${foe.name} has ${foe.hp} HP left.`;
        events.push(line);
      }
    } else if (move.type === 'power-up') {
      const boost = Number.isFinite(move.boost) ? move.boost : 0;
      const heal = Number.isFinite(move.heal) ? move.heal : 0;
      me.boost = (Number.isFinite(me.boost) ? me.boost : 0) + boost;
      const before = me.hp;
      me.hp = Math.min(me.max_hp, me.hp + heal);
      events.push(
        `${card.emoji} ${me.name} uses ${move.name}. Next attack deals +${me.boost} damage and heals ${me.hp - before} HP. ${me.name} has ${me.hp} HP.`,
      );
    } else {
      return { ok: false, error: `Unknown move type: ${move.type}`, events, battle };
    }
  } else if (action === 'pass') {
    events.push(`${card.emoji} ${me.name} passes the turn.`);
  } else {
    return { ok: false, error: `Unknown action: ${action}`, events, battle };
  }

  battle.turns = (Number.isFinite(battle.turns) ? battle.turns : 0) + 1;
  if (foe.hp <= 0) {
    battle.status = 'finished';
    battle.winner_id = uid;
    events.push(`🏆 ${me.name} wins the battle!`);
  } else if (battle.turns >= MAX_BATTLE_TURNS) {
    battle.status = 'finished';
    battle.winner_id = null;
    events.push(`⚖️ The battle reached the move limit of ${MAX_BATTLE_TURNS} moves. It is a draw!`);
  } else if (!keepsTurn) {
    advanceTurn(battle, events);
  }

  battle.log.push(...events);
  if (battle.log.length > 30) battle.log = battle.log.slice(-30);
  return { ok: true, events, battle };
}

/** Check a slot of a battle without changing it. Used for tests and previews. */
export function canAct(battle, userId) {
  return battle.status === 'active' && battle.turn === String(userId);
}
