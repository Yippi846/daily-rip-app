// Tests for the 1.41.0 performance work: lean offline cache, windowed binder,
// lazy sound loading, split evolved names and cheaper effects.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BINDER_TOTAL, binderWindowRange, binderLayout } from '../app/js/binder.js';
import { PRELOAD_SOUND_IDS, SOUND_IDS, SOUND_FILES, loadedSoundIds, resetSoundForTests } from '../app/js/sfx.js';
import { MAX_PARTICLES } from '../app/js/vfx.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('1.41.0 offline cache stores the app shell and sounds, not all 12,000 pictures', () => {
  const sw = read('app/sw.js');
  assert.ok(sw.length < 20000, `sw.js is small (${sw.length} bytes)`);
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v53';"));
  const core = sw.match(/const CORE = \[([\s\S]*?)\n\];/);
  assert.ok(core, 'CORE list exists');
  const items = [...core[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(items.length >= 40 && items.length <= 60, `only the shell is pre-cached (${items.length} files)`);
  assert.equal(items.filter((item) => item.startsWith('images/')).length, 0, 'no pictures are pre-cached at install');
  assert.equal(items.filter((item) => item.startsWith('sounds/')).length, 16, 'all 16 sound clips stay offline');
  for (const file of ['./', 'styles.css', 'js/main.js', 'js/binder.js', 'js/cards.js', 'js/sfx.js', 'js/vfx.js', 'js/upgrade.js']) {
    assert.ok(items.includes(file), `${file} is in the offline shell`);
  }
  assert.ok(!items.includes('index.html'), 'the page is cached at the root path (no redirect)');
  for (const file of SOUND_FILES) assert.ok(items.includes(file), `${file} is cached`);
  // Pictures are cached the first time they are shown, with a cap.
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'pictures load through the cache-first handler');
  assert.ok(sw.includes('cache.addAll(CORE)'), 'install stores the shell only');
  const limit = Number((sw.match(/const IMAGE_CACHE_LIMIT = (\d+);/) || [])[1]);
  assert.ok(limit > 0 && limit <= 500, `picture cache is capped (${limit})`);
  // A reload answers from the cache and refreshes in the background.
  assert.ok(sw.includes('function staleWhileRevalidate'));
  assert.ok(sw.includes('function cacheFirstImage'));
  assert.ok(sw.includes('function cacheFirstPage'), 'the page answers from the cache at once');
  assert.ok(sw.includes("type === 'warm'"), 'the worker saves the lazy data files for offline play');
  assert.ok(sw.includes('caches.match(PAGE_KEY)'), 'a reload opens from the cached page');
  assert.ok(sw.includes("const PAGE_KEY = new URL('./', self.location.href).href;"), 'the cached page is stored under the site root, not a redirected index.html');
  assert.ok(sw.includes("const CORE = [\n  './',"), 'install caches the root page without a redirect');
  assert.ok(!sw.includes("cache.put('index.html'"), 'the background refresh never stores a redirected page');
  assert.ok(sw.includes('self.skipWaiting()'));
  assert.ok(/caches\s*\.keys\(\)/.test(sw) && sw.includes('caches.delete(key)'), 'old caches are removed on activate');
});

test('windowed binder renders only rows near the screen', () => {
  assert.equal(BINDER_TOTAL, 3080);
  const totalRows = Math.ceil(3080 / 2);
  const top = binderWindowRange({ scrollTop: 0, viewportHeight: 640, rowHeight: 202, totalRows, overscan: 2 });
  assert.equal(top.startRow, 0);
  assert.ok(top.endRow <= 8, `only a few rows at the top (${top.endRow})`);
  assert.ok(top.endRow * 202 >= 640, 'the screen is covered');
  const middle = binderWindowRange({ scrollTop: 120000, viewportHeight: 640, rowHeight: 202, totalRows, overscan: 2 });
  assert.ok(middle.startRow > 500 && middle.endRow <= middle.startRow + 10, 'a small window deep in the list');
  assert.ok(middle.startRow * 202 <= 120000, 'window starts before the screen top');
  assert.ok(middle.endRow * 202 >= 120000 + 640, 'window covers the screen bottom');
  const bottom = binderWindowRange({ scrollTop: totalRows * 202, viewportHeight: 640, rowHeight: 202, totalRows, overscan: 2 });
  assert.equal(bottom.endRow, totalRows, 'never past the end');
  assert.ok(bottom.startRow < totalRows);
  assert.deepEqual(binderWindowRange({ totalRows: 0, rowHeight: 202, viewportHeight: 640 }), { startRow: 0, endRow: 0 });
  assert.deepEqual(binderWindowRange({ scrollTop: -50, viewportHeight: 100, rowHeight: 100, totalRows: 20, overscan: 0 }), { startRow: 0, endRow: 1 });
  assert.ok(middle.endRow - middle.startRow <= 12, 'window stays small');
});

