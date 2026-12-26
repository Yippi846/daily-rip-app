// Online play server logic for Daily Rip.
// One file used by the web worker (Cloudflare Worker + D1 database, see site/worker.js)
// and by Node tests (with the in-memory store below). No browser-only code here.
//
// Endpoints (all JSON, CORS open so the Windows and Android apps can call the site):
//   GET  /api/health
//   POST /api/account/signup            { name, password }       -> { ok, name, token, granted? }
//   POST /api/account/signin            { name, password }       -> { ok, name, token, granted? }
//   GET  /api/account?token=..          -> { ok, name }           (checks a saved session)
//   POST /api/account/signout           { token }                -> { ok }
//   POST /api/account/change-password   { token, currentPassword, newPassword } -> { ok, name }
//   GET  /api/progress?token=..         -> { ok, name, progress, updatedAt, achievements }
//   POST /api/progress                  { token, progress, reset? } -> { ok, name, progress, updatedAt, achievements, newAchievements }
//   POST /api/username                  { name }                 -> { ok, name, granted? }  (older apps, no password)
//   GET  /api/grant?name=..             -> { ok, cards }          (four band cards, Freddie_Mercury only)
//   POST /api/rooms                     { name }                 -> { code, token, role }
//   POST /api/rooms/join                { code, name }           -> { code, token, role }
//   GET  /api/rooms?code=..&token=..    room state for that player
//   POST /api/rooms/pick                { code, token, cardIds: [a, b, c] }  (3v3 team, in fight order)
//   POST /api/rooms/leave               { code, token }
//   POST /api/rooms/reward              { code, token }          -> reward, once, winner only
//   GET  /api/friends?token=..          -> { ok, friends, invites }
//   POST /api/friends/add               { token, name }          -> { ok, friend }
//   POST /api/friends/remove            { token, name }          -> { ok }
//   POST /api/friends/invite            { token, name }          -> room { code, token, role } for the host
//   GET  /api/lobbies                   -> { ok, lobbies }        (open public rooms)
//   POST /api/rooms { name, public: true } makes an open public lobby
//   GET  /api/trades?token=..           -> { ok, incoming, outgoing }  (card trade offers)
//   GET  /api/trades/friend?token=..&name=.. -> { ok, name, cards }  (a friend's collection)
//   POST /api/trades                    { token, name, giveCard, wantCard } -> offer
//   POST /api/trades/accept             { token, id }            -> swap the two cards
//   POST /api/trades/decline            { token, id }
//   POST /api/trades/cancel             { token, id }
//   GET  /api/gifts?token=..            -> { ok, received, sent }  (gift history)
//   POST /api/gifts                     { token, name, cardId, giftId } -> one card gift
//   GET  /api/daily?token=..            -> { ok, day, quests, streak }  (today's quests and streak)
//   POST /api/daily/visit               { token }                -> streak + daily quest state, once per day
//   POST /api/daily/event               { token, event, count? } -> add progress to today's quest for that event
//   POST /api/daily/claim               { token, questId }       -> { ok, reward, progress, quests } once only
//   POST /api/shop/pack                 { token, packId, purchaseId, count? } -> { ok, cost, cards, bestCard, progress }
//   POST /api/shop/variant              { token, cardId, style, purchaseId } -> { ok, cardId, style, cost, progress }
//   POST /api/shop/rips                 { token, purchaseId }    -> { ok, extraRips, cost, progress }
//   GET  /api/leaderboard?token=..      -> { ok, season, seasonalBoards, boards, pastSeasons }  (top 20 and own rank)

import {
  ALL_SPECIAL_CARD_IDS,
  BOSS_REWARD_CARD_IDS,
  CARDS,
  RARITIES,
  SEASON_CROWN_CARD_ID,
  SEASON_REWARD_CARD_IDS,
  SPECIAL_CARD_IDS,
  SUSHI_CARD_ID,
  SUSHI_USERNAME,
  getCard,
  isSpecialCard,
  setCatalog,
} from './cards.js';
import {
  BOSS_EXTRA_TRY_COST,
  BOSS_EXTRA_TRY_MAX,
  BOSS_FIGHT_COOLDOWN_MS,
  BOSS_FREE_TRIES,
  BOSS_JOIN_COINS,
  BOSS_MAX_FIGHT_ID,
  BOSS_MAX_HP,
  BOSS_MAX_PAST_WEEKS,
  BOSS_PLACE_COINS,
  BOSS_REWARD_CARD,
  BOSS_REWARD_PLACES,
  BOSS_TEAM_SIZE,
  bossForWeek,
  bossRewardCard,
  bossRewardsFor,
  simulateBossFight,
} from './boss.js';
import { BATTLE_REWARD, MAX_BATTLE_TURNS, applyAction, createBattle, dayKey } from './game.js';
import { chooseAiAction } from './ai.js';
import { collectionRows, mergeProfiles, normalizeProfile } from './profile.js';
import { MAX_LEVEL, MAX_STAGE, battleCard, canUpgrade, evolvedName, setEvolvedNames } from './upgrade.js';
import { EVOLVED_NAMES } from './evolved-names.js';
import { CARD_ROWS } from './cards-data.js';

// The online service runs on the Worker (no window), so it loads the full card
// list and the evolved names table here. Every getCard() and evolvedName() call
// below is synchronous.
setCatalog(CARD_ROWS);
setEvolvedNames(EVOLVED_NAMES);
import { DAILY_QUEST_COUNT, nextStreak, questsForDay, questView } from './daily.js';
import { newlyEarned } from './achievements.js';
import {
  SHOP_BULK_SIZES,
  SHOP_EXTRA_RIP_COST,
  bestShopCard,
  getShopPack,
  getShopVariant,
  normalizePurchaseId,
  normalizeVariantStyle,
  rollShopPack,
  shopBulkCost,
  shopBulkDiscount,
  variantRank,
} from './shop.js';
import { FUSION_COST, fuseCards, fusionFor, isFusionId, nicknameFor } from './fusion.js';
import { buildLeaderboard, buildSeasonLeaderboard, leaderboardStats } from './leaderboard.js';
import {
  MAX_SEASON_HISTORY,
  SEASON_REWARD_PLACES,
  seasonEndsText,
  seasonForNumber,
  seasonForTime,
  seasonWinners,
} from './seasons.js';

// The four special band cards belong to this username only.
export const SPECIAL_USERNAME = 'Freddie_Mercury';
export const SPECIAL_CARD_ID = SPECIAL_CARD_IDS[0];

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 16;
export const ROOM_CODE_LENGTH = 6;
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_TTL_MS = 10 * 60 * 1000;
export const AWAY_MS = 20 * 1000;
export const ONLINE_DIFFICULTY = 'normal';
export const MAX_BATTLE_STEPS = 160;
export const ROOM_OLD_MS = 24 * 60 * 60 * 1000;
export const ONLINE_WINDOW_MS = 30 * 1000;
export const MAX_FRIENDS = 50;
export const MAX_LOBBIES = 50;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;
export const PASSWORD_ITERATIONS = 100000;
export const SESSION_TOKEN_BYTES = 32;
// Sign-in sessions expire after 180 days. A new sign-in makes a new session.
export const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
// Sign-in limits: too many wrong passwords lock the account or the address for 15 minutes.
export const SIGNIN_WINDOW_MS = 15 * 60 * 1000;
export const SIGNIN_MAX_FAILURES = 10;
export const SIGNIN_MAX_IP_FAILURES = 30;
// A trade offer expires 24 hours after it is sent. One player can have at most
// 20 open offers out at a time.
export const TRADE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_OPEN_TRADES = 20;
// Account safety: Sushi can open at most 10 rips per day (UTC day). Computer
// battle rewards are paid by the server with a short gap between wins and
// hourly/daily caps, so an autoclicker cannot farm coins and rips.
export const SUSHI_DAILY_PULL_LIMIT = 10;
export const BATTLE_MIN_INTERVAL_MS = 10 * 1000;
export const BATTLE_HOURLY_CAP = 30;
export const BATTLE_DAILY_CAP = 100;
export const BATTLE_HOUR_MS = 60 * 60 * 1000;
export const BATTLE_REWARD_COINS = BATTLE_REWARD.coins;
export const BATTLE_REWARD_RIPS = BATTLE_REWARD.extraRips;

export const ERROR_MESSAGES = {
  offline: 'Online play needs internet.',
  username_invalid: 'Use 3 to 16 characters: letters, numbers and _ only.',
  username_taken: 'That name is taken. Pick another.',
  username_required: 'Pick a username first.',
  password_invalid: 'Use a password with at least 6 characters.',
  account_exists: 'That name already has an account. Sign in instead.',
  no_account: 'No account with that name. Create an account to make one.',
  bad_credentials: 'That username and password do not match. Try again.',
  too_many_attempts: 'Too many wrong tries. Wait 15 minutes and try again.',
  bad_session: 'Sign in again.',
  bad_code: 'That code is not right. Check it and try again.',
  not_found: 'That code is not right. Check it and try again.',
  expired: 'That code has expired. Ask your friend to make a new code.',
  full: 'That room is full.',
  same_room: 'This is your own room code. Send it to a friend.',
  not_in_room: 'You are not in this room any more.',
  waiting: 'Wait for your friend to join first.',
  already_started: 'The battle has already started.',
  already_picked: 'You already confirmed your team.',
  bad_card: 'Pick 3 of your own cards.',
  bad_team: 'Pick 3 different cards for your team.',
  need_three_cards: 'You need 3 cards to fight online. Open rips to get more cards.',
  not_finished: 'The battle is not over yet.',
  room_closed: 'Your friend left the room.',
  friend_self: 'You cannot add yourself as a friend.',
  friend_not_found: 'No account with that name.',
  friend_limit: 'Your friends list is full (50 friends).',
  not_friends: 'Add this player as a friend first.',
  card_not_tradable: 'Special cards cannot be traded.',
  card_not_giftable: 'Special cards cannot be gifted.',
  card_not_owned: 'You do not have that card any more.',
  gift_limit: 'You can only send one gift per day. Try again tomorrow.',
  gift_card_today: 'That friend already got that card as a gift today.',
  gift_used: 'That gift was already sent.',
  bad_gift: 'That gift request is not valid.',
  friend_no_card: 'Your friend does not have that card any more.',
  trade_limit: 'You have too many open trade offers. Cancel one or wait for a reply.',
  trade_not_found: 'That trade offer is no longer there.',
  trade_expired: 'That trade offer has expired.',
  trade_unavailable: 'A card in this offer is no longer available. The offer was cancelled.',
  not_your_trade: 'Only the players in this trade can accept or cancel it.',
  quest_not_found: 'That quest is not here today.',
  quest_not_done: 'Finish the quest first.',
  quest_already_claimed: 'You already claimed this quest.',
  bad_item: 'That shop item is not there.',
  not_enough_coins: 'Not enough coins.',
  purchase_used: 'This purchase was already done.',
  bad_purchase: 'That purchase is not valid.',
  bad_pack_count: 'Choose 1, 5 or 10 packs.',
  need_two_cards: 'Pick two cards to fuse.',
  cannot_fuse_fused: 'A fused card cannot be fused again.',
  cannot_fuse_special: 'Special cards cannot be fused.',
  need_two_copies: 'You need 2 copies of the same card to fuse it with itself.',
  need_max_level: 'Both cards must be level 5 to fuse.',
  bad_fusion: 'That fusion is not valid.',
  fusion_not_tradable: 'Fused cards cannot be traded.',
  fusion_not_giftable: 'Fused cards cannot be gifted.',
  variant_owned: 'You already have this variant.',
  card_not_variantable: 'That card cannot get a variant.',
  account_locked: 'This account is locked.',
  daily_pull_limit: 'Daily pull limit reached (10). Try again tomorrow.',
  battle_too_fast: 'Battle rewards are coming in too fast. Wait a few seconds.',
  battle_reward_limit: 'Computer battle reward limit reached. Try again later.',
  bad_win: 'That battle win is not valid.',
  bad_fight: 'That boss fight is not valid.',
  boss_closed: 'The boss for this week is closed.',
  boss_no_tries: 'No boss tries left today. Wait for tomorrow or buy more tries with coins.',
  boss_too_fast: 'Boss fights are coming in too fast. Wait a few seconds.',
  boss_tries_max: 'You already bought the most extra tries for today.',
  server_error: 'The online service had a problem. Try again.',
  no_service: 'Online play needs internet.',
};

function fail(error) {
  return { ok: false, error, message: ERROR_MESSAGES[error] || ERROR_MESSAGES.server_error };
}

function lockedResult() {
  const result = fail('account_locked');
  result.locked = true;
  return result;
}

async function accountIsLocked(store, key) {
  if (typeof store.getAccountLock !== 'function') return false;
  return Boolean(await store.getAccountLock(key));
}

