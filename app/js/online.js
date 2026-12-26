// Online play: the small web client for the Daily Rip online service.
// Pure helpers + fetch calls. No DOM. The service runs on the Daily Rip site
// (see README.md, "Online service"). If it cannot be reached, every call
// returns { ok: false, error: 'offline', message: 'Online play needs internet.' }.

// Native apps (Windows, Android, iPhone) use this full address. The web app on the
// Cloudflare Worker or the Freebuff site talks to its own origin, see onlineBase().
// All hosts share the same Cloudflare D1 database (daily-rip-online).
export const ONLINE_SERVER = 'https://daily-rip.daily-rip-5e3e69.workers.dev';
export const SPECIAL_USERNAME = 'Freddie_Mercury';
export const SUSHI_USERNAME = 'Sushi';
export const ONLINE_STORAGE_KEY = 'daily-rip-app-online-v1';
// The open room is saved on this device so a reload or a dropped connection can rejoin it.
export const ONLINE_ROOM_KEY = 'daily-rip-app-online-room-v1';
export const ONLINE_TEAM_SIZE = 3;
export const ONLINE_TIMEOUT_MS = 8000;

export const ONLINE_MESSAGES = {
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

/** The web app served by a site worker (Freebuff or Cloudflare) talks to its own origin.
 *  The installed apps (Capacitor localhost, Electron app://dailyrip) use the full address. */
export function onlineBase(hostname) {
  const host = String(hostname ?? '').toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === 'dailyrip') return ONLINE_SERVER;
  return '';
}

export function validateUsername(raw) {
  const name = String(raw ?? '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) {
    return { ok: false, error: 'username_invalid', message: ONLINE_MESSAGES.username_invalid };
  }
  return { ok: true, name };
}

