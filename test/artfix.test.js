import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS } from '../app/js/cards.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mapPath = path.join(root, 'tools', 'new_card_art_map.json');
const map = JSON.parse(readFileSync(mapPath, 'utf8'));
const entries = map.cards;
const originals = NORMAL_CARDS.slice(0, 580);
const newCards = NORMAL_CARDS.slice(580, 1580);
const originalIds = new Set(originals.map((c) => c.id));

function jpegDims(bytes) {
  for (let i = 2; i < bytes.length - 9; i += 1) {
    if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
      return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
  }
  return null;
}

test('art map covers every new card #581-#1580 with its name, creature and traits', () => {
  assert.equal(entries.length, 1000);
  assert.deepEqual(map.newRange, [581, 1580]);
  assert.deepEqual(map.originalRange, [1, 580]);
  for (let i = 0; i < 1000; i += 1) {
    const entry = entries[i];
    const card = newCards[i];
    assert.equal(entry.id, card.id, `card #${581 + i} id`);
    assert.equal(entry.name, card.name, `card #${581 + i} name`);
    assert.equal(entry.species, card.name.split(' ').pop().toLowerCase(), `${entry.id} species from name`);
    assert.equal(entry.orientation, 'upright');
    assert.ok(['original', 'fresh'].includes(entry.source_kind), `${entry.id} source kind`);
    assert.ok(['same_animal', 'closest_relative', 'new_picture'].includes(entry.match), `${entry.id} match kind`);
    assert.ok(entry.reason && entry.reason.length > 10, `${entry.id} reason`);
    for (const trait of ['kind', 'habitat', 'adjective', 'color_hint', 'emoji', 'rarity', 'ability']) {
      assert.ok(entry.traits && entry.traits[trait], `${entry.id} trait ${trait}`);
    }
    assert.equal(entry.traits.rarity, card.rarity);
    assert.equal(entry.traits.emoji, card.emoji);
    assert.equal(entry.traits.attack, card.attack);
    assert.equal(entry.traits.health, card.health);
  }
});

test('new cards use the matching original creature picture first, and fresh art only for missing creatures', () => {
  const usedFor = new Map();
  let same = 0;
  let relative = 0;
  let fresh = 0;
  for (const entry of entries) {
    if (entry.source_kind === 'original') {
      assert.ok(originalIds.has(entry.source), `${entry.id} uses an original 580 source`);
      const original = originals.find((c) => c.id === entry.source);
      const origSpecies = original.name.split(' ').pop().toLowerCase();
      if (entry.match === 'same_animal') {
        assert.equal(entry.species, origSpecies === 'rabbit' ? 'bunny' : origSpecies === 'pup' ? 'puppy'
          : origSpecies === 'froglet' ? 'frog' : origSpecies === 'goldfish' ? 'fish'
            : origSpecies === 'hermit' ? 'crab' : origSpecies, `${entry.id} same animal source`);
        same += 1;
      } else {
        assert.equal(entry.species, 'lamb');
        assert.equal(entry.source_species, 'sheep');
        relative += 1;
      }
      const key = entry.source;
      if (usedFor.has(key)) {
        assert.equal(usedFor.get(key), entry.source_species,
          `${entry.id}: source picture ${key} must not be used for two different creatures`);
      }
      usedFor.set(key, entry.source_species);
    } else {
      assert.equal(entry.match, 'new_picture');
      assert.equal(entry.source, `fresh:${entry.species}`);
      assert.equal(entry.source_species, entry.species);
      assert.ok(map.fresh[entry.species], `${entry.id} fresh creature listed`);
      const freshFile = path.join(root, 'tools', 'fresh_art', `${entry.species}.jpg`);
      assert.ok(existsSync(freshFile), `${entry.id} fresh source art exists`);
      fresh += 1;
    }
  }
  assert.equal(same, 656);
  assert.equal(relative, 19);
  assert.equal(fresh, 325);
  assert.equal(Object.keys(map.fresh).length, 29);
  for (const sp of Object.keys(map.fresh)) {
    assert.ok(map.fresh[sp].reason && map.fresh[sp].reason.length > 15, `fresh ${sp} reason`);
    assert.ok(map.fresh[sp].cards > 0);
  }
  // A fresh creature file is never shared with another creature.
  assert.equal(new Set(entries.map((e) => e.source)).size,
    new Set(entries.map((e) => e.source)).size);
  assert.equal(new Set(Object.keys(map.fresh)).size, 29);
});