async function flagSecurity(store, flag) {
  const row = { ...flag, detail: String(flag.detail || '') };
  try {
    if (typeof store.addSecurityFlag === 'function') await store.addSecurityFlag(row);
  } catch {
    // A logging failure must not break a normal request.
  }
  try {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[security]', row.kind, row.nameKey, row.detail);
    }
  } catch {
    // Ignore a missing console.
  }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export function validateUsername(raw) {
  const name = String(raw ?? '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) return fail('username_invalid');
  return { ok: true, name };
}

export function validatePassword(raw) {
  const password = String(raw ?? '');
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return fail('password_invalid');
  return { ok: true, password };
}

export function usernameKey(name) {
  return String(name ?? '').trim().toLowerCase();
}

// ---------------------------------------------------------------------------
// Passwords and sessions (Web Crypto: works in the worker and in Node 20+)
// ---------------------------------------------------------------------------

const textEncoder = new TextEncoder();

function subtleCrypto() {
  const c = globalThis.crypto;
  if (!c || !c.subtle) throw new Error('Web Crypto is not available');
  return c;
}

function toHex(bytes) {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex) {
  const text = String(hex ?? '');
  if (text.length % 2 !== 0 || /[^0-9a-f]/i.test(text)) throw new Error('Bad hex');
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function derivePassword(password, salt, iterations) {
  const cryptoApi = subtleCrypto();
  const key = await cryptoApi.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/** Hash a password with a new random salt. Format: pbkdf2-sha256$iterations$salt$hash. */
export async function hashPassword(password) {
  const salt = subtleCrypto().getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(String(password), salt, PASSWORD_ITERATIONS);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${toHex(salt)}$${toHex(hash)}`;
}

/** Check a password against a stored hash. Never throws. */
export async function verifyPassword(password, stored) {
  try {
    const parts = String(stored ?? '').split('$');
    if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > PASSWORD_ITERATIONS) return false;
    const salt = fromHex(parts[2]);
    if (salt.length < 8) return false;
    const expected = parts[3];
    const actual = toHex(await derivePassword(String(password), salt, iterations));
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i += 1) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  } catch {
    return false;
  }
}

function randomSessionToken() {
  return toHex(subtleCrypto().getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES)));
}

async function sha256Hex(text) {
  const digest = await subtleCrypto().subtle.digest('SHA-256', textEncoder.encode(text));
  return toHex(new Uint8Array(digest));
}

/** True only for the Freddie_Mercury account (usernames are case-insensitive keys). */
export function isFreddieUsername(name) {
  return usernameKey(name) === usernameKey(SPECIAL_USERNAME);
}

/** True only for the Sushi account (usernames are case-insensitive keys). */
export function isSushiUsername(name) {
  return usernameKey(name) === usernameKey(SUSHI_USERNAME);
}

/** Special cards an account gets from the service: band cards for Freddie, the loser card for Sushi. */
export function grantedCardsFor(name) {
  if (isFreddieUsername(name)) return [...SPECIAL_CARD_IDS];
  if (isSushiUsername(name)) return [SUSHI_CARD_ID];
  return [];
}

export function normalizeRoomCode(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(code) {
  return new RegExp(`^[A-Z0-9]{${ROOM_CODE_LENGTH}}$`).test(code);
}

function randomCode(rng) {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const index = Math.min(CODE_ALPHABET.length - 1, Math.floor(rng() * CODE_ALPHABET.length));
    code += CODE_ALPHABET[index];
  }
  return code;
}

function randomToken(rng) {
  let token = '';
  for (let i = 0; i < 24; i += 1) {
    const index = Math.min(15, Math.floor(rng() * 16));
    token += index.toString(16);
  }
  return token;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function seasonFromRow(row) {
  return {
    seasonKey: row.season_key,
    number: Number(row.number) || 0,
    name: row.name,
    startsAt: Number(row.starts_at) || 0,
    endsAt: Number(row.ends_at) || 0,
    finalizedAt: row.finalized_at == null ? null : Number(row.finalized_at),
  };
}

function seasonRewardFromRow(row) {
  return {
    seasonKey: row.season_key,
    place: Number(row.place) || 0,
    nameKey: row.name_key,
    name: row.name,
    wins: Number(row.wins) || 0,
    cardId: row.card_id,
    awardedAt: Number(row.awarded_at) || 0,
  };
}

function bossWeekFromRow(row) {
  return {
    weekKey: row.week_key,
    bossCardId: row.boss_card_id,
    bossBaseCardId: row.boss_base_card_id || '',
    bossName: row.boss_name,
    maxHp: Number(row.max_hp) || 0,
    hp: Number(row.hp) || 0,
    startsAt: Number(row.starts_at) || 0,
    endsAt: Number(row.ends_at) || 0,
    finalizedAt: row.finalized_at == null ? null : Number(row.finalized_at),
    winnerName: row.winner_name == null ? null : row.winner_name,
  };
}

function bossDamageFromRow(row) {
  return {
    weekKey: row.week_key,
    nameKey: row.name_key,
    name: row.name,
    damage: Number(row.damage) || 0,
    best: Number(row.best) || 0,
    fights: Number(row.fights) || 0,
    updatedAt: Number(row.updated_at) || 0,
  };
}

function bossFightFromRow(row) {
  return {
    nameKey: row.name_key,
    fightId: row.fight_id,
    weekKey: row.week_key,
    day: row.day,
    damage: Number(row.damage) || 0,
    createdAt: Number(row.created_at) || 0,
    finishedAt: row.finished_at == null ? null : Number(row.finished_at),
  };
}

function bossRewardFromRow(row) {
  return {
    weekKey: row.week_key,
    nameKey: row.name_key,
    name: row.name,
    place: Number(row.place) || 0,
    damage: Number(row.damage) || 0,
    coins: Number(row.coins) || 0,
    cardId: row.card_id == null ? null : row.card_id,
    awardedAt: Number(row.awarded_at) || 0,
    paid: Number(row.paid) || 0,
  };
}

// ---------------------------------------------------------------------------
// Stores
// ---------------------------------------------------------------------------

/** In-memory store. Used by tests; the deployed worker uses the D1 store below. */
export function memoryStore() {
  const usernames = new Map();
  const rooms = new Map();
  const credentials = new Map();
  const sessions = new Map();
  const progress = new Map();
  const friends = new Map();
  const presence = new Map();
  const invites = new Map();
  const signinAttempts = new Map();
  const tradeOffers = new Map();
  const gifts = new Map();
  const dailyQuests = new Map();
  const loginStreaks = new Map();
  const shopPurchases = new Map();
  const achievements = new Map();
  const seasons = new Map();
  const seasonRewards = new Map();
  const accountLocks = new Map();
  const dailyPulls = new Map();
  const battleRewards = new Map();
  const bossWeeks = new Map();
  const bossDamage = new Map();
  const bossFights = new Map();
  const bossTries = new Map();
  const bossRewards = new Map();
  const securityFlags = [];
  const store = {
    securityFlags,
    usernames,
    rooms,
    credentials,
    sessions,
    progress,
    friends,
    presence,
    invites,
    signinAttempts,
    tradeOffers,
    gifts,
    dailyQuests,
    loginStreaks,
    shopPurchases,
    achievements,
    seasons,
    seasonRewards,
    bossWeeks,
    bossDamage,
    bossFights,
    bossTries,
    bossRewards,
    async init() {},
    async claimUsername(key, name, now) {
      if (usernames.has(key)) return false;
      usernames.set(key, { name, createdAt: now });
      return true;
    },
    async hasUsername(key) {
      return usernames.has(key);
    },
    async getName(key) {
      const row = usernames.get(key);
      return row ? row.name : null;
    },
    async getCredential(key) {
      const row = credentials.get(key);
      return row ? { hash: row.hash } : null;
    },
    async putCredential(key, hash, now) {
      if (credentials.has(key)) return false;
      credentials.set(key, { hash, createdAt: now });
      return true;
    },
    async updateCredential(key, hash, now) {
      if (!credentials.has(key)) return false;
      credentials.set(key, { hash, createdAt: now });
      return true;
    },
    async createSession(tokenHash, key, now) {
      sessions.set(tokenHash, { nameKey: key, createdAt: now });
      return true;
    },
    async getSession(tokenHash) {
      const row = sessions.get(tokenHash);
      return row ? { nameKey: row.nameKey, createdAt: row.createdAt } : null;
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
      return true;
    },
    async getSigninAttempt(limitKey) {
      const row = signinAttempts.get(limitKey);
      return row ? { ...row } : null;
    },
    async putSigninAttempt(limitKey, row) {
      signinAttempts.set(limitKey, { ...row });
      return true;
    },
    async deleteSigninAttempt(limitKey) {
      signinAttempts.delete(limitKey);
      return true;
    },
    async getAccountLock(key) {
      const row = accountLocks.get(key);
      return row ? { ...row } : null;
    },
    async setAccountLock(key, reason, now) {
      const existing = accountLocks.get(key);
      accountLocks.set(key, { lockedAt: existing ? existing.lockedAt : now, reason: reason || 'manual' });
      return true;
    },
    async clearAccountLock(key) {
      return accountLocks.delete(key);
    },
    async getDailyPulls(key, day) {
      const row = dailyPulls.get(`${key}\u0000${day}`);
      return row ? { ...row } : { pulls: 0, observed: 0, updatedAt: null };
    },
    async addDailyPulls(key, day, count, now) {
      const rowKey = `${key}\u0000${day}`;
      const row = dailyPulls.get(rowKey) || { pulls: 0, observed: 0, updatedAt: now };
      row.pulls += Math.max(0, Math.floor(Number(count) || 0));
      row.updatedAt = now;
      dailyPulls.set(rowKey, row);
      return { ...row };
    },
    async addObservedPulls(key, day, count, now) {
      const rowKey = `${key}\u0000${day}`;
      const row = dailyPulls.get(rowKey) || { pulls: 0, observed: 0, updatedAt: now };
      row.observed += Math.max(0, Math.floor(Number(count) || 0));
      row.updatedAt = now;
      dailyPulls.set(rowKey, row);
      return { ...row };
    },
    async getBattleReward(key, winId) {
      const row = battleRewards.get(`${key}\u0000${winId}`);
      return row ? { ...row } : null;
    },
    async putBattleReward(rewardRow) {
      const rowKey = `${rewardRow.nameKey}\u0000${rewardRow.winId}`;
      if (battleRewards.has(rowKey)) return false;
      battleRewards.set(rowKey, { ...rewardRow });
      return true;
    },
    async listBattleRewards(key, sinceMs) {
      const prefix = `${key}\u0000`;
      const out = [];
      for (const [rowKey, row] of battleRewards) {
        if (rowKey.startsWith(prefix) && row.awardedAt >= sinceMs) out.push({ ...row });
      }
      return out.sort((a, b) => a.awardedAt - b.awardedAt);
    },
    async getBossWeek(weekKey) {
      const row = bossWeeks.get(weekKey);
      return row ? clone(row) : null;
    },
    async putBossWeek(week) {
      bossWeeks.set(week.weekKey, clone(week));
      return true;
    },
    async listBossWeeks() {
      return [...bossWeeks.values()].map(clone).sort((a, b) => b.startsAt - a.startsAt);
    },
    async damageBossWeek(weekKey, amount) {
      const row = bossWeeks.get(weekKey);
      if (!row) return null;
      row.hp = Math.max(0, row.hp - Math.max(0, Math.floor(Number(amount) || 0)));
      return clone(row);
    },
    async getBossDamage(weekKey, key) {
      const row = bossDamage.get(`${weekKey}\u0000${key}`);
      return row ? clone(row) : null;
    },
    async addBossDamage(weekKey, key, name, amount, now) {
      const rowKey = `${weekKey}\u0000${key}`;
      const row = bossDamage.get(rowKey) || {
        weekKey,
        nameKey: key,
        name,
        damage: 0,
        best: 0,
        fights: 0,
        updatedAt: now,
      };
      const hit = Math.max(0, Math.floor(Number(amount) || 0));
      row.name = name;
      row.damage += hit;
      row.best = Math.max(row.best, hit);
      row.fights += 1;
      row.updatedAt = now;
      bossDamage.set(rowKey, row);
      return clone(row);
    },
    async listBossDamage(weekKey) {
      return [...bossDamage.values()].filter((row) => row.weekKey === weekKey).map(clone);
    },
    async getBossFight(key, fightId) {
      const row = bossFights.get(`${key}\u0000${fightId}`);
      return row ? clone(row) : null;
    },
    async putBossFight(fight) {
      const rowKey = `${fight.nameKey}\u0000${fight.fightId}`;
      if (bossFights.has(rowKey)) return false;
      bossFights.set(rowKey, clone({ ...fight, damage: 0, finishedAt: null }));
      return true;
    },
    async finishBossFight(key, fightId, damage, now) {
      const row = bossFights.get(`${key}\u0000${fightId}`);
      if (!row) return false;
      row.damage = Math.max(0, Math.floor(Number(damage) || 0));
      row.finishedAt = now;
      return true;
    },
    async deleteBossFight(key, fightId) {
      return bossFights.delete(`${key}\u0000${fightId}`);
    },
    async getBossTries(key, day) {
      const row = bossTries.get(`${key}\u0000${day}`);
      return row ? { ...row } : { used: 0, extra: 0, lastFightAt: 0, updatedAt: null };
    },
    async claimBossTry(key, day, maxTries, now) {
      const rowKey = `${key}\u0000${day}`;
      const row = bossTries.get(rowKey) || { used: 0, extra: 0, lastFightAt: 0, updatedAt: now };
      if (row.used >= maxTries) {
        bossTries.set(rowKey, row);
        return false;
      }
      row.used += 1;
      row.lastFightAt = now;
      row.updatedAt = now;
      bossTries.set(rowKey, row);
      return true;
    },
    async refundBossTry(key, day, now) {
      const row = bossTries.get(`${key}\u0000${day}`);
      if (!row) return false;
      row.used = Math.max(0, row.used - 1);
      row.updatedAt = now;
      return true;
    },
    async addBossExtraTry(key, day, now) {
      const rowKey = `${key}\u0000${day}`;
      const row = bossTries.get(rowKey) || { used: 0, extra: 0, lastFightAt: 0, updatedAt: now };
      row.extra += 1;
      row.updatedAt = now;
      bossTries.set(rowKey, row);
      return { ...row };
    },
    async getBossReward(weekKey, key) {
      const row = bossRewards.get(`${weekKey}\u0000${key}`);
      return row ? clone(row) : null;
    },
    async claimBossReward(reward) {
      const rowKey = `${reward.weekKey}\u0000${reward.nameKey}`;
      if (bossRewards.has(rowKey)) return false;
      bossRewards.set(rowKey, { ...reward, paid: 0, paidAt: null });
      return true;
    },
    async listBossRewardsForWeek(weekKey) {
      return [...bossRewards.values()].filter((row) => row.weekKey === weekKey).map(clone);
    },
    async markBossRewardPaid(weekKey, key, now) {
      const row = bossRewards.get(`${weekKey}\u0000${key}`);
      if (!row) return false;
      row.paid = 1;
      row.paidAt = now;
      return true;
    },
    async addSecurityFlag(flag) {
      const id = securityFlags.length + 1;
      const row = {
        id,
        nameKey: flag.nameKey,
        kind: flag.kind,
        detail: flag.detail || '',
        createdAt: flag.createdAt,
        reviewed: false,
      };
      securityFlags.push(row);
      return id;
    },
    async listSecurityFlags() {
      return securityFlags.map(clone);
    },
    async getProgress(key) {
      const row = progress.get(key);
      return row ? clone(row) : null;
    },
    async putProgress(key, data, now) {
      progress.set(key, clone({ profile: data, updatedAt: now }));
      return true;
    },
    async getRoom(code) {
      const room = rooms.get(code);
      return room ? clone(room) : null;
    },
    async putRoom(room) {
      rooms.set(room.code, clone(room));
    },
    async pruneRooms(now) {
      for (const [code, room] of rooms) {
        if (room.expiresAt < now - ROOM_OLD_MS) rooms.delete(code);
      }
    },
    async listFriends(key) {
      return [...(friends.get(key) || [])];
    },
    async addFriend(key, friendKey, now) {
      const set = friends.get(key) || new Set();
      set.add(friendKey);
      friends.set(key, set);
      return true;
    },
    async removeFriend(key, friendKey) {
      const set = friends.get(key);
      if (set) set.delete(friendKey);
      return true;
    },
    async touchPresence(key, now) {
      presence.set(key, now);
      return true;
    },
    async getPresence(key) {
      return presence.has(key) ? presence.get(key) : null;
    },
    async putInvite(toKey, invite) {
      invites.set(toKey, clone(invite));
      return true;
    },
    async getInvite(toKey) {
      const row = invites.get(toKey);
      return row ? clone(row) : null;
    },
    async deleteInvite(toKey) {
      invites.delete(toKey);
      return true;
    },
    async putTradeOffer(offer) {
      tradeOffers.set(offer.id, clone(offer));
      return true;
    },
    async getTradeOffer(id) {
      const row = tradeOffers.get(id);
      return row ? clone(row) : null;
    },
    async deleteTradeOffer(id) {
      const had = tradeOffers.has(id);
      if (had) tradeOffers.delete(id);
      return had;
    },
    async listTradeOffers(key) {
      return [...tradeOffers.values()]
        .filter((offer) => offer.fromKey === key || offer.toKey === key)
        .map(clone);
    },
    async pruneTradeOffers(now) {
      for (const [id, offer] of tradeOffers) {
        if (offer.expiresAt <= now) tradeOffers.delete(id);
      }
      return true;
    },
    async getGift(id) {
      const row = gifts.get(id);
      return row ? clone(row) : null;
    },
    async putGift(gift) {
      if (gifts.has(gift.id)) return false;
      for (const row of gifts.values()) {
        if (row.senderKey === gift.senderKey && row.day === gift.day) return false;
        if (row.receiverKey === gift.receiverKey && row.cardId === gift.cardId && row.day === gift.day) return false;
      }
      gifts.set(gift.id, clone(gift));
      return true;
    },
    async deleteGift(id) {
      return gifts.delete(id);
    },
    async getGiftForSenderDay(senderKey, day) {
      for (const row of gifts.values()) {
        if (row.senderKey === senderKey && row.day === day) return clone(row);
      }
      return null;
    },
    async getGiftForReceiverCardDay(receiverKey, cardId, day) {
      for (const row of gifts.values()) {
        if (row.receiverKey === receiverKey && row.cardId === cardId && row.day === day) return clone(row);
      }
      return null;
    },
    async listGifts(key) {
      return [...gifts.values()]
        .filter((gift) => gift.senderKey === key || gift.receiverKey === key)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(clone);
    },
    async getLoginStreak(key) {
      const row = loginStreaks.get(key);
      return row ? { ...row } : null;
    },
    async claimLoginStreak(key, expectedLastDay, streak, day, now) {
      const row = loginStreaks.get(key);
      if (expectedLastDay === null) {
        if (row) return false;
        loginStreaks.set(key, { streak, lastDay: day, updatedAt: now });
        return true;
      }
      if (!row || row.lastDay !== expectedLastDay) return false;
      loginStreaks.set(key, { streak, lastDay: day, updatedAt: now });
      return true;
    },
    async getDailyQuests(key, day) {
      const prefix = `${key}\u0000${day}\u0000`;
      const out = [];
      for (const [rowKey, row] of dailyQuests) {
        if (rowKey.startsWith(prefix)) {
          out.push({ questId: row.questId, progress: row.progress, claimed: row.claimed });
        }
      }
      return out;
    },
    async getDailyQuest(key, day, questId) {
      const row = dailyQuests.get(`${key}\u0000${day}\u0000${questId}`);
      return row ? { progress: row.progress, claimed: row.claimed } : null;
    },
    async addDailyQuestProgress(key, day, questId, amount, target) {
      const rowKey = `${key}\u0000${day}\u0000${questId}`;
      const row = dailyQuests.get(rowKey) || { questId, progress: 0, claimed: false };
      const add = Math.max(0, Math.floor(Number(amount) || 0));
      row.progress = Math.min(Math.max(0, Math.floor(Number(target) || 0)), row.progress + add);
      dailyQuests.set(rowKey, row);
      return row.progress;
    },
    async claimDailyQuest(key, day, questId, target) {
      const row = dailyQuests.get(`${key}\u0000${day}\u0000${questId}`);
      if (!row || row.claimed || row.progress < target) return false;
      row.claimed = true;
      return true;
    },
    async claimShopPurchase(key, purchaseId, item, cost, now) {
      const rowKey = `${key}\u0000${purchaseId}`;
      if (shopPurchases.has(rowKey)) return false;
      shopPurchases.set(rowKey, { purchaseId, item, cost, createdAt: now });
      return true;
    },
    async deleteShopPurchase(key, purchaseId) {
      shopPurchases.delete(`${key}\u0000${purchaseId}`);
      return true;
    },
    async getShopSpend(key) {
      const prefix = `${key}\u0000`;
      let total = 0;
      for (const [rowKey, row] of shopPurchases) {
        if (rowKey.startsWith(prefix)) total += Number(row.cost) || 0;
      }
      return total;
    },
    async getAchievementState(key, day) {
      const streakRow = loginStreaks.get(key);
      const prefix = `${key}\u0000${day}\u0000`;
      let dailyClaimed = 0;
      for (const [rowKey, row] of dailyQuests) {
        if (rowKey.startsWith(prefix) && row.claimed) dailyClaimed += 1;
      }
      const mine = achievements.get(key);
      const earned = mine ? [...mine.entries()].map(([id, earnedAt]) => ({ id, earnedAt })) : [];
      return {
        streak: streakRow ? Math.max(0, Math.floor(Number(streakRow.streak) || 0)) : 0,
        dailyClaimed,
        earned,
      };
    },
    async grantAchievements(key, ids, now) {
      let mine = achievements.get(key);
      if (!mine) {
        mine = new Map();
        achievements.set(key, mine);
      }
      for (const id of ids) {
        if (!mine.has(id)) mine.set(id, now);
      }
      return true;
    },
    async getProgressRaw(key) {
      const row = progress.get(key);
      return row ? { data: JSON.stringify(row.profile), updatedAt: row.updatedAt } : null;
    },
    async putProgressIf(key, expectedRaw, data, now) {
      const row = progress.get(key);
      if (expectedRaw === null) {
        if (row) return false;
        progress.set(key, clone({ profile: data, updatedAt: now }));
        return true;
      }
      if (!row || JSON.stringify(row.profile) !== expectedRaw) return false;
      progress.set(key, clone({ profile: data, updatedAt: now }));
      return true;
    },
    async getSeason(seasonKey) {
      const row = seasons.get(seasonKey);
      return row ? clone(row) : null;
    },
    async putSeason(season) {
      seasons.set(season.seasonKey, clone(season));
      return true;
    },
    async listSeasons() {
      return [...seasons.values()].map(clone).sort((a, b) => b.number - a.number);
    },
    async claimSeasonReward(reward) {
      const key = `${reward.seasonKey}:${reward.place}`;
      if (seasonRewards.has(key)) return false;
      for (const row of seasonRewards.values()) {
        if (row.seasonKey === reward.seasonKey && row.nameKey === reward.nameKey) return false;
      }
      seasonRewards.set(key, clone(reward));
      return true;
    },
    async listAllSeasonRewards() {
      return [...seasonRewards.values()].map(clone).sort((a, b) => a.place - b.place);
    },
    async getRewardCardIds(nameKey) {
      const out = [];
      for (const row of seasonRewards.values()) {
        if (row.nameKey === nameKey && row.cardId && !out.includes(row.cardId)) out.push(row.cardId);
      }
      for (const row of bossRewards.values()) {
        if (row.nameKey === nameKey && row.cardId && !out.includes(row.cardId)) out.push(row.cardId);
      }
      return out;
    },
    async leaderboardRows() {
      const out = [];
      for (const [key, row] of progress) {
        const nameRow = usernames.get(key);
        const p = row && row.profile && typeof row.profile === 'object' ? row.profile : {};
        out.push({
          nameKey: key,
          name: nameRow ? nameRow.name : 'Player',
          record: p.record || {},
          collection: p.collection || {},
          levels: p.levels || {},
          evolved: p.evolved || {},
          seasons: p.seasons || {},
        });
      }
      return out;
    },
    async listPublicRooms(now) {
      const out = [];
      for (const room of rooms.values()) {
        if (!room.public) continue;
        if (room.status !== 'waiting' || room.players.guest) continue;
        if (now >= room.expiresAt) continue;
        out.push(clone(room));
      }
      return out;
    },
  };
  return store;
}

/** D1 store for the deployed worker. The username table is the permanent list. */
export function d1Store(db) {
  let schemaReady = null;
  function ready() {
    if (!schemaReady) {
      schemaReady = (async () => {
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS usernames (name_key TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS credentials (name_key TEXT PRIMARY KEY, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, name_key TEXT NOT NULL, created_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS progress (name_key TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS friends (name_key TEXT NOT NULL, friend_key TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (name_key, friend_key))',
          )
          .run();
        await db
          .prepare('CREATE TABLE IF NOT EXISTS presence (name_key TEXT PRIMARY KEY, last_seen INTEGER NOT NULL)')
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS invites (to_key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS signin_attempts (limit_key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL, locked_until INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS trade_offers (id TEXT PRIMARY KEY, from_key TEXT NOT NULL, to_key TEXT NOT NULL, give_card TEXT NOT NULL, want_card TEXT NOT NULL, give_stage INTEGER NOT NULL, want_stage INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS daily_quests (name_key TEXT NOT NULL, day TEXT NOT NULL, quest_id TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (name_key, day, quest_id))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS login_streaks (name_key TEXT PRIMARY KEY, streak INTEGER NOT NULL, last_day TEXT NOT NULL, updated_at INTEGER NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS shop_purchases (name_key TEXT NOT NULL, purchase_id TEXT NOT NULL, item TEXT NOT NULL, cost INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (name_key, purchase_id))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS achievements (name_key TEXT NOT NULL, achievement_id TEXT NOT NULL, earned_at INTEGER NOT NULL, PRIMARY KEY (name_key, achievement_id))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, sender_key TEXT NOT NULL, receiver_key TEXT NOT NULL, card_id TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 1, day TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(sender_key, day), UNIQUE(receiver_key, card_id, day))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS seasons (season_key TEXT PRIMARY KEY, number INTEGER NOT NULL, name TEXT NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, finalized_at INTEGER)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS season_rewards (season_key TEXT NOT NULL, place INTEGER NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL, wins INTEGER NOT NULL, card_id TEXT NOT NULL, awarded_at INTEGER NOT NULL, PRIMARY KEY (season_key, place), UNIQUE (season_key, name_key))',
          )
          .run();
        await db
          .prepare('CREATE INDEX IF NOT EXISTS season_rewards_name ON season_rewards (name_key)')
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS account_locks (name_key TEXT PRIMARY KEY, locked_at INTEGER NOT NULL, reason TEXT NOT NULL)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS daily_pulls (name_key TEXT NOT NULL, day TEXT NOT NULL, pulls INTEGER NOT NULL DEFAULT 0, observed INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (name_key, day))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS battle_rewards (name_key TEXT NOT NULL, win_id TEXT NOT NULL, day TEXT NOT NULL, awarded_at INTEGER NOT NULL, coins INTEGER NOT NULL, rips INTEGER NOT NULL, PRIMARY KEY (name_key, win_id))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS security_flags (id INTEGER PRIMARY KEY AUTOINCREMENT, name_key TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL, reviewed INTEGER NOT NULL DEFAULT 0)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS boss_weeks (week_key TEXT PRIMARY KEY, boss_card_id TEXT NOT NULL, boss_base_card_id TEXT NOT NULL DEFAULT \'\', boss_name TEXT NOT NULL, max_hp INTEGER NOT NULL, hp INTEGER NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, finalized_at INTEGER, winner_name TEXT)',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS boss_damage (week_key TEXT NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL, damage INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0, fights INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (week_key, name_key))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS boss_fights (name_key TEXT NOT NULL, fight_id TEXT NOT NULL, week_key TEXT NOT NULL, day TEXT NOT NULL, damage INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, finished_at INTEGER, PRIMARY KEY (name_key, fight_id))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS boss_tries (name_key TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, last_fight_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (name_key, day))',
          )
          .run();
        await db
          .prepare(
            'CREATE TABLE IF NOT EXISTS boss_rewards (week_key TEXT NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL, place INTEGER NOT NULL, damage INTEGER NOT NULL, coins INTEGER NOT NULL, card_id TEXT, awarded_at INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, paid_at INTEGER, PRIMARY KEY (week_key, name_key))',
          )
          .run();
        await db
          .prepare('CREATE INDEX IF NOT EXISTS boss_rewards_name ON boss_rewards (name_key)')
          .run();
      })().catch((error) => {
        schemaReady = null;
        throw error;
      });
    }
    return schemaReady;
  }
  return {
    async init() {
      await ready();
    },
    async claimUsername(key, name, now) {
      await ready();
      const result = await db
        .prepare('INSERT OR IGNORE INTO usernames (name_key, name, created_at) VALUES (?, ?, ?)')
        .bind(key, name, now)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async hasUsername(key) {
      await ready();
      const row = await db.prepare('SELECT name_key FROM usernames WHERE name_key = ?').bind(key).first();
      return Boolean(row);
    },
    async getName(key) {
      await ready();
      const row = await db.prepare('SELECT name FROM usernames WHERE name_key = ?').bind(key).first();
      return row ? row.name : null;
    },
    async getCredential(key) {
      await ready();
      const row = await db
        .prepare('SELECT password_hash FROM credentials WHERE name_key = ?')
        .bind(key)
        .first();
      return row ? { hash: row.password_hash } : null;
    },
    async putCredential(key, hash, now) {
      await ready();
      const result = await db
        .prepare('INSERT OR IGNORE INTO credentials (name_key, password_hash, created_at) VALUES (?, ?, ?)')
        .bind(key, hash, now)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async updateCredential(key, hash, now) {
      await ready();
      const result = await db
        .prepare('UPDATE credentials SET password_hash = ?, created_at = ? WHERE name_key = ?')
        .bind(hash, now, key)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async createSession(tokenHash, key, now) {
      await ready();
      await db
        .prepare('INSERT INTO sessions (token_hash, name_key, created_at) VALUES (?, ?, ?)')
        .bind(tokenHash, key, now)
        .run();
      return true;
    },
    async getSession(tokenHash) {
      await ready();
      const row = await db
        .prepare('SELECT name_key, created_at FROM sessions WHERE token_hash = ?')
        .bind(tokenHash)
        .first();
      return row ? { nameKey: row.name_key, createdAt: row.created_at } : null;
    },
    async deleteSession(tokenHash) {
      await ready();
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
      return true;
    },
    async getSigninAttempt(limitKey) {
      await ready();
      const row = await db
        .prepare('SELECT count, window_start, locked_until FROM signin_attempts WHERE limit_key = ?')
        .bind(limitKey)
        .first();
      return row ? { count: row.count, windowStart: row.window_start, lockedUntil: row.locked_until } : null;
    },
    async putSigninAttempt(limitKey, row) {
      await ready();
      await db
        .prepare(
          'INSERT INTO signin_attempts (limit_key, count, window_start, locked_until) VALUES (?, ?, ?, ?) ON CONFLICT(limit_key) DO UPDATE SET count = excluded.count, window_start = excluded.window_start, locked_until = excluded.locked_until',
        )
        .bind(limitKey, row.count, row.windowStart, row.lockedUntil)
        .run();
      return true;
    },
    async deleteSigninAttempt(limitKey) {
      await ready();
      await db.prepare('DELETE FROM signin_attempts WHERE limit_key = ?').bind(limitKey).run();
      return true;
    },
    async getProgress(key) {
      await ready();
      const row = await db
        .prepare('SELECT data, updated_at FROM progress WHERE name_key = ?')
        .bind(key)
        .first();
      if (!row) return null;
      try {
        return { profile: JSON.parse(row.data), updatedAt: row.updated_at };
      } catch {
        return null;
      }
    },
    async putProgress(key, data, now) {
      await ready();
      await db
        .prepare(
          'INSERT INTO progress (name_key, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(name_key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
        )
        .bind(key, JSON.stringify(data), now)
        .run();
      return true;
    },
    async getProgressRaw(key) {
      await ready();
      const row = await db
        .prepare('SELECT data, updated_at FROM progress WHERE name_key = ?')
        .bind(key)
        .first();
      return row ? { data: row.data, updatedAt: row.updated_at } : null;
    },
    async putProgressIf(key, expectedRaw, data, now) {
      await ready();
      let result;
      if (expectedRaw === null) {
        result = await db
          .prepare('INSERT OR IGNORE INTO progress (name_key, data, updated_at) VALUES (?, ?, ?)')
          .bind(key, JSON.stringify(data), now)
          .run();
      } else {
        result = await db
          .prepare('UPDATE progress SET data = ?, updated_at = ? WHERE name_key = ? AND data = ?')
          .bind(JSON.stringify(data), now, key, expectedRaw)
          .run();
      }
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async claimShopPurchase(key, purchaseId, item, cost, now) {
      await ready();
      const result = await db
        .prepare(
          'INSERT OR IGNORE INTO shop_purchases (name_key, purchase_id, item, cost, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(key, purchaseId, item, cost, now)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async deleteShopPurchase(key, purchaseId) {
      await ready();
      await db
        .prepare('DELETE FROM shop_purchases WHERE name_key = ? AND purchase_id = ?')
        .bind(key, purchaseId)
        .run();
      return true;
    },
    async getShopSpend(key) {
      await ready();
      const row = await db
        .prepare('SELECT COALESCE(SUM(cost), 0) AS total FROM shop_purchases WHERE name_key = ?')
        .bind(key)
        .first();
      return row ? Number(row.total) || 0 : 0;
    },
    async getAchievementState(key, day) {
      await ready();
      // One small read: current streak, today's claimed quests, and earned badges.
      const row = await db
        .prepare(
          "SELECT (SELECT streak FROM login_streaks WHERE name_key = ? LIMIT 1) AS streak, (SELECT COUNT(*) FROM daily_quests WHERE name_key = ? AND day = ? AND claimed = 1) AS daily_claimed, (SELECT GROUP_CONCAT(achievement_id || '|' || earned_at, ',') FROM achievements WHERE name_key = ?) AS earned",
        )
        .bind(key, key, day, key)
        .first();
      const earned = [];
      const text = row && typeof row.earned === 'string' ? row.earned : '';
      for (const part of text.split(',')) {
        if (!part) continue;
        const at = part.lastIndexOf('|');
        if (at <= 0) continue;
        const earnedAt = Math.floor(Number(part.slice(at + 1)));
        if (Number.isFinite(earnedAt) && earnedAt > 0) {
          earned.push({ id: part.slice(0, at), earnedAt });
        }
      }
      return {
        streak: row ? Math.max(0, Math.floor(Number(row.streak) || 0)) : 0,
        dailyClaimed: row ? Math.max(0, Math.min(DAILY_QUEST_COUNT, Number(row.daily_claimed) || 0)) : 0,
        earned,
      };
    },
    async grantAchievements(key, ids, now) {
      await ready();
      if (!Array.isArray(ids) || ids.length === 0) return true;
      const statements = ids.map((id) =>
        db
          .prepare('INSERT OR IGNORE INTO achievements (name_key, achievement_id, earned_at) VALUES (?, ?, ?)')
          .bind(key, id, now),
      );
      if (typeof db.batch === 'function') await db.batch(statements);
      else {
        for (const statement of statements) {
          // eslint-disable-next-line no-await-in-loop
          await statement.run();
        }
      }
      return true;
    },
    async leaderboardRows() {
      await ready();
      const rows = await db
        .prepare(
          "SELECT p.name_key AS name_key, u.name AS name, CASE WHEN json_valid(p.data) THEN json_extract(p.data, '$.record') END AS record, CASE WHEN json_valid(p.data) THEN json_extract(p.data, '$.collection') END AS collection, CASE WHEN json_valid(p.data) THEN json_extract(p.data, '$.levels') END AS levels, CASE WHEN json_valid(p.data) THEN json_extract(p.data, '$.evolved') END AS evolved, CASE WHEN json_valid(p.data) THEN json_extract(p.data, '$.seasons') END AS seasons FROM progress p JOIN usernames u ON u.name_key = p.name_key",
        )
        .all();
      return ((rows && rows.results) || []).map((row) => ({
        nameKey: row.name_key,
        name: row.name,
        record: parseJsonObject(row.record),
        collection: parseJsonObject(row.collection),
        levels: parseJsonObject(row.levels),
        evolved: parseJsonObject(row.evolved),
        seasons: parseJsonObject(row.seasons),
      }));
    },
    async getRoom(code) {
      await ready();
      const row = await db.prepare('SELECT data FROM rooms WHERE code = ?').bind(code).first();
      if (!row) return null;
      try {
        return JSON.parse(row.data);
      } catch {
        return null;
      }
    },
    async putRoom(room) {
      await ready();
      await db
        .prepare(
          'INSERT INTO rooms (code, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at',
        )
        .bind(room.code, JSON.stringify(room), room.expiresAt)
        .run();
    },
    async pruneRooms(now) {
      await ready();
      await db.prepare('DELETE FROM rooms WHERE expires_at < ?').bind(now - ROOM_OLD_MS).run();
    },
    async listFriends(key) {
      await ready();
      const rows = await db.prepare('SELECT friend_key FROM friends WHERE name_key = ?').bind(key).all();
      return ((rows && rows.results) || []).map((row) => row.friend_key);
    },
    async addFriend(key, friendKey, now) {
      await ready();
      await db
        .prepare('INSERT OR IGNORE INTO friends (name_key, friend_key, created_at) VALUES (?, ?, ?)')
        .bind(key, friendKey, now)
        .run();
      return true;
    },
    async removeFriend(key, friendKey) {
      await ready();
      await db.prepare('DELETE FROM friends WHERE name_key = ? AND friend_key = ?').bind(key, friendKey).run();
      return true;
    },
    async touchPresence(key, now) {
      await ready();
      await db
        .prepare(
          'INSERT INTO presence (name_key, last_seen) VALUES (?, ?) ON CONFLICT(name_key) DO UPDATE SET last_seen = excluded.last_seen',
        )
        .bind(key, now)
        .run();
      return true;
    },
    async getPresence(key) {
      await ready();
      const row = await db.prepare('SELECT last_seen FROM presence WHERE name_key = ?').bind(key).first();
      return row ? row.last_seen : null;
    },
    async putInvite(toKey, invite) {
      await ready();
      await db
        .prepare(
          'INSERT INTO invites (to_key, data, created_at) VALUES (?, ?, ?) ON CONFLICT(to_key) DO UPDATE SET data = excluded.data, created_at = excluded.created_at',
        )
        .bind(toKey, JSON.stringify(invite), invite.at || Date.now())
        .run();
      return true;
    },
    async getInvite(toKey) {
      await ready();
      const row = await db.prepare('SELECT data FROM invites WHERE to_key = ?').bind(toKey).first();
      if (!row) return null;
      try {
        return JSON.parse(row.data);
      } catch {
        return null;
      }
    },
    async deleteInvite(toKey) {
      await ready();
      await db.prepare('DELETE FROM invites WHERE to_key = ?').bind(toKey).run();
      return true;
    },
    async putTradeOffer(offer) {
      await ready();
      await db
        .prepare(
          'INSERT INTO trade_offers (id, from_key, to_key, give_card, want_card, give_stage, want_stage, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          offer.id,
          offer.fromKey,
          offer.toKey,
          offer.giveCard,
          offer.wantCard,
          offer.giveStage,
          offer.wantStage,
          offer.createdAt,
          offer.expiresAt,
        )
        .run();
      return true;
    },
    async getTradeOffer(id) {
      await ready();
      const row = await db.prepare('SELECT * FROM trade_offers WHERE id = ?').bind(id).first();
      return row ? tradeOfferFromRow(row) : null;
    },
    async deleteTradeOffer(id) {
      await ready();
      const result = await db.prepare('DELETE FROM trade_offers WHERE id = ?').bind(id).run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async listTradeOffers(key) {
      await ready();
      const rows = await db
        .prepare('SELECT * FROM trade_offers WHERE from_key = ? OR to_key = ? ORDER BY created_at DESC')
        .bind(key, key)
        .all();
      return ((rows && rows.results) || []).map(tradeOfferFromRow);
    },
    async pruneTradeOffers(now) {
      await ready();
      await db.prepare('DELETE FROM trade_offers WHERE expires_at <= ?').bind(now).run();
      return true;
    },
    async getGift(id) {
      await ready();
      const row = await db.prepare('SELECT * FROM gifts WHERE id = ?').bind(id).first();
      return row ? giftFromRow(row) : null;
    },
    async putGift(gift) {
      await ready();
      const result = await db
        .prepare(
          'INSERT OR IGNORE INTO gifts (id, sender_key, receiver_key, card_id, stage, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(gift.id, gift.senderKey, gift.receiverKey, gift.cardId, gift.stage, gift.day, gift.createdAt)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async deleteGift(id) {
      await ready();
      const result = await db.prepare('DELETE FROM gifts WHERE id = ?').bind(id).run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async getGiftForSenderDay(senderKey, day) {
      await ready();
      const row = await db
        .prepare('SELECT * FROM gifts WHERE sender_key = ? AND day = ? LIMIT 1')
        .bind(senderKey, day)
        .first();
      return row ? giftFromRow(row) : null;
    },
    async getGiftForReceiverCardDay(receiverKey, cardId, day) {
      await ready();
      const row = await db
        .prepare('SELECT * FROM gifts WHERE receiver_key = ? AND card_id = ? AND day = ? LIMIT 1')
        .bind(receiverKey, cardId, day)
        .first();
      return row ? giftFromRow(row) : null;
    },
    async listGifts(key) {
      await ready();
      const rows = await db
        .prepare('SELECT * FROM gifts WHERE sender_key = ? OR receiver_key = ? ORDER BY created_at DESC')
        .bind(key, key)
        .all();
      return ((rows && rows.results) || []).map(giftFromRow);
    },
    async getLoginStreak(key) {
      await ready();
      const row = await db
        .prepare('SELECT streak, last_day, updated_at FROM login_streaks WHERE name_key = ?')
        .bind(key)
        .first();
      return row ? { streak: row.streak, lastDay: row.last_day, updatedAt: row.updated_at } : null;
    },
    async claimLoginStreak(key, expectedLastDay, streak, day, now) {
      await ready();
      let result;
      if (expectedLastDay === null) {
        result = await db
          .prepare('INSERT OR IGNORE INTO login_streaks (name_key, streak, last_day, updated_at) VALUES (?, ?, ?, ?)')
          .bind(key, streak, day, now)
          .run();
      } else {
        result = await db
          .prepare(
            'UPDATE login_streaks SET streak = ?, last_day = ?, updated_at = ? WHERE name_key = ? AND last_day = ?',
          )
          .bind(streak, day, now, key, expectedLastDay)
          .run();
      }
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async getDailyQuests(key, day) {
      await ready();
      const rows = await db
        .prepare('SELECT quest_id, progress, claimed FROM daily_quests WHERE name_key = ? AND day = ?')
        .bind(key, day)
        .all();
      return ((rows && rows.results) || []).map((row) => ({
        questId: row.quest_id,
        progress: row.progress,
        claimed: Number(row.claimed) > 0,
      }));
    },
    async getDailyQuest(key, day, questId) {
      await ready();
      const row = await db
        .prepare('SELECT progress, claimed FROM daily_quests WHERE name_key = ? AND day = ? AND quest_id = ?')
        .bind(key, day, questId)
        .first();
      return row ? { progress: row.progress, claimed: Number(row.claimed) > 0 } : null;
    },
    async addDailyQuestProgress(key, day, questId, amount, target) {
      await ready();
      const cap = Math.max(0, Math.floor(Number(target) || 0));
      const add = Math.max(0, Math.min(cap, Math.floor(Number(amount) || 0)));
      await db
        .prepare(
          'INSERT INTO daily_quests (name_key, day, quest_id, progress, claimed) VALUES (?, ?, ?, ?, 0) ON CONFLICT(name_key, day, quest_id) DO UPDATE SET progress = MIN(?, daily_quests.progress + excluded.progress)',
        )
        .bind(key, day, questId, add, cap)
        .run();
      const row = await db
        .prepare('SELECT progress FROM daily_quests WHERE name_key = ? AND day = ? AND quest_id = ?')
        .bind(key, day, questId)
        .first();
      return row ? row.progress : 0;
    },
    async claimDailyQuest(key, day, questId, target) {
      await ready();
      const result = await db
        .prepare(
          'UPDATE daily_quests SET claimed = 1 WHERE name_key = ? AND day = ? AND quest_id = ? AND claimed = 0 AND progress >= ?',
        )
        .bind(key, day, questId, target)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async getSeason(seasonKey) {
      await ready();
      const row = await db
        .prepare('SELECT season_key, number, name, starts_at, ends_at, finalized_at FROM seasons WHERE season_key = ?')
        .bind(seasonKey)
        .first();
      return row ? seasonFromRow(row) : null;
    },
    async putSeason(season) {
      await ready();
      await db
        .prepare(
          'INSERT INTO seasons (season_key, number, name, starts_at, ends_at, finalized_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(season_key) DO UPDATE SET number = excluded.number, name = excluded.name, starts_at = excluded.starts_at, ends_at = excluded.ends_at, finalized_at = excluded.finalized_at',
        )
        .bind(
          season.seasonKey,
          season.number,
          season.name,
          season.startsAt,
          season.endsAt,
          season.finalizedAt == null ? null : season.finalizedAt,
        )
        .run();
      return true;
    },
    async listSeasons() {
      await ready();
      const rows = await db
        .prepare('SELECT season_key, number, name, starts_at, ends_at, finalized_at FROM seasons ORDER BY number DESC')
        .all();
      return ((rows && rows.results) || []).map(seasonFromRow);
    },
    async claimSeasonReward(reward) {
      await ready();
      const result = await db
        .prepare(
          'INSERT OR IGNORE INTO season_rewards (season_key, place, name_key, name, wins, card_id, awarded_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          reward.seasonKey,
          reward.place,
          reward.nameKey,
          reward.name,
          reward.wins,
          reward.cardId,
          reward.awardedAt,
        )
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async listAllSeasonRewards() {
      await ready();
      const rows = await db
        .prepare(
          'SELECT season_key, place, name_key, name, wins, card_id, awarded_at FROM season_rewards ORDER BY season_key DESC, place ASC',
        )
        .all();
      return ((rows && rows.results) || []).map(seasonRewardFromRow);
    },
    async getRewardCardIds(nameKey) {
      await ready();
      const rows = await db
        .prepare('SELECT DISTINCT card_id FROM season_rewards WHERE name_key = ?')
        .bind(nameKey)
        .all();
      const bossRows = await db
        .prepare('SELECT DISTINCT card_id FROM boss_rewards WHERE name_key = ?')
        .bind(nameKey)
        .all();
      const out = [];
      for (const row of [...((rows && rows.results) || []), ...((bossRows && bossRows.results) || [])]) {
        if (row && row.card_id && !out.includes(row.card_id)) out.push(row.card_id);
      }
      return out;
    },
    async getAccountLock(key) {
      await ready();
      const row = await db
        .prepare('SELECT locked_at, reason FROM account_locks WHERE name_key = ?')
        .bind(key)
        .first();
      return row ? { lockedAt: row.locked_at, reason: row.reason } : null;
    },
    async setAccountLock(key, reason, now) {
      await ready();
      await db
        .prepare(
          'INSERT INTO account_locks (name_key, locked_at, reason) VALUES (?, ?, ?) ON CONFLICT(name_key) DO UPDATE SET reason = excluded.reason',
        )
        .bind(key, now, reason || 'manual')
        .run();
      return true;
    },
    async clearAccountLock(key) {
      await ready();
      const result = await db.prepare('DELETE FROM account_locks WHERE name_key = ?').bind(key).run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async getDailyPulls(key, day) {
      await ready();
      const row = await db
        .prepare('SELECT pulls, observed, updated_at FROM daily_pulls WHERE name_key = ? AND day = ?')
        .bind(key, day)
        .first();
      return row
        ? { pulls: Number(row.pulls) || 0, observed: Number(row.observed) || 0, updatedAt: row.updated_at }
        : { pulls: 0, observed: 0, updatedAt: null };
    },
    async addDailyPulls(key, day, count, now) {
      await ready();
      const add = Math.max(0, Math.floor(Number(count) || 0));
      await db
        .prepare(
          'INSERT INTO daily_pulls (name_key, day, pulls, observed, updated_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(name_key, day) DO UPDATE SET pulls = pulls + excluded.pulls, updated_at = excluded.updated_at',
        )
        .bind(key, day, add, now)
        .run();
      return this.getDailyPulls(key, day);
    },
    async addObservedPulls(key, day, count, now) {
      await ready();
      const add = Math.max(0, Math.floor(Number(count) || 0));
      await db
        .prepare(
          'INSERT INTO daily_pulls (name_key, day, pulls, observed, updated_at) VALUES (?, ?, 0, ?, ?) ON CONFLICT(name_key, day) DO UPDATE SET observed = observed + excluded.observed, updated_at = excluded.updated_at',
        )
        .bind(key, day, add, now)
        .run();
      return this.getDailyPulls(key, day);
    },
    async getBattleReward(key, winId) {
      await ready();
      const row = await db
        .prepare(
          'SELECT name_key, win_id, day, awarded_at, coins, rips FROM battle_rewards WHERE name_key = ? AND win_id = ?',
        )
        .bind(key, winId)
        .first();
      return row
        ? {
            nameKey: row.name_key,
            winId: row.win_id,
            day: row.day,
            awardedAt: row.awarded_at,
            coins: row.coins,
            rips: row.rips,
          }
        : null;
    },
    async putBattleReward(rewardRow) {
      await ready();
      const result = await db
        .prepare(
          'INSERT OR IGNORE INTO battle_rewards (name_key, win_id, day, awarded_at, coins, rips) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(rewardRow.nameKey, rewardRow.winId, rewardRow.day, rewardRow.awardedAt, rewardRow.coins, rewardRow.rips)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async listBattleRewards(key, sinceMs) {
      await ready();
      const rows = await db
        .prepare(
          'SELECT name_key, win_id, day, awarded_at, coins, rips FROM battle_rewards WHERE name_key = ? AND awarded_at >= ? ORDER BY awarded_at ASC',
        )
        .bind(key, sinceMs)
        .all();
      return ((rows && rows.results) || []).map((row) => ({
        nameKey: row.name_key,
        winId: row.win_id,
        day: row.day,
        awardedAt: row.awarded_at,
        coins: row.coins,
        rips: row.rips,
      }));
    },
    async getBossWeek(weekKey) {
      await ready();
      const row = await db
        .prepare(
          'SELECT week_key, boss_card_id, boss_base_card_id, boss_name, max_hp, hp, starts_at, ends_at, finalized_at, winner_name FROM boss_weeks WHERE week_key = ?',
        )
        .bind(weekKey)
        .first();
      return row ? bossWeekFromRow(row) : null;
    },
    async putBossWeek(week) {
      await ready();
      await db
        .prepare(
          'INSERT INTO boss_weeks (week_key, boss_card_id, boss_base_card_id, boss_name, max_hp, hp, starts_at, ends_at, finalized_at, winner_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(week_key) DO UPDATE SET boss_card_id = excluded.boss_card_id, boss_base_card_id = excluded.boss_base_card_id, boss_name = excluded.boss_name, max_hp = excluded.max_hp, hp = excluded.hp, starts_at = excluded.starts_at, ends_at = excluded.ends_at, finalized_at = excluded.finalized_at, winner_name = excluded.winner_name',
        )
        .bind(
          week.weekKey,
          week.bossCardId,
          week.bossBaseCardId || '',
          week.bossName,
          week.maxHp,
          week.hp,
          week.startsAt,
          week.endsAt,
          week.finalizedAt == null ? null : week.finalizedAt,
          week.winnerName == null ? null : week.winnerName,
        )
        .run();
      return true;
    },
    async listBossWeeks() {
      await ready();
      const rows = await db
        .prepare(
          'SELECT week_key, boss_card_id, boss_base_card_id, boss_name, max_hp, hp, starts_at, ends_at, finalized_at, winner_name FROM boss_weeks ORDER BY starts_at DESC',
        )
        .all();
      return ((rows && rows.results) || []).map(bossWeekFromRow);
    },
    async damageBossWeek(weekKey, amount) {
      await ready();
      const hit = Math.max(0, Math.floor(Number(amount) || 0));
      await db
        .prepare('UPDATE boss_weeks SET hp = MAX(0, hp - ?) WHERE week_key = ?')
        .bind(hit, weekKey)
        .run();
      return this.getBossWeek(weekKey);
    },
    async getBossDamage(weekKey, key) {
      await ready();
      const row = await db
        .prepare(
          'SELECT week_key, name_key, name, damage, best, fights, updated_at FROM boss_damage WHERE week_key = ? AND name_key = ?',
        )
        .bind(weekKey, key)
        .first();
      return row ? bossDamageFromRow(row) : null;
    },
    async addBossDamage(weekKey, key, name, amount, now) {
      await ready();
      const hit = Math.max(0, Math.floor(Number(amount) || 0));
      await db
        .prepare(
          'INSERT INTO boss_damage (week_key, name_key, name, damage, best, fights, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?) ON CONFLICT(week_key, name_key) DO UPDATE SET name = excluded.name, damage = damage + excluded.damage, best = MAX(best, excluded.best), fights = fights + 1, updated_at = excluded.updated_at',
        )
        .bind(weekKey, key, name, hit, hit, now)
        .run();
      return this.getBossDamage(weekKey, key);
    },
    async listBossDamage(weekKey) {
      await ready();
      const rows = await db
        .prepare(
          'SELECT week_key, name_key, name, damage, best, fights, updated_at FROM boss_damage WHERE week_key = ? ORDER BY damage DESC, best DESC, name ASC',
        )
        .bind(weekKey)
        .all();
      return ((rows && rows.results) || []).map(bossDamageFromRow);
    },
    async getBossFight(key, fightId) {
      await ready();
      const row = await db
        .prepare(
          'SELECT name_key, fight_id, week_key, day, damage, created_at, finished_at FROM boss_fights WHERE name_key = ? AND fight_id = ?',
        )
        .bind(key, fightId)
        .first();
      return row ? bossFightFromRow(row) : null;
    },
    async putBossFight(fight) {
      await ready();
      const result = await db
        .prepare(
          'INSERT OR IGNORE INTO boss_fights (name_key, fight_id, week_key, day, damage, created_at) VALUES (?, ?, ?, ?, 0, ?)',
        )
        .bind(fight.nameKey, fight.fightId, fight.weekKey, fight.day, fight.createdAt)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async finishBossFight(key, fightId, damage, now) {
      await ready();
      await db
        .prepare('UPDATE boss_fights SET damage = ?, finished_at = ? WHERE name_key = ? AND fight_id = ?')
        .bind(Math.max(0, Math.floor(Number(damage) || 0)), now, key, fightId)
        .run();
      return true;
    },
    async deleteBossFight(key, fightId) {
      await ready();
      await db.prepare('DELETE FROM boss_fights WHERE name_key = ? AND fight_id = ?').bind(key, fightId).run();
      return true;
    },
    async getBossTries(key, day) {
      await ready();
      const row = await db
        .prepare('SELECT used, extra, last_fight_at, updated_at FROM boss_tries WHERE name_key = ? AND day = ?')
        .bind(key, day)
        .first();
      return row
        ? {
            used: Number(row.used) || 0,
            extra: Number(row.extra) || 0,
            lastFightAt: Number(row.last_fight_at) || 0,
            updatedAt: row.updated_at,
          }
        : { used: 0, extra: 0, lastFightAt: 0, updatedAt: null };
    },
    async claimBossTry(key, day, maxTries, now) {
      await ready();
      await db
        .prepare(
          'INSERT OR IGNORE INTO boss_tries (name_key, day, used, extra, last_fight_at, updated_at) VALUES (?, ?, 0, 0, 0, ?)',
        )
        .bind(key, day, now)
        .run();
      const result = await db
        .prepare(
          'UPDATE boss_tries SET used = used + 1, last_fight_at = ?, updated_at = ? WHERE name_key = ? AND day = ? AND used < ?',
        )
        .bind(now, now, key, day, maxTries)
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async refundBossTry(key, day, now) {
      await ready();
      await db
        .prepare('UPDATE boss_tries SET used = MAX(0, used - 1), updated_at = ? WHERE name_key = ? AND day = ?')
        .bind(now, key, day)
        .run();
      return true;
    },
    async addBossExtraTry(key, day, now) {
      await ready();
      await db
        .prepare(
          'INSERT INTO boss_tries (name_key, day, used, extra, last_fight_at, updated_at) VALUES (?, ?, 0, 1, 0, ?) ON CONFLICT(name_key, day) DO UPDATE SET extra = extra + 1, updated_at = excluded.updated_at',
        )
        .bind(key, day, now)
        .run();
      return this.getBossTries(key, day);
    },
    async getBossReward(weekKey, key) {
      await ready();
      const row = await db
        .prepare(
          'SELECT week_key, name_key, name, place, damage, coins, card_id, awarded_at, paid FROM boss_rewards WHERE week_key = ? AND name_key = ?',
        )
        .bind(weekKey, key)
        .first();
      return row ? bossRewardFromRow(row) : null;
    },
    async claimBossReward(reward) {
      await ready();
      const result = await db
        .prepare(
          'INSERT OR IGNORE INTO boss_rewards (week_key, name_key, name, place, damage, coins, card_id, awarded_at, paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
        )
        .bind(
          reward.weekKey,
          reward.nameKey,
          reward.name,
          reward.place,
          reward.damage,
          reward.coins,
          reward.cardId == null ? null : reward.cardId,
          reward.awardedAt,
        )
        .run();
      const changes = result && result.meta ? Number(result.meta.changes) : 0;
      return changes > 0;
    },
    async listBossRewardsForWeek(weekKey) {
      await ready();
      const rows = await db
        .prepare(
          'SELECT week_key, name_key, name, place, damage, coins, card_id, awarded_at, paid FROM boss_rewards WHERE week_key = ? ORDER BY place ASC',
        )
        .bind(weekKey)
        .all();
      return ((rows && rows.results) || []).map(bossRewardFromRow);
    },
    async markBossRewardPaid(weekKey, key, now) {
      await ready();
      await db
        .prepare('UPDATE boss_rewards SET paid = 1, paid_at = ? WHERE week_key = ? AND name_key = ?')
        .bind(now, weekKey, key)
        .run();
      return true;
    },
    async addSecurityFlag(flag) {
      await ready();
      const result = await db
        .prepare('INSERT INTO security_flags (name_key, kind, detail, created_at, reviewed) VALUES (?, ?, ?, ?, 0)')
        .bind(flag.nameKey, flag.kind, flag.detail || '', flag.createdAt)
        .run();
      return result && result.meta ? result.meta.last_row_id : null;
    },
    async listSecurityFlags() {
      await ready();
      const rows = await db
        .prepare('SELECT id, name_key, kind, detail, created_at, reviewed FROM security_flags ORDER BY id ASC')
        .all();
      return ((rows && rows.results) || []).map((row) => ({
        id: row.id,
        nameKey: row.name_key,
        kind: row.kind,
        detail: row.detail,
        createdAt: row.created_at,
        reviewed: Boolean(row.reviewed),
      }));
    },
    async listPublicRooms(now) {
      await ready();
      const rows = await db
        .prepare('SELECT data FROM rooms WHERE expires_at > ? ORDER BY expires_at DESC LIMIT 200')
        .bind(now)
        .all();
      const out = [];
      for (const row of (rows && rows.results) || []) {
        try {
          const room = JSON.parse(row.data);
          if (room && room.public && room.status === 'waiting' && room.players && room.players.host && !room.players.guest) {
            out.push(room);
          }
        } catch {
          // Skip a broken room row.
        }
      }
      return out;
    },
  };
}

// ---------------------------------------------------------------------------
// Usernames
// ---------------------------------------------------------------------------

/**
 * Claim a username for good. Taken names are refused, also in other case or with spaces.
 * The first claim of Freddie_Mercury also gives that account the four Untouchable band cards.
 */
export async function claimUsername(store, rawName, { now = Date.now() } = {}) {
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const key = usernameKey(checked.name);
  const created = await store.claimUsername(key, checked.name, now);
  if (!created) return fail('username_taken');
  const granted = grantedCardsFor(checked.name);
  if (granted.length > 0) {
    return { ok: true, name: checked.name, granted };
  }
  return { ok: true, name: checked.name };
}

/**
 * The special cards an account may own. Only Freddie_Mercury gets them.
 * The app asks this so a device that saved the name before this update still gets the cards.
 */
export function specialGrant(rawName) {
  const checked = validateUsername(rawName);
  if (checked.ok) {
    const cards = grantedCardsFor(checked.name);
    if (cards.length > 0) return { ok: true, name: checked.name, cards };
  }
  return { ok: true, cards: [] };
}

// ---------------------------------------------------------------------------
// Accounts: username + password, password hashed, sessions in the store
// ---------------------------------------------------------------------------

function accountResult(name, token, extra = {}) {
  const result = { ok: true, name, token, ...extra };
  const granted = grantedCardsFor(name);
  if (granted.length > 0) result.granted = granted;
  return result;
}

async function startSession(store, key, now) {
  const token = randomSessionToken();
  await store.createSession(await sha256Hex(token), key, now);
  return token;
}

// A valid hash that matches no password. Checking a wrong name against it does
// the same slow work as a real check, so the reply time does not show if a name exists.
const DUMMY_PASSWORD_HASH = `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${'00'.repeat(16)}$${'00'.repeat(32)}`;

function limitKeys(accountKey, ip) {
  const keys = [{ key: `acct:${accountKey}`, max: SIGNIN_MAX_FAILURES }];
  const address = String(ip ?? '').trim();
  if (address) keys.push({ key: `ip:${address}`, max: SIGNIN_MAX_IP_FAILURES });
  return keys;
}

function freshAttempt(row, now) {
  if (!row) return { count: 0, windowStart: now, lockedUntil: 0 };
  if (row.lockedUntil > 0 && now < row.lockedUntil) return row;
  if (row.lockedUntil > 0 || now - row.windowStart >= SIGNIN_WINDOW_MS) {
    return { count: 0, windowStart: now, lockedUntil: 0 };
  }
  return row;
}

async function signinLocked(store, keys, now) {
  for (const { key } of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = freshAttempt(await store.getSigninAttempt(key), now);
    if (row.lockedUntil > now) return true;
  }
  return false;
}

async function recordSigninFailure(store, keys, now) {
  for (const { key, max } of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = freshAttempt(await store.getSigninAttempt(key), now);
    row.count += 1;
    if (row.count >= max) row.lockedUntil = now + SIGNIN_WINDOW_MS;
    // eslint-disable-next-line no-await-in-loop
    await store.putSigninAttempt(key, row);
  }
}

/**
 * Create an account and sign in. A name that is already taken (even a name
 * saved before passwords existed, with no password yet) is refused. Nobody can
 * take over an old name by typing a new password.
 */
export async function signUpAccount(store, { name, password, now = Date.now() } = {}) {
  const checked = validateUsername(name);
  if (!checked.ok) return checked;
  const pw = validatePassword(password);
  if (!pw.ok) return pw;
  const key = usernameKey(checked.name);
  if (await store.hasUsername(key)) return fail('account_exists');
  const created = await store.claimUsername(key, checked.name, now);
  if (!created) return fail('account_exists');
  const stored = await store.putCredential(key, await hashPassword(pw.password), now);
  if (!stored) return fail('account_exists');
  const token = await startSession(store, key, now);
  await store.touchPresence(key, now);
  return accountResult(checked.name, token);
}

/**
 * Sign in with the username and password. Wrong details are refused with the
 * same reply for a wrong password and an unknown name, so the reply does not
 * show if a username exists. A name with no stored password cannot sign in.
 * Too many wrong tries lock that account or that address for 15 minutes.
 */
export async function signInAccount(store, { name, password, now = Date.now(), ip = '' } = {}) {
  const checked = validateUsername(name);
  if (!checked.ok) return checked;
  const pw = validatePassword(password);
  if (!pw.ok) return pw;
  const key = usernameKey(checked.name);
  const limits = limitKeys(key, ip);
  if (await signinLocked(store, limits, now)) return fail('too_many_attempts');
  const canonical = await store.getName(key);
  const credential = canonical ? await store.getCredential(key) : null;
  let good = false;
  if (credential) good = await verifyPassword(pw.password, credential.hash);
  else await verifyPassword(pw.password, DUMMY_PASSWORD_HASH);
  if (!good) {
    await recordSigninFailure(store, limits, now);
    return fail('bad_credentials');
  }
  await store.deleteSigninAttempt(`acct:${key}`);
  if (await accountIsLocked(store, key)) return lockedResult();
  const token = await startSession(store, key, now);
  await store.touchPresence(key, now);
  await processSeasons(store, now);
  await processBoss(store, now);
  return accountResult(canonical, token);
}

function sessionExpired(session, now) {
  const created = Number(session && session.createdAt);
  return !Number.isFinite(created) || now - created >= SESSION_TTL_MS;
}

/** Check a saved session token and return the signed-in name. Expired sessions stop working. */
export async function getSessionAccount(store, { token, now = Date.now() } = {}) {
  const clean = typeof token === 'string' ? token.trim() : '';
  if (!clean) return fail('bad_session');
  const tokenHash = await sha256Hex(clean);
  const session = await store.getSession(tokenHash);
  if (!session) return fail('bad_session');
  if (sessionExpired(session, now)) {
    await store.deleteSession(tokenHash);
    return fail('bad_session');
  }
  const name = await store.getName(session.nameKey);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, session.nameKey)) return lockedResult();
  await store.touchPresence(session.nameKey, now);
  await processSeasons(store, now);
  await processBoss(store, now);
  const result = { ok: true, name };
  const granted = grantedCardsFor(name);
  if (granted.length > 0) result.granted = granted;
  return result;
}

/**
 * Change the password of the signed-in account. The current password must
 * match and the new password must be 6 to 128 characters. The new password
 * gets a new random salt and hash. Wrong current passwords use the same
 * lockout and the same generic wrong-details reply as sign in.
 */
export async function changePasswordAccount(
  store,
  { token, currentPassword, newPassword, now = Date.now(), ip = '' } = {},
) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  const next = validatePassword(newPassword);
  if (!next.ok) return next;
  const limits = limitKeys(key, ip);
  if (await signinLocked(store, limits, now)) return fail('too_many_attempts');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  const credential = await store.getCredential(key);
  const current = typeof currentPassword === 'string' ? currentPassword : '';
  let good = false;
  if (credential && current.length > 0 && current.length <= PASSWORD_MAX) {
    good = await verifyPassword(current, credential.hash);
  } else {
    await verifyPassword(current || 'x', DUMMY_PASSWORD_HASH);
  }
  if (!good) {
    await recordSigninFailure(store, limits, now);
    return fail('bad_credentials');
  }
  const updated = await store.updateCredential(key, await hashPassword(next.password), now);
  if (!updated) return fail('bad_credentials');
  await store.deleteSigninAttempt(`acct:${key}`);
  return { ok: true, name };
}

/** Sign out: the session token stops working. */
export async function signOutAccount(store, { token } = {}) {
  const clean = typeof token === 'string' ? token.trim() : '';
  if (clean) await store.deleteSession(await sha256Hex(clean));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Saved progress (collection, coins, rips and battle record) per account
// ---------------------------------------------------------------------------

async function sessionNameKey(store, token, now = Date.now()) {
  const clean = typeof token === 'string' ? token.trim() : '';
  if (!clean) return null;
  const tokenHash = await sha256Hex(clean);
  const session = await store.getSession(tokenHash);
  if (!session) return null;
  if (sessionExpired(session, now)) {
    await store.deleteSession(tokenHash);
    return null;
  }
  return session.nameKey;
}

/** The band cards belong only to Freddie_Mercury. The loser card belongs only to Sushi.
 *  The Season Crown belongs only to accounts with a season_rewards row.
 *  `allowedRewardIds` comes from the server's season_rewards table, never from the save. */
function applySpecialCards(name, profile, allowedRewardIds = []) {
  const collection = { ...profile.collection };
  let changed = false;
  const allowed = grantedCardsFor(name);
  for (const id of ALL_SPECIAL_CARD_IDS) {
    if (allowed.includes(id)) {
      if (!((collection[id] ?? 0) > 0)) {
        collection[id] = 1;
        changed = true;
      }
    } else if (Object.prototype.hasOwnProperty.call(collection, id)) {
      delete collection[id];
      changed = true;
    }
  }
  const rewardAllowed = new Set(Array.isArray(allowedRewardIds) ? allowedRewardIds : []);
  for (const id of SEASON_REWARD_CARD_IDS) {
    if (rewardAllowed.has(id)) {
      if (collection[id] !== 1) {
        collection[id] = 1;
        changed = true;
      }
    } else if (Object.prototype.hasOwnProperty.call(collection, id)) {
      delete collection[id];
      changed = true;
    }
  }
  for (const id of BOSS_REWARD_CARD_IDS) {
    if (rewardAllowed.has(id)) {
      if (collection[id] !== 1) {
        collection[id] = 1;
        changed = true;
      }
    } else if (Object.prototype.hasOwnProperty.call(collection, id)) {
      delete collection[id];
      changed = true;
    }
  }
  return changed ? { ...profile, collection } : profile;
}

/** Reward card ids the server has awarded to this account (D1 season_rewards rows). */
async function rewardCardIds(store, key) {
  if (typeof store.getRewardCardIds !== 'function') return [];
  const ids = await store.getRewardCardIds(key);
  return Array.isArray(ids) ? ids : [];
}

/** Read the saved progress of the signed-in account. */
export async function getAccountProgress(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  await processSeasons(store, now);
  await processBoss(store, now);
  const row = await store.getProgress(key);
  const rewardIds = await rewardCardIds(store, key);
  const progress = applySpecialCards(name, normalizeProfile(row ? row.profile : null), rewardIds);
  const achievementState =
    typeof store.getAchievementState === 'function'
      ? await store.getAchievementState(key, dayKey(now))
      : { earned: [] };
  return {
    ok: true,
    name,
    progress,
    updatedAt: row ? row.updatedAt : null,
    achievements: achievementState.earned,
  };
}

/**
 * Save progress for the signed-in account. The incoming save is merged with
 * what the account already has, so offline play from any device is kept.
 * With reset: true the account save is replaced (Reset all progress).
 */
export async function saveAccountProgress(
  store,
  { token, progress: raw, reset = false, now = Date.now() } = {},
) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  const prevRow = await store.getProgress(key);
  // Variants and fused cards are owned by the server: a save from a device can
  // never add or change them. Only shop purchases and /api/fusion set them.
  // Fusion consumption stamps are owned by the server too: a device can only
  // repeat a stamp the server already gave it, never make a newer one. A stale
  // save with an older stamp cannot bring a card used in a fusion back.
  const prevFusedStamps = normalizeProfile(prevRow ? prevRow.profile : null).fusedStamps;
  const rawStamps = normalizeProfile(raw).fusedStamps;
  const safeFusedStamps = {};
  for (const cardId of Object.keys(prevFusedStamps)) {
    const allowed = prevFusedStamps[cardId];
    const fromClient = rawStamps[cardId] || 0;
    const stamp = fromClient > 0 && fromClient <= allowed ? fromClient : 0;
    if (stamp > 0) safeFusedStamps[cardId] = stamp;
  }
  const incoming = { ...normalizeProfile(raw), variants: {}, fusions: [], fusedStamps: safeFusedStamps };
  let next = incoming;
  if (!reset) {
    const savedVariants = normalizeProfile(prevRow ? prevRow.profile : null).variants;
    next = { ...mergeProfiles(prevRow ? prevRow.profile : null, incoming), variants: savedVariants };
  }
  // Coins spent in the shop are kept by the server. A save from another device
  // can never give those coins back.
  const shopSpend = typeof store.getShopSpend === 'function' ? await store.getShopSpend(key) : 0;
  if (shopSpend > next.coinsSpent) {
    const coinsSpent = shopSpend;
    const coinsEarned = Math.max(next.coinsEarned, coinsSpent);
    next = { ...next, coinsSpent, coinsEarned, coins: Math.max(0, coinsEarned - coinsSpent) };
  }
  const rewardIds = await rewardCardIds(store, key);
  next = applySpecialCards(name, next, rewardIds);
  const day = dayKey(now);
  const prevProfile = prevRow ? normalizeProfile(prevRow.profile) : null;
  // Sushi can open at most 10 rips per day. Every save is compared with the
  // previous saved profile, so the old total (20,440 rips spent) is a baseline
  // and never locks him. Only new pulls today count. If the save shows more
  // than 10 pulls today, lock the account and refuse the save.
  if (isSushiUsername(name)) {
    let extraPulls = 0;
    if (prevProfile) {
      const spentDelta = Math.max(0, (Number(next.ripsSpent) || 0) - (Number(prevProfile.ripsSpent) || 0));
      const freePull = next.lastRipDay === day && prevProfile.lastRipDay !== day ? 1 : 0;
      extraPulls = spentDelta + freePull;
    }
    if (extraPulls > 0) await store.addObservedPulls(key, day, extraPulls, now);
    const pullsRow = await store.getDailyPulls(key, day);
    const totalPulls = Math.max(Number(pullsRow.pulls) || 0, Number(pullsRow.observed) || 0);
    if (totalPulls > SUSHI_DAILY_PULL_LIMIT) {
      await store.setAccountLock(key, 'daily_pulls_exceeded', now);
      await flagSecurity(store, {
        nameKey: key,
        kind: 'sushi_daily_pull_limit',
        detail: `save day=${day} pulls=${pullsRow.pulls} observed=${pullsRow.observed} extra=${extraPulls}`,
        createdAt: now,
      });
      return lockedResult();
    }
  }
  // Flag wallet jumps that come with no new battle wins. Server-paid rewards
  // (battles, quests, shop, online rooms) update the stored save itself first,
  // so a normal save never shows this jump. Old app versions use this same
  // endpoint, so they cannot get around the check.
  if (!reset && prevProfile) {
    const coinJump = (Number(next.coinsEarned) || 0) > (Number(prevProfile.coinsEarned) || 0);
    const ripJump = (Number(next.ripsEarned) || 0) > (Number(prevProfile.ripsEarned) || 0);
    const prevWins = Number(prevProfile.record && prevProfile.record.wins) || 0;
    const nextWins = Number(next.record && next.record.wins) || 0;
    if ((coinJump || ripJump) && nextWins <= prevWins) {
      await flagSecurity(store, {
        nameKey: key,
        kind: 'wallet_jump_no_wins',
        detail: `coinsEarned ${prevProfile.coinsEarned}->${next.coinsEarned}, ripsEarned ${prevProfile.ripsEarned}->${next.ripsEarned}, wins ${prevWins}->${nextWins}, coins ${prevProfile.coins}->${next.coins}`,
        createdAt: now,
      });
    }
  }
  await store.putProgress(key, next, now);
  // Achievements are checked here, on the server save. One small check reads
  // the server streak, today's claimed dailies and the badges already earned.
  const achievementState =
    typeof store.getAchievementState === 'function'
      ? await store.getAchievementState(key, dayKey(now))
      : { streak: 0, dailyClaimed: 0, earned: [] };
  const facts = { streak: achievementState.streak, dailyClaimed: achievementState.dailyClaimed };
  const earnedRows = Array.isArray(achievementState.earned) ? achievementState.earned : [];
  const newAchievements = newlyEarned(next, facts, earnedRows);
  if (newAchievements.length > 0 && typeof store.grantAchievements === 'function') {
    await store.grantAchievements(key, newAchievements, now);
  }
  const achievements = [
    ...earnedRows,
    ...newAchievements.map((id) => ({ id, earnedAt: now })),
  ];
  return { ok: true, name, progress: next, updatedAt: now, achievements, newAchievements };
}

/**
 * Count rip pulls on the server. Sushi can pull at most 10 times per UTC day;
 * the 11th request is refused and locks the account automatically. Other
 * accounts are counted too, without the daily limit.
 */
export async function claimRipPulls(store, { token, count = 1, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  const day = dayKey(now);
  const requested = Math.max(1, Math.min(100, Math.floor(Number(count) || 1)));
  if (isSushiUsername(name)) {
    const row = await store.getDailyPulls(key, day);
    const used = Math.max(Number(row.pulls) || 0, Number(row.observed) || 0);
    if (used + requested > SUSHI_DAILY_PULL_LIMIT) {
      await store.setAccountLock(key, 'daily_pull_limit', now);
      await flagSecurity(store, {
        nameKey: key,
        kind: 'sushi_daily_pull_limit',
        detail: `request=${requested} day=${day} pulls=${row.pulls} observed=${row.observed}`,
        createdAt: now,
      });
      const result = fail('daily_pull_limit');
      result.locked = true;
      result.remaining = Math.max(0, SUSHI_DAILY_PULL_LIMIT - used);
      return result;
    }
    const updated = await store.addDailyPulls(key, day, requested, now);
    const total = Math.max(Number(updated.pulls) || 0, Number(updated.observed) || 0);
    return {
      ok: true,
      name,
      day,
      counted: requested,
      pulls: total,
      limit: SUSHI_DAILY_PULL_LIMIT,
      remaining: Math.max(0, SUSHI_DAILY_PULL_LIMIT - total),
    };
  }
  const updated = await store.addDailyPulls(key, day, requested, now);
  return { ok: true, name, day, counted: requested, pulls: Number(updated.pulls) || requested, limit: null };
}

/**
 * Pay one computer battle win on the server: 25 coins + 1 extra rip, once per
 * winId. A minimum gap between paid wins and hourly/daily caps stop an
 * autoclicker. Normal fast play stays well inside these limits.
 */
export async function claimBattleReward(store, { token, winId, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  const id = typeof winId === 'string' ? winId.trim() : '';
  if (!id || id.length > 80 || !/^[A-Za-z0-9:_-]+$/.test(id)) return fail('bad_win');

  const rewardIds = await rewardCardIds(store, key);
  const currentProgress = async () => {
    const saved = await store.getProgress(key);
    return applySpecialCards(name, normalizeProfile(saved ? saved.profile : null), rewardIds);
  };

  const existing = await store.getBattleReward(key, id);
  if (existing) {
    return {
      ok: true,
      name,
      winId: id,
      duplicate: true,
      coins: existing.coins,
      extraRips: existing.rips,
      reward: { coins: existing.coins, extraRips: existing.rips },
      progress: await currentProgress(),
    };
  }

  const day = dayKey(now);
  const dayStart = Date.parse(`${day}T00:00:00.000Z`);
  const since = Math.min(now - BATTLE_HOUR_MS, Number.isFinite(dayStart) ? dayStart : now - BATTLE_HOUR_MS);
  const recent = await store.listBattleRewards(key, since);
  const lastReward = recent.length > 0 ? recent[recent.length - 1] : null;
  const lastAt = lastReward ? Number(lastReward.awardedAt) || 0 : 0;
  if (lastAt > 0 && now - lastAt < BATTLE_MIN_INTERVAL_MS) {
    const waitMs = BATTLE_MIN_INTERVAL_MS - (now - lastAt);
    await flagSecurity(store, {
      nameKey: key,
      kind: 'battle_too_fast',
      detail: `winId=${id} gapMs=${now - lastAt} waitMs=${waitMs}`,
      createdAt: now,
    });
    const result = fail('battle_too_fast');
    result.waitMs = waitMs;
    return result;
  }
  const hourCount = recent.filter((row) => now - Number(row.awardedAt) < BATTLE_HOUR_MS).length;
  const dayCount = recent.filter((row) => row.day === day).length;
  if (hourCount >= BATTLE_HOURLY_CAP || dayCount >= BATTLE_DAILY_CAP) {
    await flagSecurity(store, {
      nameKey: key,
      kind: 'battle_reward_limit',
      detail: `winId=${id} hour=${hourCount}/${BATTLE_HOURLY_CAP} day=${dayCount}/${BATTLE_DAILY_CAP}`,
      createdAt: now,
    });
    const result = fail('battle_reward_limit');
    result.limits = { hourly: BATTLE_HOURLY_CAP, daily: BATTLE_DAILY_CAP };
    return result;
  }

  const claimed = await store.putBattleReward({
    nameKey: key,
    winId: id,
    day,
    awardedAt: now,
    coins: BATTLE_REWARD_COINS,
    rips: BATTLE_REWARD_RIPS,
  });
  if (!claimed) {
    const row = await store.getBattleReward(key, id);
    return {
      ok: true,
      name,
      winId: id,
      duplicate: true,
      coins: row ? row.coins : BATTLE_REWARD_COINS,
      extraRips: row ? row.rips : BATTLE_REWARD_RIPS,
      reward: { coins: row ? row.coins : BATTLE_REWARD_COINS, extraRips: row ? row.rips : BATTLE_REWARD_RIPS },
      progress: await currentProgress(),
    };
  }

  const saved = await store.getProgress(key);
  const current = normalizeProfile(saved ? saved.profile : null);
  const rewarded = {
    ...current,
    coins: current.coins + BATTLE_REWARD_COINS,
    coinsEarned: current.coinsEarned + BATTLE_REWARD_COINS,
    extraRips: current.extraRips + BATTLE_REWARD_RIPS,
    ripsEarned: current.ripsEarned + BATTLE_REWARD_RIPS,
  };
  const next = applySpecialCards(name, rewarded, rewardIds);
  await store.putProgress(key, next, now);
  return {
    ok: true,
    name,
    winId: id,
    coins: BATTLE_REWARD_COINS,
    extraRips: BATTLE_REWARD_RIPS,
    reward: { coins: BATTLE_REWARD_COINS, extraRips: BATTLE_REWARD_RIPS },
    progress: next,
    limits: {
      hourly: BATTLE_HOURLY_CAP,
      daily: BATTLE_DAILY_CAP,
      remainingHour: Math.max(0, BATTLE_HOURLY_CAP - hourCount - 1),
      remainingDay: Math.max(0, BATTLE_DAILY_CAP - dayCount - 1),
    },
  };
}

/** Manual unlock: clears the account lock row so the player can sign in again. */
export async function unlockAccount(store, name) {
  if (typeof store.clearAccountLock !== 'function') return false;
  return store.clearAccountLock(usernameKey(name));
}

// ---------------------------------------------------------------------------
// Battle simulation (same rules and computer logic as the normal battle)
// ---------------------------------------------------------------------------

export const ONLINE_TEAM_SIZE = 3;

/** Normalise one side of an online fight: a 3-card team, or one card for old callers. */
function teamEntries(side) {
  if (side && Array.isArray(side.team) && side.team.length > 0) {
    return side.team.map((entry) => {
      const cardId = typeof entry === 'string' ? entry : (entry && (entry.cardId || entry.id));
      const card = entry && entry.card && entry.card.id === cardId ? entry.card : getCard(cardId);
      if (!card) throw new Error('Unknown card in online battle');
      return { cardId, card };
    });
  }
  const cardId = side && side.cardId;
  const card = side && side.card && side.card.id === cardId ? side.card : getCard(cardId);
  if (!card) throw new Error('Unknown card in online battle');
  return [{ cardId, card }];
}

/** A fresh fighter side for a card that just came in (used for the switch replay step). */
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

/**
 * Simulate a 3v3 online team fight.
 * Card 1 of each side starts. When a card is knocked out, the next card on that
 * side comes in at full health, and the surviving card keeps its remaining HP.
 * The side with cards left when the other side runs out wins.
 * The normal battle rules and the normal computer moves are used for every action.
 */
export function simulateOnlineBattle({ host, guest, now = Date.now(), rng = Math.random }) {
  const hostTeam = teamEntries(host);
  const guestTeam = teamEntries(guest);
  const names = { host: host.name, guest: guest.name };
  const teams = { host: hostTeam.map((entry) => entry.cardId), guest: guestTeam.map((entry) => entry.cardId) };
  const steps = [];
  const log = [];
  const duels = [];
  let hostIndex = 0;
  let guestIndex = 0;
  // The survivor carries its remaining HP and ability use into the next fight.
  const carry = { host: null, guest: null };
  let turn = 'host';
  let winnerRole = null;
  let draw = false;
  const maxTurns = MAX_BATTLE_TURNS * Math.max(hostTeam.length, guestTeam.length) + 30;
  let guard = 0;

  while (!winnerRole && !draw && guard < maxTurns) {
    const hostEntry = hostTeam[hostIndex];
    const guestEntry = guestTeam[guestIndex];
    if (!hostEntry || !guestEntry) break;
    const bout = createBattle({
      id: `online-${now}-${duels.length}`,
      channelId: null,
      challenger: { userId: 'host', name: host.name, card: hostEntry.card },
      opponent: { userId: 'guest', name: guest.name, card: guestEntry.card },
      now: new Date(now),
    });
    if (carry.host) {
      bout.players.host.hp = Math.min(bout.players.host.max_hp, Math.max(1, carry.host.hp));
      bout.players.host.ability_used = Boolean(carry.host.abilityUsed);
    }
    if (carry.guest) {
      bout.players.guest.hp = Math.min(bout.players.guest.max_hp, Math.max(1, carry.guest.hp));
      bout.players.guest.ability_used = Boolean(carry.guest.abilityUsed);
    }
    bout.turn = turn;
    let boutDone = false;

    while (!boutDone && !winnerRole && !draw && guard < maxTurns) {
      const actor = bout.turn;
      const foeRole = actor === 'host' ? 'guest' : 'host';
      let action = chooseAiAction(bout, actor, ONLINE_DIFFICULTY, rng);
      let result = applyAction(bout, actor, action);
      if (!result.ok) {
        action = 'attack';
        result = applyAction(bout, actor, action);
      }
      guard += 1;
      // The normal battle win/draw lines are replaced by team lines below.
      const events = result.events.filter(
        (line) => !String(line).startsWith('🏆 ') && !String(line).startsWith('⚖️ '),
      );
      const players = clone(bout.players);
      const mySide = bout.players[actor];
      const foeSide = bout.players[foeRole];
      const myEntry = actor === 'host' ? hostEntry : guestEntry;
      const foeEntry = foeRole === 'host' ? hostEntry : guestEntry;

      if (foeSide.hp <= 0) {
        duels.push({
          winnerRole: actor,
          winnerName: names[actor],
          winnerCardId: myEntry.cardId,
          winnerCardName: myEntry.card.name,
          loserRole: foeRole,
          loserName: names[foeRole],
          loserCardId: foeEntry.cardId,
          loserCardName: foeEntry.card.name,
        });
        events.push(
          `💥 ${foeEntry.card.emoji} ${foeEntry.card.name} is knocked out! ${myEntry.card.emoji} ${myEntry.card.name} stays in with ${mySide.hp} HP left.`,
        );
        if (actor === 'host') carry.host = { hp: mySide.hp, abilityUsed: mySide.ability_used };
        else carry.guest = { hp: mySide.hp, abilityUsed: mySide.ability_used };
        if (foeRole === 'host') hostIndex += 1;
        else guestIndex += 1;
        const foeRemaining =
          foeRole === 'host' ? hostTeam.length - hostIndex : guestTeam.length - guestIndex;
        if (foeRemaining > 0) {
          const nextEntry = foeRole === 'host' ? hostTeam[hostIndex] : guestTeam[guestIndex];
          if (foeRole === 'host') carry.host = null;
          else carry.guest = null;
          events.push(`➡️ ${names[foeRole]} sends in ${nextEntry.card.emoji} ${nextEntry.card.name}!`);
          steps.push({
            actor,
            action,
            events,
            turn: foeRole,
            status: 'active',
            winner: null,
            players,
          });
          log.push(...events);
          const nextPlayers = clone(players);
          nextPlayers[foeRole] = switchSide(foeRole, names[foeRole], nextEntry);
          steps.push({
            actor: null,
            action: 'switch',
            events: [],
            turn: foeRole,
            status: 'active',
            winner: null,
            players: nextPlayers,
          });
          turn = foeRole;
          boutDone = true;
        } else {
          winnerRole = actor;
          events.push(`🏆 ${names[actor]}'s team wins the team battle!`);
          steps.push({
            actor,
            action,
            events,
            turn: bout.turn,
            status: 'finished',
            winner: actor,
            players,
          });
          log.push(...events);
          boutDone = true;
        }
      } else if (bout.turns >= MAX_BATTLE_TURNS) {
        draw = true;
        events.push(
          `⚖️ Both active cards reached the move limit of ${MAX_BATTLE_TURNS} moves. The team battle is a draw!`,
        );
        steps.push({
          actor,
          action,
          events,
          turn: bout.turn,
          status: 'finished',
          winner: null,
          players,
        });
        log.push(...events);
        boutDone = true;
      } else {
        steps.push({
          actor,
          action,
          events,
          turn: bout.turn,
          status: 'active',
          winner: null,
          players,
        });
        log.push(...events);
      }
    }
  }

  // Safety net: a team fight must always end. More cards left wins; then higher HP share.
  if (!winnerRole && !draw) {
    const hostLeft = hostTeam.length - hostIndex;
    const guestLeft = guestTeam.length - guestIndex;
    let winner = null;
    if (hostLeft !== guestLeft) winner = hostLeft > guestLeft ? 'host' : 'guest';
    else if (hostLeft > 0) {
      const last = steps.length > 0 ? steps[steps.length - 1] : null;
      const hostSide = last && last.players && last.players.host;
      const guestSide = last && last.players && last.players.guest;
      const hostShare = hostSide ? hostSide.hp / Math.max(1, hostSide.max_hp) : 0;
      const guestShare = guestSide ? guestSide.hp / Math.max(1, guestSide.max_hp) : 0;
      winner = hostShare >= guestShare ? 'host' : 'guest';
    }
    if (winner) {
      winnerRole = winner;
      const line = `⏱️ The battle reached its time limit. ${names[winner]}'s team wins!`;
      const prev = steps.length > 0 ? steps[steps.length - 1] : null;
      const finalStep = {
        actor: null,
        action: 'pass',
        events: [line],
        turn: prev ? prev.turn : 'host',
        status: 'finished',
        winner,
        players: prev ? clone(prev.players) : null,
      };
      steps.push(finalStep);
      log.push(line);
    } else {
      draw = true;
      const line = '⚖️ The team battle reached its time limit. It is a draw!';
      const prev = steps.length > 0 ? steps[steps.length - 1] : null;
      steps.push({
        actor: null,
        action: 'pass',
        events: [line],
        turn: prev ? prev.turn : 'host',
        status: 'finished',
        winner: null,
        players: prev ? clone(prev.players) : null,
      });
      log.push(line);
    }
  }

  return {
    steps,
    log,
    duels,
    winnerRole,
    winnerName: winnerRole ? names[winnerRole] : null,
    draw: winnerRole === null,
    cards: { host: teams.host[0], guest: teams.guest[0] },
    teams,
    finishedAt: now,
  };
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

