import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV_BUTTONS, NAV_MENUS, ALL_TAB_IDS, navMenuForTab, isNavMenuActive } from '../app/js/nav.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('1.42.0 one Fight button reaches every fight type and every tab stays reachable', () => {
  assert.equal(NAV_BUTTONS.length, 6, 'the bottom bar has 6 calm buttons');
  assert.deepEqual(
    NAV_MENUS.fight.items.map((item) => item.tab),
    ['battle', 'online', 'boss'],
    'Fight menu has computer fight, friend 3v3 battle and weekly boss',
  );
  assert.deepEqual(
    NAV_MENUS.more.items.map((item) => item.tab).sort(),
    ['fusion', 'leaderboard', 'quests', 'shop'],
    'More keeps the extra tabs reachable',
  );
  const directTabs = NAV_BUTTONS.filter((btn) => btn.tab).map((btn) => btn.tab);
  const menuTabs = [...NAV_MENUS.fight.items, ...NAV_MENUS.more.items].map((item) => item.tab);
  const all = [...directTabs, ...menuTabs].sort();
  assert.deepEqual(all, [...ALL_TAB_IDS].sort(), 'every tab is still in the bar or one sheet away');
  assert.equal(all.length, new Set(all).size, 'no tab is duplicated');
  // Story stays where it was: a direct bottom bar button, not in a menu.
  assert.ok(directTabs.includes('lore'), 'Lore (the story) stays on the bar');
  assert.ok(!menuTabs.includes('lore'));
  // Every fight type is one extra tap: Fight button, then the list item.
  const fight = NAV_BUTTONS.find((btn) => btn.menu === 'fight');
  assert.ok(fight && fight.label === 'Fight' && fight.pill, 'the yellow pill is labelled Fight');
  assert.equal(NAV_MENUS.fight.items.length, 3);
  for (const tab of ['battle', 'online', 'boss']) {
    assert.equal(navMenuForTab(tab), 'fight', `${tab} highlights the Fight pill`);
    assert.ok(isNavMenuActive('fight', tab));
  }
  assert.equal(navMenuForTab('shop'), 'more');
  assert.ok(isNavMenuActive('more', 'fusion'));
  assert.equal(navMenuForTab('home'), '');
  assert.ok(!isNavMenuActive('fight', 'home'));
});

