import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, getCard } from '../app/js/cards.js';
import { BATTLE_REWARD } from '../app/js/game.js';
import {
  AWAY_MS,
  ROOM_CODE_LENGTH,
  ROOM_TTL_MS,
  claimReward,
  claimUsername,
  createRoom,
  d1Store,
  getRoomState,
  handleOnlineRequest,
  joinRoom,
  leaveRoom,
  memoryStore,
  normalizeRoomCode,
  pickCard,
  simulateOnlineBattle,
  validateUsername,
} from '../app/js/online-core.js';
import {
  ONLINE_MESSAGES,
  ONLINE_STORAGE_KEY,
  createOnlineClient,
  isValidRoomCode,
  loadOnlineIdentity,
  normalizeRoomCode as clientNormalizeRoomCode,
  saveOnlineIdentity,
  validateUsername as clientValidateUsername,
} from '../app/js/online.js';
import { memoryStorage } from '../app/js/storage.js';
import { seededRng } from './helpers.js';

const T0 = Date.UTC(2026, 4, 10, 12, 0, 0);

async function setupRoom(names = ['Ani', 'Bob']) {
  const store = memoryStore();
  await claimUsername(store, names[0], { now: T0 });
  await claimUsername(store, names[1], { now: T0 });
  const created = await createRoom(store, { name: names[0], now: T0, rng: seededRng(1) });
  assert.equal(created.ok, true);
  const joined = await joinRoom(store, { code: created.code, name: names[1], now: T0 + 1000, rng: seededRng(2) });
  assert.equal(joined.ok, true);
  return { store, created, joined };
}

test('username rules: 3 to 16 letters, numbers and underscore only, no spaces', () => {
  assert.equal(validateUsername('Ani').ok, true);
  assert.equal(validateUsername('RipFan_42').ok, true);
  assert.equal(validateUsername('abc').ok, true);
  assert.equal(validateUsername('abcdefghijklmnop').ok, true);
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('abcdefghijklmnopq').ok, false);
  assert.equal(validateUsername('Ani Bob').ok, false);
  assert.equal(validateUsername('Ani-Bob').ok, false);
  assert.equal(validateUsername('Ani!').ok, false);
  assert.equal(validateUsername('Ani_Bob_2').ok, true);
  assert.equal(validateUsername('  Ani  ').ok, true, 'trailing spaces are trimmed, not part of the name');
  assert.equal(validateUsername('  Ani  ').name, 'Ani');
  assert.equal(validateUsername('   ').ok, false);
  assert.equal(validateUsername('Áni').ok, false);
});

test('username taken: refused in the same list, including other case and trailing spaces', async () => {
  const store = memoryStore();
  assert.deepEqual(await claimUsername(store, 'Ani', { now: T0 }), { ok: true, name: 'Ani' });
  for (const attempt of ['Ani', 'ani', 'ANI', 'aNi', 'Ani ', ' ani', 'ANI   ']) {
    const result = await claimUsername(store, attempt, { now: T0 + 1 });
    assert.equal(result.ok, false, `"${attempt}" must be refused`);
    assert.equal(result.error, 'username_taken');
    assert.equal(result.message, 'That name is taken. Pick another.');
  }
  // Another, different name still works. Underscore and number names are separate.
  assert.deepEqual(await claimUsername(store, 'Ani_2', { now: T0 + 2 }), { ok: true, name: 'Ani_2' });
  assert.deepEqual(await claimUsername(store, 'Bob', { now: T0 + 3 }), { ok: true, name: 'Bob' });
  // The list is permanent: still taken much later.
  const later = await claimUsername(store, 'ani', { now: T0 + 1000 * 60 * 60 * 24 * 30 });
  assert.equal(later.ok, false);
  assert.equal(await claimUsername(store, 'Ani', { now: T0 + 1000 * 60 * 60 * 24 * 30 }).then((r) => r.error), 'username_taken');
});

test('username saved once on the device', () => {
  const storage = memoryStorage();
  assert.equal(loadOnlineIdentity(storage), null);
  // A bad name is never saved.
  assert.equal(saveOnlineIdentity(storage, 'a b'), null);
  assert.equal(loadOnlineIdentity(storage), null);
  const saved = saveOnlineIdentity(storage, 'RipFan_42');
  assert.deepEqual(saved, { username: 'RipFan_42' });
  const raw = storage.getItem(ONLINE_STORAGE_KEY);
  assert.equal(JSON.parse(raw).username, 'RipFan_42');
  // The saved name is used again without asking (no second claim needed).
  assert.deepEqual(loadOnlineIdentity(storage), { username: 'RipFan_42' });
  // If the saved value is broken, the player is asked again.
  storage.setItem(ONLINE_STORAGE_KEY, '{oops');
  assert.equal(loadOnlineIdentity(storage), null);
});