function findRole(room, token) {
  if (!room || !token) return null;
  if (room.players.host && room.players.host.token === token) return 'host';
  if (room.players.guest && room.players.guest.token === token) return 'guest';
  return null;
}

function playerView(room, role, now) {
  const otherRole = role === 'host' ? 'guest' : 'host';
  const me = room.players[role];
  const other = room.players[otherRole] || null;
  const reveal = room.battle != null;
  const myTeam = Array.isArray(me.team) ? me.team : null;
  const otherTeam = other && Array.isArray(other.team) ? other.team : null;
  const myConfirmed = Boolean(me.confirmed && myTeam);
  return {
    ok: true,
    code: room.code,
    role,
    status: room.status,
    closedReason: room.closedReason || null,
    closedBy: room.closedBy || null,
    expiresAt: room.expiresAt,
    teamSize: ONLINE_TEAM_SIZE,
    you: {
      name: me.name,
      picked: myConfirmed,
      confirmed: myConfirmed,
      team: myConfirmed ? myTeam : null,
      cardId: reveal && myTeam ? myTeam[0] : null,
    },
    opponent: other
      ? {
          name: other.name,
          picked: Boolean(other.confirmed && otherTeam),
          confirmed: Boolean(other.confirmed && otherTeam),
          away: Boolean(other.lastSeen) && now - other.lastSeen > AWAY_MS,
        }
      : null,
    picks: reveal
      ? { [role]: myTeam, [otherRole]: otherTeam }
      : myConfirmed
        ? { [role]: myTeam }
        : null,
    battle: room.battle || null,
  };
}