test('1.42.0 bottom bar markup: 6 buttons, yellow Fight pill and two plain lists', () => {
  const html = read('app/index.html');
  assert.equal((html.match(/class="nav-btn/g) || []).length, 6, 'six nav buttons, one line');
  const nav = html.slice(html.indexOf('<nav class="nav"'), html.indexOf('</nav>'));
  assert.equal((nav.match(/<button/g) || []).length, 6, 'only 6 buttons inside the bar');
  assert.ok(nav.includes('data-nav-menu="fight"'));
  assert.ok(nav.includes('class="nav-btn nav-fight"'));
  assert.ok(nav.includes('>Fight</span>'));
  assert.ok(nav.includes('data-tab="lore"'), 'story button stays on the bar');
  for (const oldTab of ['battle', 'boss', 'online', 'shop', 'fusion', 'quests', 'leaderboard']) {
    assert.ok(!nav.includes(`data-tab="${oldTab}"`), `${oldTab} is no longer a separate bottom button`);
  }
  const sheet = html.slice(html.indexOf('id="navSheet"'), html.indexOf('<main id="view"'));
  assert.ok(sheet.includes('role="dialog"') && sheet.includes('aria-modal="true"'));
  for (const tab of ['battle', 'online', 'boss', 'quests', 'shop', 'fusion', 'leaderboard']) {
    assert.ok(sheet.includes(`data-tab="${tab}"`), `${tab} is reachable from a sheet`);
  }
  assert.ok(sheet.includes('Computer fight') && sheet.includes('Friend 3v3 battle') && sheet.includes('Weekly boss'));
  assert.ok(sheet.includes('data-sheet="fight"') && sheet.includes('data-sheet="more"'));
});

test('1.42.0 bar CSS: shorter, black, yellow pill, fits 320px, above overlays', () => {
  const css = read('app/styles.css');
  assert.ok(css.includes('--nav-h: 56px;'), 'bar is shorter than 68 px');
  assert.ok(css.includes('grid-template-columns: repeat(6, minmax(0, 1fr));'), 'six equal columns');
  const navRule = css.slice(css.indexOf('.nav {'), css.indexOf('.nav-btn {'));
  assert.ok(navRule.includes('background: #000;'));
  assert.ok(navRule.includes('z-index: 50;'), 'bar sits above the result overlay');
  const overlayRule = css.slice(css.indexOf('.overlay {'), css.indexOf('.overlay.hidden'));
  assert.ok(overlayRule.includes('z-index: 40;'));
  assert.ok(css.includes('.nav-fight {') && css.includes('background: #FFD84D;') && css.includes('color: #000;') && css.includes('border-radius: 999px;'));
  assert.ok(css.includes('height: 48px; min-height: 48px;'), 'yellow Fight pill is a full 48px touch target');
  assert.ok(css.includes('@media (max-width: 480px)') && css.includes('.nav-fight .nav-icon { display: none !important; }'), 'at 320px the Fight word fits without clipping');
  assert.ok(css.includes('.nav-btn:active, .nav-btn.pressed'));
  assert.ok(css.includes('min-height: 48px;'), 'phone-friendly touch target');
  assert.ok(css.includes('.nav-sheet {') && css.includes('z-index: 49;'));
  assert.ok(css.includes('overlay { padding-bottom: calc(var(--nav-h) + var(--safe-b) + 16px); }'));
  assert.ok(css.includes('.overlay { padding-bottom: calc(var(--nav-h) + var(--safe-b) + 16px); }'));
});

test('1.42.0 bar taps run at once: pointerdown, cancel scroll work, close overlay, sheet goes to tab', () => {
  const main = read('app/js/main.js');
  assert.ok(main.includes("import { isNavMenuActive } from './nav.js';"));
  assert.ok(main.includes("const navSheet = document.getElementById('navSheet');"));
  assert.ok(main.includes("nav.addEventListener('pointerdown'"));
  const pointer = main.slice(main.indexOf("nav.addEventListener('pointerdown'"), main.indexOf("if (navSheet) {"));
  assert.ok(pointer.includes('handleNavTap(btn)'), 'the press is handled on pointerdown, not after click');
  assert.ok(pointer.indexOf("nav.addEventListener('pointerdown'") < pointer.indexOf("nav.addEventListener('click'"));
  assert.ok(pointer.includes("event.detail !== 0 && Date.now() - navPointerHandledAt < 800"), 'the later click is ignored after a pointer press');
  const tap = main.slice(main.indexOf('function handleNavTap(btn)'), main.indexOf("nav.addEventListener('pointerdown'"));
  assert.ok(tap.includes('stopBinderScrollWork();'), 'a bar tap cancels a pending binder scroll frame');
  assert.ok(tap.includes('closeNavSheet();'));
  assert.ok(tap.includes('hideOverlay();'), 'a bar tap closes a fight result overlay');
  assert.ok(tap.includes('switchTab(btn.dataset.tab);'));
  const stop = main.slice(main.indexOf('function stopBinderScrollWork()'), main.indexOf('function openNavSheet('));
  assert.ok(stop.includes('cancelAnimationFrame(binderView.raf)'));
  assert.ok(stop.includes('binderView.scrolling = false'));
  assert.ok(main.includes("if (el.dataset.action === 'nav-go' && el.dataset.tab)"));
  assert.ok(main.includes('switchTab(el.dataset.tab);'));
  assert.ok(main.includes("event.key === 'Escape'"), 'Escape closes the sheet');
  // No stale nav listener that only uses click.
  assert.ok(!main.includes("if (btn) switchTab(btn.dataset.tab);"));
});

test('1.42.0 binder scroll keeps frames light and pictures wait for idle', () => {
  const main = read('app/js/main.js');
  assert.ok(main.includes('function loadBinderImages()'));
  assert.ok(main.includes('if (binderView.scrolling && !binderView.forcePass) {'), 'pictures wait while scrolling');
  assert.ok(main.includes('el._pendingImg = src;'));
  assert.ok(main.includes('if (!binderView.scrolling || force) measureBinderHeights(layout);'), 'no height reads while scrolling');
  assert.ok(main.includes('binderView.scrolling = true;'));
  assert.ok(main.includes('loadBinderImages();\n      measureBinderHeights(binderView.layout);'), 'pictures and height load in the idle pause');
  const binderWin = main.slice(main.indexOf('function binderWindow(force = false)'), main.indexOf('function updateBinderList()'));
  assert.ok(!binderWin.includes('grid.getBoundingClientRect()') || binderWin.includes('force || freshGrid ? grid.getBoundingClientRect()'), 'grid top is cached during scroll');
  assert.ok(binderWin.includes('let layout = binderView.layout;'), 'layout is cached during scroll');
});

test('1.42.0 Start is above the cards and Battle again is on the result screen', () => {
  const main = read('app/js/main.js');
  const setup = main.slice(main.indexOf('function renderBattleSetup()'), main.indexOf('async function startBattle()'));
  const startPos = setup.indexOf('id="startBar"');
  const storyPos = setup.indexOf('${storyPanelHtml()}');
  const cardsPos = setup.indexOf('Pick your card');
  assert.ok(startPos > 0 && storyPos > 0 && cardsPos > 0);
  assert.ok(startPos < storyPos && startPos < cardsPos, 'Start bar is before the story panel and the card picker');
  assert.ok(setup.includes('data-action="start-battle"'));
  const result = main.slice(main.indexOf('function showResultOverlay()'), main.indexOf('function clearBattle()'));
  assert.ok(result.includes('data-action="rematch"'), 'Battle again button on the computer result screen');
  assert.ok(result.includes('mode === \'ai\''), 'rematch only for computer battles');
  const rematchAt = main.indexOf("case 'rematch':");
  const rematch = main.slice(rematchAt, main.indexOf('case ', rematchAt + 15));
  assert.ok(rematch.includes('hideOverlay();') && rematch.includes('clearBattle();') && rematch.includes('startBattle();'), 'one tap starts a new battle');
  const css = read('app/styles.css');
  assert.ok(css.includes('#startBar { margin-top: 0; margin-bottom: 12px; }'));
});

test('1.42.0 version, cache and notes', () => {
  assert.equal(JSON.parse(read('app/version.json')).version, '1.42.0');
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.42.0'"));
  assert.ok(read('app/sw.js').includes("const CACHE = 'daily-rip-web-v54';"));
  assert.ok(read('app/sw.js').includes("'js/nav.js'"), 'nav helper is in the offline shell');
  assert.ok(read('app/index.html').includes('<link rel="modulepreload" href="js/nav.js">'));
  assert.ok(existsSync(path.join(root, 'release-notes/1.42.0.md')));
  const notes = read('release-notes/1.42.0.md');
  for (const text of ['1.42.0', 'Fight', 'Battle again', 'Start', 'daily-rip-web-v54', 'pointerdown']) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const readme = read('README.md');
  for (const text of ['1.42.0', 'daily-rip-web-v54', 'test/nav.test.js']) assert.ok(readme.includes(text), `README mentions ${text}`);
});