test('room codes are 6 easy-to-read characters and input is cleaned up', async () => {
  const store = memoryStore();
  await claimUsername(store, 'Ani', { now: T0 });
  const room = await createRoom(store, { name: 'Ani', now: T0, rng: seededRng(7) });
  assert.equal(room.ok, true);
  assert.equal(room.code.length, ROOM_CODE_LENGTH);
  assert.ok(isValidRoomCode(room.code));
  assert.ok(!/[ILO01]/.test(room.code), 'no look-alike letters or digits');
  assert.equal(normalizeRoomCode('ab c-123'), 'ABC123');
  assert.equal(clientNormalizeRoomCode(' ab c '), 'ABC');
});

test('invalid code and wrong code are refused with a plain message', async () => {
  const store = memoryStore();
  await claimUsername(store, 'Ani', { now: T0 });
  await claimUsername(store, 'Bob', { now: T0 });
  for (const bad of ['', 'ABC', 'ABCDEFG', '!!!!!!']) {
    const result = await joinRoom(store, { code: bad, name: 'Bob', now: T0 });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'bad_code');
    assert.equal(result.message, 'That code is not right. Check it and try again.');
  }
  const wrong = await joinRoom(store, { code: 'ZZZZZZ', name: 'Bob', now: T0 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'not_found');
  assert.equal(wrong.message, 'That code is not right. Check it and try again.');
});

test('room full: a third player is refused, and the creator cannot join their own code', async () => {
  const { store, created } = await setupRoom(['Ani', 'Bob']);
  await claimUsername(store, 'Cyd', { now: T0 });
  const third = await joinRoom(store, { code: created.code, name: 'Cyd', now: T0 + 2000 });
  assert.equal(third.ok, false);
  assert.equal(third.error, 'full');
  assert.equal(third.message, 'That room is full.');
  const own = await joinRoom(store, { code: created.code, name: 'ani', now: T0 + 2000 });
  assert.equal(own.ok, false);
  assert.equal(own.error, 'same_room');
  // A name not on the list must claim first.
  const unclaimed = await createRoom(store, { name: 'Zed', now: T0 });
  assert.equal(unclaimed.ok, false);
  assert.equal(unclaimed.error, 'username_required');
});

test('room expiry: an old code can no longer be joined or polled', async () => {
  const store = memoryStore();
  await claimUsername(store, 'Ani', { now: T0 });
  await claimUsername(store, 'Bob', { now: T0 });
  const created = await createRoom(store, { name: 'Ani', now: T0, rng: seededRng(3) });
  assert.equal(created.ok, true);
  assert.equal(created.expiresAt, T0 + ROOM_TTL_MS);

  // Still valid just before the deadline.
  const stateBefore = await getRoomState(store, { code: created.code, token: created.token, now: T0 + ROOM_TTL_MS - 1 });
  assert.equal(stateBefore.ok, true);
  assert.equal(stateBefore.status, 'waiting');

  // Expired at the deadline.
  const late = await joinRoom(store, { code: created.code, name: 'Bob', now: T0 + ROOM_TTL_MS, rng: seededRng(4) });
  assert.equal(late.ok, false);
  assert.equal(late.error, 'expired');
  assert.equal(late.message, 'That code has expired. Ask your friend to make a new code.');
  const poll = await getRoomState(store, { code: created.code, token: created.token, now: T0 + ROOM_TTL_MS });
  assert.equal(poll.ok, false);
  assert.equal(poll.error, 'expired');
});

