import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIAL_CARD_IDS } from '../app/js/cards.js';
import {
  SESSION_TTL_MS,
  SIGNIN_MAX_FAILURES,
  SIGNIN_MAX_IP_FAILURES,
  SIGNIN_WINDOW_MS,
  changePasswordAccount,
  claimUsername,
  d1Store,
  getAccountProgress,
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
  assert.equal((await getSessionAccount(store, { token: created.token, now: T0 + 10 })).name, 'Ani');
  assert.equal((await getSessionAccount(store, { token: second.token, now: T0 + 10 })).name, 'Ani');

  const wrong = await signInAccount(store, { name: 'Ani', password: 'not the password', now: T0 + 20 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'bad_credentials');
  assert.equal(wrong.message, 'That username and password do not match. Try again.');

  // An unknown name gets the same reply as a wrong password, so the reply does not show if a name exists.
  const unknown = await signInAccount(store, { name: 'Nobody', password: PASSWORD, now: T0 + 30 });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error, 'bad_credentials');
  assert.equal(unknown.message, wrong.message);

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
  assert.equal((await getSessionAccount(store, { token: auth.token, now: T0 + 10 })).ok, true);

  // A second device signs in too. Signing out on the first device leaves the second signed in.
  const second = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 10 });
  await signOutAccount(store, { token: auth.token });
  const gone = await getSessionAccount(store, { token: auth.token, now: T0 + 10 });
  assert.equal(gone.ok, false);
  assert.equal(gone.error, 'bad_session');
  assert.equal((await getSessionAccount(store, { token: second.token, now: T0 + 10 })).ok, true);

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
  const session = await getSessionAccount(store, { token: signedIn.token, now: T0 + 10 });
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

test('an old name without a password cannot be claimed by signing in or signing up', async () => {
  // A name saved by an older version (no password yet).
  const store = memoryStore();
  assert.equal((await claimUsername(store, 'Ani', { now: T0 })).ok, true);

  // Nobody can set a password on it by signing in.
  const claimed = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 10 });
  assert.equal(claimed.ok, false);
  assert.equal(claimed.error, 'bad_credentials');
  assert.equal(await store.getCredential('ani'), null, 'no password was set on the reserved name');
  assert.equal(store.sessions.size, 0, 'no session was made');

  // Nobody can take it over by signing up either.
  const taken = await signUpAccount(store, { name: 'ani', password: 'otherpass', now: T0 + 30 });
  assert.equal(taken.ok, false);
  assert.equal(taken.error, 'account_exists');
  assert.equal(await store.getCredential('ani'), null);

  // A brand new name still works.
  const bob = await signUpAccount(store, { name: 'bob', password: 'bobpass1', now: T0 + 40 });
  assert.equal(bob.ok, true);
  assert.equal(bob.name, 'bob');
  const bobAgain = await signInAccount(store, { name: 'Bob', password: 'bobpass1', now: T0 + 50 });
  assert.equal(bobAgain.ok, true);
  assert.equal(bobAgain.name, 'bob');
});

test('too many wrong sign-in tries lock the account and the address for 15 minutes', async () => {
  const store = memoryStore();
  await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });

  // 10 wrong tries on one account lock it.
  for (let i = 0; i < SIGNIN_MAX_FAILURES; i += 1) {
    const wrong = await signInAccount(store, { name: 'Ani', password: 'wrongpass', now: T0 + 1000 * (i + 1), ip: '1.1.1.1' });
    assert.equal(wrong.ok, false);
    assert.equal(wrong.error, 'bad_credentials');
  }
  const locked = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 12000, ip: '1.1.1.1' });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'too_many_attempts');
  assert.equal(locked.message, 'Too many wrong tries. Wait 15 minutes and try again.');
  // Another address does not unlock the account.
  const otherIp = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 13300, ip: '2.2.2.2' });
  assert.equal(otherIp.ok, false);
  assert.equal(otherIp.error, 'too_many_attempts');
  // After 15 minutes the right password works again.
  const later = await signInAccount(store, {
    name: 'Ani',
    password: PASSWORD,
    now: T0 + 1000 * SIGNIN_MAX_FAILURES + SIGNIN_WINDOW_MS + 1,
    ip: '1.1.1.1',
  });
  assert.equal(later.ok, true);

  // 30 wrong tries from one address lock that address for every name.
  const base = T0 + 3000000;
  for (let i = 0; i < SIGNIN_MAX_IP_FAILURES; i += 1) {
    const res = await signInAccount(store, { name: `Ghost${i}`, password: 'wrongpass', now: base + i, ip: '9.9.9.9' });
    assert.equal(res.error, 'bad_credentials');
  }
  const ipLocked = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: base + 100, ip: '9.9.9.9' });
  assert.equal(ipLocked.ok, false);
  assert.equal(ipLocked.error, 'too_many_attempts');
  const otherIpOk = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: base + 101, ip: '8.8.8.8' });
  assert.equal(otherIpOk.ok, true);
});

