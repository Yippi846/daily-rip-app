import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage, STORAGE_KEY } from '../app/js/storage.js';
import { AUTH_STORAGE_KEY } from '../app/js/auth.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';

// A small fake DOM so the real main.js click handlers can be tested without a
// browser. It gives each element the few methods main.js uses.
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

function clickEvent(action, card) {
  const el = { dataset: { action, card }, disabled: false };
  return { target: { closest: (selector) => (selector === '[data-action]' ? el : null) } };
}

async function bootApp(tag, profile) {
  const elements = new Map();
  for (const id of ['view', 'overlay', 'nav', 'toast', 'app', 'coinValue', 'ripValue']) {
    elements.set(id, makeElement());
  }
  const document = {
    visibilityState: 'visible',
    getElementById: (id) => elements.get(id) || null,
    addEventListener() {},
    createElement: makeElement,
    body: { appendChild() {} },
  };
  const store = memoryStorage({
    [STORAGE_KEY]: JSON.stringify(normalizeProfile(profile)),
    [AUTH_STORAGE_KEY]: JSON.stringify({ username: 'Tester', token: 'test-token' }),
  });
  const window = {
    dailyRipStore: store,
    addEventListener() {},
  };
  const realSetTimeout = globalThis.setTimeout;
  const realSetInterval = globalThis.setInterval;
  const realFetch = globalThis.fetch;
  globalThis.window = window;
  globalThis.document = document;
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  // Keep long timers (sync retry, toast hide) from holding the test process open.
  globalThis.setTimeout = () => 0;
  globalThis.setInterval = () => 0;
  await import(`../app/js/main.js?ui-test=${tag}`);
  await new Promise((resolve) => setImmediate(resolve));
  const restore = () => {
    globalThis.setTimeout = realSetTimeout;
    globalThis.setInterval = realSetInterval;
    globalThis.fetch = realFetch;
    delete globalThis.window;
    delete globalThis.document;
  };
  return { elements, store, app: window.__dailyRip, restore };
}

test('the Upgrade button in the card detail overlay upgrades the card and takes coins', async (t) => {
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 100,
    coinsEarned: 100,
    collection: { 'nibbles-sock-goblin': 1 },
  });
  const { elements, store, app, restore } = await bootApp('upgrade', profile);
  t.after(restore);

  // Open the card detail from the collection list.
  elements.get('view').dispatch('click', clickEvent('detail', 'nibbles-sock-goblin'));
  const detail = elements.get('overlay').innerHTML;
  assert.ok(detail.includes('data-action="upgrade"'), 'upgrade button is shown');
  assert.ok(detail.includes('data-card="nibbles-sock-goblin"'));
  assert.ok(detail.includes('Upgrade to Lv 2 · 15'));

  // Tap the Upgrade button. The card detail lives in the overlay, so the
  // overlay click handler must handle the action.
  elements.get('overlay').dispatch('click', clickEvent('upgrade', 'nibbles-sock-goblin'));
  const after = app.getProfile();
  assert.equal(after.coins, 85, 'coins drop by the upgrade cost');
  assert.equal(after.coinsSpent, 15);
  assert.equal(after.levels['nibbles-sock-goblin'], 2);
  assert.equal(elements.get('toast').textContent, '⬆️ Upgraded to level 2!');
  assert.equal(elements.get('coinValue').textContent, '85');
  assert.ok(elements.get('overlay').innerHTML.includes('Lv 2'), 'detail refreshes to the new level');
  assert.ok(elements.get('overlay').innerHTML.includes('Upgrade to Lv 3 · 30'));

  // The local save is written straight away (offline safe).
  const saved = JSON.parse(store.getItem(STORAGE_KEY));
  assert.equal(saved.coins, 85);
  assert.equal(saved.levels['nibbles-sock-goblin'], 2);

  // Spend down to level 4, then tap Upgrade with too few coins.
  elements.get('overlay').dispatch('click', clickEvent('upgrade', 'nibbles-sock-goblin'));
  elements.get('overlay').dispatch('click', clickEvent('upgrade', 'nibbles-sock-goblin'));
  assert.equal(app.getProfile().coins, 10);
  assert.equal(app.getProfile().levels['nibbles-sock-goblin'], 4);
  elements.get('overlay').dispatch('click', clickEvent('upgrade', 'nibbles-sock-goblin'));
  assert.equal(app.getProfile().coins, 10, 'coins do not change when they are short');
  assert.equal(app.getProfile().levels['nibbles-sock-goblin'], 4);
  assert.equal(elements.get('toast').textContent, 'Not enough coins. Need 50 more.');
});

test('the Evolve button in the card detail overlay evolves a level 5 card and takes coins', async (t) => {
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 200,
    coinsEarned: 1000,
    coinsSpent: 800,
    collection: { 'nibbles-sock-goblin': 1 },
    levels: { 'nibbles-sock-goblin': 5 },
  });
  const { elements, app, restore } = await bootApp('evolve', profile);
  t.after(restore);

  elements.get('view').dispatch('click', clickEvent('detail', 'nibbles-sock-goblin'));
  assert.ok(elements.get('overlay').innerHTML.includes('data-action="evolve"'), 'evolve button is shown');
  elements.get('overlay').dispatch('click', clickEvent('evolve', 'nibbles-sock-goblin'));

  const after = app.getProfile();
  assert.equal(after.coins, 120, 'coins drop by the evolve cost');
  assert.equal(after.evolved['nibbles-sock-goblin'], true);
  assert.equal(elements.get('toast').textContent, '★ Evolved into Nibbles, Sock Overlord!');
  assert.ok(elements.get('overlay').innerHTML.includes('★ Evolved'));

  // Tapping Evolve again does nothing and gives feedback.
  elements.get('overlay').dispatch('click', clickEvent('evolve', 'nibbles-sock-goblin'));
  assert.equal(app.getProfile().coins, 120);
  assert.equal(elements.get('toast').textContent, 'This card is already evolved.');
});
