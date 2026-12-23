// Online play server logic for Daily Rip.
// One file used by the web worker (Cloudflare Worker + D1 database, see site/worker.js)
// and by Node tests (with the in-memory store below). No browser-only code here.
//
// Endpoints (all JSON, CORS open so the Windows and Android apps can call the site):
//   GET  /api/health
//   POST /api/username                  { name }                 -> { ok, name, granted? }
//   GET  /api/grant?name=..             -> { ok, cards }          (four band cards, Freddie_Mercury only)
//   POST /api/rooms                     { name }                 -> { code, token, role }
//   POST /api/rooms/join                { code, name }           -> { code, token, role }
//   GET  /api/rooms?code=..&token=..    room state for that player
//   POST /api/rooms/pick                { code, token, cardId }
//   POST /api/rooms/leave               { code, token }
//   POST /api/rooms/reward              { code, token }          -> reward, once, winner only

import { SPECIAL_CARD_IDS, getCard, isSpecialCard } from './cards.js';
import { BATTLE_REWARD, applyAction, createBattle } from './game.js';
import { chooseAiAction } from './ai.js';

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

export const ERROR_MESSAGES = {
  offline: 'Online play needs internet.',
  username_invalid: 'Use 3 to 16 characters: letters, numbers and _ only.',
  username_taken: 'That name is taken. Pick another.',
  username_required: 'Pick a username first.',
  bad_code: 'That code is not right. Check it and try again.',
  not_found: 'That code is not right. Check it and try again.',
  expired: 'That code has expired. Ask your friend to make a new code.',
  full: 'That room is full.',
  same_room: 'This is your own room code. Send it to a friend.',
  not_in_room: 'You are not in this room any more.',
  waiting: 'Wait for your friend to join first.',
  already_started: 'The battle has already started.',
  already_picked: 'You already picked a card.',
  bad_card: 'Pick one of your own cards.',
  not_finished: 'The battle is not over yet.',
  room_closed: 'Your friend left the room.',
  server_error: 'The online service had a problem. Try again.',
  no_service: 'Online play needs internet.',
};

