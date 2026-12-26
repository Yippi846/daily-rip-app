// Leaderboard rules. Pure functions shared by the app and the online service.
// All numbers come from the saved progress: wins and losses, unique normal
// cards owned, and the total power (attack + health) of those cards.
// Special cards (Sushi the Loser and the four band cards) never count.

import { NORMAL_CARD_COUNT, NORMAL_CARDS } from './cards.js';
import { statsAt, upgradesFor } from './upgrade.js';
import { seasonRecordFor } from './seasons.js';

// Top players shown on each board.
export const LEADERBOARD_SIZE = 20;

// The boards on the Leaderboard tab. Labels are short for a phone screen.
export const LEADERBOARD_BOARDS = [
  {
    id: 'wins',
    label: 'Wins',
    title: 'Most wins',
    hint: 'Most battle wins. W-L shows wins and losses.',
    seasonHint: 'Most wins earned this season. W-L shows season wins and losses.',
  },
  {
    id: 'cards',
    label: 'Cards',
    title: 'Most cards',
    hint: 'Unique normal cards out of 3080. Special cards do not count.',
    seasonHint: 'Unique normal cards among players who won a battle this season. Special cards do not count.',
  },
  {
    id: 'power',
    label: 'Power',
    title: 'Total power',
    hint: 'Attack and health of each card you own, with upgrades and evolutions.',
    seasonHint: 'Card power among players who won a battle this season.',
  },
];

// How many normal cards are in the game (the 3080 collectable cards).
export const TOTAL_CARDS = NORMAL_CARD_COUNT;

function count(raw) {
  const n = Math.floor(Number(raw) || 0);
  return n > 0 ? n : 0;
}

