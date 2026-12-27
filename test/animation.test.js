// Animation tests for 1.47.0: card and Lore motion, off-screen pause,
// reduced motion, Effects switch and a cheap-properties budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOTION_PAUSED_CLASS, MOTION_TARGETS, initMotionPause } from '../app/js/motion.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

function fakeElement(selectorMatches = true) {
  const classes = new Set();
  return {
    nodeType: 1,
    ownerDocument: {},
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) classes.add(name);
        else classes.delete(name);
        return classes.has(name);
      },
    },
    matches: () => selectorMatches,
    querySelectorAll: () => [],
  };
}

test('1.47.0 card animations cover rarity tiers and keep the flat look', () => {
  const css = read('app/styles.css');
  const block = css.slice(
    css.indexOf('/* ---- 1.47.0: ambient card and lore animations'),
    css.indexOf('/* ---- 1.47.0: steady glows'),
  );
  for (const name of ['card-breathe', 'card-breathe-strong', 'card-shine', 'card-dust', 'card-dust-strong']) {
    assert.ok(css.includes(`@keyframes ${name}`), `keyframe ${name} exists`);
  }
  // Rare and above get the shine sweep.
  const shineSelector = '.card-tile:is(.r-rare, .r-epic, .r-legendary, .r-mythic, .r-ancient, .r-celestial, .r-divine) .ct-art::after';
  assert.ok(block.includes(shineSelector), 'Rare and above shine on card tiles');
  assert.ok(block.includes('animation: card-shine'), 'shine animation is wired');
  // Legendary and up get sparks/dust.
  const sparkSelector = '.card-tile:is(.r-legendary, .r-mythic, .r-ancient, .r-celestial, .r-divine) .ct-art::before';
  assert.ok(block.includes(sparkSelector), 'Legendary and above get sparks');
  assert.ok(block.includes('animation: card-dust 6.2s'), 'Legendary dust loops');
  // Mythic and up get the stronger set.
  const strongShine = '.card-tile:is(.r-mythic, .r-ancient, .r-celestial, .r-divine) .ct-art::after';
  assert.ok(block.includes(strongShine), 'Mythic and above brighter shine');
  assert.ok(block.includes('animation: card-dust-strong 3.8s'), 'Mythic and above denser sparks');
  assert.ok(block.includes('animation-name: card-breathe-strong'), 'Mythic and above stronger breathing');
  assert.ok(block.includes('border-color: #FFD84D') === false, 'glow rings are not redefined in the animation block');
  // Existing glow ring block stays after the animation rules.
  assert.ok(css.indexOf('/* ---- 1.47.0: steady glows') > css.indexOf('/* ---- 1.47.0: ambient card and lore animations'));
  // No heavy shadows or filters in any new animation rule.
  assert.ok(!/drop-shadow\(/.test(css), 'no drop-shadow filters');
  const newKeyframes = [...css.matchAll(/@keyframes (card-breathe|card-breathe-strong|card-shine|card-dust|card-dust-strong|lore-bg-drift|lore-mist-drift|lore-embers) \{([\s\S]*?)\n\}/g)];
  assert.equal(newKeyframes.length, 8, 'all eight new keyframes found');
  for (const [, name, body] of newKeyframes) {
    assert.ok(body.includes('transform') || body.includes('opacity'), `${name} moves transform or opacity`);
    for (const bad of ['filter:', 'box-shadow:', 'drop-shadow(', 'width:', 'height:', 'left:', 'top:']) {
      assert.ok(!body.includes(bad), `${name} does not animate ${bad}`);
    }
  }
});

test('1.47.0 off-screen cards get motion-paused and stop animating', () => {
  assert.equal(MOTION_PAUSED_CLASS, 'motion-paused');
  assert.ok(MOTION_TARGETS.includes('.card-tile') && MOTION_TARGETS.includes('.card-face') && MOTION_TARGETS.includes('.pick-card') && MOTION_TARGETS.includes('.f-art'));

  const a = fakeElement(true);
  const b = fakeElement(true);
  const rootEl = {
    nodeType: 1,
    ownerDocument: {},
    matches: () => false,
    querySelectorAll: () => [a, b],
  };
  let io = null;
  let mo = null;
  class FakeIO {
    constructor(cb, options) {
      this.cb = cb;
      this.options = options;
      this.observed = new Set();
      this.unobserved = [];
      io = this;
    }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); this.unobserved.push(el); }
    disconnect() { this.disconnected = true; }
  }
  class FakeMO {
    constructor(cb) { this.cb = cb; mo = this; }
    observe(target, options) { this.target = target; this.options = options; }
    disconnect() { this.disconnected = true; }
  }
  const handle = initMotionPause(rootEl, FakeIO, FakeMO);
  assert.ok(io && mo, 'observers are created');
  assert.equal(io.options.rootMargin, '0px', 'only cards truly off screen pause');
  assert.equal(io.observed.size, 2, 'all cards are observed');
  assert.ok(a.classList.contains(MOTION_PAUSED_CLASS) && b.classList.contains(MOTION_PAUSED_CLASS), 'cards start paused');
  io.cb([{ target: a, isIntersecting: true }, { target: b, isIntersecting: false }]);
  assert.equal(a.classList.contains(MOTION_PAUSED_CLASS), false, 'visible card animates');
  assert.equal(b.classList.contains(MOTION_PAUSED_CLASS), true, 'off-screen card stays paused');

  const c = fakeElement(true);
  mo.cb([{ addedNodes: [c], removedNodes: [b] }]);
  assert.ok(io.observed.has(c), 'new cards are observed');
  assert.ok(c.classList.contains(MOTION_PAUSED_CLASS), 'new cards start paused');
  assert.ok(!io.observed.has(b) && !b.classList.contains(MOTION_PAUSED_CLASS), 'removed cards are released');
  handle.stop();
  assert.ok(io.disconnected && mo.disconnected, 'stop disconnects both observers');
});

