import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage, STORAGE_KEY } from '../app/js/storage.js';
import { AUTH_STORAGE_KEY } from '../app/js/auth.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';

// A small fake DOM so the real main.js handlers can be tested without a
// browser. The view keeps a tiny input map built from the rendered HTML, so
// tests can read the value attributes that come back after a re-render.
function makeElement() {
  const classes = new Set();
  const listeners = {};
  return {
    innerHTML: '',
    textContent: '',
    className: '',
    dataset: {},
    disabled: false,
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !classes.has(name) : Boolean(force);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
    addEventListener(type, fn) {
      (listeners[type] ||= []).push(fn);
    },
    querySelectorAll() {
      return [];
    },
    dispatch(type, event) {
      for (const fn of listeners[type] || []) fn(event);
    },
  };
}

function decodeHtml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function makeView() {
  const view = makeElement();
  let html = '';
  const inputs = new Map();
  Object.defineProperty(view, 'innerHTML', {
    get: () => html,
    set: (value) => {
      html = String(value);
      inputs.clear();
      for (const match of html.matchAll(/<input\b[^>]*>/g)) {
        const tag = match[0];
        const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
        const raw = (tag.match(/\bvalue="([^"]*)"/) || [])[1];
        if (id) inputs.set(id, { id, value: decodeHtml(raw || '') });
      }
    },
  });
  view.getInput = (id) => inputs.get(id) || null;
  return view;
}

function clickEvent(action, extra = {}) {
  const el = { dataset: { action, ...extra }, disabled: false };
  return { target: { closest: (selector) => (selector === '[data-action]' ? el : null) } };
}