test('both players join, pick a card, see both cards and the battle runs', async () => {
  const { store, created, joined } = await setupRoom(['Ani', 'Bob']);

  const hostState = await getRoomState(store, { code: created.code, token: created.token, now: T0 + 2000 });
  assert.equal(hostState.ok, true);
  assert.equal(hostState.status, 'picking');
  assert.equal(hostState.you.name, 'Ani');
  assert.equal(hostState.opponent.name, 'Bob');
  assert.equal(hostState.picks, null);

  // Host picks: nothing is revealed yet.
  const hostCard = CARDS[0];
  const guestCard = CARDS.find((card) => card.id === 'knight-owl');
  const afterHostPick = await pickCard(store, {
    code: created.code,
    token: created.token,
    cardId: hostCard.id,
    now: T0 + 3000,
  });
  assert.equal(afterHostPick.ok, true);
  assert.equal(afterHostPick.status, 'picking');
  assert.equal(afterHostPick.picks[hostCard.id ? 'host' : 'host'], hostCard.id);
  assert.equal(afterHostPick.you.cardId, hostCard.id);
  assert.equal(afterHostPick.opponent.cardId, undefined);
  assert.equal(afterHostPick.opponent.picked, false);
  assert.equal(afterHostPick.battle, null);

  // Host cannot pick twice.
  const twice = await pickCard(store, {
    code: created.code,
    token: created.token,
    cardId: guestCard.id,
    now: T0 + 3100,
  });
  assert.equal(twice.ok, false);
  assert.equal(twice.error, 'already_picked');

  // Guest picks: the battle is simulated with the same rules and AI logic.
  const afterGuestPick = await pickCard(store, {
    code: created.code,
    token: joined.token,
    cardId: guestCard.id,
    now: T0 + 4000,
    rng: seededRng(5),
  });
  assert.equal(afterGuestPick.ok, true);
  assert.equal(afterGuestPick.status, 'finished');
  assert.deepEqual(afterGuestPick.picks, { guest: guestCard.id, host: hostCard.id });
  assert.equal(afterGuestPick.battle.cards.host, hostCard.id);
  assert.equal(afterGuestPick.battle.cards.guest, guestCard.id);
  assert.ok(afterGuestPick.battle.steps.length > 0);
  assert.ok(['host', 'guest'].includes(afterGuestPick.battle.winnerRole));
  assert.equal(afterGuestPick.battle.winnerName, afterGuestPick.battle.winnerRole === 'host' ? 'Ani' : 'Bob');

  // Both players see both picks and the same battle result.
  const hostView = await getRoomState(store, { code: created.code, token: created.token, now: T0 + 4100 });
  const guestView = await getRoomState(store, { code: created.code, token: joined.token, now: T0 + 4200 });
  assert.deepEqual(hostView.picks, { host: hostCard.id, guest: guestCard.id });
  assert.deepEqual(guestView.picks, { guest: guestCard.id, host: hostCard.id });
  assert.equal(hostView.battle.winnerRole, guestView.battle.winnerRole);
  assert.equal(hostView.opponent.name, 'Bob');
  assert.equal(guestView.opponent.name, 'Ani');

  // The battle used the normal rules: the loser is at 0 HP and the last step shows the win.
  const finalStep = afterGuestPick.battle.steps[afterGuestPick.battle.steps.length - 1];
  const loser = finalStep.players[afterGuestPick.battle.winnerRole === 'host' ? 'guest' : 'host'];
  assert.equal(finalStep.status, 'finished');
  assert.equal(loser.hp, 0);
  assert.ok(finalStep.events.some((line) => line.includes('wins the battle')));
  // Cards kept their full health from the catalog.
  assert.equal(afterGuestPick.battle.steps[0].players.host.max_hp, getCard(hostCard.id).health);
  assert.equal(afterGuestPick.battle.steps[0].players.guest.max_hp, getCard(guestCard.id).health);
});

test('online battle uses the normal ability types (heal, boost, shield, stun, drain)', () => {
  const types = {};
  for (const card of CARDS) {
    if (!types[card.ability.type]) types[card.ability.type] = card;
  }
  for (const type of ['heal', 'boost', 'shield', 'stun', 'drain']) {
    assert.ok(types[type], `a ${type} card exists`);
    const result = simulateOnlineBattle({
      host: { name: 'Ani', cardId: types[type].id },
      guest: { name: 'Bob', cardId: 'knight-owl' },
      now: T0,
      rng: seededRng(9),
    });
    assert.ok(result.steps.length > 0);
    assert.ok(result.steps.length <= 160);
    const last = result.steps[result.steps.length - 1];
    assert.equal(last.status, 'finished');
    assert.ok(['host', 'guest'].includes(result.winnerRole));
    const allEvents = result.steps.flatMap((step) => step.events).join('\n');
    assert.ok(allEvents.includes(result.winnerName), 'winner is named in the log');
  }
  // Every card pair is fair: the first turn goes to the creator and both sides run the same Normal AI.
  const result = simulateOnlineBattle({
    host: { name: 'Ani', cardId: 'pebble-penguin' },
    guest: { name: 'Bob', cardId: 'candy-crab' },
    now: T0,
    rng: seededRng(11),
  });
  assert.equal(result.steps[0].actor, 'host');
});

