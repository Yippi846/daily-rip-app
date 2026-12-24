import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIAL_CARD_IDS } from '../app/js/cards.js';
import {
  claimUsername,
  d1Store,
  getSessionAccount,
  handleOnlineRequest,
  hashPassword,
  memoryStore,
  signInAccount,
  signOutAccount,
  signUpAccount,
  verifyPassword,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES, createOnlineClient } from '../app/js/online.js';
import {
  AUTH_OFFLINE_MESSAGE,
  AUTH_STORAGE_KEY,
  clearAuth,
  loadAuth,
  saveAuth,
  validatePassword,
} from '../app/js/auth.js';
import { memoryStorage } from '../app/js/storage.js';

const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);
const PASSWORD = 'queen1977!';

test('passwords are stored as salted PBKDF2 hashes, never as plain text', async () => {
  const first = await hashPassword(PASSWORD);
  const second = await hashPassword(PASSWORD);
  assert.match(first, /^pbkdf2-sha256\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.ok(!first.includes(PASSWORD), 'the plain password is not in the hash');
  assert.notEqual(first, second, 'each hash uses a new random salt');
  assert.equal(await verifyPassword(PASSWORD, first), true);
  assert.equal(await verifyPassword(PASSWORD, second), true);
  assert.equal(await verifyPassword('wrong password', first), false);
  assert.equal(await verifyPassword(PASSWORD, 'plain text'), false);
  assert.equal(await verifyPassword(PASSWORD, 'pbkdf2-sha256$1$zz$yy'), false);
  assert.equal(await verifyPassword(PASSWORD, null), false);
  assert.deepEqual(validatePassword('short'), {
    ok: false,
    error: 'password_invalid',
    message: ONLINE_MESSAGES.password_invalid,
  });
  assert.equal(validatePassword('123456').ok, true);
});

test('sign up creates the account and signs in; the name stays unique and locked', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  assert.equal(created.ok, true);
  assert.equal(created.name, 'Ani');
  assert.equal(typeof created.token, 'string');
  assert.ok(created.token.length >= 64);
  assert.equal(created.granted, undefined);

  // The password is not in the store and the session token is not stored raw.
  const credential = store.credentials.get('ani');
  assert.ok(credential.hash.startsWith('pbkdf2-sha256$'));
  assert.ok(!JSON.stringify([...store.credentials]).includes(PASSWORD));
  assert.ok(![...store.sessions.keys()].includes(created.token));

  // The same name, in any case or with spaces, is refused for a new account.
  for (const attempt of ['Ani', 'ani', 'ANI', 'Ani ']) {
    const again = await signUpAccount(store, { name: attempt, password: 'otherpass1', now: T0 + 1 });
    assert.equal(again.ok, false, `"${attempt}" must be refused`);
    assert.equal(again.error, 'account_exists');
    assert.equal(again.message, 'That name already has an account. Sign in instead.');
  }

  // Username rules are the same as before, and a short password is refused.
  const badName = await signUpAccount(store, { name: 'a b', password: PASSWORD, now: T0 + 2 });
  assert.equal(badName.ok, false);
  assert.equal(badName.error, 'username_invalid');
  const badPassword = await signUpAccount(store, { name: 'Bob', password: '123', now: T0 + 3 });
  assert.equal(badPassword.ok, false);
  assert.equal(badPassword.error, 'password_invalid');
  assert.equal(await store.getName('bob'), null, 'a failed sign up claims no name');
});

test('sign in works on any device with the same username and password, and refuses wrong details', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  assert.equal(created.ok, true);

  // Second device: new session, same account.
  const second = await signInAccount(store, { name: 'ani', password: PASSWORD, now: T0 + 10 });
  assert.equal(second.ok, true);
  assert.equal(second.name, 'Ani');
  assert.notEqual(second.token, created.token);
  assert.equal((await getSessionAccount(store, { token: created.token })).name, 'Ani');
  assert.equal((await getSessionAccount(store, { token: second.token })).name, 'Ani');

  const wrong = await signInAccount(store, { name: 'Ani', password: 'not the password', now: T0 + 20 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'bad_credentials');
  assert.equal(wrong.message, 'That username and password do not match. Try again.');

  const unknown = await signInAccount(store, { name: 'Nobody', password: PASSWORD, now: T0 + 30 });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error, 'no_account');
  assert.equal(unknown.message, 'No account with that name. Create an account to make one.');

  // The result never gives back the password or the hash.
  assert.ok(!JSON.stringify([second, wrong, unknown]).includes(PASSWORD));
  assert.ok(!JSON.stringify([second, wrong, unknown]).includes('pbkdf2'));
});

