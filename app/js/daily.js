// Daily quests and login streak rules. Pure functions shared by the app and
// the online service. Days roll over at 00:00 UTC, the same reset as the free rip.

export const DAILY_QUEST_COUNT = 3;

// The quest pool. Every account gets the same three quests each day, chosen by
// a simple turn of the list, so all five kinds of quest come around.
export const DAILY_QUEST_POOL = [
  { id: 'rip3', event: 'rip', target: 3, reward: 30, title: 'Rip 3 cards' },
  { id: 'win1', event: 'win_battle', target: 1, reward: 25, title: 'Win 1 battle against the computer' },
  { id: 'upgrade1', event: 'upgrade', target: 1, reward: 30, title: 'Upgrade a card once' },
  { id: 'online1', event: 'online_battle', target: 1, reward: 35, title: 'Play 1 online battle' },
  { id: 'trade1', event: 'trade', target: 1, reward: 30, title: 'Trade a card' },
];

// Login streak coin bonuses. Every day gives a small bonus. Day 7 and every
// 7 days after it give a bigger bonus. Day 30 and every 30 days after it give
// the biggest bonus.
export const STREAK_BASE_COINS = 5;
export const STREAK_DAY7_COINS = 25;
export const STREAK_DAY30_COINS = 100;

function pad2(value) {
  return String(value).padStart(2, '0');
}

/** UTC day number for a YYYY-MM-DD day string. */
export function dayNumber(day) {
  const text = String(day ?? '');
  const time = Date.parse(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(time)) return 0;
  return Math.floor(time / 86400000);
}

/** The UTC day before a YYYY-MM-DD day string. */
export function previousDay(day) {
  const time = Date.parse(`${String(day ?? '')}T00:00:00Z`);
  if (!Number.isFinite(time)) return null;
  const date = new Date(time - 86400000);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** The three quests for a UTC day. The same day gives the same quests to everyone. */
export function questsForDay(day) {
  const count = DAILY_QUEST_POOL.length;
  const start = ((dayNumber(day) % count) + count) % count;
  const out = [];
  for (let i = 0; i < DAILY_QUEST_COUNT; i += 1) {
    out.push(DAILY_QUEST_POOL[(start + i) % count]);
  }
  return out;
}

/** Find a quest from the pool by its id. Returns undefined for an unknown id. */
export function questById(id) {
  return DAILY_QUEST_POOL.find((quest) => quest.id === id);
}

/** Coin bonus for a streak day. */
export function streakBonus(streak) {
  const day = Math.floor(Number(streak) || 0);
  if (day <= 0) return 0;
  if (day % 30 === 0) return STREAK_DAY30_COINS;
  if (day % 7 === 0) return STREAK_DAY7_COINS;
  return STREAK_BASE_COINS;
}

/**
 * Work out the streak for a visit on `day`.
 * prev is { streak, lastDay } from the store, or null.
 * Returns { streak, bonus, newDay }. A second visit on the same day changes
 * nothing and gives no bonus. A missed day starts again at 1.
 */
export function nextStreak(prev, day) {
  if (prev && prev.lastDay === day) {
    return { streak: Math.max(1, Math.floor(Number(prev.streak) || 0)), bonus: 0, newDay: false };
  }
  let streak = 1;
  if (prev && prev.lastDay === previousDay(day)) {
    streak = Math.max(1, Math.floor(Number(prev.streak) || 0)) + 1;
  }
  return { streak, bonus: streakBonus(streak), newDay: true };
}

/** One quest with its progress for today. */
export function questView(quest, row) {
  const target = quest.target;
  const raw = Math.floor(Number(row && row.progress) || 0);
  const progress = Math.max(0, Math.min(target, raw));
  const claimed = Boolean(row && row.claimed);
  return {
    id: quest.id,
    event: quest.event,
    title: quest.title,
    target,
    reward: quest.reward,
    progress,
    claimed,
    done: progress >= target,
  };
}

/** Streak text for the screens, for example "Day 4 streak". */
export function streakLabel(count) {
  const day = Math.max(0, Math.floor(Number(count) || 0));
  return day > 0 ? `Day ${day} streak` : 'No streak yet';
}
