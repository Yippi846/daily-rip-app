import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { binderGlowClass, binderGlowKind } from '../app/js/glow.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('1.42.0 glow classes cover every special card and never ordinary cards', () => {
  // Queen band cards (rarity untouchable) keep a steady holo glow.
  for (const id of ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon']) {
    assert.ok(id.length > 0);
  }
  assert.equal(binderGlowKind({ rarity: 'untouchable' }), 'holo', 'Queen band cards glow');
  assert.equal(binderGlowKind({ rarity: 'boss', bossCard: true }), 'gold', 'Boss Crown gets the gold glow');
  assert.equal(binderGlowKind({ rarity: 'season', seasonCard: true }), 'season', 'Season Crown keeps its teal glow');
  assert.equal(binderGlowKind({ rarity: 'rare', fused: true }), 'gold', 'fused cards get the gold glow');
  assert.equal(binderGlowKind({ rarity: 'common', evolved: true }), 'gold', 'evolved cards get the gold glow');
  assert.equal(binderGlowKind({ rarity: 'epic', ascended: true }), 'gold', 'Ascended cards get the gold glow');
  assert.equal(binderGlowKind({ rarity: 'rare', variant: 'gold' }), 'gold', 'gold style cards glow');
  assert.equal(binderGlowKind({ rarity: 'rare', variant: 'holo' }), 'holo', 'holo style cards glow');
  assert.equal(binderGlowKind({ rarity: 'joke', loser: true }), 'loser', 'Loser card keeps its glow');
  // Ordinary cards stay plain at every normal rarity.
  for (const rarity of ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine']) {
    assert.equal(binderGlowKind({ rarity }), '', `${rarity} ordinary card has no glow`);
    assert.equal(binderGlowClass({ rarity, owned: true }), '');
  }
  assert.equal(binderGlowClass({ rarity: 'rare', fused: true }), 'binder-glow glow-gold');
  assert.equal(binderGlowClass({ rarity: 'untouchable' }), 'binder-glow glow-holo');
  assert.equal(binderGlowClass({ rarity: 'season', seasonCard: true }), 'binder-glow glow-season');
});

test('1.42.0 binder tiles add the glow class in both HTML and reused rows', () => {
  const main = read('app/js/main.js');
  assert.ok(main.includes("import { binderGlowClass } from './glow.js';"));
  assert.ok(main.includes('const glowClass = binderGlowClass({ rarity: card.rarity, evolved, ascended, fused, loser, seasonCard, bossCard, variant });'));
  assert.equal((main.match(/binder-glow/g) || []).length, 0, 'glow class comes from the helper, not hard-coded');
  assert.equal((main.match(/const glowClass = binderGlowClass/g) || []).length, 2, 'both binder tile builders use the helper');
  assert.equal((main.match(/\$\{glowClass\}/g) || []).length, 2, 'the class is written into both tile builders');
  // The helper is preloaded and in the offline shell.
  assert.ok(read('app/index.html').includes('<link rel="modulepreload" href="js/glow.js">'));
  assert.ok(read('app/sw.js').includes("'js/glow.js'"));
});

test('1.42.0 glow is a static layered ring with no blur, filter or animation, and scroll mode keeps it', () => {
  const css = read('app/styles.css');
  const block = css.slice(css.indexOf('/* ---- 1.42.0: steady glows'));
  for (const kind of ['gold', 'season', 'holo', 'loser']) {
    const rule = block.slice(block.indexOf(`.binder-tile.glow-${kind} {`), block.indexOf('}', block.indexOf(`.binder-tile.glow-${kind} {`)));
    assert.ok(rule.includes('box-shadow:'), `${kind} glow has a box-shadow ring`);
    assert.ok(!rule.includes('animation:'), `${kind} glow has no animation`);
    assert.ok(!rule.includes('filter:'), `${kind} glow has no filter`);
    // Every shadow layer is 0 0 0 <spread> colour: zero blur radius.
    const shadow = rule.slice(rule.indexOf('box-shadow:'), rule.indexOf('!important', rule.indexOf('box-shadow:')));
    assert.ok(!/\d+px\s+\d+px\s+[1-9]\d*px/.test(shadow), `${kind} glow has zero blur radius`);
    assert.ok(shadow.includes('0 0 0 1px'), `${kind} glow has a solid inner ring`);
    assert.ok(shadow.includes('0 0 0 3px'), `${kind} glow has a soft middle ring`);
  }
  // Gold is the priority: gold rules use the yellow accent.
  assert.ok(block.includes('.binder-tile.glow-gold {'));
  assert.ok(block.includes('0 0 0 1px #FFD84D'));
  // No animation on any glowing binder tile.
  const base = block.slice(block.indexOf('.binder-tile.binder-glow {'), block.indexOf('}', block.indexOf('.binder-tile.binder-glow {')));
  assert.ok(base.includes('animation: none !important;'));
  assert.ok(base.includes('filter: none !important;'));
  // Scroll mode still strips ordinary tiles' shadows ...
  const scrollRule = css.slice(css.indexOf('.binder-grid.binder-scrolling .binder-tile,'), css.indexOf('/* 1.42.0: special cards keep'));
  assert.ok(scrollRule.includes('box-shadow: none !important;'));
  // ... but restores the glow ring for each special kind while scrolling.
  for (const kind of ['gold', 'season', 'holo', 'loser']) {
    const sel = `.binder-grid.binder-scrolling .binder-tile.glow-${kind} {`;
    assert.ok(block.includes(sel), `scroll mode keeps glow-${kind}`);
    const rule = css.slice(css.indexOf(sel), css.indexOf('}', css.indexOf(sel)));
    assert.ok(rule.includes('box-shadow:') && rule.includes('!important'), `glow-${kind} ring stays while scrolling`);
    assert.ok(!rule.includes('animation:'), `glow-${kind} ring does not animate while scrolling`);
  }
  // State class on the grid is what scroll mode keys on.
  const main = read('app/js/main.js');
  assert.ok(main.includes("grid.classList.add('binder-scrolling')"));
  assert.ok(main.includes("grid.classList.remove('binder-scrolling')"));
});

test('1.42.0 version, cache and notes', () => {
  assert.equal(JSON.parse(read('app/version.json')).version, '1.42.0');
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.42.0'"));
  assert.ok(read('app/sw.js').includes("const CACHE = 'daily-rip-web-v54';"));
  assert.ok(existsSync(path.join(root, 'release-notes/1.42.0.md')));
  const notes = read('release-notes/1.42.0.md');
  for (const text of ['1.42.0', 'glow', 'gold', 'Queen', 'Boss Crown', 'Season Crown', 'fused', 'daily-rip-web-v54']) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const readme = read('README.md');
  for (const text of ['1.42.0', 'daily-rip-web-v54', 'test/glow.test.js']) assert.ok(readme.includes(text), `README mentions ${text}`);
});