function navEvent(tab) {
  const el = { dataset: { tab } };
  return { target: { closest: (selector) => (selector === '.nav-btn' ? el : null) } };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function flush() {
  for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

async function bootApp(tag, { signedIn = false, fetchImpl, profile = defaultProfile() } = {}) {
  const elements = new Map();
  const view = makeView();
  for (const id of ['view', 'overlay', 'nav', 'toast', 'app', 'coinValue', 'ripValue']) {
    elements.set(id, id === 'view' ? view : makeElement());
  }
  const document = {
    visibilityState: 'visible',
    getElementById: (id) => {
      if (id === 'view') return view;
      if (['authNameInput', 'authPasswordInput', 'passwordCurrentInput', 'passwordNewInput'].includes(id)) {
        return view.getInput(id);
      }
      return elements.get(id) || null;
    },
    addEventListener() {},
    createElement: makeElement,
    body: { appendChild() {} },
  };
  const saved = {
    [STORAGE_KEY]: JSON.stringify(normalizeProfile(profile)),
  };
  if (signedIn) saved[AUTH_STORAGE_KEY] = JSON.stringify({ username: 'Tester', token: 'test-token' });
  const store = memoryStorage(saved);
  const window = {
    dailyRipStore: store,
    addEventListener() {},
  };
  const realSetTimeout = globalThis.setTimeout;
  const realSetInterval = globalThis.setInterval;
  const realFetch = globalThis.fetch;
  globalThis.window = window;
  globalThis.document = document;
  globalThis.fetch =
    fetchImpl ||
    (async () => {
      throw new Error('offline');
    });
  globalThis.setTimeout = () => 0;
  globalThis.setInterval = () => 0;
  await import(`../app/js/main.js?auth-ui-test=${tag}`);
  await flush();
  const restore = () => {
    globalThis.setTimeout = realSetTimeout;
    globalThis.setInterval = realSetInterval;
    globalThis.fetch = realFetch;
    delete globalThis.window;
    delete globalThis.document;
  };
  return { elements, store, restore };
}

test('failed sign in and sign up keep both fields; only a successful sign in clears the password', async (t) => {
  const calls = [];
  let mode = 'fail';
  const fetchImpl = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : null;
    calls.push({ url, init, body });
    if (url.endsWith('/api/account/signin')) {
      if (mode === 'fail') {
        return jsonResponse(
          { ok: false, error: 'bad_credentials', message: 'That username and password do not match. Try again.' },
          401,
        );
      }
      return jsonResponse({ ok: true, name: 'Ripper', token: 'tok' });
    }
    if (url.endsWith('/api/account/signup')) {
      return jsonResponse({ ok: false, error: 'account_exists', message: 'That name already has an account. Sign in instead.' }, 409);
    }
    if (url.endsWith('/api/account/signout')) return jsonResponse({ ok: true });
    if (url.includes('/api/progress')) {
      return jsonResponse({ ok: true, progress: normalizeProfile({ ...defaultProfile(), name: 'Ripper' }), updatedAt: 1, achievements: [] });
    }
    if (url.includes('/api/daily')) {
      return jsonResponse({ ok: true, day: '2026-12-25', quests: [], streak: { count: 0, lastDay: null, today: false } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const { elements, store, restore } = await bootApp('signin-fields', { fetchImpl });
  t.after(restore);
  const view = elements.get('view');

  // Signed out: the sign in form is shown.
  assert.ok(view.innerHTML.includes('id="authPasswordInput"'));
  view.getInput('authNameInput').value = 'Freddie_Mercury';
  view.getInput('authPasswordInput').value = 'wrongpass';
  view.dispatch('click', clickEvent('auth-submit'));
  await flush();

  assert.ok(calls[0].url.endsWith('/api/account/signin'));
  assert.deepEqual(calls[0].body, { name: 'Freddie_Mercury', password: 'wrongpass' });
  assert.match(view.innerHTML, /id="authNameInput"[^>]*value="Freddie_Mercury"/, 'username stays in the box');
  assert.match(view.innerHTML, /id="authPasswordInput"[^>]*value="wrongpass"/, 'password stays in the box after a failed sign in');
  assert.ok(view.innerHTML.includes('class="online-error"'));
  assert.ok(view.innerHTML.includes('That username and password do not match. Try again.'));

  // Create account failure also keeps both fields.
  view.dispatch('click', clickEvent('auth-mode', { mode: 'signup' }));
  view.getInput('authNameInput').value = 'TakenName';
  view.getInput('authPasswordInput').value = 'signup-secret';
  view.dispatch('click', clickEvent('auth-submit'));
  await flush();
  assert.ok(calls[1].url.endsWith('/api/account/signup'));
  assert.deepEqual(calls[1].body, { name: 'TakenName', password: 'signup-secret' });
  assert.match(view.innerHTML, /id="authNameInput"[^>]*value="TakenName"/, 'username stays in the box after a failed sign up');
  assert.match(view.innerHTML, /id="authPasswordInput"[^>]*value="signup-secret"/, 'password stays in the box after a failed sign up');
  assert.ok(view.innerHTML.includes('That name already has an account. Sign in instead.'));

  // A successful sign in clears the password (checked again after signing out).
  view.dispatch('click', clickEvent('auth-mode', { mode: 'signin' }));
  view.getInput('authNameInput').value = 'Ripper';
  view.getInput('authPasswordInput').value = 'rightpass';
  mode = 'ok';
  view.dispatch('click', clickEvent('auth-submit'));
  await flush();
  const saved = JSON.parse(store.getItem(AUTH_STORAGE_KEY));
  assert.equal(saved.username, 'Ripper');
  assert.equal(saved.token, 'tok');
  assert.ok(!JSON.stringify(saved).includes('rightpass'), 'the password is never saved on the device');

  elements.get('nav').dispatch('click', navEvent('profile'));
  view.dispatch('click', clickEvent('sign-out'));
  await flush();
  assert.ok(view.innerHTML.includes('id="authPasswordInput"'));
  assert.equal(view.getInput('authPasswordInput').value, '', 'password is cleared after a successful sign in');
});

test('Change password in Profile calls the endpoint, keeps fields on failure, and closes on success', async (t) => {
  const calls = [];
  let mode = 'wrong';
  const fetchImpl = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : null;
    calls.push({ url, init, body });
    if (url.endsWith('/api/account/change-password')) {
      if (mode === 'wrong') {
        return jsonResponse(
          { ok: false, error: 'bad_credentials', message: 'That username and password do not match. Try again.' },
          401,
        );
      }
      return jsonResponse({ ok: true, name: 'Tester' });
    }
    if (url.includes('/api/account')) return jsonResponse({ ok: true, name: 'Tester' });
    if (url.includes('/api/progress')) {
      return jsonResponse({ ok: true, progress: normalizeProfile({ ...defaultProfile(), name: 'Tester' }), updatedAt: 1, achievements: [] });
    }
    if (url.includes('/api/daily')) {
      return jsonResponse({ ok: true, day: '2026-12-25', quests: [], streak: { count: 0, lastDay: null, today: false } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const { elements, restore } = await bootApp('password-ui', { signedIn: true, fetchImpl });
  t.after(restore);
  const view = elements.get('view');

  elements.get('nav').dispatch('click', navEvent('profile'));
  assert.ok(view.innerHTML.includes('data-action="password-open"'));
  assert.ok(view.innerHTML.includes('Change password'));

  view.dispatch('click', clickEvent('password-open'));
  assert.ok(view.innerHTML.includes('data-action="password-submit"'));
  assert.ok(view.innerHTML.includes('data-action="password-cancel"'));

  // A short new password is rejected in the app, before any request.
  view.getInput('passwordCurrentInput').value = 'oldpassword';
  view.getInput('passwordNewInput').value = '123';
  view.dispatch('click', clickEvent('password-submit'));
  await flush();
  assert.equal(calls.filter((call) => call.url.endsWith('/api/account/change-password')).length, 0);
  assert.ok(view.innerHTML.includes('Use a password with at least 6 characters.'));
  assert.match(view.innerHTML, /id="passwordCurrentInput"[^>]*value="oldpassword"/);
  assert.match(view.innerHTML, /id="passwordNewInput"[^>]*value="123"/);

  // Wrong current password: both fields stay filled and the error is shown.
  view.getInput('passwordNewInput').value = 'newpassword';
  view.dispatch('click', clickEvent('password-submit'));
  await flush();
  const changeCalls = calls.filter((call) => call.url.endsWith('/api/account/change-password'));
  assert.equal(changeCalls.length, 1);
  assert.ok(changeCalls[0].url.endsWith('/api/account/change-password'));
  assert.deepEqual(changeCalls[0].body, {
    token: 'test-token',
    currentPassword: 'oldpassword',
    newPassword: 'newpassword',
  });
  assert.match(view.innerHTML, /id="passwordCurrentInput"[^>]*value="oldpassword"/, 'current password stays in the box');
  assert.match(view.innerHTML, /id="passwordNewInput"[^>]*value="newpassword"/, 'new password stays in the box');
  assert.ok(view.innerHTML.includes('That username and password do not match. Try again.'));

  // Success clears both fields, closes the form, and shows the note.
  mode = 'ok';
  view.dispatch('click', clickEvent('password-submit'));
  await flush();
  assert.equal(elements.get('toast').textContent, 'Password changed.');
  assert.ok(!view.innerHTML.includes('data-action="password-submit"'));
  assert.ok(view.innerHTML.includes('data-action="password-open"'));
});
