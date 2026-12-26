import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage, STORAGE_KEY } from '../app/js/storage.js';
import { AUTH_STORAGE_KEY } from '../app/js/auth.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';
import { evolvedName } from '../app/js/upgrade.js';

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
    style: {},
    clientWidth: 288,
    getBoundingClientRect: () => ({ top: 100, left: 0, width: 288, height: 202 }),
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
  for (const id of ['view', 'overlay', 'nav', 'toast', 'app', 'coinValue', 'ripValue', 'binderGrid']) {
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
    innerWidth: 320,
    innerHeight: 640,
    scrollY: 0,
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
  assert.ok(detail.includes('Stage 1 of 4'), 'stage number is shown');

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

test('the Evolve button evolves stage 1 to stage 2 with 3 copies and coins, then shows the stage 3 path', async (t) => {
  const card = 'nibbles-sock-goblin';
  const stage2Name = evolvedName(card, 2);
  const stage3Name = evolvedName(card, 3);
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 200,
    coinsEarned: 200,
    collection: { [card]: 3 },
  });
  const { elements, store, app, restore } = await bootApp('evolve', profile);
  t.after(restore);

  elements.get('view').dispatch('click', clickEvent('detail', card));
  const detail = elements.get('overlay').innerHTML;
  assert.ok(detail.includes('data-action="evolve"'), 'evolve button is shown');
  assert.ok(detail.includes('3 copies needed (you have 3)'), 'the copy rule is shown');
  assert.ok(detail.includes('copies ready'), 'the detail says the copies are ready');
  assert.ok(detail.includes('×3'), 'the collection stack is shown');
  assert.ok(detail.includes(`Evolve into <b>${stage2Name}</b> (Stage 2)`), 'stage 2 name is shown');
  assert.ok(detail.includes('Evolve to Stage 2 · 80 🪙'), 'stage 2 button shows the cost');
  assert.ok(detail.includes('Stage 1 of 4'), 'stage 1 is shown');

  elements.get('overlay').dispatch('click', clickEvent('evolve', card));

  const after = app.getProfile();
  assert.equal(after.coins, 120, 'coins drop by the stage 2 cost');
  assert.equal(after.coinsSpent, 80);
  assert.equal(after.collection[card], 1, '3 copies become 1 stage 2 card');
  assert.equal(after.evolved[card], 2, 'stage 2 is saved');
  assert.equal(after.levels[card] ?? 1, 1, 'the card keeps its level');
  assert.equal(elements.get('toast').textContent, `★ Evolved into ${stage2Name} (Stage 2)!`);
  const evolvedDetail = elements.get('overlay').innerHTML;
  assert.ok(evolvedDetail.includes('★ Evolved · Stage 2'), 'the stage 2 marker is shown');
  assert.ok(evolvedDetail.includes(stage2Name), 'the stage 2 name is shown');
  assert.ok(evolvedDetail.includes('images/evolved/nibbles-sock-goblin.jpg'));
  assert.ok(evolvedDetail.includes('Stage 2 of 4'), 'the stage number is shown');
  assert.ok(evolvedDetail.includes(`Evolve into <b>${stage3Name}</b> (Stage 3)`), 'stage 3 name is shown');
  assert.ok(evolvedDetail.includes('Evolve to Stage 3 · 160 🪙'), 'stage 3 cost is shown');

  // The local save is written straight away (offline safe).
  const saved = JSON.parse(store.getItem(STORAGE_KEY));
  assert.equal(saved.coins, 120);
  assert.equal(saved.collection[card], 1);
  assert.equal(saved.evolved[card], 2);

  // Tapping Evolve with only 1 copy at stage 2 asks for 2 more copies and takes nothing.
  elements.get('overlay').dispatch('click', clickEvent('evolve', card));
  assert.equal(app.getProfile().coins, 120);
  assert.equal(app.getProfile().collection[card], 1);
  assert.equal(app.getProfile().evolved[card], 2);
  assert.equal(
    elements.get('toast').textContent,
    'Need 2 more copies of this card to evolve. You have 1 of 3.',
  );
});

