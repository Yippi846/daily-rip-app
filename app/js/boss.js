// Weekly boss rules for Daily Rip. Pure functions shared by the app and the
// online service (Cloudflare Worker + D1, see online-core.js). No DOM and no
// storage here.
//
// One boss per UTC week: Monday 00:00 UTC to Sunday 23:59:59 UTC. The boss is
// picked from the high tiers (Divine, Celestial, Ancient, Mythic), so the
// creature changes every week for 420 weeks in a row. Every player fights the
// same shared boss: all damage goes to one shared HP pool. When the HP pool
// hits 0, or when the week ends, the week closes.

import { BOSS_CROWN_CARD_ID, CARDS, getCard } from './cards.js';
import { MAX_BATTLE_TURNS, applyAction, createBattle } from './game.js';
import { chooseAiAction } from './ai.js';
import { ASCEND_STAGE, evolvedImage } from './upgrade.js';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const BOSS_WEEK_MS = 7 * DAY_MS;
// Monday 21 December 2026, 00:00 UTC. Weeks are counted from here.
export const BOSS_WEEK_EPOCH = Date.UTC(2026, 11, 21);
export const BOSS_TIERS = ['divine', 'celestial', 'ancient', 'mythic'];
function bossPool() {
  return CARDS.filter((card) => BOSS_TIERS.includes(card.rarity));
}
// Kept for tests and tools that read the pool directly. Internal code calls
// bossPool() so the Worker can fill the card list at startup.
export const BOSS_POOL = bossPool();
export const BOSS_MAX_HP = 2500;
export const BOSS_TEAM_SIZE = 3;
// Free tries per player per UTC day, plus up to 5 more bought with coins.
export const BOSS_FREE_TRIES = 5;
export const BOSS_EXTRA_TRY_COST = 50;
export const BOSS_EXTRA_TRY_MAX = 5;
export const BOSS_FIGHT_COOLDOWN_MS = 5 * 1000;
// Rewards paid once per player when the week closes.
export const BOSS_JOIN_COINS = 25;
export const BOSS_PLACE_COINS = [300, 150, 75];
export const BOSS_REWARD_PLACES = 3;
export const BOSS_REWARD_CARD = BOSS_CROWN_CARD_ID;
export const BOSS_REWARD_CARD_NAME = getCard(BOSS_CROWN_CARD_ID)?.name || 'Boss Crown';
export const BOSS_MAX_PAST_WEEKS = 12;
export const BOSS_MAX_FIGHT_ID = 80;

const BOSS_TITLES = [
  'the Devourer',
  'the Worldbreaker',
  'the Stormbringer',
  'the Gilded Tyrant',
  'the Night Maw',
  'the Titan',
  'the Star Eater',
  'the Eternal',
];

function toTime(now) {
  if (now instanceof Date) return now.getTime();
  const value = Number(now);
  return Number.isFinite(value) ? value : Date.now();
}

/**
 * The UTC week for a moment in time. Returns:
 * { key, index, startsAt, endsAt, daysLeft, endsInText }.
 * `key` is the Monday date in UTC, e.g. `2026-12-21`.
 */