test('binder layout matches the phone and desktop grid', () => {
  assert.deepEqual(binderLayout(288, 320), { cols: 2, gap: 8 });
  assert.deepEqual(binderLayout(340, 360), { cols: 2, gap: 8 });
  assert.deepEqual(binderLayout(1000, 1000), { cols: 6, gap: 10 });
  assert.deepEqual(binderLayout(700, 720), { cols: 4, gap: 10 });
  const css = read('app/styles.css');
  assert.ok(css.includes('.binder-grid.binder-virtual { display: block; }'));
  assert.ok(css.includes('.binder-row { display: grid; align-items: stretch; }'));
  assert.ok(css.includes('repeat(2, minmax(0, 1fr))'), 'the 320px two-column grid rule stays');
});

test('binder scroll and search use the window instead of rebuilding every tile', () => {
  const main = read('app/js/main.js');
  assert.ok(main.includes('function binderWindow('));
  assert.ok(main.includes('binderWindowRange({'));
  assert.ok(main.includes('function binderTileHtml('));
  assert.ok(main.includes('function createBinderTile('), 'tiles come from a reusable pool');
  assert.ok(main.includes('function updateBinderTile('), 'tiles are updated in place');
  assert.ok(main.includes('function takeBinderRow('), 'rows are reused');
  assert.ok(main.includes('binderView.rows.get('));
  assert.ok(main.includes('baseH: 209.5'), 'the initial row pitch matches the phone tile');
  assert.ok(main.includes("classList.add('binder-scrolling')"), 'scroll pauses heavy styles');
  assert.ok(main.includes('function updateBinderList()'));
  assert.ok(main.includes('function onBinderScroll()'));
  assert.ok(main.includes("window.addEventListener('scroll', onBinderScroll, { passive: true })"));
  assert.ok(main.includes("requestAnimationFrame(() => {\n    binderView.raf = 0;\n    binderWindow();"));
  assert.ok(main.includes('overscan: 2'));
  // Search changes the count and the rows only; it does not call renderCollection.
  const inputBlock = main.slice(main.indexOf('function updateBinderList()'), main.indexOf('function onBinderScroll()'));
  assert.ok(inputBlock.includes('binderSummary(profile, collectionState)'));
  assert.ok(inputBlock.includes('binderWindow(true)'), 'search redraws the window');
  assert.ok(!inputBlock.includes('view.innerHTML'), 'the controls are not rebuilt');
  assert.ok(main.includes("event.target.id === 'binderSearch'") && main.includes('updateBinderList();'));
  // Only windowed rows are built (no map over all summary.rows into the view).
  assert.ok(!main.includes('summary.rows\n        .map('), 'the whole list is no longer built at once');
  assert.ok(main.includes('class="binder-grid binder-virtual" id="binderGrid"'));
  assert.ok(main.includes('images only when near') || main.includes('loading="lazy" decoding="async"'));
  assert.ok(main.includes('function binderRowTop('));
});