function fail(error) {
  return { ok: false, error, message: ERROR_MESSAGES[error] || ERROR_MESSAGES.server_error };
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export function validateUsername(raw) {
  const name = String(raw ?? '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) return fail('username_invalid');
  return { ok: true, name };
}

export function usernameKey(name) {
  return String(name ?? '').trim().toLowerCase();
}

/** True only for the Freddie_Mercury account (usernames are case-insensitive keys). */
export function isFreddieUsername(name) {
  return usernameKey(name) === usernameKey(SPECIAL_USERNAME);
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

// ---------------------------------------------------------------------------
// Stores
// ---------------------------------------------------------------------------

/** In-memory store. Used by tests; the deployed worker uses the D1 store below. */
export function memoryStore() {
  const usernames = new Map();
  const rooms = new Map();
  const store = {
    usernames,
    rooms,
    async init() {},
    async claimUsername(key, name, now) {
      if (usernames.has(key)) return false;
      usernames.set(key, { name, createdAt: now });
      return true;
    },
    async hasUsername(key) {
      return usernames.has(key);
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
  if (isFreddieUsername(checked.name)) {
    return { ok: true, name: checked.name, granted: [...SPECIAL_CARD_IDS] };
  }
  return { ok: true, name: checked.name };
}

/**
 * The special cards an account may own. Only Freddie_Mercury gets them.
 * The app asks this so a device that saved the name before this update still gets the cards.
 */
export function specialGrant(rawName) {
  const checked = validateUsername(rawName);
  if (checked.ok && isFreddieUsername(checked.name)) {
    return { ok: true, name: checked.name, cards: [...SPECIAL_CARD_IDS] };
  }
  return { ok: true, cards: [] };
}

// ---------------------------------------------------------------------------
// Battle simulation (same rules and computer logic as the normal battle)
// ---------------------------------------------------------------------------

export function simulateOnlineBattle({ host, guest, now = Date.now(), rng = Math.random }) {
  const hostCard = getCard(host.cardId);
  const guestCard = getCard(guest.cardId);
  if (!hostCard || !guestCard) throw new Error('Unknown card in online battle');
  const battle = createBattle({
    id: `online-${now}`,
    channelId: null,
    challenger: { userId: 'host', name: host.name, card: hostCard },
    opponent: { userId: 'guest', name: guest.name, card: guestCard },
    now: new Date(now),
  });

  const steps = [];
  let guard = 0;
  while (battle.status === 'active' && guard < MAX_BATTLE_STEPS) {
    const actor = battle.turn;
    const action = chooseAiAction(battle, actor, ONLINE_DIFFICULTY, rng);
    let result = applyAction(battle, actor, action);
    if (!result.ok) result = applyAction(battle, actor, 'attack');
    steps.push({
      actor,
      action: result.ok ? action : 'attack',
      events: result.events,
      turn: battle.turn,
      status: battle.status,
      winner: battle.winner_id,
      players: clone(battle.players),
    });
    guard += 1;
  }

  // Safety net: a battle must always end. The side with more health left wins.
  if (battle.status === 'active') {
    const hostSide = battle.players.host;
    const guestSide = battle.players.guest;
    const hostRatio = hostSide.hp / Math.max(1, hostSide.max_hp);
    const guestRatio = guestSide.hp / Math.max(1, guestSide.max_hp);
    const winner = hostRatio >= guestRatio ? 'host' : 'guest';
    battle.status = 'finished';
    battle.winner_id = winner;
    battle.log.push('⏱️ The battle reached its time limit.');
    battle.log.push(`🏆 ${battle.players[winner].name} wins the battle!`);
    steps.push({
      actor: battle.turn,
      action: 'pass',
      events: ['⏱️ The battle reached its time limit.', `🏆 ${battle.players[winner].name} wins the battle!`],
      turn: battle.turn,
      status: battle.status,
      winner,
      players: clone(battle.players),
    });
  }

  // A draw (both cards Untouchable, move limit reached) has winnerRole null.
  const winnerRole = battle.winner_id;
  return {
    steps,
    log: battle.log,
    winnerRole,
    winnerName: winnerRole ? battle.players[winnerRole].name : null,
    draw: winnerRole === null,
    cards: { host: host.cardId, guest: guest.cardId },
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
  return {
    ok: true,
    code: room.code,
    role,
    status: room.status,
    closedReason: room.closedReason || null,
    closedBy: room.closedBy || null,
    expiresAt: room.expiresAt,
    you: { name: me.name, picked: Boolean(me.cardId), cardId: reveal ? me.cardId : me.cardId || null },
    opponent: other
      ? {
          name: other.name,
          picked: Boolean(other.cardId),
          away: Boolean(other.lastSeen) && now - other.lastSeen > AWAY_MS,
        }
      : null,
    picks: reveal
      ? { [role]: me.cardId, [otherRole]: other.cardId }
      : me.cardId
        ? { [role]: me.cardId }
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

export async function createRoom(store, { name, now = Date.now(), rng = Math.random } = {}) {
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
    players: {
      host: {
        role: 'host',
        name: checked.name,
        token: randomToken(rng),
        cardId: null,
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

  room.players.guest = {
    role: 'guest',
    name: checked.name,
    token: randomToken(rng),
    cardId: null,
    lastSeen: now,
    rewarded: false,
  };
  room.status = 'picking';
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
  await store.putRoom(room);
  return playerView(room, role, now);
}

export async function pickCard(
  store,
  { code: rawCode, token, cardId, now = Date.now(), rng = Math.random } = {},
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
  if (me.cardId) return fail('already_picked');
  const card = getCard(cardId);
  if (!card) return fail('bad_card');
  // Only Freddie_Mercury can fight with any of the Untouchable band cards.
  if (isSpecialCard(card) && !isFreddieUsername(me.name)) return fail('bad_card');

  me.cardId = card.id;
  me.lastSeen = now;

  if (room.players.host.cardId && room.players.guest.cardId) {
    room.battle = simulateOnlineBattle({
      host: { name: room.players.host.name, cardId: room.players.host.cardId },
      guest: { name: room.players.guest.name, cardId: room.players.guest.cardId },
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
      const result = await createRoom(store, { name: body.name, now, rng });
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
        cardId: body.cardId,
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
    return jsonResponse(fail('not_found'), 404);
  } catch {
    return jsonResponse(fail('server_error'), 500);
  }
}

/** Worker entry point: uses the D1 binding (env.DB) as the permanent store. */
export async function handleOnline(request, db, options = {}) {
  if (!db) return jsonResponse(fail('no_service'), 503);
  return handleOnlineRequest(request, d1Store(db), options);
}