export function weekForTime(now = Date.now()) {
  const time = toTime(now);
  const day = Math.floor(time / DAY_MS) * DAY_MS;
  const index = Math.floor((day - BOSS_WEEK_EPOCH) / BOSS_WEEK_MS);
  const startsAt = BOSS_WEEK_EPOCH + index * BOSS_WEEK_MS;
  const endsAt = startsAt + BOSS_WEEK_MS;
  const daysLeft = Math.max(0, Math.ceil((endsAt - time) / DAY_MS));
  return {
    key: new Date(startsAt).toISOString().slice(0, 10),
    index,
    startsAt,
    endsAt,
    daysLeft,
    endsInText: `Week ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
  };
}

/**
 * The boss for the week of `now`. It has its own name, look (Ascended art) and
 * two named moves. The same week always gives the same boss on every device.
 */
export function bossForWeek(now = Date.now()) {
  const week = weekForTime(now);
  const pool = bossPool();
  const size = pool.length;
  const poolIndex = ((week.index % size) + size) % size;
  const base = pool[poolIndex];
  const titleIndex = ((week.index % BOSS_TITLES.length) + BOSS_TITLES.length) % BOSS_TITLES.length;
  const title = BOSS_TITLES[titleIndex];
  const species = base.name.split(' ')[0];
  const attack = Math.max(20, base.attack + 9);
  const strikeBonus = 7 + (poolIndex % 3) * 2;
  const boost = 6 + (poolIndex % 2) * 2;
  const boss = {
    id: `boss-${base.id}`,
    cardId: base.id,
    baseName: base.name,
    name: `${base.name} ${title}`,
    title,
    emoji: base.emoji,
    rarity: base.rarity,
    attack,
    health: BOSS_MAX_HP,
    image: evolvedImage(base.id, ASCEND_STAGE),
    isBoss: true,
    ability: {
      name: 'Colossal',
      type: 'boost',
      value: boost,
      text: `Next attack deals +${boost} damage.`,
    },
    moves: [
      {
        id: 'boss-strike',
        name: `${species} Strike`,
        type: 'strike',
        icon: '💥',
        bonus: strikeBonus,
        text: `Hits hard. Deals ${attack + strikeBonus} damage.`,
      },
      {
        id: 'boss-roar',
        name: `${species} Roar`,
        type: 'power-up',
        icon: '📣',
        boost,
        heal: 0,
        text: `Next attack deals +${boost} damage.`,
      },
    ],
  };
  return { week, boss };
}

function switchSide(role, name, entry) {
  return {
    user_id: role,
    name,
    card_id: entry.cardId,
    card: { ...entry.card },
    hp: entry.card.health,
    max_hp: entry.card.health,
    boost: 0,
    shield: 0,
    skip: false,
    ability_used: false,
  };
}

function bossEntries(team) {
  return (Array.isArray(team) ? team : []).map((entry) => {
    const cardId = typeof entry === 'string' ? entry : entry && (entry.cardId || entry.id);
    const card = entry && entry.card && entry.card.id === cardId ? entry.card : getCard(cardId);
    if (!card) throw new Error('Unknown card in boss fight');
    return { cardId, card };
  });
}

/**
 * Simulate one boss fight: the player's team of 3 cards (in order) against the
 * shared boss at `bossHp`. The normal battle rules and the normal computer
 * moves for the player's cards are used. The boss uses its own named moves.
 * Card 1 starts; when it is knocked out the next card comes in at full health.
 * The boss keeps its HP from card to card and from fight to fight.
 * Returns the steps for the replay and the total damage dealt to the boss.
 */
export function simulateBossFight({
  team,
  boss,
  bossHp,
  playerName = 'You',
  now = Date.now(),
  rng = Math.random,
} = {}) {
  const entries = bossEntries(team);
  const startHp = Math.max(1, Math.floor(Number(bossHp) || 0));
  const maxHp = Math.max(startHp, Math.floor(Number(boss.health) || startHp));
  const bossCard = { ...boss, health: startHp };
  const steps = [];
  const log = [];
  const duels = [];
  let index = 0;
  let turn = 'player';
  let bossHpNow = startHp;
  let winner = null;
  let guard = 0;
  const maxTurns = MAX_BATTLE_TURNS * Math.max(1, entries.length) + 30;

  while (!winner && index < entries.length && guard < maxTurns) {
    const entry = entries[index];
    const bout = createBattle({
      id: `boss-${now}-${duels.length}`,
      channelId: null,
      challenger: { userId: 'player', name: playerName, card: entry.card },
      opponent: { userId: 'boss', name: boss.name, card: bossCard },
      now: new Date(now),
    });
    bout.players.boss.max_hp = maxHp;
    bout.players.boss.hp = bossHpNow;
    bout.turn = turn;
    let boutDone = false;

    while (!boutDone && !winner && guard < maxTurns) {
      const actor = bout.turn;
      const foe = actor === 'boss' ? 'player' : 'boss';
      let action =
        actor === 'boss'
          ? chooseAiAction(bout, 'boss', 'hard', rng)
          : chooseAiAction(bout, 'player', 'normal', rng);
      let result = applyAction(bout, actor, action);
      if (!result.ok) {
        action = 'attack';
        result = applyAction(bout, actor, action);
      }
      guard += 1;
      // The normal battle win/draw lines are replaced by the boss lines below.
      const events = result.events.filter(
        (line) => !String(line).startsWith('🏆 ') && !String(line).startsWith('⚖️ '),
      );
      bossHpNow = bout.players.boss.hp;
      const players = clone(bout.players);
      const foeSide = bout.players[foe];

      if (foeSide.hp <= 0) {
        if (foe === 'boss') {
          winner = 'player';
          duels.push({
            winnerRole: 'player',
            winnerName: playerName,
            winnerCardId: entry.cardId,
            winnerCardName: entry.card.name,
            loserRole: 'boss',
            loserName: boss.name,
            loserCardId: boss.id,
            loserCardName: boss.name,
          });
          events.push(
            `💥 ${boss.emoji} ${boss.name} is defeated! ${entry.card.emoji} ${entry.card.name} lands the final blow.`,
          );
          events.push(`🎉 ${playerName}'s team wins the boss fight!`);
          steps.push({ actor, action, events, turn: bout.turn, status: 'finished', winner: 'player', players });
          log.push(...events);
          boutDone = true;
        } else {
          duels.push({
            winnerRole: 'boss',
            winnerName: boss.name,
            winnerCardId: boss.id,
            winnerCardName: boss.name,
            loserRole: 'player',
            loserName: playerName,
            loserCardId: entry.cardId,
            loserCardName: entry.card.name,
          });
          events.push(
            `💥 ${entry.card.emoji} ${entry.card.name} is knocked out! ${boss.emoji} ${boss.name} has ${bossHpNow} HP left.`,
          );
          index += 1;
          if (index >= entries.length) {
            winner = 'boss';
            events.push(`🛡️ ${boss.emoji} ${boss.name} wins the fight! Your team is out.`);
            steps.push({ actor, action, events, turn: bout.turn, status: 'finished', winner: 'boss', players });
            log.push(...events);
            boutDone = true;
          } else {
            const nextEntry = entries[index];
            events.push(`➡️ ${playerName} sends in ${nextEntry.card.emoji} ${nextEntry.card.name}!`);
            steps.push({ actor, action, events, turn: 'player', status: 'active', winner: null, players });
            log.push(...events);
            const nextPlayers = clone(players);
            nextPlayers.player = switchSide('player', playerName, nextEntry);
            nextPlayers.boss.max_hp = maxHp;
            steps.push({
              actor: null,
              action: 'switch',
              events: [],
              turn: 'player',
              status: 'active',
              winner: null,
              players: nextPlayers,
            });
            turn = 'player';
            boutDone = true;
          }
        }
      } else if (bout.turns >= MAX_BATTLE_TURNS) {
        events.push(
          `⚖️ The boss fight reached the move limit of ${MAX_BATTLE_TURNS} moves. The fight ends.`,
        );
        steps.push({ actor, action, events, turn: bout.turn, status: 'finished', winner: null, players });
        log.push(...events);
        winner = 'draw';
        boutDone = true;
      } else {
        steps.push({ actor, action, events, turn: bout.turn, status: 'active', winner: null, players });
        log.push(...events);
      }
    }
  }

  return {
    steps,
    log,
    duels,
    winner: winner === 'draw' ? null : winner,
    draw: winner === 'draw',
    damage: Math.max(0, Math.min(startHp, startHp - bossHpNow)),
    bossHp: bossHpNow,
    bossMaxHp: maxHp,
    team: entries.map((entry) => entry.cardId),
    finishedAt: now,
  };
}