test('sounds load lazily: only a few common clips are preloaded, the rest on first use', () => {
  assert.ok(PRELOAD_SOUND_IDS.length >= 2 && PRELOAD_SOUND_IDS.length <= 5, `few clips preloaded (${PRELOAD_SOUND_IDS.length})`);
  assert.deepEqual(PRELOAD_SOUND_IDS, ['tap', 'rip', 'pack', 'hit']);
  for (const id of PRELOAD_SOUND_IDS) assert.ok(SOUND_IDS.includes(id));
  assert.ok(SOUND_IDS.length - PRELOAD_SOUND_IDS.length >= 10, 'most clips are lazy');
  reserveLoaded();
  function reserveLoaded() {
    resetSoundForTests();
    assert.deepEqual(loadedSoundIds(), []);
  }
  const src = read('app/js/sfx.js');
  const main = read('app/js/main.js');
  // The 4 core clips are warmed after the first screen, never all 16.
  assert.ok(src.includes('export function warmCoreSounds()'));
  assert.ok(src.includes('for (const id of PRELOAD_SOUND_IDS) loadBuffer(id);'));
  assert.ok(!src.includes('for (const sound of SOUNDS) loadBuffer(sound.id);'));
  assert.ok(main.includes('warmCoreSounds()'), 'main warms the core clips');
  const warmCall = main.slice(main.indexOf('// Warm the 4 core sound clips'), main.indexOf('warmOfflineCache();', main.indexOf('// Warm the 4 core sound clips')));
  assert.ok(warmCall.includes('setTimeout') && warmCall.includes('warmCoreSounds()'), 'warm-up runs after the first screen, not at import');
  assert.ok(main.indexOf('warmCoreSounds()') > main.indexOf('render();'), 'warm-up starts after the first render');
  // warmCoreSounds only loads buffers; it never unlocks or plays audio.
  const warmFn = src.slice(src.indexOf('export function warmCoreSounds'), src.indexOf('export function unlockSound'));
  assert.ok(!warmFn.includes('unlocked = true'));
  assert.ok(!warmFn.includes('startBuffer('));
  // playSound loads a missing clip on first use and plays it when ready.
  assert.ok(src.includes('// First use: load this clip now and play it once it is ready.'));
  assert.ok(src.includes('startBuffer(id, buffer, 1)'));
  assert.ok(src.includes('PENDING_PLAY_MS'));
  // Nothing is fetched or decoded at import (only function bodies do it).
  const beforeAny = src.slice(0, src.indexOf('export function soundFor'));
  assert.ok(!beforeAny.includes('decodeAudioData('));
  assert.ok(!beforeAny.includes('new AudioCtor'));
  assert.ok(!beforeAny.includes('new AudioContext'));
  assert.ok(!beforeAny.includes('fetch('));
  // Small clip total.
  let total = 0;
  for (const file of SOUND_FILES) total += statSync(path.join(root, 'app', file)).size;
  assert.ok(total < 400 * 1024, `sound set stays small (${total} bytes)`);
});

test('evolved names table is split out of the startup scripts', () => {
  assert.ok(existsSync(path.join(root, 'app/js/evolved-names.js')));
  const names = read('app/js/evolved-names.js');
  const upgrade = read('app/js/upgrade.js');
  const main = read('app/js/main.js');
  assert.ok(names.length > 150000, 'the big table lives in its own file');
  assert.ok(upgrade.length < 40000, `upgrade.js is small now (${upgrade.length} bytes)`);
  assert.ok(!upgrade.includes("'nibbles-sock-goblin': { 2:"), 'the table is not in upgrade.js');
  assert.ok(upgrade.includes('export async function loadEvolvedNames()'));
  assert.ok(upgrade.includes("import('./evolved-names.js')"));
  assert.ok(main.includes('loadEvolvedNames().then'));
  assert.ok(!main.includes("from './evolved-names.js'"), 'the browser does not load the table at startup');
  assert.ok(read('app/js/online-core.js').includes("from './evolved-names.js'"), 'the Worker has the names at startup');
  assert.ok(read('app/js/online-core.js').includes('setEvolvedNames(EVOLVED_NAMES)'));
});