test('the Evolve button takes a card to stage 3 with 3 copies and more coins, then offers Ascend', async (t) => {
  const card = 'nibbles-sock-goblin';
  const stage2Name = evolvedName(card, 2);
  const stage3Name = evolvedName(card, 3);
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 500,
    coinsEarned: 500,
    collection: { [card]: 6 },
  });
  const { elements, store, app, restore } = await bootApp('evolve-stage3', profile);
  t.after(restore);

  elements.get('view').dispatch('click', clickEvent('detail', card));
  elements.get('overlay').dispatch('click', clickEvent('evolve', card));
  assert.equal(app.getProfile().evolved[card], 2);
  assert.equal(app.getProfile().coins, 420);
  assert.equal(app.getProfile().collection[card], 4);
  assert.ok(elements.get('overlay').innerHTML.includes(stage2Name));

  // Second tap: stage 2 -> stage 3 (160 coins).
  elements.get('overlay').dispatch('click', clickEvent('evolve', card));
  const p3 = app.getProfile();
  assert.equal(p3.evolved[card], 3, 'stage 3 is saved');
  assert.equal(p3.coins, 260, 'stage 3 cost is taken');
  assert.equal(p3.coinsSpent, 240);
  assert.equal(p3.collection[card], 2);
  assert.equal(elements.get('toast').textContent, `★ Evolved into ${stage3Name} (Stage 3)!`);
  const stage3Detail = elements.get('overlay').innerHTML;
  assert.ok(stage3Detail.includes('★ Evolved · Stage 3'), 'the stage 3 marker is shown');
  assert.ok(stage3Detail.includes(stage3Name), 'the stage 3 name is shown');
  assert.ok(stage3Detail.includes('images/evolved3/nibbles-sock-goblin.jpg'));
  assert.ok(stage3Detail.includes('Stage 3 of 4'), 'stage 3 of 4 is shown');
  assert.ok(stage3Detail.includes('data-action="ascend"'), 'the Ascend path is offered at stage 3');
  assert.ok(stage3Detail.includes('Ascend to Ascended'), 'the ascended form is explained');
  assert.ok(!stage3Detail.includes('data-action="evolve"'), 'no evolve button at stage 3');

  const saved = JSON.parse(store.getItem(STORAGE_KEY));
  assert.equal(saved.evolved[card], 3);
  assert.equal(saved.coins, 260);

  // Tapping Evolve again does nothing and gives feedback.
  elements.get('overlay').dispatch('click', clickEvent('evolve', card));
  assert.equal(app.getProfile().coins, 260);
  assert.equal(app.getProfile().collection[card], 2);
  assert.equal(elements.get('toast').textContent, 'This card is already at its final stage (Stage 4: Ascended).');
});

test('the Evolve button shows a clear message when copies are short at stage 1 and takes nothing', async (t) => {
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 500,
    coinsEarned: 500,
    collection: { 'nibbles-sock-goblin': 1 },
  });
  const { elements, app, restore } = await bootApp('evolve-short-copies', profile);
  t.after(restore);

  elements.get('view').dispatch('click', clickEvent('detail', 'nibbles-sock-goblin'));
  const detail = elements.get('overlay').innerHTML;
  assert.ok(detail.includes('3 copies needed (you have 1)'), 'the detail shows the owned copies');
  assert.ok(detail.includes('need 2 more copies to evolve'), 'the detail says how many copies are missing');
  assert.ok(detail.includes('(need 2 more copies)'), 'the button says copies are missing');

  elements.get('overlay').dispatch('click', clickEvent('evolve', 'nibbles-sock-goblin'));
  assert.equal(app.getProfile().coins, 500, 'coins do not change');
  assert.equal(app.getProfile().collection['nibbles-sock-goblin'], 1, 'copies do not change');
  assert.equal(app.getProfile().evolved['nibbles-sock-goblin'], undefined);
  assert.equal(
    elements.get('toast').textContent,
    'Need 2 more copies of this card to evolve. You have 1 of 3.',
  );
});

test('the Evolve button shows a clear message when coins are short at stage 1 and takes no copies', async (t) => {
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 5,
    coinsEarned: 5,
    collection: { 'nibbles-sock-goblin': 3 },
  });
  const { elements, app, restore } = await bootApp('evolve-short-coins', profile);
  t.after(restore);

  elements.get('view').dispatch('click', clickEvent('detail', 'nibbles-sock-goblin'));
  const detail = elements.get('overlay').innerHTML;
  assert.ok(detail.includes('3 copies needed (you have 3)'));
  assert.ok(detail.includes('(not enough coins)'));
  assert.ok(detail.includes('Need 75 more coins to evolve.'), 'the detail says how many coins are missing');

  elements.get('overlay').dispatch('click', clickEvent('evolve', 'nibbles-sock-goblin'));
  assert.equal(app.getProfile().coins, 5, 'coins do not change');
  assert.equal(app.getProfile().collection['nibbles-sock-goblin'], 3, 'copies stay when coins are short');
  assert.equal(app.getProfile().evolved['nibbles-sock-goblin'], undefined);
  assert.equal(elements.get('toast').textContent, 'Not enough coins. Need 75 more.');
});