function compareBossRows(a, b) {
  if (b.damage !== a.damage) return b.damage - a.damage;
  if (b.best !== a.best) return b.best - a.best;
  const byName = String(a.name || '').localeCompare(String(b.name || ''));
  if (byName !== 0) return byName;
  return String(a.nameKey || '').localeCompare(String(b.nameKey || ''));
}

/**
 * Rank the players who joined a boss week and work out their one-time rewards.
 * The top damage dealer gets the Boss Crown card; the top 3 get extra coins;
 * everyone who joined gets the small join reward. Players who never joined are
 * left out. Keys stay internal to the server and are never sent as-is.
 */
export function bossRewardsFor(rows, places = BOSS_REWARD_PLACES) {
  const limit = Math.max(0, Math.floor(Number(places) || 0));
  const joined = (Array.isArray(rows) ? rows : [])
    .filter((row) => row && typeof row.name === 'string' && row.name)
    .map((row) => ({
      nameKey: String(row.nameKey ?? ''),
      name: row.name,
      damage: Math.max(0, Math.floor(Number(row.damage) || 0)),
      best: Math.max(0, Math.floor(Number(row.best) || 0)),
      fights: Math.max(0, Math.floor(Number(row.fights) || 0)),
    }))
    .filter((row) => row.damage > 0 || row.fights > 0)
    .sort(compareBossRows);
  return joined.map((row, index) => {
    const place = index + 1;
    const top = place <= limit;
    return {
      ...row,
      place,
      coins: BOSS_JOIN_COINS + (top ? BOSS_PLACE_COINS[place - 1] || 0 : 0),
      cardId: place === 1 ? BOSS_CROWN_CARD_ID : null,
    };
  });
}

/** The public reward card details for the Boss tab. */
export function bossRewardCard() {
  const card = getCard(BOSS_CROWN_CARD_ID);
  return card ? { ...card } : null;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