test('session tokens are long random values that expire', async () => {
  const store = memoryStore();
  const first = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const second = await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 1 });
  assert.match(first.token, /^[0-9a-f]{64}$/);
  assert.match(second.token, /^[0-9a-f]{64}$/);
  assert.notEqual(first.token, second.token);

  const almost = T0 + SESSION_TTL_MS - 1;
  assert.equal((await getSessionAccount(store, { token: first.token, now: almost })).ok, true);
  const expired = await getSessionAccount(store, { token: first.token, now: T0 + SESSION_TTL_MS });
  assert.equal(expired.ok, false);
  assert.equal(expired.error, 'bad_session');
  assert.equal(store.sessions.size, 1, 'the expired session row is deleted');
  const progress = await getAccountProgress(store, { token: second.token, now: T0 + 1 + SESSION_TTL_MS });
  assert.equal(progress.ok, false);
  assert.equal(progress.error, 'bad_session');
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

  const unknown = await call('POST', '/api/account/signin', { name: 'Nobody', password: PASSWORD });
  assert.equal(unknown.status, 401);
  const unknownBody = await unknown.json();
  assert.equal(unknownBody.error, 'bad_credentials');
  assert.equal(unknownBody.message, 'That username and password do not match. Try again.');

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

  // 10 wrong tries in a row lock the account with HTTP 429.
  for (let i = 0; i < SIGNIN_MAX_FAILURES; i += 1) {
    await call('POST', '/api/account/signin', { name: 'Ani', password: 'wrongpass' });
  }
  const limited = await call('POST', '/api/account/signin', { name: 'Ani', password: PASSWORD });
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).error, 'too_many_attempts');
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
  await client.changePassword('abc', PASSWORD, 'newpass123');
  assert.equal(calls[0].url, 'https://example.test/api/account/signup');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { name: 'Ani', password: PASSWORD });
  assert.equal(calls[1].url, 'https://example.test/api/account/signin');
  assert.equal(calls[2].url, 'https://example.test/api/account?token=abc');
  assert.equal(calls[2].init.method, 'GET');
  assert.equal(calls[3].url, 'https://example.test/api/account/signout');
  assert.deepEqual(JSON.parse(calls[3].init.body), { token: 'abc' });
  assert.equal(calls[4].url, 'https://example.test/api/account/change-password');
  assert.equal(calls[4].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[4].init.body), { token: 'abc', currentPassword: PASSWORD, newPassword: 'newpass123' });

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
    () => offline.changePassword('abc', PASSWORD, 'newpass123'),
  ]) {
    const result = await call();
    assert.equal(result.ok, false);
    assert.equal(result.error, 'offline');
  }
  assert.equal(AUTH_OFFLINE_MESSAGE, 'Sign in needs internet. Connect and try again.');
});