/** Make a typed code easy to compare: upper case, letters and numbers only. */
export function normalizeRoomCode(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(code) {
  return /^[A-Z0-9]{6}$/.test(code);
}

/** Read the saved online username for this device. It is asked once and saved. */
export function loadOnlineIdentity(storage) {
  try {
    const raw = JSON.parse(storage.getItem(ONLINE_STORAGE_KEY));
    if (raw && typeof raw.username === 'string' && validateUsername(raw.username).ok) {
      return { username: raw.username };
    }
  } catch {
    // Not saved yet.
  }
  return null;
}

/** Save the online username for this device (only after the service accepts it). */
export function saveOnlineIdentity(storage, username) {
  const checked = validateUsername(username);
  if (!checked.ok) return null;
  const identity = { username: checked.name };
  storage.setItem(ONLINE_STORAGE_KEY, JSON.stringify(identity));
  return identity;
}

/** Forget the saved username on this device so a new one can be picked. */
export function clearOnlineIdentity(storage) {
  storage.removeItem(ONLINE_STORAGE_KEY);
}

/** Save the open room so the player can come back to it after a drop or reload. */
export function saveOnlineRoom(storage, room) {
  try {
    if (!room || !isValidRoomCode(room.code) || !room.token || !room.name) return null;
    const saved = { code: room.code, token: room.token, role: room.role === 'guest' ? 'guest' : 'host', name: room.name };
    storage.setItem(ONLINE_ROOM_KEY, JSON.stringify(saved));
    return saved;
  } catch {
    return null;
  }
}

/** Read the saved open room for this username, if there is one. */
export function loadOnlineRoom(storage, username) {
  try {
    const raw = JSON.parse(storage.getItem(ONLINE_ROOM_KEY));
    if (
      raw &&
      isValidRoomCode(raw.code) &&
      typeof raw.token === 'string' &&
      raw.token &&
      (raw.role === 'host' || raw.role === 'guest') &&
      typeof raw.name === 'string' &&
      String(raw.name).trim().toLowerCase() === String(username || '').trim().toLowerCase()
    ) {
      return { code: raw.code, token: raw.token, role: raw.role, name: raw.name };
    }
  } catch {
    // Not saved yet.
  }
  return null;
}

/** Forget the saved open room (left, closed, expired or reset). */
export function clearOnlineRoom(storage) {
  try {
    storage.removeItem(ONLINE_ROOM_KEY);
  } catch {
    // No storage: nothing to clear.
  }
}

/** True only for the Freddie_Mercury username. That account owns the special card. */
export function isSpecialUsername(name) {
  const key = String(name ?? '').trim().toLowerCase();
  return key === SPECIAL_USERNAME.toLowerCase() || key === SUSHI_USERNAME.toLowerCase();
}

function offlineResult() {
  return { ok: false, error: 'offline', message: ONLINE_MESSAGES.offline };
}

/** Small fetch wrapper for the online service. Never throws. */
export function createOnlineClient({
  base = onlineBase(typeof location !== 'undefined' ? location.hostname : ''),
  fetchImpl = (...args) => fetch(...args),
  timeoutMs = ONLINE_TIMEOUT_MS,
} = {}) {
  async function call(method, path, payload) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    let response;
    try {
      const init = { method, cache: 'no-store', headers: {} };
      if (controller) init.signal = controller.signal;
      if (payload !== undefined) {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(payload);
      }
      response = await fetchImpl(`${base}${path}`, init);
    } catch {
      return offlineResult();
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!response || !response.ok) {
      // A server error or a wrong route is not an offline phone. Read the JSON if it has one.
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object') {
      if (response && response.status >= 500) {
        return { ok: false, error: 'server_error', message: ONLINE_MESSAGES.server_error };
      }
      return offlineResult();
    }
    if (data.ok === false && !data.message) {
      data.message = ONLINE_MESSAGES[data.error] || ONLINE_MESSAGES.server_error;
    }
    return data;
  }

  return {
    health: () => call('GET', '/api/health'),
    signUp: (name, password) => call('POST', '/api/account/signup', { name, password }),
    signIn: (name, password) => call('POST', '/api/account/signin', { name, password }),
    getAccount: (token) => call('GET', `/api/account?token=${encodeURIComponent(token)}`),
    signOut: (token) => call('POST', '/api/account/signout', { token }),
    changePassword: (token, currentPassword, newPassword) =>
      call('POST', '/api/account/change-password', { token, currentPassword, newPassword }),
    getProgress: (token) => call('GET', `/api/progress?token=${encodeURIComponent(token)}`),
    saveProgress: (token, progress, { reset = false } = {}) =>
      call('POST', '/api/progress', reset ? { token, progress, reset: true } : { token, progress }),
    claimUsername: (name) => call('POST', '/api/username', { name }),
    getGrant: (name) => call('GET', `/api/grant?name=${encodeURIComponent(name)}`),
    createRoom: (name, isPublic = false) => call('POST', '/api/rooms', isPublic ? { name, public: true } : { name }),
    joinRoom: (code, name) => call('POST', '/api/rooms/join', { code, name }),
    getState: (code, token) => call('GET', `/api/rooms?code=${encodeURIComponent(code)}&token=${encodeURIComponent(token)}`),
    pickCard: (code, token, cardIds) => call('POST', '/api/rooms/pick', { code, token, cardIds }),
    leaveRoom: (code, token) => call('POST', '/api/rooms/leave', { code, token }),
    claimReward: (code, token) => call('POST', '/api/rooms/reward', { code, token }),
    claimRipPulls: (token, count = 1) => call('POST', '/api/rip/claim', { token, count }),
    claimBattleReward: (token, winId) => call('POST', '/api/battle/reward', { token, winId }),
    getFriends: (token) => call('GET', `/api/friends?token=${encodeURIComponent(token)}`),
    addFriend: (token, name) => call('POST', '/api/friends/add', { token, name }),
    removeFriend: (token, name) => call('POST', '/api/friends/remove', { token, name }),
    inviteFriend: (token, name) => call('POST', '/api/friends/invite', { token, name }),
    listLobbies: () => call('GET', '/api/lobbies'),
    getTrades: (token) => call('GET', `/api/trades?token=${encodeURIComponent(token)}`),
    getFriendCards: (token, name) =>
      call('GET', `/api/trades/friend?token=${encodeURIComponent(token)}&name=${encodeURIComponent(name)}`),
    createTrade: (token, name, giveCard, wantCard) =>
      call('POST', '/api/trades', { token, name, giveCard, wantCard }),
    acceptTrade: (token, id) => call('POST', '/api/trades/accept', { token, id }),
    declineTrade: (token, id) => call('POST', '/api/trades/decline', { token, id }),
    cancelTrade: (token, id) => call('POST', '/api/trades/cancel', { token, id }),
    getGifts: (token) => call('GET', `/api/gifts?token=${encodeURIComponent(token)}`),
    sendGift: (token, name, cardId, giftId) => call('POST', '/api/gifts', { token, name, cardId, giftId }),
    getDaily: (token) => call('GET', `/api/daily?token=${encodeURIComponent(token)}`),
    visitDaily: (token) => call('POST', '/api/daily/visit', { token }),
    dailyEvent: (token, event, count = 1) => call('POST', '/api/daily/event', { token, event, count }),
    claimDailyQuest: (token, questId) => call('POST', '/api/daily/claim', { token, questId }),
    buyPack: (token, packId, purchaseId, count = 1) =>
      call('POST', '/api/shop/pack', { token, packId, purchaseId, count }),
    buyVariant: (token, cardId, style, purchaseId) =>
      call('POST', '/api/shop/variant', { token, cardId, style, purchaseId }),
    buyExtraRips: (token, purchaseId) => call('POST', '/api/shop/rips', { token, purchaseId }),
    fuseCards: (token, cardA, cardB, purchaseId) =>
      call('POST', '/api/fusion', { token, cardA, cardB, purchaseId }),
    getLeaderboard: (token) => call('GET', `/api/leaderboard?token=${encodeURIComponent(token)}`),
    getBoss: (token) => call('GET', `/api/boss?token=${encodeURIComponent(token)}`),
    fightBoss: (token, cardIds, fightId) => call('POST', '/api/boss/fight', { token, cardIds, fightId }),
    buyBossTry: (token, purchaseId) => call('POST', '/api/boss/try', { token, purchaseId }),
  };
}