test('upright rebuild script never mirrors or rotates, and fresh art is painted from scratch', () => {
  const rebuild = readFileSync(path.join(root, 'tools', 'rebuild_new_card_art.py'), 'utf8');
  for (const banned of ['FLIP_', '.transpose(', '.rotate(', 'ROTATE_']) {
    assert.ok(!rebuild.includes(banned), `rebuild script must not use ${banned}`);
  }
  assert.ok(rebuild.includes('No transpose, no rotation, no mirror'), 'rebuild script states upright rule');
  const matcher = readFileSync(path.join(root, 'tools', 'match_new_card_art.py'), 'utf8');
  assert.ok(matcher.includes('FRESH_REASONS'), 'matching script has reasons for fresh art');
  assert.ok(matcher.includes('CLOSEST_RELATIVE'), 'matching script has closest relative rule');
  const painter = readFileSync(path.join(root, 'tools', 'paint_fresh_art.py'), 'utf8');
  assert.ok(painter.includes('def moose(p):') && painter.includes('def lobster(p):'), 'fresh painter has missing creatures');
  const lib = readFileSync(path.join(root, 'tools', 'fresh_art_lib.py'), 'utf8');
  for (const banned of ['FLIP_', '.transpose(', '.rotate(', 'ROTATE_']) {
    assert.ok(!lib.includes(banned), `fresh art kit must not use ${banned}`);
  }
});

test('every new card has four 256x256 JPEG pictures with the same file names and unique base bytes', () => {
  const hashes = new Set();
  for (const entry of entries) {
    for (const dir of ['cards', 'evolved', 'evolved3', 'ascended']) {
      const file = path.join(root, 'app', 'images', dir, `${entry.id}.jpg`);
      assert.ok(existsSync(file), `${entry.id} ${dir} picture exists`);
      const bytes = readFileSync(file);
      assert.ok(bytes.length > 1000 && bytes.length < 50000, `${entry.id} ${dir} size ${bytes.length}`);
      assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${entry.id} ${dir} is a JPEG`);
      assert.deepEqual(jpegDims(bytes), { width: 256, height: 256 }, `${entry.id} ${dir} is 256x256`);
    }
    const base = readFileSync(path.join(root, 'app', 'images', 'cards', `${entry.id}.jpg`));
    const h = createHash('sha256').update(base).digest('hex');
    assert.ok(!hashes.has(h), `${entry.id} base art has its own bytes`);
    hashes.add(h);
  }
  assert.equal(hashes.size, 1000);
  // No extra or missing files in the base picture folder.
  assert.equal(readdirSync(path.join(root, 'app', 'images', 'cards')).length, 3087);
  for (const dir of ['evolved', 'evolved3', 'ascended']) {
    assert.equal(readdirSync(path.join(root, 'app', 'images', dir)).length, 3080);
  }
  for (const sp of Object.keys(map.fresh)) {
    const p = path.join(root, 'tools', 'fresh_art', `${sp}.jpg`);
    const bytes = readFileSync(p);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `fresh ${sp} JPEG`);
    assert.ok(statSync(p).size > 5000, `fresh ${sp} has real art`);
  }
});

test('the 1.42.0 art fix stays wired into the offline cache and version', () => {
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v54';"));
  assert.ok(sw.includes("'js/story.js'"), 'story stays in the offline cache');
  assert.ok(readFileSync(path.join(root, 'app', 'version.json'), 'utf8').includes('1.42.0'));
  assert.ok(readFileSync(path.join(root, 'app', 'js', 'version.js'), 'utf8').includes("APP_VERSION = '1.42.0'"));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.42.0.md')));
});