test('d1 store adapter: accounts, password hashes and sessions in D1 tables', async () => {
  const tables = {
    usernames: new Map(),
    credentials: new Map(),
    sessions: new Map(),
    presence: new Map(),
    signinAttempts: new Map(),
  };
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
          if (sql.startsWith('UPDATE credentials SET password_hash = ?, created_at = ? WHERE name_key = ?')) {
            const [hash, created, key] = stmt.args;
            if (!tables.credentials.has(key)) return { meta: { changes: 0 } };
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
          if (sql.startsWith('INSERT INTO signin_attempts')) {
            const [key, count, windowStart, lockedUntil] = stmt.args;
            tables.signinAttempts.set(key, { count, window_start: windowStart, locked_until: lockedUntil });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM signin_attempts')) {
            tables.signinAttempts.delete(stmt.args[0]);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('SELECT locked_at, reason FROM account_locks')) return null;
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          return { results: [] };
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
          if (sql.startsWith('SELECT name_key, created_at FROM sessions')) {
            const row = tables.sessions.get(stmt.args[0]);
            return row ? { name_key: row.nameKey, created_at: row.created } : null;
          }
          if (sql.startsWith('SELECT count, window_start, locked_until FROM signin_attempts')) {
            const row = tables.signinAttempts.get(stmt.args[0]);
            return row ? { count: row.count, window_start: row.window_start, locked_until: row.locked_until } : null;
          }
          if (sql.startsWith('SELECT locked_at, reason FROM account_locks')) return null;
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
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
  assert.equal((await getSessionAccount(store, { token: back.token, now: T0 + 3 })).name, 'Ani');
  const oldHash = tables.credentials.get('ani').hash;
  const changed = await changePasswordAccount(store, {
    token: back.token,
    currentPassword: PASSWORD,
    newPassword: 'newpass123',
    now: T0 + 2,
  });
  assert.equal(changed.ok, true);
  assert.notEqual(tables.credentials.get('ani').hash, oldHash, 'the D1 credential row is updated with a new hash');
  assert.equal((await signInAccount(store, { name: 'Ani', password: PASSWORD, now: T0 + 2 })).error, 'bad_credentials');
  assert.equal((await signInAccount(store, { name: 'Ani', password: 'newpass123', now: T0 + 2 })).ok, true);
  await signOutAccount(store, { token: back.token });
  assert.equal((await getSessionAccount(store, { token: back.token, now: T0 + 3 })).error, 'bad_session');
});

test('change password needs the current password, a valid new password, a new salt, and keeps lockout', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const oldHash = store.credentials.get('ani').hash;

  // A bad or missing session cannot change a password.
  assert.equal((await changePasswordAccount(store, { token: 'nope', currentPassword: PASSWORD, newPassword: 'newpass123', now: T0 + 1 })).error, 'bad_session');
  assert.equal((await changePasswordAccount(store, { token: '', currentPassword: PASSWORD, newPassword: 'newpass123', now: T0 + 1 })).error, 'bad_session');

  // New password length rules: 6 to 128 characters.
  for (const bad of ['short', 'x'.repeat(129)]) {
    const result = await changePasswordAccount(store, { token: created.token, currentPassword: PASSWORD, newPassword: bad, now: T0 + 2 });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'password_invalid');
  }
  assert.equal(store.credentials.get('ani').hash, oldHash, 'a rejected new password changes nothing');

  // A wrong current password gets the same generic reply as a wrong sign in.
  const wrong = await changePasswordAccount(store, { token: created.token, currentPassword: 'wrongpass', newPassword: 'newpass123', now: T0 + 3 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'bad_credentials');
  assert.equal(wrong.message, 'That username and password do not match. Try again.');
  assert.equal(store.credentials.get('ani').hash, oldHash);

  // Wrong current passwords count toward the same account lockout as sign in.
  for (let i = 0; i < SIGNIN_MAX_FAILURES; i += 1) {
    await changePasswordAccount(store, { token: created.token, currentPassword: 'wrongpass', newPassword: 'newpass123', now: T0 + 10 + i });
  }
  const locked = await changePasswordAccount(store, { token: created.token, currentPassword: PASSWORD, newPassword: 'newpass123', now: T0 + 50 });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'too_many_attempts');
  const unlockAt = T0 + 10 + SIGNIN_WINDOW_MS + 100;

  // After the lockout the change works and uses a new random salt.
  const ok = await changePasswordAccount(store, { token: created.token, currentPassword: PASSWORD, newPassword: 'newpass123', now: unlockAt });
  assert.equal(ok.ok, true);
  assert.equal(ok.name, 'Ani');
  assert.ok(!JSON.stringify(ok).includes('newpass123'));
  const newHash = store.credentials.get('ani').hash;
  assert.notEqual(newHash, oldHash);
  assert.notEqual(newHash.split('$')[2], oldHash.split('$')[2], 'a new salt is used');
  assert.equal(await verifyPassword(PASSWORD, newHash), false);
  assert.equal(await verifyPassword('newpass123', newHash), true);
  assert.equal((await getSessionAccount(store, { token: created.token, now: unlockAt })).ok, true, 'the current session stays valid');

  // Sign in now needs the new password; the old one is refused.
  assert.equal((await signInAccount(store, { name: 'Ani', password: PASSWORD, now: unlockAt })).error, 'bad_credentials');
  assert.equal((await signInAccount(store, { name: 'Ani', password: 'newpass123', now: unlockAt })).ok, true);

  // HTTP route status codes.
  const call = (body) =>
    handleOnlineRequest(
      new Request('https://daily-rip.daily-rip-5e3e69.workers.dev/api/account/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      store,
      { now: () => unlockAt },
    );
  const badSession = await call({ token: 'nope', currentPassword: 'newpass123', newPassword: 'thirdpass1' });
  assert.equal(badSession.status, 401);
  assert.equal((await badSession.json()).error, 'bad_session');
  const badNew = await call({ token: created.token, currentPassword: 'newpass123', newPassword: '123' });
  assert.equal(badNew.status, 400);
  assert.equal((await badNew.json()).error, 'password_invalid');
  const httpWrong = await call({ token: created.token, currentPassword: 'not it', newPassword: 'thirdpass1' });
  assert.equal(httpWrong.status, 401);
  assert.equal((await httpWrong.json()).error, 'bad_credentials');
  const httpOk = await call({ token: created.token, currentPassword: 'newpass123', newPassword: 'thirdpass1' });
  assert.equal(httpOk.status, 200);
  assert.equal((await httpOk.json()).ok, true);
  assert.equal((await signInAccount(store, { name: 'Ani', password: 'thirdpass1', now: unlockAt })).ok, true);
});