test('effects use cheaper transforms and stop when nothing plays', () => {
  const css = read('app/styles.css');
  const vfx = read('app/js/vfx.js');
  assert.equal(MAX_PARTICLES, 140);
  // No blurred drop-shadow filters or full-screen filter animations remain.
  assert.ok(!/drop-shadow\(/.test(css), 'no drop-shadow filters');
  assert.ok(!css.includes('body.vfx-boss-charge-glow #app { animation'), 'no full-app filter animation');
  assert.ok(css.includes('body.vfx-boss-charge-glow::after') && css.includes('radial-gradient'));
  assert.ok(css.includes('@keyframes vfx-boss-charge {\n  0% { transform: scale(1) translateX(0); box-shadow'));
  assert.ok(css.includes('@keyframes vfx-boss-impact {\n  0% { transform: scale(1); box-shadow'));
  assert.ok(css.includes('@keyframes vfx-hp-drop {\n  0% { box-shadow: 0 0 0 0 rgba(255, 216, 77, 0); transform: scale(1);'));
  assert.ok(!/filter: brightness/.test(css.slice(css.indexOf('.fighter.vfx-hit .f-art'), css.indexOf('.vfx-upgrade {'))), 'hit effects do not animate filters');
  // The animation loop only runs while particles are alive.
  assert.ok(vfx.includes('if (particles.length > 0 && typeof requestAnimationFrame === \'function\')'));
  assert.ok(vfx.includes('canvas.style.display = \'none\';'));
  assert.ok(vfx.includes('cancelAnimationFrame(rafId)'));
});

test('1.41.0 version, cache, release notes and README are in place', () => {
  assert.ok(read('app/version.json').includes('1.41.0'));
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.41.0'"));
  assert.ok(read('package.json').includes('"version": "1.41.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 14100'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.41.0"'));
  const ios = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal((ios.match(/CURRENT_PROJECT_VERSION = 14100;/g) || []).length, 2);
  assert.equal((ios.match(/MARKETING_VERSION = 1\.41\.0;/g) || []).length, 2);
  assert.ok(read('app/sw.js').includes("const CACHE = 'daily-rip-web-v53';"));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.41.0.md')));
  const notes = read('release-notes/1.41.0.md');
  for (const text of ['1.41.0', 'Card list split', 'Binder', 'daily-rip-web-v53', '3,080', '16']) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const readme = read('README.md');
  for (const text of ['1.41.0', 'daily-rip-web-v53', 'test/perf.test.js']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
});


test('1.41.0 splits the card list out of the first screen', () => {
  const cards = read('app/js/cards.js');
  const data = read('app/js/cards-data.js');
  const main = read('app/js/main.js');
  const profile = read('app/js/profile.js');
  const online = read('app/js/online-core.js');
  assert.ok(cards.length < 20000, `cards.js is small now (${cards.length} bytes)`);
  assert.ok(!cards.includes("id: 'nibbles-sock-goblin'"), 'card rows are not in cards.js');
  assert.ok(data.length < 400000, `cards-data.js is compact (${data.length} bytes)`);
  assert.ok(data.includes('export const CARD_ROWS = ['), 'card rows are compact arrays');
  assert.ok(!data.includes('"ability":'), 'repeated keys are removed from the data');
  assert.ok(cards.includes('export function loadCardCatalog()'), 'browser loads the list on demand');
  assert.ok(cards.includes("import('./cards-data.js')"), 'the list is a separate chunk');
  assert.ok(cards.includes("if (typeof window === 'undefined' && typeof self === 'undefined')"), 'Node tests load the list at import');
  assert.ok(main.includes('loadCardCatalog()') && main.includes('loadCardCatalog\n') === false);
  const startup = main.slice(main.indexOf('applyEffectsState();\nrender();'));
  assert.ok(startup.includes('render();'), 'first render happens before the card list request');
  assert.ok(startup.indexOf('render();') < startup.indexOf('loadCardCatalog()'), 'Home renders before the full card list loads');
  assert.ok(startup.includes('profile = normalizeProfile(profile);'), 'the save is normalized again once the list is in memory');
  assert.ok(profile.includes('if (haveCatalog)'), 'saves keep card keys while the list is not loaded');
  assert.ok(read('app/js/upgrade.js').includes('if (NORMAL_CARDS.length === 0)'), 'upgrades stay safe before the list loads');
  assert.ok(online.includes("import { CARD_ROWS } from './cards-data.js';") && online.includes('setCatalog(CARD_ROWS);'), 'the Worker loads the full list');
  // Tabs wait for the list when a tap comes before it is ready.
  assert.ok(main.includes('async function switchTab(nextTab)') && main.includes('await loadCardCatalog()'));
  assert.ok(main.includes('function ensureCatalog()'));
});

test('1.41.0 Home counts straight from the save and the reveal starts sooner', () => {
  const main = read('app/js/main.js');
  const home = main.slice(main.indexOf('function renderHome()'), main.indexOf('function tick()'));
  assert.ok(home.includes('for (const value of Object.values(collection))'));
  assert.ok(!home.includes('collectionRows(profile)'), 'Home does not scan every card');
  assert.ok(!home.includes('catalogRows(profile)'));
  assert.ok(!home.includes('totalCards(profile)'));
  assert.ok(home.includes('NORMAL_CARD_COUNT'));
  const reveal = main.slice(main.indexOf('function revealPack()'), main.indexOf('// Collection + card detail'));
  assert.ok(reveal.includes('const step = 400;'));
  assert.ok(reveal.includes('}, 20 + i * step);'), 'the first card flips after 20 ms, not 180 ms');
  assert.ok(reveal.includes('20 + state.cards.length * step + 280'), 'the Done button appears sooner');
  assert.ok(!reveal.includes('180 +'));
  assert.ok(!reveal.includes('step = 520'));
});

test('1.41.0 scroll styles are cheap and tiles are reused', () => {
  const css = read('app/styles.css');
  assert.ok(css.includes('.binder-row { contain: layout style; }'));
  assert.ok(css.includes('.binder-tile { contain: layout style; }'), 'tiles are layout-contained');
  assert.ok(!css.includes('.binder-tile { content-visibility'), 'tiles keep their exact height (content-visibility changed row heights)');
  assert.ok(css.includes('.binder-grid.binder-scrolling .binder-tile'));
  const scrollBlock = css.slice(css.indexOf('.binder-grid.binder-scrolling .binder-tile,'));
  for (const rule of ['box-shadow: none !important;', 'filter: none !important;', 'transition: none !important;', 'animation: none !important;']) {
    assert.ok(scrollBlock.includes(rule), `scroll pauses ${rule}`);
  }
  assert.ok(css.includes('transition: transform 0.42s'), 'the pack flip is snappier');
  const main = read('app/js/main.js');
  assert.ok(main.includes('refs.img.getAttribute(\'src\') !== src'), 'a tile only changes its picture when the card changes');
  assert.ok(main.includes("loading=\"lazy\" decoding=\"async\""), 'pictures load lazy and decode off the main thread');
  assert.ok(main.includes("clearTimeout(binderView.idleTimer)"));
});

test('1.41.0 offline update path warms the lazy data files', () => {
  const sw = read('app/sw.js');
  const main = read('app/js/main.js');
  const index = read('app/index.html');
  assert.ok(sw.includes('function cacheFirstPage(request)'));
  const pageFn = sw.slice(sw.indexOf('function cacheFirstPage(request)'), sw.indexOf("self.addEventListener('fetch'"));
  assert.ok(pageFn.includes("fetch(request.url, { cache: 'no-store' })"), 'the background refresh uses a plain GET so a reload never fails');
  assert.ok(!pageFn.includes('const fresh = fetch(request)'), 'a reload request is not fetched again');
  assert.ok(sw.includes('function staleWhileRevalidate(request)'));
  assert.ok(sw.includes("event.respondWith(cacheFirstPage(request))"));
  assert.ok(sw.includes('caches.match(PAGE_KEY)'), 'the cached page is served at once');
  assert.ok(sw.includes('function staleWhileRevalidate(request)'));
  assert.ok(sw.includes('caches.open(CACHE).then(async (cache) => {'), 'warm handler saves files');
  assert.ok(main.includes('function warmOfflineCache()') && main.includes("type: 'warm'"));
  assert.ok(main.includes("loadCardCatalog()"));
  assert.ok(index.includes('rel="preconnect" href="https://daily-rip.daily-rip-5e3e69.workers.dev"'));
  assert.ok(index.includes('<link rel="modulepreload" href="js/main.js">'), 'the app module starts with the HTML');
  for (const mod of ['cards.js', 'profile.js', 'sfx.js', 'upgrade.js', 'binder.js', 'ai.js']) {
    assert.ok(index.includes(`<link rel="modulepreload" href="js/${mod}">`), `preload ${mod}`);
  }
  assert.ok(!index.includes('modulepreload" href="js/cards-data.js"'), 'the full card list is not preloaded before the first screen');
  assert.ok(existsSync(path.join(root, 'app/js/cards-data.js')));
  assert.ok(main.includes("from './cards.js';") && !main.includes("from './cards-data.js'"), 'the first screen does not import the full list');
});