async function loadRoom(store, rawCode, now) {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) return { error: 'bad_code' };
  const room = await store.getRoom(code);
  if (!room) return { error: 'not_found' };
  if (now >= room.expiresAt) return { error: 'expired', room };
  return { room, code };
}

export async function createRoom(store, { name, now = Date.now(), rng = Math.random, isPublic = false, invitedName = null } = {}) {
  const checked = validateUsername(name);
  if (!checked.ok) return checked;
  const claimed = await store.hasUsername(usernameKey(checked.name));
  if (!claimed) return fail('username_required');
  await store.pruneRooms(now);

  let code = null;
  for (let i = 0; i < 12; i += 1) {
    const candidate = randomCode(rng);
    // eslint-disable-next-line no-await-in-loop
    if (!(await store.getRoom(candidate))) {
      code = candidate;
      break;
    }
  }
  if (!code) code = randomCode(rng);

  const room = {
    code,
    createdAt: now,
    expiresAt: now + ROOM_TTL_MS,
    status: 'waiting',
    closedReason: null,
    closedBy: null,
    public: Boolean(isPublic),
    invitedName: invitedName || null,
    players: {
      host: {
        role: 'host',
        name: checked.name,
        token: randomToken(rng),
        team: null,
        cards: null,
        confirmed: false,
        lastSeen: now,
        rewarded: false,
      },
      guest: null,
    },
    battle: null,
  };
  await store.putRoom(room);
  return {
    ok: true,
    code,
    token: room.players.host.token,
    role: 'host',
    name: checked.name,
    expiresAt: room.expiresAt,
  };
}