test('sessions stay valid after reopening and stop working after sign out', async () => {
  const storage = memoryStorage();
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const saved = saveAuth(storage, { username: created.name, token: created.token });
  assert.deepEqual(saved, { username: 'Ani', token: created.token });
  assert.ok(!storage.getItem(AUTH_STORAGE_KEY).includes(PASSWORD), 'the device never keeps the password');

  // Reopen the app: the saved session is read back.
  const auth = loadAuth(storage);
  assert.deepEqual(auth, { username: 'Ani', token: created.token });
  assert.equal((await getSessionAccount(store, { token: auth.token })).ok, true);

  // A second device signs in too. Signing out on the first device leaves the second signed in.
  const second = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 10 });
  await signOutAccount(store, { token: auth.token });
  const gone = await getSessionAccount(store, { token: auth.token });
  assert.equal(gone.ok, false);
  assert.equal(gone.error, 'bad_session');
  assert.equal((await getSessionAccount(store, { token: second.token })).ok, true);

  // Sign out also works with no token or an unknown token, without errors.
  assert.deepEqual(await signOutAccount(store, { token: '' }), { ok: true });
  assert.deepEqual(await signOutAccount(store, { token: 'nope' }), { ok: true });

  // Device helpers: bad values are not saved, and sign out clears the session.
  assert.equal(saveAuth(storage, { username: 'a b', token: 'x' }), null);
  assert.equal(saveAuth(storage, { username: 'Ani', token: '' }), null);
  clearAuth(storage);
  assert.equal(loadAuth(storage), null);
  storage.setItem(AUTH_STORAGE_KEY, '{broken');
  assert.equal(loadAuth(storage), null);
});

test('Freddie_Mercury keeps the four band cards when Ani creates it with a password', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Freddie_Mercury', password: PASSWORD, now: T0 });
  assert.equal(created.ok, true);
  assert.deepEqual(created.granted, SPECIAL_CARD_IDS);

  // Signing in later gives the same four cards for that account only.
  const signedIn = await signInAccount(store, { name: 'freddie_mercury', password: PASSWORD, now: T0 + 10 });
  assert.equal(signedIn.ok, true);
  assert.equal(signedIn.name, 'Freddie_Mercury');
  assert.deepEqual(signedIn.granted, SPECIAL_CARD_IDS);
  const session = await getSessionAccount(store, { token: signedIn.token });
  assert.deepEqual(session.granted, SPECIAL_CARD_IDS);

  // Nobody else gets them, and nobody else can sign up with that name now.
  const other = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 20 });
  assert.equal(other.ok, true);
  assert.equal(other.granted, undefined);
  const taken = await signUpAccount(store, { name: 'Freddie_Mercury', password: 'another1', now: T0 + 30 });
  assert.equal(taken.ok, false);
  assert.equal(taken.error, 'account_exists');
  const wrong = await signInAccount(store, { name: 'Freddie_Mercury', password: 'another1', now: T0 + 40 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'bad_credentials');
});

test('old saved usernames without a password: the first sign in or sign up claims the name', async () => {
  // A name saved by an older version (no password yet).
  const store = memoryStore();
  assert.equal((await claimUsername(store, 'Ani', { now: T0 })).ok, true);

  // Signing in without a password yet claims the name with the typed password.
  const claimed = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 10 });
  assert.equal(claimed.ok, true);
  assert.equal(claimed.name, 'Ani');
  assert.equal((await getSessionAccount(store, { token: claimed.token })).name, 'Ani');

  // The password is now set: the old name cannot be claimed again with another password.
  const wrong = await signInAccount(store, { name: 'Ani', password: 'otherpass', now: T0 + 20 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'bad_credentials');
  const taken = await signUpAccount(store, { name: 'ani', password: 'otherpass', now: T0 + 30 });
  assert.equal(taken.ok, false);
  assert.equal(taken.error, 'account_exists');

  // The same rule works through sign up on an old name.
  await claimUsername(store, 'Bob', { now: T0 });
  const bob = await signUpAccount(store, { name: 'bob', password: 'bobpass1', now: T0 + 40 });
  assert.equal(bob.ok, true);
  assert.equal(bob.name, 'Bob', 'the original capital letters are kept');
  const bobAgain = await signInAccount(store, { name: 'Bob', password: 'bobpass1', now: T0 + 50 });
  assert.equal(bobAgain.ok, true);
  assert.equal(bobAgain.name, 'Bob');
});

