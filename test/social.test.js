import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  memoryStore,
  signUpAccount,
  handleOnlineRequest,
  getFriends,
  addFriend,
  removeFriend,
  inviteFriend,
  listLobbies,
  createRoom,
  joinRoom,
  ONLINE_WINDOW_MS,
} from '../app/js/online-core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function setup() {
  const store = memoryStore();
  const t0 = 1_700_000_000_000;
  const ani = await signUpAccount(store, { name: 'Ani', password: 'pass123', now: t0 });
  const bob = await signUpAccount(store, { name: 'Bob', password: 'pass123', now: t0 });
  return { store, t0, ani, bob };
}

test('friends: add by username, see online/offline, remove; bad names are refused', async () => {
  const { store, t0, ani, bob } = await setup();
  let list = await getFriends(store, { token: ani.token, now: t0 + 1000 });
  assert.equal(list.ok, true);
  assert.deepEqual(list.friends, []);

  assert.equal((await addFriend(store, { token: ani.token, name: 'Ani', now: t0 + 1000 })).error, 'friend_self');
  assert.equal((await addFriend(store, { token: ani.token, name: 'Nobody', now: t0 + 1000 })).error, 'friend_not_found');
  assert.equal((await addFriend(store, { token: ani.token, name: 'bad name!', now: t0 + 1000 })).error, 'username_invalid');
  assert.equal((await addFriend(store, { token: 'wrong', name: 'Bob', now: t0 + 1000 })).error, 'bad_session');

  const added = await addFriend(store, { token: ani.token, name: 'bob', now: t0 + 1000 });
  assert.equal(added.ok, true);
  assert.equal(added.friend.name, 'Bob');
  list = await getFriends(store, { token: ani.token, now: t0 + 1000 });
  assert.equal(list.friends.length, 1);
  assert.equal(list.friends[0].name, 'Bob');
  assert.equal(list.friends[0].online, true, 'Bob signed in a moment ago');

  // Bob disappears after the online window.
  list = await getFriends(store, { token: ani.token, now: t0 + ONLINE_WINDOW_MS + 5000 });
  assert.equal(list.friends[0].online, false);

  // Bob returns and looks at his list (touches presence), so Ani sees him online.
  await getFriends(store, { token: bob.token, now: t0 + ONLINE_WINDOW_MS + 6000 });
  list = await getFriends(store, { token: ani.token, now: t0 + ONLINE_WINDOW_MS + 7000 });
  assert.equal(list.friends[0].online, true);

  const removed = await removeFriend(store, { token: ani.token, name: 'BOB', now: t0 + ONLINE_WINDOW_MS + 8000 });
  assert.equal(removed.ok, true);
  list = await getFriends(store, { token: ani.token, now: t0 + ONLINE_WINDOW_MS + 8000 });
  assert.deepEqual(list.friends, []);
});

test('invite an online friend to a battle; friend sees invite and joins', async () => {
  const { store, t0, ani, bob } = await setup();
  await addFriend(store, { token: ani.token, name: 'Bob', now: t0 });
  assert.equal((await inviteFriend(store, { token: ani.token, name: 'Ani', now: t0 + 1 })).error, 'friend_self');
  const stranger = await signUpAccount(store, { name: 'Cara', password: 'pass123', now: t0 });
  assert.equal((await inviteFriend(store, { token: ani.token, name: 'Cara', now: t0 + 1 })).error, 'not_friends');

  const room = await inviteFriend(store, { token: ani.token, name: 'Bob', now: t0 + 2 });
  assert.equal(room.ok, true);
  assert.equal(room.role, 'host');
  assert.equal(room.invited, 'Bob');
  const roomAgain = await inviteFriend(store, { token: ani.token, name: 'Bob', now: t0 + 2 });
  assert.equal(roomAgain.ok, true);

  let bobList = await getFriends(store, { token: bob.token, now: t0 + 10 });
  assert.equal(bobList.invites.length, 1, 'a new invite replaces the old one');
  assert.equal(bobList.invites[0].from, 'Ani');
  assert.equal(bobList.invites[0].code, roomAgain.code);

  const joined = await joinRoom(store, { code: roomAgain.code, name: 'Bob', now: t0 + 20 });
  assert.equal(joined.ok, true);
  assert.equal(joined.role, 'guest');
  // Invite disappears after it is used.
  bobList = await getFriends(store, { token: bob.token, now: t0 + 30 });
  assert.deepEqual(bobList.invites, []);

  // An expired or closed invite is dropped.
  const room2 = await inviteFriend(store, { token: ani.token, name: 'Bob', now: t0 + 40 });
  assert.equal(room2.ok, true);
  bobList = await getFriends(store, { token: bob.token, now: t0 + 41 });
  assert.equal(bobList.invites.length, 1);
  bobList = await getFriends(store, { token: bob.token, now: t0 + 41 + 11 * 60 * 1000 });
  assert.deepEqual(bobList.invites, [], 'expired invite is removed');
  assert.ok(stranger.ok);
});

