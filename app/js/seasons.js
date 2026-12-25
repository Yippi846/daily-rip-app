// Monthly season rules for Daily Rip. Pure functions shared by the app and the
// online service. No DOM and no storage.
//
// A season is one calendar month in UTC. Season 1 is December 2026. The season
// rolls over by itself on the 1st at 00:00 UTC. The number goes up by one each
// month and the name follows a simple 12-name cycle.
//
// Only wins and losses earned in a season are counted in its leaderboard.

import { SEASON_CROWN_CARD_ID, SEASON_REWARD_CARD_IDS, getCard } from './cards.js';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const SEASON_EPOCH_YEAR = 2026;
export const SEASON_EPOCH_MONTH = 11; // December (zero-based)
export const SEASON_REWARD_PLACES = 3;
export const MAX_SEASON_HISTORY = 12;

// Season names cycle in order, starting with Season 1.
export const SEASON_NAMES = [
  'Frostfall',
  'Emberrise',
  'Bloomtide',
  'Brightwind',
  'Suncrest',
  'Goldheat',
  'Harvesttide',
  'Duskmere',
  'Rainfall',
  'Frostveil',
  'Longnight',
  'Starlight',
];

function monthKey(year, month) {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

function toTime(now) {
  if (now instanceof Date) return now.getTime();
  const value = Number(now);
  return Number.isFinite(value) ? value : Date.now();
}

/**
 * The season for a moment in time. Returns:
 * { key, number, name, startsAt, endsAt, daysLeft, endsInText }.
 * `key` is the UTC month `YYYY-MM`, e.g. `2026-12`.
 */
export function seasonForTime(now = Date.now()) {
  const time = toTime(now);
  const date = new Date(time);
  let year = date.getUTCFullYear();
  let month = date.getUTCMonth();
  let number = (year - SEASON_EPOCH_YEAR) * 12 + (month - SEASON_EPOCH_MONTH) + 1;
  if (number < 1) {
    // Before Season 1, show Season 1 so the app still has a safe display value.
    number = 1;
    year = SEASON_EPOCH_YEAR;
    month = SEASON_EPOCH_MONTH;
  }
  const startsAt = Date.UTC(year, month, 1);
  const endsAt = Date.UTC(year, month + 1, 1);
  const daysLeft = Math.max(0, Math.ceil((endsAt - time) / DAY_MS));
  const name = SEASON_NAMES[(number - 1) % SEASON_NAMES.length];
  return {
    key: monthKey(year, month),
    number,
    name,
    startsAt,
    endsAt,
    daysLeft,
    endsInText: `Season ${number} ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
  };
}

/** A season by its number (1 = December 2026). */
export function seasonForNumber(number) {
  const n = Math.max(1, Math.floor(Number(number) || 1));
  const offset = n - 1;
  const year = SEASON_EPOCH_YEAR + Math.floor((SEASON_EPOCH_MONTH + offset) / 12);
  const month = (SEASON_EPOCH_MONTH + offset) % 12;
  const startsAt = Date.UTC(year, month, 1);
  const endsAt = Date.UTC(year, month + 1, 1);
  return {
    key: monthKey(year, month),
    number: n,
    name: SEASON_NAMES[offset % SEASON_NAMES.length],
    startsAt,
    endsAt,
  };
}

export function seasonLabel(season) {
  if (!season) return '';
  return `Season ${season.number} · ${season.name}`;
}

/** Text for the Ranks header, e.g. "Season 1 ends in 7 days". */
export function seasonEndsText(season) {
  if (!season) return '';
  const days = Math.max(0, Math.floor(Number(season.daysLeft) || 0));
  return `Season ${season.number} ends in ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** The award card for every season place. One shared card with a TOP 3 marker. */
export const SEASON_REWARD_CARD = SEASON_CROWN_CARD_ID;
export const SEASON_REWARD_CARD_NAME = getCard(SEASON_CROWN_CARD_ID)?.name || 'Season Crown';

export function seasonRewardPlaceLabel(place) {
  const n = Math.floor(Number(place) || 0);
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function isSeasonRewardCardId(cardId) {
  return SEASON_REWARD_CARD_IDS.includes(cardId);
}

/** Clean a saved seasons map: only valid month keys with positive counts. */
export function normalizeSeasons(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const wins = Math.max(0, Math.floor(Number(value.wins) || 0));
    const losses = Math.max(0, Math.floor(Number(value.losses) || 0));
    if (wins > 0 || losses > 0) out[key] = { wins, losses };
  }
  return out;
}

/** One player's wins and losses for a season key. Missing means 0 and 0. */
export function seasonRecordFor(raw, seasonKey) {
  const seasons = raw && typeof raw === 'object' ? raw.seasons || raw : raw;
  const row = seasons && typeof seasons === 'object' && !Array.isArray(seasons) ? seasons[seasonKey] : null;
  const wins = Math.max(0, Math.floor(Number(row && row.wins) || 0));
  const losses = Math.max(0, Math.floor(Number(row && row.losses) || 0));
  return { wins, losses };
}

/** Combine two season maps without losing progress from either side. */
export function mergeSeasons(leftRaw, rightRaw) {
  const left = normalizeSeasons(leftRaw);
  const right = normalizeSeasons(rightRaw);
  const out = {};
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    out[key] = {
      wins: Math.max(left[key]?.wins || 0, right[key]?.wins || 0),
      losses: Math.max(left[key]?.losses || 0, right[key]?.losses || 0),
    };
  }
  return out;
}

function count(value) {
  const n = Math.floor(Number(value) || 0);
  return n > 0 ? n : 0;
}

function compareSeasonWinners(a, b) {
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (a.losses !== b.losses) return a.losses - b.losses;
  const byName = String(a.name || '').localeCompare(String(b.name || ''));
  if (byName !== 0) return byName;
  return String(a.nameKey || '').localeCompare(String(b.nameKey || ''));
}

/**
 * Rank the players of one finished season. Players with no wins are left out,
 * so an empty season has no winners. Returns the top `places` rows with their
 * place (1, 2, 3). Keys stay internal to the server and are never sent as-is.
 */
export function seasonWinners(players, seasonKey, places = SEASON_REWARD_PLACES) {
  const limit = Math.max(0, Math.floor(Number(places) || 0));
  const rows = (Array.isArray(players) ? players : [])
    .filter((player) => player && typeof player.name === 'string')
    .map((player) => {
      const rec = seasonRecordFor(player.seasons || {}, seasonKey);
      return {
        nameKey: String(player.nameKey ?? ''),
        name: player.name,
        wins: rec.wins,
        losses: rec.losses,
      };
    })
    .filter((player) => player.wins > 0)
    .sort(compareSeasonWinners)
    .slice(0, limit);
  return rows.map((player, index) => ({ ...player, place: index + 1 }));
}