test('the Evolve button shows clear messages for short copies and short coins at stage 2 to 3', async (t) => {
  const card = 'nibbles-sock-goblin';
  const shortCopies = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 580,
    coinsEarned: 580,
    collection: { [card]: 2 },
    evolved: { [card]: 2 },
  });
  assert.equal(shortCopies.coins, 500, 'the stage 2 evolve cost counts as spent');
  const first = await bootApp('evolve-stage2-copies', shortCopies);
  t.after(first.restore);
  first.elements.get('view').dispatch('click', clickEvent('detail', card));
  const detail = first.elements.get('overlay').innerHTML;
  assert.ok(detail.includes('Stage 2 of 4'));
  assert.ok(detail.includes('3 copies needed (you have 2)'));
  assert.ok(detail.includes('need 1 more copy to evolve'));
  assert.ok(detail.includes('Evolve to Stage 3 · 160 🪙 (need 1 more copy)'));
  first.elements.get('overlay').dispatch('click', clickEvent('evolve', card));
  assert.equal(first.app.getProfile().coins, 500);
  assert.equal(first.app.getProfile().collection[card], 2);
  assert.equal(first.app.getProfile().evolved[card], 2);
  assert.equal(
    first.elements.get('toast').textContent,
    'Need 1 more copy of this card to evolve. You have 2 of 3.',
  );
  first.restore();

  const shortCoins = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 180,
    coinsEarned: 180,
    collection: { [card]: 3 },
    evolved: { [card]: 2 },
  });
  assert.equal(shortCoins.coins, 100, 'the stage 2 evolve cost counts as spent');
  const second = await bootApp('evolve-stage2-coins', shortCoins);
  t.after(second.restore);
  second.elements.get('view').dispatch('click', clickEvent('detail', card));
  const detail2 = second.elements.get('overlay').innerHTML;
  assert.ok(detail2.includes('3 copies needed (you have 3)'));
  assert.ok(detail2.includes('(not enough coins)'));
  assert.ok(detail2.includes('Need 60 more coins to evolve.'));
  second.elements.get('overlay').dispatch('click', clickEvent('evolve', card));
  assert.equal(second.app.getProfile().coins, 100);
  assert.equal(second.app.getProfile().collection[card], 3);
  assert.equal(second.app.getProfile().evolved[card], 2);
  assert.equal(second.elements.get('toast').textContent, 'Not enough coins. Need 60 more.');
  second.restore();
});

test('the Ascend button turns 3 Stage 3 copies into an Ascended card with name, art, stats and marker', async (t) => {
  const card = 'nibbles-sock-goblin';
  const profile = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 1000,
    coinsEarned: 1000,
    collection: { [card]: 3 },
    evolved: { [card]: 3 },
  });
  assert.equal(profile.coins, 760, 'the two earlier evolve steps count as spent');
  const { elements, store, app, restore } = await bootApp('ascend-flow', profile);
  t.after(restore);

  elements.get('view').dispatch('click', clickEvent('detail', card));
  const detail = elements.get('overlay').innerHTML;
  assert.ok(detail.includes('data-action="ascend"'), 'ascend button is shown at stage 3');
  assert.ok(detail.includes('Stage 3 of 4'), 'stage 3 of 4 is shown');
  assert.ok(detail.includes('3 copies needed (you have 3)'), 'the copy rule is shown');
  assert.ok(detail.includes('copies ready'));
  assert.ok(detail.includes('Shade Empress, Ascended'), 'the new Ascended name is shown');
  assert.ok(detail.includes('70 attack') && detail.includes('90 health'), 'the new base stats are shown');
  assert.ok(detail.includes('✦ Ascend · 200 🪙'), 'the Ascend cost is shown');
  assert.ok(detail.includes('70+ attack'), 'the plain warning is shown');

  elements.get('overlay').dispatch('click', clickEvent('ascend', card));
  const after = app.getProfile();
  assert.equal(after.evolved[card], 4);
  assert.equal(after.collection[card], 1, '3 copies become 1 Ascended card');
  assert.equal(after.coins, 560, '200 coins are taken');
  assert.equal(after.coinsSpent, 440);
  assert.equal(elements.get('toast').textContent, '✦ Ascended into Shade Empress, Ascended!');
  const ascDetail = elements.get('overlay').innerHTML;
  assert.ok(ascDetail.includes('images/ascended/nibbles-sock-goblin.jpg'));
  assert.ok(ascDetail.includes('✦ ASCENDED'), 'the marker is shown');
  assert.ok(ascDetail.includes('Lv 1 ✦ Ascended'));
  assert.ok(ascDetail.includes('Stage 4 of 4 · ✦ Ascended'));
  assert.ok(ascDetail.includes('⚔️ 70') && ascDetail.includes('❤️ 90'), 'real ascended stats are shown');
  assert.ok(ascDetail.includes('70+ attack'), 'the warning stays on the Ascended card');
  assert.ok(ascDetail.includes('final form'));
  assert.ok(!ascDetail.includes('data-action="ascend"'), 'no ascend button after ascending');
  assert.ok(ascDetail.includes('data-action="upgrade"'), 'level up still works');

  const saved = JSON.parse(store.getItem(STORAGE_KEY));
  assert.equal(saved.evolved[card], 4);
  assert.equal(saved.collection[card], 1);
  assert.equal(saved.coins, 560);

  // Binder: Ascended chip, marker, art, and the x of 3080 count.
  const gotoCollection = {
    target: {
      closest: (selector) =>
        selector === '[data-action]' ? { dataset: { action: 'goto', tab: 'collection' } } : null,
    },
  };
  elements.get('view').dispatch('click', gotoCollection);
  const binder = elements.get('view').innerHTML;
  const grid = elements.get('binderGrid').innerHTML;
  assert.ok(binder.includes('data-binder-stage="4"'), 'Ascended stage chip exists');
  assert.ok(binder.includes('>Ascended</button>'));
  assert.ok(binder.includes('1</b> of 3080 owned'), 'owned count stays x of 3080');
  assert.ok(binder.includes('id="binderGrid"'), 'the windowed binder grid is there');
  assert.match(grid, /class="card-tile binder-tile r-common[^"]*evolved[^"]*ascended/, 'the binder tile has the ascended class');
  assert.ok(grid.includes('images/ascended/nibbles-sock-goblin.jpg'));
  assert.ok(grid.includes('Shade Empress, Ascended'));
  assert.ok(grid.includes('is-ascended') && grid.includes('✦ Ascended'));

  const stageFilter = {
    target: {
      closest: (selector) =>
        selector.startsWith('[data-binder') ? { dataset: { binderStage: '4' } } : null,
    },
  };
  elements.get('view').dispatch('click', stageFilter);
  const filtered = elements.get('view').innerHTML;
  const filteredGrid = elements.get('binderGrid').innerHTML;
  assert.ok(filtered.includes('1 shown'), 'the Ascended filter shows one card');
  assert.ok(filteredGrid.includes('Shade Empress, Ascended'));
  assert.ok(filtered.includes('1</b> of 3080 owned'));
});