test('reward is given once, on a win only, and never to the loser', async () => {
  const { store, created, joined } = await setupRoom(['Ani', 'Bob']);

  // No reward before the battle is finished.
  const early = await claimReward(store, { code: created.code, token: created.token, now: T0 + 2000 });
  assert.equal(early.ok, false);
  assert.equal(early.error, 'not_finished');

  // Fixed picks and rng so we know who wins: use strong vs weak and read the result.
  const hostPick = await pickCard(store, {
    code: created.code,
    token: created.token,
    cardId: 'abyss-dragon',
    now: T0 + 3000,
  });
  assert.equal(hostPick.ok, true);
  const state = await pickCard(store, {
    code: created.code,
    token: joined.token,
    cardId: 'dust-bunny',
    now: T0 + 4000,
    rng: seededRng(21),
  });
  assert.equal(state.ok, true);
  const winnerRole = state.battle.winnerRole;
  const winnerToken = winnerRole === 'host' ? created.token : joined.token;
  const loserToken = winnerRole === 'host' ? joined.token : created.token;

  const loserReward = await claimReward(store, { code: created.code, token: loserToken, now: T0 + 5000 });
  assert.deepEqual(loserReward, { ok: true, won: false, granted: false });

  const winnerFirst = await claimReward(store, { code: created.code, token: winnerToken, now: T0 + 5100 });
  assert.deepEqual(winnerFirst, { ok: true, won: true, granted: true, reward: BATTLE_REWARD });
  assert.equal(BATTLE_REWARD.coins, 25);
  assert.equal(BATTLE_REWARD.extraRips, 1);

  // Asking again (reload, second tab, retry) never gives a second reward.
  const winnerAgain = await claimReward(store, { code: created.code, token: winnerToken, now: T0 + 5200 });
  assert.deepEqual(winnerAgain, { ok: true, won: true, granted: false });
  const winnerAgain2 = await claimReward(store, { code: created.code, token: winnerToken, now: T0 + 5300 });
  assert.equal(winnerAgain2.granted, false);
  const loserAgain = await claimReward(store, { code: created.code, token: loserToken, now: T0 + 5400 });
  assert.deepEqual(loserAgain, { ok: true, won: false, granted: false });
});

test('leaving or disconnecting closes the room and shows a plain message to the other player', async () => {
  const { store, created, joined } = await setupRoom(['Ani', 'Bob']);

  // Opponent "away" flag appears when their last poll is old.
  const hostView = await getRoomState(store, { code: created.code, token: created.token, now: T0 + AWAY_MS + 5000 });
  assert.equal(hostView.opponent.away, true);
  assert.equal(hostView.opponent.name, 'Bob');

  const left = await leaveRoom(store, { code: created.code, token: joined.token, now: T0 + 6000 });
  assert.deepEqual(left, { ok: true });

  const hostAfter = await getRoomState(store, { code: created.code, token: created.token, now: T0 + 6100 });
  assert.equal(hostAfter.ok, true);
  assert.equal(hostAfter.status, 'closed');
  assert.equal(hostAfter.closedReason, 'left');
  assert.equal(hostAfter.closedBy, 'guest');

  // Leaving during a finished battle does not change the result.
  const room2 = await createRoom(store, { name: 'Ani', now: T0 + 7000, rng: seededRng(31) });
  const joined2 = await joinRoom(store, { code: room2.code, name: 'Bob', now: T0 + 7100, rng: seededRng(32) });
  await pickCard(store, { code: room2.code, token: room2.token, cardId: 'abyss-dragon', now: T0 + 7200 });
  await pickCard(store, {
    code: room2.code,
    token: joined2.token,
    cardId: 'dust-bunny',
    now: T0 + 7300,
    rng: seededRng(33),
  });
  await leaveRoom(store, { code: room2.code, token: joined2.token, now: T0 + 7400 });
  const stillThere = await getRoomState(store, { code: room2.code, token: room2.token, now: T0 + 7500 });
  assert.equal(stillThere.status, 'finished');
});

