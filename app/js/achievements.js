// Achievements: small badges a player earns and keeps.
// The server checks these on each account save and stores earned rows in D1.
// The app uses the same list to show progress, locked/earned state and dates.

import { NORMAL_CARDS, getCard } from './cards.js';

let normalIdsCache = null;
let normalIdsCount = -1;
function normalIds() {
  if (!normalIdsCache || normalIdsCount !== NORMAL_CARDS.length) {
    normalIdsCache = new Set(NORMAL_CARDS.map((card) => card.id));
    normalIdsCount = NORMAL_CARDS.length;
  }
  return normalIdsCache;
}

export const ACHIEVEMENTS = [
  {
    id: 'wins-10',
    name: 'Ten Wins',
    description: 'Win 10 battles.',
    icon: '🏅',
    metric: 'wins',
    target: 10,
    unit: 'wins',
  },
  {
    id: 'wins-50',
    name: 'Fifty Wins',
    description: 'Win 50 battles.',
    icon: '🎖️',
    metric: 'wins',
    target: 50,
    unit: 'wins',
  },
  {
    id: 'wins-100',
    name: 'Hundred Wins',
    description: 'Win 100 battles.',
    icon: '💯',
    metric: 'wins',
    target: 100,
    unit: 'wins',
  },
  {
    id: 'wins-500',
    name: 'Five Hundred Wins',
    description: 'Win 500 battles.',
    icon: '🏆',
    metric: 'wins',
    target: 500,
    unit: 'wins',
  },
  {
    id: 'battles-50',
    name: 'Battler',
    description: 'Play 50 battles.',
    icon: '⚔️',
    metric: 'battles',
    target: 50,
    unit: 'battles',
  },
  {
    id: 'first-rip',
    name: 'First Rip',
    description: 'Open your first pack.',
    icon: '🎁',
    metric: 'firstRip',
    target: 1,
    unit: 'rip',
  },
  {
    id: 'rip-all',
    name: 'Rip All',
    description: 'Use Rip all once.',
    icon: '⚡',
    metric: 'ripAll',
    target: 1,
    unit: '',
  },
  {
    id: 'streak-7',
    name: 'Week Streak',
    description: 'Reach a 7-day login streak.',
    icon: '🔥',
    metric: 'streak',
    target: 7,
    unit: 'days',
  },
  {
    id: 'streak-30',
    name: 'Month Streak',
    description: 'Reach a 30-day login streak.',
    icon: '🌟',
    metric: 'streak',
    target: 30,
    unit: 'days',
  },
  {
    id: 'first-evolved',
    name: 'New Form',
    description: 'Evolve a card once.',
    icon: '✨',
    metric: 'evolved',
    target: 1,
    unit: 'card',
  },
  {
    id: 'stage-3',
    name: 'Final Form',
    description: 'Get a card to stage 3.',
    icon: '👑',
    metric: 'stage3',
    target: 1,
    unit: 'card',
  },
  {
    id: 'ascended',
    name: 'Ascended',
    description: 'Ascend a Stage 3 card to Ascended.',
    icon: '🌟',
    metric: 'ascended',
    target: 1,
    unit: 'card',
  },
  {
    id: 'level-5',
    name: 'Max Level',
    description: 'Get a card to level 5.',
    icon: '⬆️',
    metric: 'level5',
    target: 1,
    unit: 'card',
  },
  {
    id: 'coins-2500',
    name: 'Coin Collector',
    description: 'Earn 2,500 coins.',
    icon: '🪙',
    metric: 'coins',
    target: 2500,
    unit: 'coins',
  },
  {
    id: 'cards-50',
    name: 'Small Binder',
    description: 'Own 50 different cards.',
    icon: '🃏',
    metric: 'cards',
    target: 50,
    unit: 'cards',
  },
  {
    id: 'cards-150',
    name: 'Big Binder',
    description: 'Own 150 different cards.',
    icon: '🗂️',
    metric: 'cards',
    target: 150,
    unit: 'cards',
  },
  {
    id: 'cards-300',
    name: 'Huge Binder',
    description: 'Own 300 different cards.',
    icon: '📚',
    metric: 'cards',
    target: 300,
    unit: 'cards',
  },
  {
    id: 'cards-500',
    name: 'Full Binder',
    description: 'Own all 3080 cards.',
    icon: '🗃️',
    metric: 'cards',
    target: 3080,
    unit: 'cards',
  },
  {
    id: 'first-trade',
    name: 'First Trade',
    description: 'Finish your first trade.',
    icon: '🔁',
    metric: 'trade',
    target: 1,
    unit: 'trade',
  },
  {
    id: 'online-win',
    name: 'Online Winner',
    description: 'Win your first online battle.',
    icon: '🌐',
    metric: 'onlineWin',
    target: 1,
    unit: 'win',
  },
  {
    id: 'all-dailies',
    name: 'Daily Sweep',
    description: 'Claim all 3 daily quests in one day.',
    icon: '🎯',
    metric: 'daily',
    target: 3,
    unit: 'quests',
  },
  {
    id: 'legendary-pull',
    name: 'Legendary Pull',
    description: 'Pull a Legendary card.',
    icon: '🌠',
    metric: 'legendary',
    target: 1,
    unit: 'card',
  },
  {
    id: 'mythic-pull',
    name: 'Mythic Pull',
    description: 'Pull a Mythic card.',
    icon: '💠',
    metric: 'mythic',
    target: 1,
    unit: 'card',
  },
  {
    id: 'celestial-pull',
    name: 'Celestial Pull',
    description: 'Pull a Celestial card.',
    icon: '🌌',
    metric: 'celestial',
    target: 1,
    unit: 'card',
  },
  {
    id: 'divine-pull',
    name: 'Divine Pull',
    description: 'Pull a Divine card.',
    icon: '✨',
    metric: 'divine',
    target: 1,
    unit: 'card',
  },
  {
    id: 'losses-100',
    name: 'Character Builder',
    description: 'Lose 100 battles.',
    icon: '😅',
    metric: 'losses',
    target: 100,
    unit: 'losses',
  },
];