test('1.47.0 main wires card and Lore motion with the Effects switch and reduced motion', () => {
  const main = read('app/js/main.js');
  const css = read('app/styles.css');
  const sw = read('app/sw.js');
  const index = read('app/index.html');
  assert.ok(main.includes("import { initMotionPause } from './motion.js';"));
  assert.ok(main.includes('applyEffectsState();\nrender();\ninitMotionPause();'), 'motion pause starts after the first render');
  assert.ok(index.includes('<link rel="modulepreload" href="js/motion.js">'), 'motion module is preloaded');
  assert.ok(sw.includes("'js/motion.js'"), 'motion module is in the offline shell');
  // Pause rule and scroll rule cover pseudo-element layers too.
  assert.ok(css.includes('.motion-paused, .motion-paused *,'));
  assert.ok(css.includes('.motion-paused::before, .motion-paused::after,'));
  assert.ok(css.includes('animation-play-state: paused !important;'));
  assert.ok(css.includes('.binder-grid.binder-scrolling .binder-tile .ct-art::before,'));
  assert.ok(css.includes('.binder-grid.binder-scrolling .binder-tile .ct-art::after {'));
  // Lore/story ambient layers are on the Lore panel and story panels/overlays.
  assert.ok(main.includes('const STORY_AMBIENT = \'<div class="story-ambient" aria-hidden="true"><i></i><i></i><i></i></div>\';'));
  assert.ok(main.includes('<section class="panel story-panel codex-panel">\n      ${STORY_AMBIENT}'));
  assert.ok(main.includes('<div class="overlay-panel narrow story-modal story-scene-modal">\n      ${STORY_AMBIENT}'));
  assert.ok(main.includes('<section class="panel story-panel story-list">\n      ${STORY_AMBIENT}'));
  assert.ok((main.match(/\$\{STORY_AMBIENT\}/g) || []).length >= 8, 'ambient layers in every story panel and dialog');
  for (const name of ['lore-bg-drift', 'lore-mist-drift', 'lore-embers']) {
    assert.ok(css.includes(`@keyframes ${name}`), `lore keyframe ${name}`);
  }
  assert.ok(css.includes('.story-panel, .overlay.story-overlay .story-modal {'));
  assert.ok(css.includes('.story-ambient {'));
  assert.ok(css.includes('pointer-events: none;'));
  // Effects switch copy mentions the new animations and body.effects-off stops them.
  assert.ok(main.includes('card and Lore animations'));
  assert.ok(css.includes('body.effects-off .ct-art::before, body.effects-off .ct-art::after,'));
  assert.ok(css.includes('body.effects-off .story-ambient i {'));
  assert.ok(css.includes('animation: none !important;'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce) {'));
  assert.ok(css.includes('.ct-art::before, .ct-art::after, .cf-art::before, .cf-art::after,'));
});

test('1.47.0 adds no video files', () => {
  const videoExt = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.avi', '.mkv']);
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (videoExt.has(path.extname(entry.name).toLowerCase())) found.push(full);
    }
  };
  walk(path.join(root, 'app'));
  assert.deepEqual(found, [], 'no video files in the app');
  const main = read('app/js/main.js');
  const css = read('app/styles.css');
  assert.ok(!main.includes('<video'));
  assert.ok(!/\.(?:mp4|webm|mov)['"]/.test(css));
});

test('1.47.0 version, cache and notes are in place', () => {
  assert.equal(JSON.parse(read('app/version.json')).version, '1.47.0');
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.47.0'"));
  assert.ok(read('package.json').includes('"version": "1.47.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 14700'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.47.0"'));
  assert.ok(read('app/sw.js').includes("const CACHE = 'daily-rip-web-v59';"));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.47.0.md')));
  const notes = read('release-notes/1.47.0.md');
  for (const text of [
    '1.47.0', 'daily-rip-web-v59', 'glow', 'gold', 'Queen', 'Boss Crown', 'Season Crown', 'fused',
    'Card list split', 'Binder', '3,080', '16', 'Fight', 'Battle again', 'Start', 'pointerdown',
    'Lazy sounds', 'offline cache', 'boss', 'ANIME_STYLE.md', 'test/anime.test.js',
    '3080 normal creature cards', '#1581 to #3080', '830 Common', 'test/batch3.test.js',
    '1581-3080', '82', '1,418', '1,779', 'test/animation.test.js', 'Before 1.47.0', 'After 1.47.0',
  ]) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const readme = read('README.md');
  for (const text of ['1.47.0', 'daily-rip-web-v59', 'test/animation.test.js', 'Lore', 'off-screen', 'motion.js']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
});
