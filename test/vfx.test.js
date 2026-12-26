import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryStorage } from '../app/js/storage.js';
import {
  EFFECTS_STORAGE_KEY,
  MAX_PARTICLES,
  RARITY_FX,
  fxActive,
  fxForRarity,
  isBigHit,
  isHighTier,
  loadEffectsEnabled,
  motionReduced,
  particleCountFor,
  saveEffectsEnabled,
  setEffectsEnabled,
  spawnBurst,
  storyChapterTitleHtml,
} from '../app/js/vfx.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');

test('tier colours match the requested palette', () => {
  assert.equal(RARITY_FX.common.color, '#a7b0b5');
  assert.equal(RARITY_FX.rare.color, '#3aa0ff');
  assert.equal(RARITY_FX.epic.color, '#a66bff');
  assert.equal(RARITY_FX.legendary.color, '#f1c40f');
  assert.equal(RARITY_FX.mythic.color, '#ff4d5a');
  assert.equal(RARITY_FX.ancient.color, '#2ee6c5');
  assert.equal(RARITY_FX.celestial.color, '#ffffff');
  assert.equal(RARITY_FX.divine.color, '#ffe066');
  assert.equal(fxForRarity('unknown').color, RARITY_FX.common.color);
});

test('high-tier pulls are legendary and above', () => {
  assert.equal(isHighTier('common'), false);
  assert.equal(isHighTier('rare'), false);
  assert.equal(isHighTier('epic'), false);
  assert.equal(isHighTier('legendary'), true);
  assert.equal(isHighTier('mythic'), true);
  assert.equal(isHighTier('ancient'), true);
  assert.equal(isHighTier('celestial'), true);
  assert.equal(isHighTier('divine'), true);
});

test('rarer pulls get more particles, capped for phones', () => {
  const order = ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'];
  const counts = order.map((rarity) => particleCountFor(rarity, true));
  for (let i = 1; i < counts.length; i += 1) assert.ok(counts[i] > counts[i - 1], `${order[i]} should be bigger`);
  for (const rarity of order) assert.ok(particleCountFor(rarity, true) <= MAX_PARTICLES);
  assert.ok(MAX_PARTICLES <= 180);
  assert.ok(particleCountFor('divine', false) < particleCountFor('divine', true));
});

test('big hit rule uses damage and target health', () => {
  assert.equal(isBigHit(0, 100), false);
  assert.equal(isBigHit(5, 20), false);
  assert.equal(isBigHit(12, 20), true);
  assert.equal(isBigHit(25, 100), true);
  assert.equal(isBigHit(24, 100), false);
  assert.equal(isBigHit(40, 120), true);
});

test('Effects switch is on by default and saves the choice', () => {
  const store = memoryStorage();
  assert.equal(loadEffectsEnabled(store), true);
  assert.equal(saveEffectsEnabled(store, false), false);
  assert.equal(loadEffectsEnabled(store), false);
  assert.equal(JSON.parse(store.getItem(EFFECTS_STORAGE_KEY)).enabled, false);
  setEffectsEnabled(true);
  assert.equal(fxActive(), !motionReduced());
  setEffectsEnabled(false);
  assert.equal(fxActive(), false);
  assert.equal(spawnBurst({ x: 0, y: 0, color: '#fff', count: 10 }), 0);
  setEffectsEnabled(true);
  assert.equal(spawnBurst({ x: 0, y: 0, color: '#fff', count: 10 }), 0, 'no canvas in Node');
  assert.equal(fxActive(), !motionReduced());
});

test('particle spawner is capped by MAX_PARTICLES', () => {
  const source = read('app/js/vfx.js');
  assert.ok(source.includes('MAX_PARTICLES - particles.length'));
  assert.ok(source.includes('if (particles.length > MAX_PARTICLES) particles.length = MAX_PARTICLES'));
  assert.ok(source.includes('requestAnimationFrame'));
  assert.ok(source.includes('canvas'));
});

test('story chapter title fades in and escapes names', () => {
  const html = storyChapterTitleHtml({ id: 3, name: 'Coral <the> Quick & Fast' });
  assert.ok(html.includes('story-title-fx'));
  assert.ok(html.includes('Chapter 3'));
  assert.ok(html.includes('Coral &lt;the&gt; Quick &amp; Fast'));
  assert.equal(storyChapterTitleHtml(null), '');
});

test('battle, rip, shop, upgrade, coin and story hooks are wired in main.js', () => {
  const main = read('app/js/main.js');
  for (const needle of [
    "from './vfx.js'",
    'playHitFx',
    'playCardRevealFx',
    'playUpgradeFx',
    'playCoinPop',
    'showBattleActionFx',
    'snapshotBattleHp',
    'data-fighter=',
    'const ko = Number(foe.hp) <= 0;',
    'storyChapterTitleHtml(chapter)',
    'effectsToggle',
    'toggleEffects',
    'applyEffectsState',
    'motionReduced()',
    'playCardRevealFx(overlay.querySelector(\'.shop-best-card',
    '{ big: false }',
    'playCardRevealFx(face',
  ]) {
    assert.ok(main.includes(needle), `main.js should include ${needle}`);
  }
  assert.ok(main.includes("action === 'evolve' || action === 'ascend'"));
  assert.ok(main.includes('Effects'));
  assert.ok(main.includes('lastWalletCoins'));
});

test('effects CSS covers all effects, settings switch and reduced motion', () => {
  const css = read('app/styles.css');
  for (const needle of [
    '.vfx-canvas',
    '.vfx-screen-flash',
    '.vfx-hit .f-art',
    '.vfx-shake',
    '.vfx-ko',
    '.vfx-card-in',
    '.vfx-shine',
    '.vfx-coin-pop',
    '.vfx-upgrade',
    '.story-title-fx',
    '.settings-switch',
    '.settings-row',
    '.effects-off',
    '@media (prefers-reduced-motion: reduce)',
    '#FFD84D',
  ]) {
    assert.ok(css.includes(needle), `styles.css should include ${needle}`);
  }
  assert.ok(css.includes('translateY(32px)'), 'knocked-out card drops away');
  const vfx = read('app/js/vfx.js');
  assert.ok(vfx.includes("element.classList.add('vfx-hit', 'vfx-shake')"));
  assert.ok(vfx.includes("if (big) element.classList.add('vfx-hit-big')"));
  assert.ok(vfx.includes("if (ko) element.classList.add('vfx-ko')"));
  assert.ok(css.includes('vfx-shine-sweep'));
});

test('1.38.0 effects build updates version, cache, Android and iOS', () => {
  assert.ok(read('app/version.json').includes('1.38.0'));
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.38.0'"));
  assert.ok(read('package.json').includes('"version": "1.38.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 13800'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.38.0"'));
  assert.ok(read('ios/App/App.xcodeproj/project.pbxproj').includes('CURRENT_PROJECT_VERSION = 13800;'));
  assert.ok(read('ios/App/App.xcodeproj/project.pbxproj').includes('MARKETING_VERSION = 1.38.0;'));
  const sw = read('app/sw.js');
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v50';"));
  assert.ok(sw.includes("'js/vfx.js'"));
  assert.ok(existsSync(join(root, 'release-notes', '1.38.0.md')));
  assert.ok(!/\.(?:mp4|webm|mov)['"]/.test(sw));
});