export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map((achievement) => achievement.id);

/**
 * Current progress numbers for every achievement. Profile fields come from the
 * merged account save; facts come from server tables (login streak and today's
 * claimed daily quests). Works on old saves with no new fields.
 */
export function achievementValues(profile, facts = {}) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const collection = p.collection && typeof p.collection === 'object' ? p.collection : {};
  let cards = 0;
  let legendary = 0;
  let mythic = 0;
  let celestial = 0;
  let divine = 0;
  for (const [id, qty] of Object.entries(collection)) {
    if (!(Number(qty) > 0) || !normalIds().has(id)) continue;
    cards += 1;
    const card = getCard(id);
    if (card && card.rarity === 'legendary') legendary = 1;
    if (card && card.rarity === 'mythic') mythic = 1;
    if (card && card.rarity === 'celestial') celestial = 1;
    if (card && card.rarity === 'divine') divine = 1;
  }
  let level5 = 0;
  for (const value of Object.values(p.levels && typeof p.levels === 'object' ? p.levels : {})) {
    if (Number(value) >= 5) level5 = 1;
  }
  let evolved = 0;
  let stage3 = 0;
  let ascended = 0;
  for (const value of Object.values(p.evolved && typeof p.evolved === 'object' ? p.evolved : {})) {
    const stage = Number(value) || 0;
    if (stage > 1) evolved = 1;
    if (stage >= 3) stage3 = 1;
    if (stage >= 4) ascended = 1;
  }
  const record = p.record && typeof p.record === 'object' ? p.record : {};
  const wins = Math.max(0, Math.floor(Number(record.wins) || 0));
  const losses = Math.max(0, Math.floor(Number(record.losses) || 0));
  const traded = p.traded && typeof p.traded === 'object' ? p.traded : {};
  return {
    wins,
    losses,
    battles: wins + losses,
    firstRip: p.lastRipDay ? 1 : 0,
    ripAll: p.ripAllUsed ? 1 : 0,
    streak: Math.max(0, Math.floor(Number(facts.streak) || 0)),
    evolved,
    stage3,
    ascended,
    level5,
    coins: Math.max(0, Math.floor(Number(p.coinsEarned) || 0)),
    cards,
    trade: Object.keys(traded).length > 0 ? 1 : 0,
    onlineWin: Math.max(0, Math.floor(Number(p.onlineWins) || 0)) > 0 ? 1 : 0,
    daily: Math.max(0, Math.min(3, Math.floor(Number(facts.dailyClaimed) || 0))),
    legendary,
    mythic,
    celestial,
    divine,
  };
}

/** Turn server earned rows into a map of id -> earned time. */
export function earnedMap(earnedRows) {
  const map = new Map();
  if (!Array.isArray(earnedRows)) return map;
  for (const row of earnedRows) {
    if (!row || typeof row !== 'object') continue;
    const id = String(row.id ?? '');
    const earnedAt = Math.floor(Number(row.earnedAt));
    if (!ACHIEVEMENT_IDS.includes(id) || !Number.isFinite(earnedAt) || earnedAt <= 0) continue;
    map.set(id, earnedAt);
  }
  return map;
}

/** All achievements with value, text, earned flag and earned date (when earned). */
export function achievementRows(profile, facts = {}, earnedRows = []) {
  const values = achievementValues(profile, facts);
  const earned = earnedMap(earnedRows);
  return ACHIEVEMENTS.map((achievement) => {
    const raw = Math.max(0, Math.floor(Number(values[achievement.metric]) || 0));
    const value = Math.min(raw, achievement.target);
    const earnedAt = earned.get(achievement.id) ?? null;
    return {
      ...achievement,
      value,
      progressText: `${value.toLocaleString('en-US')} / ${achievement.target.toLocaleString('en-US')}${achievement.unit ? ` ${achievement.unit}` : ''}`,
      earned: earnedAt !== null,
      earnedAt,
    };
  });
}

/** Achievement ids that are complete now and were not earned before. */
export function newlyEarned(profile, facts = {}, earnedRows = []) {
  const values = achievementValues(profile, facts);
  const earned = earnedMap(earnedRows);
  const out = [];
  for (const achievement of ACHIEVEMENTS) {
    if (earned.has(achievement.id)) continue;
    const value = Math.floor(Number(values[achievement.metric]) || 0);
    if (value >= achievement.target) out.push(achievement.id);
  }
  return out;
}

/** A simple date text for an earned time, like "Dec 25, 2026". */
export function formatEarnedDate(earnedAt) {
  const date = new Date(Number(earnedAt));
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