export async function joinRoom(store, { code: rawCode, name, now = Date.now(), rng = Math.random } = {}) {
  const checked = validateUsername(name);
  if (!checked.ok) return checked;
  const claimed = await store.hasUsername(usernameKey(checked.name));
  if (!claimed) return fail('username_required');

  const loaded = await loadRoom(store, rawCode, now);
  if (loaded.error) return fail(loaded.error);
  const { room } = loaded;

  if (usernameKey(room.players.host.name) === usernameKey(checked.name)) return fail('same_room');
  if (room.status !== 'waiting' || room.players.guest) return fail(room.status === 'closed' ? 'room_closed' : 'full');

  room.public = false;
  room.players.guest = {
    role: 'guest',
    name: checked.name,
    token: randomToken(rng),
    team: null,
    cards: null,
    confirmed: false,
    lastSeen: now,
    rewarded: false,
  };
  room.status = 'picking';
  // The pick phase gets a full 10 minutes from the moment the friend joins.
  room.expiresAt = now + ROOM_TTL_MS;
  await store.putRoom(room);
  return {
    ok: true,
    code: room.code,
    token: room.players.guest.token,
    role: 'guest',
    name: checked.name,
    expiresAt: room.expiresAt,
  };
}

export async function getRoomState(store, { code: rawCode, token, now = Date.now() } = {}) {
  const loaded = await loadRoom(store, rawCode, now);
  if (loaded.error) return fail(loaded.error);
  const { room } = loaded;
  const role = findRole(room, token);
  if (!role) return fail('not_in_room');
  room.players[role].lastSeen = now;
  // While the two players pick or confirm their teams, keep the room open for a reconnect.
  if (room.status === 'picking') room.expiresAt = Math.max(room.expiresAt, now + ROOM_TTL_MS);
  await store.putRoom(room);
  return playerView(room, role, now);
}

/** The account's saved collection, with the special cards the service grants to this name. */
function ownedProfileFor(name, savedProfile) {
  const profile = normalizeProfile(savedProfile);
  const collection = { ...profile.collection };
  for (const id of grantedCardsFor(name)) {
    if (getCard(id) && !((collection[id] ?? 0) > 0)) collection[id] = 1;
  }
  return { ...profile, collection };
}

/**
 * Confirm this player's team of 3 cards, in fight order.
 * The team is locked when sent. When both players confirm, the 3v3 fight runs.
 * The last confirmed team is also saved on the account (profile.onlineTeam).
 */
export async function pickCard(
  store,
  { code: rawCode, token, cardIds, cardId, now = Date.now(), rng = Math.random } = {},
) {
  const loaded = await loadRoom(store, rawCode, now);
  if (loaded.error) return fail(loaded.error);
  const { room } = loaded;
  const role = findRole(room, token);
  if (!role) return fail('not_in_room');
  if (room.status === 'closed') return fail('room_closed');
  if (room.status === 'waiting') return fail('waiting');
  if (room.status !== 'picking') return fail('already_started');

  const me = room.players[role];
  if (me.confirmed) return fail('already_picked');

  const savedRow = await store.getProgress(usernameKey(me.name));
  const savedProfile = normalizeProfile(savedRow ? savedRow.profile : null);
  const ownedProfile = ownedProfileFor(me.name, savedProfile);
  const ownedIds = new Set(
    CARDS.filter((card) => (ownedProfile.collection[card.id] ?? 0) > 0).map((card) => card.id),
  );
  for (const fused of ownedProfile.fusions) ownedIds.add(fused.id);
  if (ownedIds.size < ONLINE_TEAM_SIZE) return fail('need_three_cards');

  // Accept a 3-card array only. The old single-card request is refused with a plain message.
  const rawTeam = Array.isArray(cardIds) ? cardIds : Array.isArray(cardId) ? cardId : null;
  if (!rawTeam || rawTeam.length !== ONLINE_TEAM_SIZE) return fail('bad_team');
  const team = rawTeam.map((id) => (typeof id === 'string' ? id : ''));
  if (new Set(team).size !== ONLINE_TEAM_SIZE) return fail('bad_team');

  const cards = [];
  for (const id of team) {
    const base = getCard(id);
    const fused = base ? null : fusionFor(ownedProfile, id);
    const card = base || fused;
    if (!card) return fail('bad_team');
    if (base) {
      // Only Freddie_Mercury can fight with the Untouchable band cards, and only
      // Sushi can fight with the loser card.
      if (card.rarity === 'untouchable' && !isFreddieUsername(me.name)) return fail('bad_card');
      if (card.id === SUSHI_CARD_ID && !isSushiUsername(me.name)) return fail('bad_card');
      if (!((ownedProfile.collection[card.id] ?? 0) > 0)) return fail('bad_card');
    }
    cards.push(card);
  }

  const opponentRole = role === 'host' ? 'guest' : 'host';
  if (!room.players[opponentRole]) return fail('waiting');

  me.team = team;
  me.cards = team.map((id) => {
    const card = battleCard(ownedProfile, id);
    if (!card) return card;
    // A nickname is for the screen only. The real card name stays in the battle log.
    return { ...card, nickname: nicknameFor(ownedProfile, id) };
  });
  me.confirmed = true;
  me.lastSeen = now;
  room.expiresAt = Math.max(room.expiresAt, now + ROOM_TTL_MS);

  // Save the last team choice on the account, so it is ready next time.
  const nextSaved = { ...savedProfile, onlineTeam: [...team] };
  if (JSON.stringify(nextSaved.onlineTeam) !== JSON.stringify(savedProfile.onlineTeam)) {
    await store.putProgress(usernameKey(me.name), nextSaved, now);
  }

  if (room.players.host.confirmed && room.players.guest.confirmed) {
    const makeSide = (player) => ({
      name: player.name,
      team: player.team.map((id, index) => ({ cardId: id, card: player.cards[index] })),
    });
    room.battle = simulateOnlineBattle({
      host: makeSide(room.players.host),
      guest: makeSide(room.players.guest),
      now,
      rng,
    });
    room.status = 'finished';
  }
  await store.putRoom(room);
  return playerView(room, role, now);
}

export async function leaveRoom(store, { code: rawCode, token, now = Date.now() } = {}) {
  const loaded = await loadRoom(store, rawCode, now);
  if (loaded.error) return { ok: true };
  const { room } = loaded;
  const role = findRole(room, token);
  if (!role) return { ok: true };
  if (room.status === 'finished' || room.status === 'closed') return { ok: true };
  room.status = 'closed';
  room.closedReason = 'left';
  room.closedBy = role;
  await store.putRoom(room);
  return { ok: true };
}

export async function claimReward(store, { code: rawCode, token, now = Date.now() } = {}) {
  const loaded = await loadRoom(store, rawCode, now);
  if (loaded.error) return fail(loaded.error);
  const { room } = loaded;
  const role = findRole(room, token);
  if (!role) return fail('not_in_room');
  if (!room.battle || room.status !== 'finished') return fail('not_finished');
  if (room.battle.winnerRole !== role) return { ok: true, won: false, granted: false };
  const me = room.players[role];
  if (me.rewarded) return { ok: true, won: true, granted: false };
  me.rewarded = true;
  await store.putRoom(room);
  return { ok: true, won: true, granted: true, reward: BATTLE_REWARD };
}

// ---------------------------------------------------------------------------
// Friends list, invites and open public lobbies
// ---------------------------------------------------------------------------

function isOnline(lastSeen, now) {
  return typeof lastSeen === 'number' && now - lastSeen <= ONLINE_WINDOW_MS;
}

/** The signed-in player's friends (with online status) and any open invites. */
export async function getFriends(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  await store.touchPresence(key, now);
  const friendKeys = await store.listFriends(key);
  const friends = [];
  for (const friendKey of friendKeys) {
    const friendName = await store.getName(friendKey);
    if (!friendName) continue;
    // eslint-disable-next-line no-await-in-loop
    const lastSeen = await store.getPresence(friendKey);
    friends.push({ name: friendName, online: isOnline(lastSeen, now) });
  }
  friends.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  const invites = [];
  const invite = await store.getInvite(key);
  if (invite) {
    let valid = false;
    if (invite && now - invite.at < ROOM_TTL_MS) {
      const code = normalizeRoomCode(invite.code);
      const room = isValidRoomCode(code) ? await store.getRoom(code) : null;
      valid = Boolean(room && room.status === 'waiting' && !room.players.guest && now < room.expiresAt);
    }
    if (valid) invites.push({ from: invite.from, code: invite.code });
    else await store.deleteInvite(key);
  }
  return { ok: true, name, friends, invites };
}