test('the Ascend button gives clear messages for short copies and short coins', async (t) => {
  const card = 'nibbles-sock-goblin';
  const shortCopies = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 1000,
    coinsEarned: 1000,
    collection: { [card]: 2 },
    evolved: { [card]: 3 },
  });
  const first = await bootApp('ascend-short-copies', shortCopies);
  t.after(first.restore);
  first.elements.get('view').dispatch('click', clickEvent('detail', card));
  const detail = first.elements.get('overlay').innerHTML;
  assert.ok(detail.includes('3 copies needed (you have 2)'));
  assert.ok(detail.includes('need 1 more copy to ascend'));
  assert.ok(detail.includes('✦ Ascend · 200 🪙 (need 1 more copy)'));
  first.elements.get('overlay').dispatch('click', clickEvent('ascend', card));
  assert.equal(first.app.getProfile().coins, shortCopies.coins, 'coins do not change');
  assert.equal(first.app.getProfile().collection[card], 2);
  assert.equal(first.app.getProfile().evolved[card], 3);
  assert.equal(first.elements.get('toast').textContent, 'Need 1 more copy of this card to ascend. You have 2 of 3.');
  first.restore();

  const shortCoins = normalizeProfile({
    ...defaultProfile(),
    name: 'Tester',
    coins: 300,
    coinsEarned: 300,
    collection: { [card]: 3 },
    evolved: { [card]: 3 },
  });
  assert.equal(shortCoins.coins, 60, 'the stage 3 evolve costs count as spent');
  const second = await bootApp('ascend-short-coins', shortCoins);
  t.after(second.restore);
  second.elements.get('view').dispatch('click', clickEvent('detail', card));
  const detail2 = second.elements.get('overlay').innerHTML;
  assert.ok(detail2.includes('3 copies needed (you have 3)'));
  assert.ok(detail2.includes('(not enough coins)'));
  assert.ok(detail2.includes('Need 140 more coins to ascend.'));
  second.elements.get('overlay').dispatch('click', clickEvent('ascend', card));
  assert.equal(second.app.getProfile().coins, 60);
  assert.equal(second.app.getProfile().collection[card], 3);
  assert.equal(second.app.getProfile().evolved[card], 3);
  assert.equal(second.elements.get('toast').textContent, 'Not enough coins. Need 140 more.');
  second.restore();
});