function plainObject(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

/**
 * The numbers for one saved profile. Only the 3080 normal cards count:
 * Sushi the Loser and the band cards are skipped, also when a save has them.
 * Power uses each owned card once, at its current level and evolution stage.
 * Variants are borders only and never change the numbers. Duplicates do not
 * add power again.
 */
export function leaderboardStats(raw) {
  const profile = plainObject(raw);
  const record = plainObject(profile.record);
  const collection = plainObject(profile.collection);
  const levels = plainObject(profile.levels);
  const evolved = plainObject(profile.evolved);
  const upgrades = { collection, levels, evolved };

  let cards = 0;
  let power = 0;
  for (const card of NORMAL_CARDS) {
    if (count(collection[card.id]) <= 0) continue;
    cards += 1;
    const { level, stage } = upgradesFor(upgrades, card.id);
    const stats = statsAt(card, level, stage);
    power += stats.attack + stats.health;
  }

  return {
    wins: count(record.wins),
    losses: count(record.losses),
    cards,
    power,
  };
}

function metricValue(player, boardId) {
  if (boardId === 'cards') return player.cards;
  if (boardId === 'power') return player.power;
  return player.wins;
}

function comparePlayers(a, b, boardId) {
  const main = metricValue(b, boardId) - metricValue(a, boardId);
  if (main !== 0) return main;
  if (boardId === 'wins' && a.losses !== b.losses) return a.losses - b.losses;
  if (boardId === 'cards' && a.power !== b.power) return b.power - a.power;
  if (boardId === 'power' && a.cards !== b.cards) return b.cards - a.cards;
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return String(a.nameKey || '').localeCompare(String(b.nameKey || ''));
}

function publicRow(player, rank, meKey) {
  return {
    rank,
    name: player.name,
    wins: player.wins,
    losses: player.losses,
    cards: player.cards,
    power: player.power,
    me: player.nameKey === meKey,
  };
}

/**
 * Build every board from the player stats. Each board returns the top 20 and
 * the signed-in player's own row with its rank, also when that rank is outside
 * the top 20. Internal name keys are never put in the returned rows.
 */
export function buildLeaderboard(players, meKey = null, meName = null) {
  const list = (Array.isArray(players) ? players : [])
    .filter((player) => player && typeof player.name === 'string')
    .map((player) => ({
      nameKey: String(player.nameKey ?? ''),
      name: player.name,
      wins: count(player.wins),
      losses: count(player.losses),
      cards: Math.min(TOTAL_CARDS, count(player.cards)),
      power: count(player.power),
    }));

  const boards = LEADERBOARD_BOARDS.map((board) => {
    const ranked = list
      .slice()
      .sort((a, b) => comparePlayers(a, b, board.id))
      .map((player, index) => ({ player, rank: index + 1 }));
    const top = ranked
      .slice(0, LEADERBOARD_SIZE)
      .map(({ player, rank }) => publicRow(player, rank, meKey));
    const own = ranked.find(({ player }) => player.nameKey === meKey);
    const me = own
      ? publicRow(own.player, own.rank, meKey)
      : meKey
        ? {
            rank: null,
            name: meName || 'You',
            wins: 0,
            losses: 0,
            cards: 0,
            power: 0,
            me: true,
          }
        : null;
    return { id: board.id, top, me };
  });

  return { totalCards: TOTAL_CARDS, size: LEADERBOARD_SIZE, boards };
}


function seasonComparePlayers(a, b, boardId) {
  const main = metricValue(b, boardId) - metricValue(a, boardId);
  if (main !== 0) return main;
  // Seasonal cards and power boards break ties with this season's wins.
  if (boardId !== 'wins' && a.wins !== b.wins) return b.wins - a.wins;
  if (a.losses !== b.losses) return a.losses - b.losses;
  if (boardId === 'cards' && a.power !== b.power) return b.power - a.power;
  if (boardId === 'power' && a.cards !== b.cards) return b.cards - a.cards;
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return String(a.nameKey || '').localeCompare(String(b.nameKey || ''));
}

/**
 * Build the current-season boards. Only wins and losses earned in `seasonKey`
 * count. A player with no win this season is not ranked on any seasonal board.
 * Cards and power stay the player's current collection snapshot, shown only
 * once they have won at least one battle this season. Everything else matches
 * buildLeaderboard: top 20, own row outside the top 20, no internal keys.
 */
export function buildSeasonLeaderboard(players, meKey = null, meName = null, seasonKey = '') {
  const list = (Array.isArray(players) ? players : [])
    .filter((player) => player && typeof player.name === 'string')
    .map((player) => {
      const rec = seasonRecordFor(player.seasons || {}, seasonKey);
      return {
        nameKey: String(player.nameKey ?? ''),
        name: player.name,
        wins: rec.wins,
        losses: rec.losses,
        cards: Math.min(TOTAL_CARDS, count(player.cards)),
        power: count(player.power),
        qualified: rec.wins > 0,
      };
    });

  const boards = LEADERBOARD_BOARDS.map((board) => {
    const ranked = list
      .filter((player) => player.qualified)
      .sort((a, b) => seasonComparePlayers(a, b, board.id))
      .map((player, index) => ({ player, rank: index + 1 }));
    const top = ranked
      .slice(0, LEADERBOARD_SIZE)
      .map(({ player, rank }) => publicRow(player, rank, meKey));
    const own = ranked.find(({ player }) => player.nameKey === meKey);
    let me = null;
    if (own) {
      me = publicRow(own.player, own.rank, meKey);
    } else if (meKey) {
      const mine = list.find((player) => player.nameKey === meKey);
      me = {
        rank: null,
        name: mine ? mine.name : meName || 'You',
        wins: mine ? mine.wins : 0,
        losses: mine ? mine.losses : 0,
        cards: mine ? mine.cards : 0,
        power: mine ? mine.power : 0,
        me: true,
      };
    }
    return { id: board.id, top, me };
  });

  return { totalCards: TOTAL_CARDS, size: LEADERBOARD_SIZE, seasonKey, boards };
}