test('offline: when the service is not reachable, calls return a plain internet message', async () => {
  const client = createOnlineClient({
    base: 'https://example.invalid',
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  for (const call of [
    () => client.health(),
    () => client.claimUsername('Ani'),
    () => client.createRoom('Ani'),
    () => client.joinRoom('ABC123', 'Ani'),
    () => client.getState('ABC123', 'token'),
    () => client.pickCard('ABC123', 'token', 'star-whale'),
    () => client.claimReward('ABC123', 'token'),
  ]) {
    const result = await call();
    assert.equal(result.ok, false);
    assert.equal(result.error, 'offline');
    assert.equal(result.message, 'Online play needs internet.');
    assert.equal(result.message, ONLINE_MESSAGES.offline);
  }
  // A 503 from a worker without the database is also a plain message, not a crash.
  const noDb = createOnlineClient({
    base: '',
    fetchImpl: async () => new Response(JSON.stringify({ ok: false, error: 'no_service' }), { status: 503 }),
  });
  const result = await noDb.health();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'no_service');
  assert.equal(result.message, 'Online play needs internet.');
});

test('HTTP layer: routes, JSON bodies and CORS headers work with the in-memory store', async () => {
  const store = memoryStore();
  const opts = { now: () => T0, rng: seededRng(41) };
  const call = (method, path, body) =>
    handleOnlineRequest(
      new Request(`https://daily-rip-ivlhbq.freebuff.site${path}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      }),
      store,
      opts,
    );

  const preflight = await call('OPTIONS', '/api/username');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), '*');

  const health = await call('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  const claim = await call('POST', '/api/username', { name: 'Ani' });
  assert.equal(claim.status, 200);
  assert.equal((await claim.json()).name, 'Ani');
  const taken = await call('POST', '/api/username', { name: 'ANI' });
  assert.equal(taken.status, 409);
  assert.equal((await taken.json()).message, 'That name is taken. Pick another.');

  await call('POST', '/api/username', { name: 'Bob' });
  const created = await (await call('POST', '/api/rooms', { name: 'Ani' })).json();
  assert.equal(created.ok, true);
  const joined = await (await call('POST', '/api/rooms/join', { code: created.code, name: 'Bob' })).json();
  assert.equal(joined.ok, true);
  const code = created.code.toLowerCase().replace(/(.{3})/, '$1-');
  const state = await (await call('GET', `/api/rooms?code=${encodeURIComponent(code)}&token=${created.token}`)).json();
  assert.equal(state.ok, true);
  assert.equal(state.status, 'picking');
  assert.equal(state.opponent.name, 'Bob');

  const unknown = await call('GET', '/api/nope');
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).ok, false);
});

test('d1 store adapter: permanent usernames and room rows through a D1-like database', async () => {
  // Tiny fake D1 that understands only the queries online-core.js sends.
  const tables = { usernames: new Map(), rooms: new Map() };
  const db = {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async run() {
          if (sql.startsWith('CREATE TABLE')) return { success: true };
          if (sql.startsWith('INSERT OR IGNORE INTO usernames')) {
            const [key, name, created] = stmt.args;
            if (tables.usernames.has(key)) return { meta: { changes: 0 } };
            tables.usernames.set(key, { name, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO rooms')) {
            const [code, data, expires] = stmt.args;
            tables.rooms.set(code, { data, expires });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM rooms')) {
            for (const [code, row] of tables.rooms) if (row.expires < stmt.args[0]) tables.rooms.delete(code);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          return { results: [] };
        },
        async first() {
          if (sql.startsWith('SELECT name_key FROM usernames')) {
            return tables.usernames.has(stmt.args[0]) ? { name_key: stmt.args[0] } : null;
          }
          if (sql.startsWith('SELECT data FROM rooms')) {
            const row = tables.rooms.get(stmt.args[0]);
            return row ? { data: row.data } : null;
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      };
      return stmt;
    },
  };
  const store = d1Store(db);
  assert.deepEqual(await claimUsername(store, 'Ani', { now: T0 }), { ok: true, name: 'Ani' });
  const dup = await claimUsername(store, 'ani', { now: T0 + 1 });
  assert.equal(dup.ok, false);
  assert.equal(dup.error, 'username_taken');
  await claimUsername(store, 'Bob', { now: T0 + 2 });
  const created = await createRoom(store, { name: 'Ani', now: T0 + 3, rng: seededRng(51) });
  assert.equal(created.ok, true);
  const joined = await joinRoom(store, { code: created.code, name: 'Bob', now: T0 + 4, rng: seededRng(52) });
  assert.equal(joined.ok, true);
  const state = await getRoomState(store, { code: created.code, token: joined.token, now: T0 + 5 });
  assert.equal(state.ok, true);
  assert.equal(state.opponent.name, 'Ani');
});