test('HTTP routes for sign up, sign in, session check and sign out', async () => {
  const store = memoryStore();
  const call = (method, path, body) =>
    handleOnlineRequest(
      new Request(`https://daily-rip-ivlhbq.freebuff.site${path}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      }),
      store,
      { now: () => T0 },
    );

  const preflight = await call('OPTIONS', '/api/account/signup');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), '*');

  const signup = await call('POST', '/api/account/signup', { name: 'Ani', password: PASSWORD });
  assert.equal(signup.status, 200);
  const account = await signup.json();
  assert.equal(account.ok, true);
  assert.equal(account.name, 'Ani');

  const taken = await call('POST', '/api/account/signup', { name: 'Ani', password: PASSWORD });
  assert.equal(taken.status, 409);
  assert.equal((await taken.json()).error, 'account_exists');

  const shortPass = await call('POST', '/api/account/signup', { name: 'Bob', password: '123' });
  assert.equal(shortPass.status, 400);
  assert.equal((await shortPass.json()).error, 'password_invalid');

  const signin = await call('POST', '/api/account/signin', { name: 'Ani', password: PASSWORD });
  assert.equal(signin.status, 200);
  const second = await signin.json();
  assert.equal(second.name, 'Ani');

  const wrong = await call('POST', '/api/account/signin', { name: 'Ani', password: 'wrongpass' });
  assert.equal(wrong.status, 401);
  assert.equal((await wrong.json()).error, 'bad_credentials');

  const session = await call('GET', `/api/account?token=${encodeURIComponent(account.token)}`);
  assert.equal(session.status, 200);
  assert.equal((await session.json()).name, 'Ani');

  const badSession = await call('GET', '/api/account?token=nope');
  assert.equal(badSession.status, 401);
  assert.equal((await badSession.json()).error, 'bad_session');

  const out = await call('POST', '/api/account/signout', { token: account.token });
  assert.equal(out.status, 200);
  assert.deepEqual(await out.json(), { ok: true });
  const afterOut = await call('GET', `/api/account?token=${encodeURIComponent(account.token)}`);
  assert.equal(afterOut.status, 401);
  assert.equal((await afterOut.json()).error, 'bad_session');
});

test('client helpers call the account routes and report offline in plain words', async () => {
  const calls = [];
  const client = createOnlineClient({
    base: 'https://example.test',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true, name: 'Ani', token: 'abc' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  await client.signUp('Ani', PASSWORD);
  await client.signIn('Ani', PASSWORD);
  await client.getAccount('abc');
  await client.signOut('abc');
  assert.equal(calls[0].url, 'https://example.test/api/account/signup');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { name: 'Ani', password: PASSWORD });
  assert.equal(calls[1].url, 'https://example.test/api/account/signin');
  assert.equal(calls[2].url, 'https://example.test/api/account?token=abc');
  assert.equal(calls[2].init.method, 'GET');
  assert.equal(calls[3].url, 'https://example.test/api/account/signout');
  assert.deepEqual(JSON.parse(calls[3].init.body), { token: 'abc' });

  const offline = createOnlineClient({
    base: 'https://example.invalid',
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  for (const call of [
    () => offline.signUp('Ani', PASSWORD),
    () => offline.signIn('Ani', PASSWORD),
    () => offline.getAccount('abc'),
    () => offline.signOut('abc'),
  ]) {
    const result = await call();
    assert.equal(result.ok, false);
    assert.equal(result.error, 'offline');
  }
  assert.equal(AUTH_OFFLINE_MESSAGE, 'Sign in needs internet. Connect and try again.');
});

test('d1 store adapter: accounts, password hashes and sessions in D1 tables', async () => {
  const tables = { usernames: new Map(), credentials: new Map(), sessions: new Map(), presence: new Map() };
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
          if (sql.startsWith('INSERT INTO presence')) {
            tables.presence.set(stmt.args[0], stmt.args[1]);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT OR IGNORE INTO usernames')) {
            const [key, name, created] = stmt.args;
            if (tables.usernames.has(key)) return { meta: { changes: 0 } };
            tables.usernames.set(key, { name, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT OR IGNORE INTO credentials')) {
            const [key, hash, created] = stmt.args;
            if (tables.credentials.has(key)) return { meta: { changes: 0 } };
            tables.credentials.set(key, { hash, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO sessions')) {
            const [tokenHash, key, created] = stmt.args;
            tables.sessions.set(tokenHash, { nameKey: key, created });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM sessions')) {
            tables.sessions.delete(stmt.args[0]);
            return { meta: { changes: 1 } };
          }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async first() {
          if (sql.startsWith('SELECT last_seen FROM presence')) {
            return tables.presence.has(stmt.args[0]) ? { last_seen: tables.presence.get(stmt.args[0]) } : null;
          }
          if (sql.startsWith('SELECT name_key FROM usernames')) {
            return tables.usernames.has(stmt.args[0]) ? { name_key: stmt.args[0] } : null;
          }
          if (sql.startsWith('SELECT name FROM usernames')) {
            const row = tables.usernames.get(stmt.args[0]);
            return row ? { name: row.name } : null;
          }
          if (sql.startsWith('SELECT password_hash FROM credentials')) {
            const row = tables.credentials.get(stmt.args[0]);
            return row ? { password_hash: row.hash } : null;
          }
          if (sql.startsWith('SELECT name_key FROM sessions')) {
            const row = tables.sessions.get(stmt.args[0]);
            return row ? { name_key: row.nameKey } : null;
          }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      };
      return stmt;
    },
  };
  const store = d1Store(db);
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  assert.equal(created.ok, true);
  assert.equal(tables.credentials.get('ani').hash.startsWith('pbkdf2-sha256$'), true);
  assert.ok(![...tables.sessions.keys()].includes(created.token), 'the session token is hashed in D1');
  const again = await signUpAccount(store, { name: 'ani', password: 'otherpass', now: T0 + 1 });
  assert.equal(again.error, 'account_exists');
  const back = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 2 });
  assert.equal(back.ok, true);
  assert.equal((await getSessionAccount(store, { token: back.token })).name, 'Ani');
  await signOutAccount(store, { token: back.token });
  assert.equal((await getSessionAccount(store, { token: back.token })).error, 'bad_session');
});