test('open lobbies: create public room, list live, join removes it, bad/closed lobby is handled', async () => {
  const { store, t0, ani, bob } = await setup();
  const privateRoom = await createRoom(store, { name: 'Ani', now: t0 });
  const pub = await createRoom(store, { name: 'Ani', now: t0 + 1, isPublic: true });
  assert.equal(pub.ok, true);
  let lobbies = await listLobbies(store, { now: t0 + 2 });
  assert.equal(lobbies.lobbies.length, 1);
  assert.equal(lobbies.lobbies[0].code, pub.code);
  assert.equal(lobbies.lobbies[0].host, 'Ani');
  assert.notEqual(lobbies.lobbies[0].code, privateRoom.code);

  // Live refresh: a new lobby appears.
  const pub2 = await createRoom(store, { name: 'Bob', now: t0 + 3, isPublic: true });
  lobbies = await listLobbies(store, { now: t0 + 4 });
  assert.deepEqual(lobbies.lobbies.map((l) => l.code).sort(), [pub.code, pub2.code].sort());

  // Join a lobby; it leaves the list.
  const joined = await joinRoom(store, { code: pub.code, name: 'Bob', now: t0 + 5 });
  assert.equal(joined.ok, true);
  lobbies = await listLobbies(store, { now: t0 + 6 });
  assert.deepEqual(lobbies.lobbies.map((l) => l.code), [pub2.code]);
  // Third player cannot join a full lobby.
  const cara = await signUpAccount(store, { name: 'Cara', password: 'pass123', now: t0 + 6 });
  assert.ok(cara.ok);
  assert.equal((await joinRoom(store, { code: pub.code, name: 'Cara', now: t0 + 7 })).error, 'full');

  // A lobby that disappears (expired or closed) is not listed and gives a clean error.
  lobbies = await listLobbies(store, { now: t0 + 11 * 60 * 1000 });
  assert.deepEqual(lobbies.lobbies, []);
  const gone = await joinRoom(store, { code: pub2.code, name: 'Cara', now: t0 + 11 * 60 * 1000 });
  assert.equal(gone.ok, false);
  assert.equal(gone.error, 'expired');
  const missing = await joinRoom(store, { code: 'ZZZZZZ', name: 'Cara', now: t0 + 7 });
  assert.equal(missing.error, 'not_found');
});

test('HTTP routes for friends and lobbies work with a session token', async () => {
  const { store, t0, ani } = await setup();
  const now = () => t0 + 100;
  const post = (url, body) =>
    handleOnlineRequest(new Request(`https://daily-rip.test${url}`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }), store, { now });
  const get = (url) => handleOnlineRequest(new Request(`https://daily-rip.test${url}`), store, { now });

  let res = await post('/api/friends/add', { token: ani.token, name: 'Bob' });
  assert.equal(res.status, 200);
  let data = await res.json();
  assert.equal(data.friend.name, 'Bob');

  res = await get(`/api/friends?token=${ani.token}`);
  data = await res.json();
  assert.equal(data.friends.length, 1);

  res = await post('/api/friends/invite', { token: ani.token, name: 'Bob' });
  data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(typeof data.code, 'string');

  res = await post('/api/rooms', { name: 'Ani', public: true });
  data = await res.json();
  assert.equal(data.ok, true);
  res = await get('/api/lobbies');
  data = await res.json();
  assert.equal(data.ok, true);
  assert.ok(data.lobbies.some((l) => l.code === data.lobbies.find((x) => x.host === 'Ani').code));
  assert.ok(data.lobbies.length >= 1);

  res = await post('/api/friends/remove', { token: ani.token, name: 'Bob' });
  assert.equal((await res.json()).ok, true);
});

test('friends and lobby UI call the service and keep the flat style', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  for (const s of ['friend-add', 'friend-remove', 'friend-invite', 'invite-accept', 'lobby-create', 'lobby-join', 'social-refresh']) {
    assert.ok(main.includes(`case '${s}'`) || main.includes(`data-action="${s}"`), s);
  }
  for (const fn of ['getFriends', 'addFriend', 'removeFriend', 'inviteFriend', 'listLobbies']) {
    assert.ok(online.includes(fn), fn);
  }
  assert.ok(main.includes("friend.online ? 'Online' : 'Offline'"));
  assert.ok(main.includes('Open lobbies'));
  assert.ok(css.includes('.social-row'));
  assert.ok(main.includes('Friend list' ) || main.includes('friend-list'));
});