export async function addFriend(store, { token, name: rawName, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const me = await store.getName(key);
  if (!me) return fail('bad_session');
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const friendKey = usernameKey(checked.name);
  if (friendKey === key) return fail('friend_self');
  const friendName = await store.getName(friendKey);
  if (!friendName) return fail('friend_not_found');
  await store.touchPresence(key, now);
  const current = await store.listFriends(key);
  if (!current.includes(friendKey) && current.length >= MAX_FRIENDS) return fail('friend_limit');
  await store.addFriend(key, friendKey, now);
  const lastSeen = await store.getPresence(friendKey);
  return { ok: true, friend: { name: friendName, online: isOnline(lastSeen, now) } };
}

export async function removeFriend(store, { token, name: rawName, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const friendKey = usernameKey(checked.name);
  await store.removeFriend(key, friendKey);
  return { ok: true };
}

/** Make a private room and send an invite to an online friend. Returns the host room. */
export async function inviteFriend(store, { token, name: rawName, now = Date.now(), rng = Math.random } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const me = await store.getName(key);
  if (!me) return fail('bad_session');
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const friendKey = usernameKey(checked.name);
  if (friendKey === key) return fail('friend_self');
  const friendName = await store.getName(friendKey);
  if (!friendName) return fail('friend_not_found');
  const list = await store.listFriends(key);
  if (!list.includes(friendKey)) return fail('not_friends');
  const created = await createRoom(store, { name: me, now, rng, invitedName: friendName });
  if (!created.ok) return created;
  await store.putInvite(friendKey, { from: me, code: created.code, at: now });
  return { ...created, invited: friendName };
}

/** Open public lobbies: waiting public rooms that have not expired. */
export async function listLobbies(store, { now = Date.now() } = {}) {
  await store.pruneRooms(now);
  const rooms = await store.listPublicRooms(now);
  const lobbies = rooms
    .filter((room) => room && room.public && room.status === 'waiting' && now < room.expiresAt)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_LOBBIES)
    .map((room) => ({
      code: room.code,
      host: room.players.host.name,
      createdAt: room.createdAt,
      expiresAt: room.expiresAt,
    }));
  return { ok: true, lobbies };
}

// ---------------------------------------------------------------------------
// Card trading between friends (one card for one card, no special cards)
// ---------------------------------------------------------------------------

function tradeOfferFromRow(row) {
  return {
    id: row.id,
    fromKey: row.from_key,
    toKey: row.to_key,
    giveCard: row.give_card,
    wantCard: row.want_card,
    giveStage: row.give_stage,
    wantStage: row.want_stage,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/** A card that can be traded: a real card that is not one of the special cards. */
function tradableCard(cardId) {
  if (isFusionId(cardId) && !getCard(cardId)) return fail('fusion_not_tradable');
  const card = getCard(cardId);
  if (!card) return fail('bad_card');
  if (isSpecialCard(card)) return fail('card_not_tradable');
  return { ok: true, card };
}

/** A card that can be gifted: the same special-card rule as trading. */
function giftableCard(cardId) {
  if (isFusionId(cardId) && !getCard(cardId)) return fail('fusion_not_giftable');
  const card = getCard(cardId);
  if (!card) return fail('bad_card');
  if (isSpecialCard(card)) return fail('card_not_giftable');
  return { ok: true, card };
}

/** The saved account profile, with the special-card rule applied. */
async function accountProfile(store, key) {
  const name = await store.getName(key);
  const row = await store.getProgress(key);
  const rewardIds = await rewardCardIds(store, key);
  return applySpecialCards(name || '', normalizeProfile(row ? row.profile : null), rewardIds);
}

function cardStage(profile, cardId) {
  const raw = Number(profile && profile.evolved ? profile.evolved[cardId] : 1);
  if (!Number.isFinite(raw) || raw < 2) return 1;
  return Math.min(MAX_STAGE, Math.floor(raw));
}

function cardLevel(profile, cardId) {
  const raw = Number(profile && profile.levels ? profile.levels[cardId] : 1);
  if (!Number.isFinite(raw) || raw < 2) return 1;
  return Math.min(MAX_LEVEL, Math.floor(raw));
}

/** Name shown in an offer: the evolved name when the card is evolved. */
function tradedCardName(cardId, stage) {
  const card = getCard(cardId);
  if (!card) return String(cardId ?? '');
  if (Number(stage) > 1) {
    const name = evolvedName(cardId, stage);
    if (name) return name;
  }
  return card.name;
}

function tradeOfferView(offer, fromName, toName, nicknames = {}) {
  return {
    id: offer.id,
    from: fromName,
    to: toName,
    giveCard: offer.giveCard,
    giveStage: offer.giveStage || 1,
    giveName: tradedCardName(offer.giveCard, offer.giveStage || 1),
    giveNickname: String(nicknames.giveNickname || ''),
    wantCard: offer.wantCard,
    wantStage: offer.wantStage || 1,
    wantName: tradedCardName(offer.wantCard, offer.wantStage || 1),
    wantNickname: String(nicknames.wantNickname || ''),
    createdAt: offer.createdAt,
    expiresAt: offer.expiresAt,
  };
}

function moveUpgrade(levels, evolved, cardId, fromLevel, fromStage) {
  const card = getCard(cardId);
  if (!card || !canUpgrade(card)) return;
  const level = Math.max(cardLevel({ levels }, cardId), fromLevel);
  const stage = Math.max(cardStage({ evolved }, cardId), fromStage);
  if (level > 1) levels[cardId] = level;
  else delete levels[cardId];
  if (stage > 1) evolved[cardId] = stage;
  else delete evolved[cardId];
}

function giftFromRow(row) {
  return {
    id: row.id,
    senderKey: row.sender_key,
    receiverKey: row.receiver_key,
    cardId: row.card_id,
    stage: row.stage || 1,
    day: row.day,
    createdAt: row.created_at,
  };
}

function giftView(gift, fromName, toName) {
  return {
    id: gift.id,
    from: fromName,
    to: toName,
    cardId: gift.cardId,
    stage: gift.stage || 1,
    cardName: tradedCardName(gift.cardId, gift.stage || 1),
    createdAt: gift.createdAt,
  };
}

/**
 * Swap one card each way between two profiles. Pure: returns the two new
 * profiles. Copies are counted one by one, so duplicates stay right. The
 * traded card carries its level and evolved stage to the new owner; the old
 * owner keeps them while any copy is left. A trade time stamp is set for both
 * cards on both accounts, so a stale save from another device cannot undo it.
 */
export function swapTradeCards(giverRaw, receiverRaw, giveCardId, wantCardId, now = Date.now()) {
  const giver = normalizeProfile(giverRaw);
  const receiver = normalizeProfile(receiverRaw);
  const givenLevel = cardLevel(giver, giveCardId);
  const givenStage = cardStage(giver, giveCardId);
  const wantedLevel = cardLevel(receiver, wantCardId);
  const wantedStage = cardStage(receiver, wantCardId);

  const giverCollection = { ...giver.collection };
  const receiverCollection = { ...receiver.collection };
  giverCollection[giveCardId] = (giverCollection[giveCardId] ?? 0) - 1;
  if (giverCollection[giveCardId] <= 0) delete giverCollection[giveCardId];
  giverCollection[wantCardId] = (giverCollection[wantCardId] ?? 0) + 1;
  receiverCollection[wantCardId] = (receiverCollection[wantCardId] ?? 0) - 1;
  if (receiverCollection[wantCardId] <= 0) delete receiverCollection[wantCardId];
  receiverCollection[giveCardId] = (receiverCollection[giveCardId] ?? 0) + 1;

  const giverLevels = { ...giver.levels };
  const giverEvolved = { ...giver.evolved };
  const receiverLevels = { ...receiver.levels };
  const receiverEvolved = { ...receiver.evolved };

  if (!giverCollection[giveCardId]) {
    delete giverLevels[giveCardId];
    delete giverEvolved[giveCardId];
  }
  if (!receiverCollection[wantCardId]) {
    delete receiverLevels[wantCardId];
    delete receiverEvolved[wantCardId];
  }
  moveUpgrade(receiverLevels, receiverEvolved, giveCardId, givenLevel, givenStage);
  moveUpgrade(giverLevels, giverEvolved, wantCardId, wantedLevel, wantedStage);

  const giverTraded = { ...giver.traded };
  const receiverTraded = { ...receiver.traded };
  for (const cardId of new Set([giveCardId, wantCardId])) {
    const stamp = Math.max(
      now,
      (giverTraded[cardId] ?? 0) + 1,
      (receiverTraded[cardId] ?? 0) + 1,
      (giver.gifted[cardId] ?? 0) + 1,
      (receiver.gifted[cardId] ?? 0) + 1,
    );
    giverTraded[cardId] = stamp;
    receiverTraded[cardId] = stamp;
  }

  return {
    giver: normalizeProfile({
      ...giver,
      collection: giverCollection,
      levels: giverLevels,
      evolved: giverEvolved,
      traded: giverTraded,
    }),
    receiver: normalizeProfile({
      ...receiver,
      collection: receiverCollection,
      levels: receiverLevels,
      evolved: receiverEvolved,
      traded: receiverTraded,
    }),
  };
}

/**
 * Gift one card from one profile to another. Pure: returns the two new
 * profiles. One copy leaves the sender and one copy joins the receiver. A
 * gifted card carries its level and evolved stage to a new owner, and the
 * sender keeps them while any copy is left. A shared gift time stamp is set
 * on both accounts, so a stale save from another device cannot undo it.
 */
export function giftCard(senderRaw, receiverRaw, cardId, now = Date.now()) {
  const sender = normalizeProfile(senderRaw);
  const receiver = normalizeProfile(receiverRaw);
  const sentLevel = cardLevel(sender, cardId);
  const sentStage = cardStage(sender, cardId);

  const senderCollection = { ...sender.collection };
  senderCollection[cardId] = (senderCollection[cardId] ?? 0) - 1;
  if (senderCollection[cardId] <= 0) delete senderCollection[cardId];
  const receiverCollection = { ...receiver.collection };
  receiverCollection[cardId] = (receiverCollection[cardId] ?? 0) + 1;

  const senderLevels = { ...sender.levels };
  const senderEvolved = { ...sender.evolved };
  const receiverLevels = { ...receiver.levels };
  const receiverEvolved = { ...receiver.evolved };

  if (!senderCollection[cardId]) {
    delete senderLevels[cardId];
    delete senderEvolved[cardId];
  }
  moveUpgrade(receiverLevels, receiverEvolved, cardId, sentLevel, sentStage);

  const senderGifted = { ...sender.gifted };
  const receiverGifted = { ...receiver.gifted };
  const stamp = Math.max(
    now,
    (senderGifted[cardId] ?? 0) + 1,
    (receiverGifted[cardId] ?? 0) + 1,
    (sender.traded[cardId] ?? 0) + 1,
    (receiver.traded[cardId] ?? 0) + 1,
  );
  senderGifted[cardId] = stamp;
  receiverGifted[cardId] = stamp;

  return {
    sender: normalizeProfile({
      ...sender,
      collection: senderCollection,
      levels: senderLevels,
      evolved: senderEvolved,
      gifted: senderGifted,
    }),
    receiver: normalizeProfile({
      ...receiver,
      collection: receiverCollection,
      levels: receiverLevels,
      evolved: receiverEvolved,
      gifted: receiverGifted,
    }),
  };
}

/** Send a trade offer: one of my cards for one card from a friend's collection. */
export async function createTradeOffer(
  store,
  { token, name: rawName, giveCard, wantCard, now = Date.now(), rng = Math.random } = {},
) {
  const fromKey = await sessionNameKey(store, token, now);
  if (!fromKey) return fail('bad_session');
  const fromName = await store.getName(fromKey);
  if (!fromName) return fail('bad_session');
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const toKey = usernameKey(checked.name);
  if (toKey === fromKey) return fail('friend_self');
  const toName = await store.getName(toKey);
  if (!toName) return fail('friend_not_found');
  const friends = await store.listFriends(fromKey);
  if (!friends.includes(toKey)) return fail('not_friends');
  const give = tradableCard(giveCard);
  if (!give.ok) return give;
  const want = tradableCard(wantCard);
  if (!want.ok) return want;
  await store.touchPresence(fromKey, now);
  await store.pruneTradeOffers(now);
  const mine = await accountProfile(store, fromKey);
  if (!((mine.collection[give.card.id] ?? 0) > 0)) return fail('card_not_owned');
  const theirs = await accountProfile(store, toKey);
  if (!((theirs.collection[want.card.id] ?? 0) > 0)) return fail('friend_no_card');
  const open = (await store.listTradeOffers(fromKey)).filter(
    (offer) => offer.fromKey === fromKey && offer.expiresAt > now,
  );
  if (open.length >= MAX_OPEN_TRADES) return fail('trade_limit');
  let id = randomToken(rng);
  // eslint-disable-next-line no-await-in-loop
  while (await store.getTradeOffer(id)) id = randomToken(rng);
  const offer = {
    id,
    fromKey,
    toKey,
    giveCard: give.card.id,
    wantCard: want.card.id,
    giveStage: cardStage(mine, give.card.id),
    wantStage: cardStage(theirs, want.card.id),
    createdAt: now,
    expiresAt: now + TRADE_TTL_MS,
  };
  await store.putTradeOffer(offer);
  return {
    ok: true,
    offer: tradeOfferView(offer, fromName, toName, {
      giveNickname: nicknameFor(mine, give.card.id),
      wantNickname: nicknameFor(theirs, want.card.id),
    }),
  };
}

/** The signed-in player's open trade offers: incoming (to accept or decline) and outgoing. */
export async function getTradeOffers(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const me = await store.getName(key);
  if (!me) return fail('bad_session');
  await store.touchPresence(key, now);
  await store.pruneTradeOffers(now);
  const rows = await store.listTradeOffers(key);
  const mine = await accountProfile(store, key);
  const incoming = [];
  const outgoing = [];
  for (const offer of rows) {
    if (offer.expiresAt <= now) continue;
    if (offer.toKey === key) {
      // eslint-disable-next-line no-await-in-loop
      const fromName = (await store.getName(offer.fromKey)) || 'Player';
      // eslint-disable-next-line no-await-in-loop
      const theirs = await accountProfile(store, offer.fromKey);
      incoming.push(
        tradeOfferView(offer, fromName, me, {
          giveNickname: nicknameFor(theirs, offer.giveCard),
          wantNickname: nicknameFor(mine, offer.wantCard),
        }),
      );
    } else if (offer.fromKey === key) {
      // eslint-disable-next-line no-await-in-loop
      const toName = (await store.getName(offer.toKey)) || 'Player';
      // eslint-disable-next-line no-await-in-loop
      const theirs = await accountProfile(store, offer.toKey);
      outgoing.push(
        tradeOfferView(offer, me, toName, {
          giveNickname: nicknameFor(mine, offer.giveCard),
          wantNickname: nicknameFor(theirs, offer.wantCard),
        }),
      );
    }
  }
  return { ok: true, incoming, outgoing };
}

/** A friend's owned cards, so a player can pick one to ask for. Friends only. */
export async function getFriendCollection(store, { token, name: rawName, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const me = await store.getName(key);
  if (!me) return fail('bad_session');
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const friendKey = usernameKey(checked.name);
  if (friendKey === key) return fail('friend_self');
  const friendName = await store.getName(friendKey);
  if (!friendName) return fail('friend_not_found');
  const friends = await store.listFriends(key);
  if (!friends.includes(friendKey)) return fail('not_friends');
  await store.touchPresence(key, now);
  const profile = await accountProfile(store, friendKey);
  const cards = collectionRows(profile).map(({ card, quantity }) => ({
    id: card.id,
    quantity,
    stage: cardStage(profile, card.id),
    tradable: !isSpecialCard(card),
    nickname: nicknameFor(profile, card.id),
  }));
  return { ok: true, name: friendName, cards };
}

/** Accept an incoming offer. Only the receiver can accept, and only once. */
export async function acceptTradeOffer(store, { token, id, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const me = await store.getName(key);
  if (!me) return fail('bad_session');
  const offerId = String(id ?? '').trim();
  const offer = offerId ? await store.getTradeOffer(offerId) : null;
  if (!offer) return fail('trade_not_found');
  if (offer.fromKey === key) return fail('not_your_trade');
  if (offer.toKey !== key) return fail('trade_not_found');
  if (now >= offer.expiresAt) {
    await store.deleteTradeOffer(offer.id);
    return fail('trade_expired');
  }
  const friends = await store.listFriends(offer.fromKey);
  if (!friends.includes(key)) {
    await store.deleteTradeOffer(offer.id);
    return fail('not_friends');
  }
  await store.touchPresence(key, now);
  // Claim the offer first: only one accept can win, so it can never be accepted twice.
  const claimed = await store.deleteTradeOffer(offer.id);
  if (!claimed) return fail('trade_not_found');
  const fromName = await store.getName(offer.fromKey);
  const giver = await accountProfile(store, offer.fromKey);
  const receiver = await accountProfile(store, key);
  const give = tradableCard(offer.giveCard);
  const want = tradableCard(offer.wantCard);
  if (
    !give.ok ||
    !want.ok ||
    !((giver.collection[offer.giveCard] ?? 0) > 0) ||
    !((receiver.collection[offer.wantCard] ?? 0) > 0)
  ) {
    // A card was traded away or is no longer there: the offer cancels itself.
    return fail('trade_unavailable');
  }
  const swapped = swapTradeCards(giver, receiver, offer.giveCard, offer.wantCard, now);
  await store.putProgress(offer.fromKey, swapped.giver, now);
  await store.putProgress(key, swapped.receiver, now);
  // Both players played a trade today: bump today's trade quest for each of them.
  await bumpTradeQuest(store, offer.fromKey, now);
  await bumpTradeQuest(store, key, now);
  return {
    ok: true,
    offer: tradeOfferView(offer, fromName || 'Player', me),
    progress: swapped.receiver,
  };
}

/**
 * Gift one card to a friend. The friend gets it right away. Only friends can
 * get gifts; one copy moves; each sender can send one gift per day; and a
 * receiver can only get the same card once per day. Every rule is checked on
 * the server from saved account data. A repeated giftId never sends twice.
 */
export async function sendGift(store, { token, name: rawName, cardId, giftId, now = Date.now() } = {}) {
  const fromKey = await sessionNameKey(store, token, now);
  if (!fromKey) return fail('bad_session');
  const fromName = await store.getName(fromKey);
  if (!fromName) return fail('bad_session');
  const pid = normalizePurchaseId(giftId);
  if (!pid) return fail('bad_gift');
  if (await store.getGift(pid)) return fail('gift_used');
  const checked = validateUsername(rawName);
  if (!checked.ok) return checked;
  const toKey = usernameKey(checked.name);
  if (toKey === fromKey) return fail('friend_self');
  const toName = await store.getName(toKey);
  if (!toName) return fail('friend_not_found');
  const friends = await store.listFriends(fromKey);
  if (!friends.includes(toKey)) return fail('not_friends');
  const giftable = giftableCard(cardId);
  if (!giftable.ok) return giftable;
  const card = giftable.card;
  const day = dayKey(now);
  if (await store.getGiftForSenderDay(fromKey, day)) return fail('gift_limit');
  if (await store.getGiftForReceiverCardDay(toKey, card.id, day)) return fail('gift_card_today');
  await store.touchPresence(fromKey, now);
  const before = await accountProfile(store, fromKey);
  if (!((before.collection[card.id] ?? 0) > 0)) return fail('card_not_owned');
  const gift = {
    id: pid,
    senderKey: fromKey,
    receiverKey: toKey,
    cardId: card.id,
    stage: cardStage(before, card.id),
    day,
    createdAt: now,
  };
  // Claim the gift first. The primary key makes one giftId win once, and the
  // two unique keys stop a second gift in the same day even in a race.
  const claimed = await store.putGift(gift);
  if (!claimed) {
    if (await store.getGift(pid)) return fail('gift_used');
    if (await store.getGiftForSenderDay(fromKey, day)) return fail('gift_limit');
    if (await store.getGiftForReceiverCardDay(toKey, card.id, day)) return fail('gift_card_today');
    return fail('gift_used');
  }
  try {
    const sender = await accountProfile(store, fromKey);
    if (!((sender.collection[card.id] ?? 0) > 0)) {
      await store.deleteGift(pid);
      return fail('card_not_owned');
    }
    const receiver = await accountProfile(store, toKey);
    const moved = giftCard(sender, receiver, card.id, now);
    await store.putProgress(fromKey, moved.sender, now);
    await store.putProgress(toKey, moved.receiver, now);
    return { ok: true, gift: giftView(gift, fromName, toName), progress: moved.sender };
  } catch (error) {
    try {
      await store.deleteGift(pid);
    } catch {
      // Keep the first error.
    }
    throw error;
  }
}

/** The signed-in player's gift history: gifts received and gifts sent. */
export async function getGifts(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const me = await store.getName(key);
  if (!me) return fail('bad_session');
  await store.touchPresence(key, now);
  const rows = await store.listGifts(key);
  const received = [];
  const sent = [];
  for (const gift of rows) {
    if (gift.receiverKey === key) {
      // eslint-disable-next-line no-await-in-loop
      const fromName = (await store.getName(gift.senderKey)) || 'Player';
      received.push(giftView(gift, fromName, me));
    } else if (gift.senderKey === key) {
      // eslint-disable-next-line no-await-in-loop
      const toName = (await store.getName(gift.receiverKey)) || 'Player';
      sent.push(giftView(gift, me, toName));
    }
  }
  return { ok: true, received, sent };
}

/** Decline an incoming offer. Only the receiver can decline. */
export async function declineTradeOffer(store, { token, id, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const offerId = String(id ?? '').trim();
  const offer = offerId ? await store.getTradeOffer(offerId) : null;
  if (!offer) return fail('trade_not_found');
  if (offer.fromKey === key) return fail('not_your_trade');
  if (offer.toKey !== key) return fail('trade_not_found');
  await store.deleteTradeOffer(offer.id);
  return { ok: true };
}

/** Cancel your own offer. Only the sender can cancel. */
export async function cancelTradeOffer(store, { token, id, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const offerId = String(id ?? '').trim();
  const offer = offerId ? await store.getTradeOffer(offerId) : null;
  if (!offer) return fail('trade_not_found');
  if (offer.toKey === key) return fail('not_your_trade');
  if (offer.fromKey !== key) return fail('trade_not_found');
  await store.deleteTradeOffer(offer.id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Daily quests and login streak (stored per account in D1)
// ---------------------------------------------------------------------------

async function readDailyState(store, key, now) {
  const day = dayKey(now);
  const defs = questsForDay(day);
  const rows = await store.getDailyQuests(key, day);
  const byId = new Map(rows.map((row) => [row.questId, row]));
  const streakRow = await store.getLoginStreak(key);
  return {
    day,
    quests: defs.map((def) => questView(def, byId.get(def.id))),
    streak: {
      count: streakRow ? Math.max(0, Math.floor(Number(streakRow.streak) || 0)) : 0,
      lastDay: streakRow ? streakRow.lastDay : null,
      today: Boolean(streakRow && streakRow.lastDay === day),
    },
  };
}

async function addAccountCoins(store, key, amount, now) {
  const coins = Math.max(0, Math.floor(Number(amount) || 0));
  const current = await accountProfile(store, key);
  if (coins === 0) return current;
  const next = {
    ...current,
    coins: current.coins + coins,
    coinsEarned: current.coinsEarned + coins,
  };
  await store.putProgress(key, next, now);
  return next;
}

/** Add progress to today's quest for a game event. Used inside the server for trades. */
async function bumpTradeQuest(store, key, now) {
  const day = dayKey(now);
  const def = questsForDay(day).find((quest) => quest.event === 'trade');
  if (!def) return;
  await store.addDailyQuestProgress(key, day, def.id, 1, def.target);
}

/** Today's quests and the login streak of the signed-in account. */
export async function getDailyStatus(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  await store.touchPresence(key, now);
  return { ok: true, ...(await readDailyState(store, key, now)) };
}

/**
 * Open the app for today: move the login streak on (once per UTC day) and give
 * the day's coin bonus. A second call on the same day changes nothing, and
 * two calls at once cannot both give the bonus: one atomic claim wins.
 */
export async function visitDaily(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  await store.touchPresence(key, now);
  const day = dayKey(now);
  const prev = await store.getLoginStreak(key);
  const plan = nextStreak(prev ? { streak: prev.streak, lastDay: prev.lastDay } : null, day);
  let bonus = 0;
  let progress = null;
  if (plan.newDay) {
    const won = await store.claimLoginStreak(
      key,
      prev ? prev.lastDay : null,
      plan.streak,
      day,
      now,
    );
    if (won) {
      bonus = plan.bonus;
      if (bonus > 0) progress = await addAccountCoins(store, key, bonus, now);
    }
  }
  const state = await readDailyState(store, key, now);
  const result = { ok: true, ...state, bonus, granted: bonus > 0 };
  if (progress) result.progress = progress;
  return result;
}

/** Report one game event (rip, win_battle, upgrade, online_battle) for today's quests. */
export async function recordDailyEvent(
  store,
  { token, event, count = 1, now = Date.now() } = {},
) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  await store.touchPresence(key, now);
  const day = dayKey(now);
  const def = questsForDay(day).find((quest) => quest.event === String(event ?? '').trim());
  if (def) {
    const amount = Math.max(1, Math.min(def.target, Math.floor(Number(count) || 1)));
    await store.addDailyQuestProgress(key, day, def.id, amount, def.target);
  }
  return { ok: true, ...(await readDailyState(store, key, now)) };
}

/**
 * Claim a finished quest. The server checks the quest is for today, that the
 * target is reached and that the row is not claimed yet, then marks it with
 * one atomic update. The coins are added only by the call that wins.
 */
export async function claimDailyQuest(store, { token, questId, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  await store.touchPresence(key, now);
  const day = dayKey(now);
  const id = String(questId ?? '').trim();
  const def = questsForDay(day).find((quest) => quest.id === id);
  if (!def) return fail('quest_not_found');
  const row = await store.getDailyQuest(key, day, def.id);
  if (!row || row.progress < def.target) return fail('quest_not_done');
  if (row.claimed) return fail('quest_already_claimed');
  const won = await store.claimDailyQuest(key, day, def.id, def.target);
  if (!won) return fail('quest_already_claimed');
  const progress = await addAccountCoins(store, key, def.reward, now);
  const state = await readDailyState(store, key, now);
  return { ok: true, ...state, questId: def.id, reward: def.reward, progress };
}

// ---------------------------------------------------------------------------
// Coin shop purchases (server checked, saved in the account)
// ---------------------------------------------------------------------------

function parseRawProfile(rawRow) {
  if (!rawRow || typeof rawRow.data !== 'string') return null;
  try {
    const data = JSON.parse(rawRow.data);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

/**
 * Run one shop purchase. The purchase id is claimed first in shop_purchases:
 * a replayed request with the same id is refused (purchase_used). The progress
 * row is then changed with a compare-and-set loop, so two buys at the same time
 * cannot both spend the same coins. A failed buy removes its claim.
 */
async function runShopPurchase(store, { token, purchaseId, item, prepare, now, pullCount = 0 }) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  const pid = normalizePurchaseId(purchaseId);
  if (!pid) return fail('bad_purchase');
  const claimed = await store.claimShopPurchase(key, pid, item.kind, item.cost, now);
  if (!claimed) return fail('purchase_used');
  const day = dayKey(now);
  const sushiPulls = pullCount > 0 && isSushiUsername(name);
  if (sushiPulls) {
    const pullsRow = await store.getDailyPulls(key, day);
    const used = Math.max(Number(pullsRow.pulls) || 0, Number(pullsRow.observed) || 0);
    if (used + pullCount > SUSHI_DAILY_PULL_LIMIT) {
      await store.deleteShopPurchase(key, pid);
      await store.setAccountLock(key, 'daily_pull_limit', now);
      await flagSecurity(store, {
        nameKey: key,
        kind: 'sushi_daily_pull_limit',
        detail: `shop=${item.kind} count=${pullCount} day=${day} pulls=${pullsRow.pulls} observed=${pullsRow.observed}`,
        createdAt: now,
      });
      const result = fail('daily_pull_limit');
      result.locked = true;
      result.remaining = Math.max(0, SUSHI_DAILY_PULL_LIMIT - used);
      return result;
    }
  }
  try {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const rawRow = await store.getProgressRaw(key);
      const rewardIds = await rewardCardIds(store, key);
      const current = applySpecialCards(name, normalizeProfile(parseRawProfile(rawRow)), rewardIds);
      const applied = prepare(current);
      if (!applied.ok) {
        await store.deleteShopPurchase(key, pid);
        return fail(applied.error);
      }
      const next = applySpecialCards(name, normalizeProfile(applied.next), rewardIds);
      const saved = await store.putProgressIf(key, rawRow ? rawRow.data : null, next, now);
      if (saved) {
        if (sushiPulls) {
          const updated = await store.addDailyPulls(key, day, pullCount, now);
          const total = Math.max(Number(updated.pulls) || 0, Number(updated.observed) || 0);
          if (total > SUSHI_DAILY_PULL_LIMIT) {
            await store.setAccountLock(key, 'daily_pulls_exceeded', now);
            await flagSecurity(store, {
              nameKey: key,
              kind: 'sushi_daily_pull_limit',
              detail: `shop=${item.kind} count=${pullCount} day=${day} pulls=${updated.pulls} observed=${updated.observed}`,
              createdAt: now,
            });
          }
        }
        return { ok: true, name, cost: item.cost, progress: next, ...applied.result };
      }
    }
    await store.deleteShopPurchase(key, pid);
    return fail('server_error');
  } catch (error) {
    try {
      await store.deleteShopPurchase(key, pid);
    } catch {
      // Keep the original error.
    }
    throw error;
  }
}

function spendCoinsOnShop(current, cost) {
  return {
    ...current,
    coins: current.coins - cost,
    coinsSpent: current.coinsSpent + cost,
  };
}

/**
 * Buy 1, 5 or 10 card packs with coins in one purchase. One purchase id covers
 * the whole bulk buy. Each pack gives one normal card of the pack rarity or
 * better. Bulk packs count toward Sushi's 10-pull daily limit.
 */
export async function buyShopPack(
  store,
  { token, packId, purchaseId, count = 1, now = Date.now(), rng = Math.random } = {},
) {
  const pack = getShopPack(packId);
  if (!pack) return fail('bad_item');
  const qty = count === undefined || count === null || count === '' ? 1 : Number(count);
  if (!Number.isInteger(qty) || !SHOP_BULK_SIZES.includes(qty)) return fail('bad_pack_count');
  const totalCost = shopBulkCost(pack.cost, qty);
  if (!Number.isFinite(totalCost) || totalCost <= 0) return fail('bad_item');
  const rolls = [];
  for (let i = 0; i < qty; i += 1) {
    const rolled = rollShopPack(pack.id, rng);
    if (!rolled) return fail('server_error');
    rolls.push(rolled);
  }
  return runShopPurchase(store, {
    token,
    purchaseId,
    item: { kind: `pack:${pack.id}`, cost: totalCost },
    now,
    pullCount: qty,
    prepare: (current) => {
      if (current.coins < totalCost) return { ok: false, error: 'not_enough_coins' };
      const collection = { ...current.collection };
      const cards = [];
      for (const rolled of rolls) {
        const card = rolled.card;
        const owned = collection[card.id] ?? 0;
        collection[card.id] = owned + 1;
        cards.push({
          cardId: card.id,
          card,
          rarity: card.rarity,
          isNew: owned === 0,
          duplicate: owned > 0,
        });
      }
      const best = bestShopCard(cards);
      const result = {
        packId: pack.id,
        count: qty,
        cards,
        cardsAdded: cards.length,
        cost: totalCost,
        discountPercent: shopBulkDiscount(qty),
        bestCardId: best ? best.cardId : null,
        bestCard: best ? best.card : null,
      };
      if (qty === 1 && cards.length === 1) {
        const only = cards[0];
        result.cardId = only.cardId;
        result.card = only.card;
        result.rarity = only.rarity;
        result.isNew = only.isNew;
        result.duplicate = only.duplicate;
      }
      return {
        ok: true,
        next: { ...spendCoinsOnShop(current, totalCost), collection },
        result,
      };
    },
  });
}

/** Buy one art variant for an owned normal card. The border does not change stats. */
export async function buyShopVariant(
  store,
  { token, cardId, style: rawStyle, purchaseId, now = Date.now() } = {},
) {
  const card = getCard(cardId);
  if (!card) return fail('bad_item');
  const style = normalizeVariantStyle(rawStyle);
  const variant = getShopVariant(style);
  if (!variant) return fail('bad_item');
  if (!RARITIES.includes(card.rarity) || isSpecialCard(card)) return fail('card_not_variantable');
  return runShopPurchase(store, {
    token,
    purchaseId,
    item: { kind: `variant:${card.id}:${style}`, cost: variant.cost },
    now,
    prepare: (current) => {
      if (!((current.collection[card.id] ?? 0) > 0)) return { ok: false, error: 'card_not_owned' };
      if (variantRank(current.variants[card.id]) >= variantRank(style)) {
        return { ok: false, error: 'variant_owned' };
      }
      if (current.coins < variant.cost) return { ok: false, error: 'not_enough_coins' };
      const variants = { ...current.variants, [card.id]: style };
      return {
        ok: true,
        next: { ...spendCoinsOnShop(current, variant.cost), variants },
        result: { cardId: card.id, style, variant: variant.name },
      };
    },
  });
}

/** Buy one extra rip with coins at a fixed price. */
export async function buyShopExtraRips(store, { token, purchaseId, now = Date.now() } = {}) {
  return runShopPurchase(store, {
    token,
    purchaseId,
    item: { kind: 'rips', cost: SHOP_EXTRA_RIP_COST },
    now,
    prepare: (current) => {
      if (current.coins < SHOP_EXTRA_RIP_COST) return { ok: false, error: 'not_enough_coins' };
      const next = {
        ...spendCoinsOnShop(current, SHOP_EXTRA_RIP_COST),
        extraRips: current.extraRips + 1,
        ripsEarned: current.ripsEarned + 1,
      };
      return { ok: true, next, result: { extraRips: next.extraRips } };
    },
  });
}

/**
 * Fuse two max level cards on the signed-in account. Every rule is checked on
 * the server from the saved profile: both cards owned, both level 5, same card
 * needs 2 copies, no fused card, 500 coins. One purchase id (shop_purchases)
 * makes a double tap or replay harmless; the progress row is changed with the
 * same compare-and-set loop as shop buys. The fused card is stored in the save.
 */
export async function performFusion(
  store,
  { token, cardA, cardB, purchaseId, now = Date.now(), rng = Math.random } = {},
) {
  const a = typeof cardA === 'string' ? cardA : '';
  const b = typeof cardB === 'string' ? cardB : '';
  if (!a || !b) return fail('bad_fusion');
  return runShopPurchase(store, {
    token,
    purchaseId,
    item: { kind: 'fusion', cost: FUSION_COST },
    now,
    prepare: (current) => {
      const tokenPart = String(randomToken(rng))
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 20);
      const id = `fusion-${tokenPart || Math.floor(Number(now) || 1).toString(36)}`;
      const applied = fuseCards(current, { cardA: a, cardB: b, id, now });
      if (!applied.ok) {
        return { ok: false, error: applied.error === 'unknown_card' ? 'bad_fusion' : applied.error };
      }
      return {
        ok: true,
        next: applied.profile,
        result: {
          fusion: applied.card,
          result: applied.card,
          card: applied.card,
          cost: FUSION_COST,
          same: applied.same,
          refined: applied.refined,
        },
      };
    },
  });
}

// ---------------------------------------------------------------------------
// Weekly boss event (one shared HP pool for all players, stored in D1)
// ---------------------------------------------------------------------------

export const BOSS_TOP_LIMIT = 10;

/** Add a boss reward (coins and, for 1st place, the Boss Crown card) to one account save. */
async function applyBossRewardToProgress(store, key, reward, now) {
  if (typeof store.getProgressRaw !== 'function' || typeof store.putProgressIf !== 'function') return false;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const rawRow = await store.getProgressRaw(key);
    // eslint-disable-next-line no-await-in-loop
    const name = await store.getName(key);
    if (!name) return false;
    const current = normalizeProfile(parseRawProfile(rawRow));
    const coins = Math.max(0, Math.floor(Number(reward.coins) || 0));
    const collection = { ...current.collection };
    if (reward.cardId) collection[reward.cardId] = 1;
    const changed = {
      ...current,
      coins: current.coins + coins,
      coinsEarned: current.coinsEarned + coins,
      collection,
    };
    // eslint-disable-next-line no-await-in-loop
    const allowed = await rewardCardIds(store, key);
    const next = applySpecialCards(name, normalizeProfile(changed), allowed);
    // eslint-disable-next-line no-await-in-loop
    const saved = await store.putProgressIf(key, rawRow ? rawRow.data : null, next, now);
    if (saved) return true;
  }
  return false;
}

/** Pay every unpaid boss reward row of one week (once per player). Returns true when all are paid. */
async function payBossRewards(store, weekKey, now) {
  if (typeof store.listBossRewardsForWeek !== 'function') return true;
  const rewards = await store.listBossRewardsForWeek(weekKey);
  let allPaid = true;
  for (const reward of rewards) {
    if (reward.paid) continue;
    // eslint-disable-next-line no-await-in-loop
    const ok = await applyBossRewardToProgress(store, reward.nameKey, reward, now);
    if (ok && typeof store.markBossRewardPaid === 'function') {
      // eslint-disable-next-line no-await-in-loop
      await store.markBossRewardPaid(weekKey, reward.nameKey, now);
    } else {
      allPaid = false;
    }
  }
  return allPaid;
}

/**
 * Close one boss week: rank the players who joined, write one reward row per
 * player (unique key, so a retry cannot pay twice), pay them into the server
 * saves and mark the week finished. The top damage dealer gets the Boss Crown
 * card, the top 3 get extra coins and every player who joined gets the join coins.
 */
async function finalizeBossWeek(store, week, now) {
  const rows = typeof store.listBossDamage === 'function' ? await store.listBossDamage(week.weekKey) : [];
  const ranked = bossRewardsFor(rows, BOSS_REWARD_PLACES);
  for (const row of ranked) {
    if (typeof store.claimBossReward === 'function') {
      // eslint-disable-next-line no-await-in-loop
      await store.claimBossReward({
        weekKey: week.weekKey,
        nameKey: row.nameKey,
        name: row.name,
        place: row.place,
        damage: row.damage,
        coins: row.coins,
        cardId: row.cardId,
        awardedAt: now,
      });
    }
  }
  const allPaid = await payBossRewards(store, week.weekKey, now);
  // Only mark the week finished when every reward reached its save. If not, a
  // later call retries the unpaid rows.
  if (!allPaid) return false;
  const winner = ranked.find((row) => row.place === 1);
  await store.putBossWeek({
    ...week,
    hp: Math.max(0, Math.floor(Number(week.hp) || 0)),
    finalizedAt: now,
    winnerName: winner ? winner.name : null,
  });
  return true;
}

/**
 * Lazy boss rollover. Called on sign in, on the progress read and on every boss
 * request, so no cron job is needed. It opens the current week's boss row in D1
 * and closes every finished week once: at Monday 00:00 UTC, or when the shared
 * HP pool reaches 0.
 */
export async function processBoss(store, now = Date.now()) {
  const def = bossForWeek(now);
  if (typeof store.getBossWeek !== 'function' || typeof store.putBossWeek !== 'function') {
    return { current: null, changed: false };
  }
  let changed = false;
  const existing = await store.getBossWeek(def.week.key);
  if (!existing) {
    await store.putBossWeek({
      weekKey: def.week.key,
      bossCardId: def.boss.id,
      bossBaseCardId: def.boss.cardId,
      bossName: def.boss.name,
      maxHp: BOSS_MAX_HP,
      hp: BOSS_MAX_HP,
      startsAt: def.week.startsAt,
      endsAt: def.week.endsAt,
      finalizedAt: null,
      winnerName: null,
    });
    changed = true;
  }
  const weeks = typeof store.listBossWeeks === 'function' ? await store.listBossWeeks() : [];
  for (const week of weeks) {
    if (week.finalizedAt != null) continue;
    const ended = Number(week.endsAt) <= now || Number(week.hp) <= 0;
    if (!ended) continue;
    // eslint-disable-next-line no-await-in-loop
    const done = await finalizeBossWeek(store, week, now);
    if (done) changed = true;
  }
  return { current: await store.getBossWeek(def.week.key), changed };
}

/** Build the public Boss tab data for one signed-in player. */
async function buildBossView(store, key, name, now) {
  const def = bossForWeek(now);
  const stored = await store.getBossWeek(def.week.key);
  const week = stored || {
    weekKey: def.week.key,
    bossCardId: def.boss.id,
    bossBaseCardId: def.boss.cardId,
    bossName: def.boss.name,
    maxHp: BOSS_MAX_HP,
    hp: BOSS_MAX_HP,
    startsAt: def.week.startsAt,
    endsAt: def.week.endsAt,
    finalizedAt: null,
    winnerName: null,
  };
  const rows = typeof store.listBossDamage === 'function' ? await store.listBossDamage(def.week.key) : [];
  const ranked = bossRewardsFor(rows, BOSS_REWARD_PLACES);
  const top = ranked.slice(0, BOSS_TOP_LIMIT).map((row) => ({
    place: row.place,
    name: row.name,
    damage: row.damage,
    best: row.best,
    fights: row.fights,
    me: row.nameKey === key,
  }));
  const mine = ranked.find((row) => row.nameKey === key) || null;
  const day = dayKey(now);
  const tries =
    typeof store.getBossTries === 'function'
      ? await store.getBossTries(key, day)
      : { used: 0, extra: 0, lastFightAt: 0 };
  const triesMax = BOSS_FREE_TRIES + (Number(tries.extra) || 0);
  const maxHp = Number(week.maxHp) || BOSS_MAX_HP;
  const hp = Math.max(0, Math.min(maxHp, Number(week.hp)));
  const closed = week.finalizedAt != null || Number(week.hp) <= 0 || now >= Number(week.endsAt);
  const reward =
    typeof store.getBossReward === 'function' ? await store.getBossReward(def.week.key, key) : null;
  const pastWeeks = [];
  if (typeof store.listBossWeeks === 'function') {
    const weeks = (await store.listBossWeeks())
      .filter((row) => row.finalizedAt != null && row.weekKey !== def.week.key)
      .slice(0, BOSS_MAX_PAST_WEEKS);
    for (const past of weeks) {
      const rewards =
        typeof store.listBossRewardsForWeek === 'function'
          ? await store.listBossRewardsForWeek(past.weekKey)
          : [];
      const myReward = rewards.find((row) => row.nameKey === key) || null;
      const top3 = rewards
        .filter((row) => row.place >= 1 && row.place <= BOSS_REWARD_PLACES)
        .sort((a, b) => a.place - b.place)
        .map((row) => ({ place: row.place, name: row.name, damage: row.damage, coins: row.coins }));
      pastWeeks.push({
        weekKey: past.weekKey,
        bossName: past.bossName,
        state: Number(past.hp) <= 0 ? 'defeated' : 'ended',
        winner: past.winnerName || (top3[0] ? top3[0].name : null),
        top3,
        myReward: myReward
          ? { place: myReward.place, coins: myReward.coins, cardId: myReward.cardId }
          : null,
      });
    }
  }
  const crown = bossRewardCard();
  return {
    week: {
      key: def.week.key,
      startsAt: def.week.startsAt,
      endsAt: def.week.endsAt,
      daysLeft: def.week.daysLeft,
      endsInText: def.week.endsInText,
      closed,
    },
    boss: { ...def.boss, health: maxHp },
    bossHp: hp,
    bossMaxHp: maxHp,
    damage: maxHp - hp,
    state: closed ? (hp <= 0 ? 'defeated' : 'ended') : 'open',
    winner: week.winnerName || (ranked[0] ? ranked[0].name : null),
    joined: ranked.length,
    top,
    me: {
      name,
      damage: mine ? mine.damage : 0,
      best: mine ? mine.best : 0,
      fights: mine ? mine.fights : 0,
      rank: mine ? mine.place : null,
      triesLeft: Math.max(0, triesMax - (Number(tries.used) || 0)),
      triesMax,
      freeTries: BOSS_FREE_TRIES,
      extraTries: Number(tries.extra) || 0,
      extraTriesMax: BOSS_EXTRA_TRY_MAX,
      extraTryCost: BOSS_EXTRA_TRY_COST,
      reward: reward ? { place: reward.place, coins: reward.coins, cardId: reward.cardId } : null,
    },
    rewards: {
      joinCoins: BOSS_JOIN_COINS,
      placeCoins: BOSS_PLACE_COINS.slice(),
      places: [
        { place: 1, coins: BOSS_JOIN_COINS + BOSS_PLACE_COINS[0], cardId: BOSS_REWARD_CARD, card: crown },
        { place: 2, coins: BOSS_JOIN_COINS + BOSS_PLACE_COINS[1], cardId: null, card: null },
        { place: 3, coins: BOSS_JOIN_COINS + BOSS_PLACE_COINS[2], cardId: null, card: null },
      ],
      crownCard: crown,
    },
    pastWeeks,
  };
}

/** The Boss tab data: boss, shared HP bar, tries, your damage, top 10 and rewards. */
export async function getBossStatus(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  await processBoss(store, now);
  return { ok: true, ...(await buildBossView(store, key, name, now)) };
}

/**
 * One boss fight: the server checks the 3 cards are owned, checks the daily
 * tries and the short gap between fights, runs the 3v3 fight on the server
 * (never from client numbers), takes the damage from the shared HP pool, and
 * stores your total damage. The fight id makes a replayed request harmless.
 * When the shared HP pool reaches 0, the week closes and rewards are paid.
 */
export async function fightBoss(
  store,
  { token, cardIds, fightId, now = Date.now(), rng = Math.random } = {},
) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  await processBoss(store, now);

  const id = typeof fightId === 'string' ? fightId.trim() : '';
  if (!id || id.length > BOSS_MAX_FIGHT_ID || !/^[A-Za-z0-9:_-]+$/.test(id)) return fail('bad_fight');

  const def = bossForWeek(now);
  const week = await store.getBossWeek(def.week.key);
  if (!week || week.finalizedAt != null || now >= Number(week.endsAt) || Number(week.hp) <= 0) {
    return fail('boss_closed');
  }

  const day = dayKey(now);
  const tries = await store.getBossTries(key, day);
  const triesMax = BOSS_FREE_TRIES + (Number(tries.extra) || 0);

  const duplicateView = async () => {
    const mine = await store.getBossDamage(def.week.key, key);
    return {
      ok: true,
      duplicate: true,
      fightId: id,
      damage: existing ? existing.damage : 0,
      bossHp: Math.max(0, Number(week.hp)),
      bossMaxHp: Number(week.maxHp) || BOSS_MAX_HP,
      state: Number(week.hp) <= 0 ? 'defeated' : 'open',
      me: {
        damage: mine ? mine.damage : 0,
        best: mine ? mine.best : 0,
        fights: mine ? mine.fights : 0,
        triesLeft: Math.max(0, triesMax - (Number(tries.used) || 0)),
        triesMax,
      },
    };
  };

  const existing = await store.getBossFight(key, id);
  if (existing) return duplicateView();

  // Team check: 3 different cards this player owns (or fused cards), same rules as online play.
  const savedRow = await store.getProgress(key);
  const savedProfile = normalizeProfile(savedRow ? savedRow.profile : null);
  const ownedProfile = ownedProfileFor(name, savedProfile);
  const ownedIds = new Set(
    CARDS.filter((card) => (ownedProfile.collection[card.id] ?? 0) > 0).map((card) => card.id),
  );
  for (const fused of ownedProfile.fusions) ownedIds.add(fused.id);
  if (ownedIds.size < BOSS_TEAM_SIZE) return fail('need_three_cards');
  const rawTeam = Array.isArray(cardIds) ? cardIds : null;
  if (!rawTeam || rawTeam.length !== BOSS_TEAM_SIZE) return fail('bad_team');
  const teamIds = rawTeam.map((cardId) => (typeof cardId === 'string' ? cardId : ''));
  if (new Set(teamIds).size !== BOSS_TEAM_SIZE) return fail('bad_team');
  const cards = [];
  for (const cardId of teamIds) {
    const base = getCard(cardId);
    const fused = base ? null : fusionFor(ownedProfile, cardId);
    const card = base || fused;
    if (!card) return fail('bad_team');
    if (base) {
      // Only Freddie_Mercury can fight with the Untouchable band cards, and only
      // Sushi can fight with the loser card.
      if (card.rarity === 'untouchable' && !isFreddieUsername(name)) return fail('bad_card');
      if (card.id === SUSHI_CARD_ID && !isSushiUsername(name)) return fail('bad_card');
      if (!((ownedProfile.collection[card.id] ?? 0) > 0)) return fail('bad_card');
    }
    const battle = battleCard(ownedProfile, cardId);
    if (!battle) return fail('bad_card');
    cards.push({ ...battle, nickname: nicknameFor(ownedProfile, cardId) });
  }

  // Tries and rate checks.
  if ((Number(tries.used) || 0) >= triesMax) return fail('boss_no_tries');
  const lastAt = Number(tries.lastFightAt) || 0;
  if (lastAt > 0 && now - lastAt < BOSS_FIGHT_COOLDOWN_MS) {
    const waitMs = BOSS_FIGHT_COOLDOWN_MS - (now - lastAt);
    await flagSecurity(store, {
      nameKey: key,
      kind: 'boss_too_fast',
      detail: `fightId=${id} gapMs=${now - lastAt} waitMs=${waitMs}`,
      createdAt: now,
    });
    const result = fail('boss_too_fast');
    result.waitMs = waitMs;
    return result;
  }

  // Claim the fight id first so a replayed request cannot deal damage twice.
  const claimed = await store.putBossFight({
    nameKey: key,
    fightId: id,
    weekKey: def.week.key,
    day,
    createdAt: now,
  });
  if (!claimed) {
    const raced = await store.getBossFight(key, id);
    const mine = await store.getBossDamage(def.week.key, key);
    return {
      ok: true,
      duplicate: true,
      fightId: id,
      damage: raced ? raced.damage : 0,
      bossHp: Math.max(0, Number(week.hp)),
      bossMaxHp: Number(week.maxHp) || BOSS_MAX_HP,
      state: Number(week.hp) <= 0 ? 'defeated' : 'open',
      me: {
        damage: mine ? mine.damage : 0,
        best: mine ? mine.best : 0,
        fights: mine ? mine.fights : 0,
        triesLeft: Math.max(0, triesMax - (Number(tries.used) || 0)),
        triesMax,
      },
    };
  }
  const gotTry = await store.claimBossTry(key, day, triesMax, now);
  if (!gotTry) {
    await store.deleteBossFight(key, id);
    return fail('boss_no_tries');
  }

  const hpBefore = Math.max(0, Math.min(Number(week.maxHp) || BOSS_MAX_HP, Number(week.hp)));
  let fight;
  try {
    fight = simulateBossFight({
      team: cards.map((card) => ({ cardId: card.id, card })),
      boss: def.boss,
      bossHp: hpBefore,
      playerName: name,
      now,
      rng,
    });
  } catch {
    await store.deleteBossFight(key, id);
    if (typeof store.refundBossTry === 'function') await store.refundBossTry(key, day, now);
    return fail('server_error');
  }
  const requested = Math.max(0, Math.min(hpBefore, Math.floor(Number(fight.damage) || 0)));
  let updatedWeek = week;
  if (requested > 0) {
    updatedWeek = (await store.damageBossWeek(def.week.key, requested)) || week;
  }
  const hpAfter = Math.max(0, Math.min(hpBefore, Number(updatedWeek.hp)));
  const dealt = Math.max(0, hpBefore - hpAfter);
  await store.finishBossFight(key, id, dealt, now);
  const mine = await store.addBossDamage(def.week.key, key, name, dealt, now);
  if (Number(updatedWeek.hp) <= 0) await processBoss(store, now);
  const freshWeek = (await store.getBossWeek(def.week.key)) || updatedWeek;
  const closed = freshWeek.finalizedAt != null || Number(freshWeek.hp) <= 0;
  const rankRows = typeof store.listBossDamage === 'function' ? await store.listBossDamage(def.week.key) : [];
  const ranked = bossRewardsFor(rankRows, BOSS_REWARD_PLACES);
  const myRank = ranked.find((row) => row.nameKey === key);
  const reward = typeof store.getBossReward === 'function' ? await store.getBossReward(def.week.key, key) : null;
  const freshTries = await store.getBossTries(key, day);
  const freshMax = BOSS_FREE_TRIES + (Number(freshTries.extra) || 0);
  const view = await buildBossView(store, key, name, now);
  return {
    ok: true,
    fightId: id,
    damage: dealt,
    bossHp: Math.max(0, Number(freshWeek.hp)),
    bossMaxHp: Number(freshWeek.maxHp) || BOSS_MAX_HP,
    state: closed ? (Number(freshWeek.hp) <= 0 ? 'defeated' : 'ended') : 'open',
    winner: fight.winner,
    steps: fight.steps,
    log: fight.log,
    duels: fight.duels,
    triesLeft: Math.max(0, freshMax - (Number(freshTries.used) || 0)),
    triesMax: freshMax,
    me: {
      damage: mine ? mine.damage : 0,
      best: mine ? mine.best : 0,
      fights: mine ? mine.fights : 0,
      rank: myRank ? myRank.place : null,
    },
    reward: reward ? { place: reward.place, coins: reward.coins, cardId: reward.cardId } : null,
    status: view,
  };
}

/** Buy one more boss try for today with coins. One purchase id per buy. */
export async function buyBossTry(store, { token, purchaseId, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  if (await accountIsLocked(store, key)) return lockedResult();
  await store.touchPresence(key, now);
  await processBoss(store, now);
  const def = bossForWeek(now);
  const week = await store.getBossWeek(def.week.key);
  if (!week || week.finalizedAt != null || now >= Number(week.endsAt) || Number(week.hp) <= 0) {
    return fail('boss_closed');
  }
  const day = dayKey(now);
  const tries = await store.getBossTries(key, day);
  if ((Number(tries.extra) || 0) >= BOSS_EXTRA_TRY_MAX) return fail('boss_tries_max');
  const result = await runShopPurchase(store, {
    token,
    purchaseId,
    item: { kind: 'boss-try', cost: BOSS_EXTRA_TRY_COST },
    now,
    prepare: (current) => {
      if (current.coins < BOSS_EXTRA_TRY_COST) return { ok: false, error: 'not_enough_coins' };
      return {
        ok: true,
        next: spendCoinsOnShop(current, BOSS_EXTRA_TRY_COST),
        result: { cost: BOSS_EXTRA_TRY_COST },
      };
    },
  });
  if (!result.ok) return result;
  await store.addBossExtraTry(key, day, now);
  const status = await buildBossView(store, key, name, now);
  return { ok: true, cost: BOSS_EXTRA_TRY_COST, name, progress: result.progress, status };
}

// ---------------------------------------------------------------------------
// Leaderboard and monthly seasons
// ---------------------------------------------------------------------------

export const LEADERBOARD_CACHE_MS = 30 * 1000;
const leaderboardCache = new WeakMap();

function parseJsonObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function publicSeason(season) {
  return {
    key: season.key,
    number: season.number,
    name: season.name,
    startsAt: season.startsAt,
    endsAt: season.endsAt,
    daysLeft: season.daysLeft,
    endsInText: seasonEndsText(season),
  };
}

/** Put the Season Crown into a winner's server save exactly once (compare-and-set). */
async function ensureRewardCardInProgress(store, key, cardId, now) {
  if (typeof store.getProgressRaw !== 'function' || typeof store.putProgressIf !== 'function') return false;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const rawRow = await store.getProgressRaw(key);
    if (!rawRow) return false;
    // eslint-disable-next-line no-await-in-loop
    const name = await store.getName(key);
    if (!name) return false;
    const current = normalizeProfile(parseRawProfile(rawRow));
    if ((current.collection[cardId] ?? 0) === 1) return true;
    // eslint-disable-next-line no-await-in-loop
    const allowed = await rewardCardIds(store, key);
    const allowedNext = allowed.includes(cardId) ? allowed : [...allowed, cardId];
    const next = applySpecialCards(
      name,
      { ...current, collection: { ...current.collection, [cardId]: 1 } },
      allowedNext,
    );
    if ((next.collection[cardId] ?? 0) !== 1) return false;
    // eslint-disable-next-line no-await-in-loop
    const saved = await store.putProgressIf(key, rawRow.data, next, now);
    if (saved) return true;
  }
  return false;
}

/**
 * Lazy season rollover. Called on login and on a leaderboard read, so no cron
 * job is needed. It records the current season in D1, finalizes every finished
 * season once, writes the top 3 to season_rewards (unique keys make the award
 * happen once even in a race), and puts the Season Crown card into each
 * winner's server save. An empty season has no winners.
 */
export async function processSeasons(store, now = Date.now()) {
  const current = seasonForTime(now);
  if (typeof store.listSeasons !== 'function' || typeof store.putSeason !== 'function') {
    return { current, changed: false };
  }
  let seasons = await store.listSeasons();
  if (!seasons.some((season) => season.seasonKey === current.key)) {
    await store.putSeason({
      seasonKey: current.key,
      number: current.number,
      name: current.name,
      startsAt: current.startsAt,
      endsAt: current.endsAt,
      finalizedAt: null,
    });
  }
  const finalizedNumbers = new Set(
    seasons.filter((season) => season.finalizedAt != null).map((season) => Number(season.number)),
  );
  let changed = false;
  if (current.number > 1) {
    let rows = null;
    for (let number = 1; number < current.number; number += 1) {
      if (finalizedNumbers.has(number)) continue;
      const season = seasonForNumber(number);
      if (season.endsAt > now) break;
      if (!rows) {
        // eslint-disable-next-line no-await-in-loop
        rows = typeof store.leaderboardRows === 'function' ? await store.leaderboardRows() : [];
      }
      const winners = seasonWinners(rows, season.key, SEASON_REWARD_PLACES);
      for (const winner of winners) {
        if (typeof store.claimSeasonReward === 'function') {
          // eslint-disable-next-line no-await-in-loop
          await store.claimSeasonReward({
            seasonKey: season.key,
            place: winner.place,
            nameKey: winner.nameKey,
            name: winner.name,
            wins: winner.wins,
            cardId: SEASON_CROWN_CARD_ID,
            awardedAt: now,
          });
        }
        // Make sure the card is in the winner's save, also after a retry.
        // eslint-disable-next-line no-await-in-loop
        await ensureRewardCardInProgress(store, winner.nameKey, SEASON_CROWN_CARD_ID, now);
      }
      // Mark the season finished only after the rewards are stored.
      // eslint-disable-next-line no-await-in-loop
      await store.putSeason({
        seasonKey: season.key,
        number: season.number,
        name: season.name,
        startsAt: season.startsAt,
        endsAt: season.endsAt,
        finalizedAt: now,
      });
      changed = true;
    }
  }
  if (changed) leaderboardCache.delete(store);
  return { current, changed };
}

async function leaderboardPlayers(store, now) {
  const current = seasonForTime(now);
  const cached = leaderboardCache.get(store);
  if (
    cached &&
    cached.seasonKey === current.key &&
    now >= cached.at &&
    now - cached.at < LEADERBOARD_CACHE_MS
  ) {
    return cached.players;
  }
  const rows = typeof store.leaderboardRows === 'function' ? await store.leaderboardRows() : [];
  const players = rows.map((row) => ({
    nameKey: row.nameKey,
    name: row.name,
    ...leaderboardStats({
      record: row.record,
      collection: row.collection,
      levels: row.levels,
      evolved: row.evolved,
    }),
    seasons: row.seasons || {},
  }));
  leaderboardCache.set(store, { at: now, seasonKey: current.key, players });
  return players;
}

/**
 * Read the leaderboard. Only a signed-in player can read it. Numbers come from
 * the saved progress in D1; they are cached in memory for 30 seconds so many
 * readers do not scan the progress table again and again. The reply has only
 * usernames and board numbers: no passwords, sessions, emails or saves.
 *
 * `seasonalBoards` ranks only wins earned in the current season. `boards` is
 * the all-time board. The same read also runs the lazy rollover.
 */
export async function getLeaderboard(store, { token, now = Date.now() } = {}) {
  const key = await sessionNameKey(store, token, now);
  if (!key) return fail('bad_session');
  const name = await store.getName(key);
  if (!name) return fail('bad_session');
  await store.touchPresence(key, now);
  await processSeasons(store, now);
  const players = await leaderboardPlayers(store, now);
  const board = buildLeaderboard(players, key, name);
  const current = seasonForTime(now);
  const seasonal = buildSeasonLeaderboard(players, key, name, current.key);
  const seasons = typeof store.listSeasons === 'function' ? await store.listSeasons() : [];
  const rewards = typeof store.listAllSeasonRewards === 'function' ? await store.listAllSeasonRewards() : [];
  const seasonMeta = new Map(seasons.map((season) => [season.seasonKey, season]));
  const pastSeasons = seasons
    .filter((season) => season.finalizedAt != null && season.number < current.number)
    .sort((a, b) => b.number - a.number)
    .slice(0, MAX_SEASON_HISTORY)
    .map((season) => ({
      key: season.seasonKey,
      number: season.number,
      name: season.name,
      winners: rewards
        .filter((reward) => reward.seasonKey === season.seasonKey)
        .sort((a, b) => a.place - b.place)
        .map((reward) => ({ place: reward.place, name: reward.name, wins: reward.wins })),
    }));
  const mySeasonRewards = rewards
    .filter((reward) => reward.nameKey === key)
    .sort((a, b) => (seasonMeta.get(b.seasonKey)?.number || 0) - (seasonMeta.get(a.seasonKey)?.number || 0))
    .map((reward) => {
      const season = seasonMeta.get(reward.seasonKey);
      return {
        seasonKey: reward.seasonKey,
        seasonNumber: season ? season.number : null,
        seasonName: season ? season.name : '',
        place: reward.place,
        cardId: reward.cardId,
        cardName: getCard(reward.cardId)?.name || 'Season Crown',
        awardedAt: reward.awardedAt,
      };
    });
  return {
    ok: true,
    ...board,
    season: publicSeason(current),
    seasonalBoards: seasonal.boards,
    pastSeasons,
    mySeasonRewards,
  };
}

// ---------------------------------------------------------------------------
// HTTP layer (used by site/worker.js)
// ---------------------------------------------------------------------------

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

function accountErrorStatus(error) {
  if (error === 'account_exists' || error === 'username_taken') return 409;
  if (error === 'bad_credentials' || error === 'bad_session') return 401;
  if (error === 'account_locked') return 403;
  if (
    error === 'too_many_attempts' ||
    error === 'daily_pull_limit' ||
    error === 'battle_too_fast' ||
    error === 'battle_reward_limit' ||
    error === 'boss_too_fast'
  ) {
    return 429;
  }
  return 400;
}

async function readJson(request) {
  if (!request || typeof request.json !== 'function') return {};
  try {
    const data = await request.json();
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

export async function handleOnlineRequest(request, store, options = {}) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const now = options.now ? options.now() : Date.now();
  const rng = options.rng || Math.random;

  try {
    if (request.method === 'GET' && path === '/api/health') {
      return jsonResponse({ ok: true, service: 'daily-rip-online', version: 1 });
    }
    if (request.method === 'POST' && path === '/api/account/signup') {
      const body = await readJson(request);
      const result = await signUpAccount(store, { name: body.name, password: body.password, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/account/signin') {
      const body = await readJson(request);
      const ip =
        request.headers.get('CF-Connecting-IP') ||
        String(request.headers.get('X-Forwarded-For') || '').split(',')[0].trim();
      const result = await signInAccount(store, { name: body.name, password: body.password, now, ip });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/account') {
      const result = await getSessionAccount(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/account/signout') {
      const body = await readJson(request);
      return jsonResponse(await signOutAccount(store, { token: body.token }));
    }
    if (request.method === 'POST' && path === '/api/account/change-password') {
      const body = await readJson(request);
      const ip =
        request.headers.get('CF-Connecting-IP') ||
        String(request.headers.get('X-Forwarded-For') || '').split(',')[0].trim();
      const result = await changePasswordAccount(store, {
        token: body.token,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        now,
        ip,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/progress') {
      const result = await getAccountProgress(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/progress') {
      const body = await readJson(request);
      const result = await saveAccountProgress(store, {
        token: body.token,
        progress: body.progress,
        reset: body.reset === true,
        now,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/rip/claim') {
      const body = await readJson(request);
      const result = await claimRipPulls(store, { token: body.token, count: body.count, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/battle/reward') {
      const body = await readJson(request);
      const result = await claimBattleReward(store, { token: body.token, winId: body.winId, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/username') {
      const body = await readJson(request);
      const result = await claimUsername(store, body.name, { now });
      return jsonResponse(result, result.ok ? 200 : result.error === 'username_taken' ? 409 : 400);
    }
    if (request.method === 'GET' && path === '/api/grant') {
      return jsonResponse(specialGrant(url.searchParams.get('name')));
    }
    if (request.method === 'POST' && path === '/api/rooms') {
      const body = await readJson(request);
      const result = await createRoom(store, { name: body.name, now, rng, isPublic: body.public === true });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'POST' && path === '/api/rooms/join') {
      const body = await readJson(request);
      const result = await joinRoom(store, { code: body.code, name: body.name, now, rng });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'GET' && path === '/api/rooms') {
      const result = await getRoomState(store, {
        code: url.searchParams.get('code'),
        token: url.searchParams.get('token'),
        now,
      });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'POST' && path === '/api/rooms/pick') {
      const body = await readJson(request);
      const result = await pickCard(store, {
        code: body.code,
        token: body.token,
        cardIds: body.cardIds,
        now,
        rng,
      });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'POST' && path === '/api/rooms/leave') {
      const body = await readJson(request);
      const result = await leaveRoom(store, { code: body.code, token: body.token, now });
      return jsonResponse(result);
    }
    if (request.method === 'POST' && path === '/api/rooms/reward') {
      const body = await readJson(request);
      const result = await claimReward(store, { code: body.code, token: body.token, now });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'GET' && path === '/api/friends') {
      const result = await getFriends(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/friends/add') {
      const body = await readJson(request);
      const result = await addFriend(store, { token: body.token, name: body.name, now });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'POST' && path === '/api/friends/remove') {
      const body = await readJson(request);
      const result = await removeFriend(store, { token: body.token, name: body.name, now });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'POST' && path === '/api/friends/invite') {
      const body = await readJson(request);
      const result = await inviteFriend(store, { token: body.token, name: body.name, now, rng });
      return jsonResponse(result, result.ok ? 200 : 400);
    }
    if (request.method === 'GET' && path === '/api/lobbies') {
      return jsonResponse(await listLobbies(store, { now }));
    }
    if (request.method === 'GET' && path === '/api/trades') {
      const result = await getTradeOffers(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/trades/friend') {
      const result = await getFriendCollection(store, {
        token: url.searchParams.get('token'),
        name: url.searchParams.get('name'),
        now,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/trades') {
      const body = await readJson(request);
      const result = await createTradeOffer(store, {
        token: body.token,
        name: body.name,
        giveCard: body.giveCard,
        wantCard: body.wantCard,
        now,
        rng,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/trades/accept') {
      const body = await readJson(request);
      const result = await acceptTradeOffer(store, { token: body.token, id: body.id, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/trades/decline') {
      const body = await readJson(request);
      const result = await declineTradeOffer(store, { token: body.token, id: body.id, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/trades/cancel') {
      const body = await readJson(request);
      const result = await cancelTradeOffer(store, { token: body.token, id: body.id, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/gifts') {
      const result = await getGifts(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/gifts') {
      const body = await readJson(request);
      const result = await sendGift(store, {
        token: body.token,
        name: body.name,
        cardId: body.cardId,
        giftId: body.giftId,
        now,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/daily') {
      const result = await getDailyStatus(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/daily/visit') {
      const body = await readJson(request);
      const result = await visitDaily(store, { token: body.token, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/daily/event') {
      const body = await readJson(request);
      const result = await recordDailyEvent(store, {
        token: body.token,
        event: body.event,
        count: body.count,
        now,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/daily/claim') {
      const body = await readJson(request);
      const result = await claimDailyQuest(store, { token: body.token, questId: body.questId, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/shop/pack') {
      const body = await readJson(request);
      const result = await buyShopPack(store, {
        token: body.token,
        packId: body.packId,
        purchaseId: body.purchaseId,
        count: body.count,
        now,
        rng,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/shop/variant') {
      const body = await readJson(request);
      const result = await buyShopVariant(store, {
        token: body.token,
        cardId: body.cardId,
        style: body.style,
        purchaseId: body.purchaseId,
        now,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/shop/rips') {
      const body = await readJson(request);
      const result = await buyShopExtraRips(store, {
        token: body.token,
        purchaseId: body.purchaseId,
        now,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/fusion') {
      const body = await readJson(request);
      const result = await performFusion(store, {
        token: body.token,
        cardA: body.cardA,
        cardB: body.cardB,
        purchaseId: body.purchaseId,
        now,
        rng,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/leaderboard') {
      const result = await getLeaderboard(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'GET' && path === '/api/boss') {
      const result = await getBossStatus(store, { token: url.searchParams.get('token'), now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/boss/fight') {
      const body = await readJson(request);
      const result = await fightBoss(store, {
        token: body.token,
        cardIds: body.cardIds,
        fightId: body.fightId,
        now,
        rng,
      });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    if (request.method === 'POST' && path === '/api/boss/try') {
      const body = await readJson(request);
      const result = await buyBossTry(store, { token: body.token, purchaseId: body.purchaseId, now });
      return jsonResponse(result, result.ok ? 200 : accountErrorStatus(result.error));
    }
    return jsonResponse(fail('not_found'), 404);
  } catch {
    return jsonResponse(fail('server_error'), 500);
  }
}

// One D1 store per database binding in a Worker isolate. This keeps the
// schema check and the short leaderboard cache warm between requests.
const workerStores = new WeakMap();

/** Worker entry point: uses the D1 binding (env.DB) as the permanent store. */
export async function handleOnline(request, db, options = {}) {
  if (!db) return jsonResponse(fail('no_service'), 503);
  let store = workerStores.get(db);
  if (!store) {
    store = d1Store(db);
    workerStores.set(db, store);
  }
  return handleOnlineRequest(request, store, options);
}

// ---------------------------------------------------------------------------
// Database export (moves the online data to another Cloudflare account)
// ---------------------------------------------------------------------------
// GET /api/export with header "Authorization: Bearer <EXPORT_TOKEN>" returns every
// player table as JSON: { ok, exportedAt, tables: [{ name, sql, columns, rows }] }.
// The private Sites table _cf_KV is skipped because D1 cannot read it.

export const EXPORT_PAGE_SIZE = 500;

export function isExportableTable(name) {
  const text = String(name ?? '');
  if (!text) return false;
  if (text === '_cf_KV' || text === 'd1_migrations') return false;
  if (text.startsWith('sqlite_') || text.startsWith('_cf_')) return false;
  return true;
}

function secretMatches(expected, provided) {
  const a = String(expected ?? '');
  const b = String(provided ?? '');
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function privateJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function quoteName(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

/** Read every exportable table from a D1 database, in pages, as plain rows. */
export async function exportDatabase(db, { now = Date.now() } = {}) {
  const listed = await db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all();
  const tables = [];
  for (const info of (listed && listed.results) || []) {
    if (!isExportableTable(info.name)) continue;
    const table = quoteName(info.name);
    const infoRows = await db.prepare(`PRAGMA table_info(${table})`).all();
    const columns = ((infoRows && infoRows.results) || []).map((col) => col.name);
    const rows = [];
    for (let offset = 0; ; ) {
      const page = await db.prepare(`SELECT * FROM ${table} LIMIT ? OFFSET ?`).bind(EXPORT_PAGE_SIZE, offset).all();
      const chunk = (page && page.results) || [];
      for (const row of chunk) rows.push(row);
      if (chunk.length < EXPORT_PAGE_SIZE) break;
      offset += chunk.length;
    }
    tables.push({ name: info.name, sql: info.sql || '', columns, rows });
  }
  return { ok: true, exportedAt: now, tables };
}

/** HTTP route for the export. It needs the worker secret EXPORT_TOKEN. */
export async function handleExportRequest(request, db, secret, { now = Date.now() } = {}) {
  if (!secret) return privateJson({ ok: false, error: 'not_found', message: 'Not found.' }, 404);
  if (request.method !== 'GET') return privateJson({ ok: false, error: 'not_found', message: 'Not found.' }, 404);
  const header = request.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!secretMatches(secret, token)) {
    return privateJson({ ok: false, error: 'unauthorized', message: 'Not allowed.' }, 401);
  }
  if (!db) return privateJson({ ok: false, error: 'no_service', message: 'No database.' }, 503);
  try {
    const result = await exportDatabase(db, { now });
    return privateJson(result, 200);
  } catch {
    return privateJson({ ok: false, error: 'server_error', message: 'Export failed.' }, 500);
  }
}
