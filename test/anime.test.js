import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS } from '../app/js/cards.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const sha = (rel) => createHash('sha256').update(readFileSync(path.join(root, rel))).digest('hex');

function jpegDims(bytes) {
  for (let i = 2; i < bytes.length - 9; i += 1) {
    if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
      return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
  }
  return null;
}

const manifest = JSON.parse(read('tools/anime_style_map.json'));
const baseline = JSON.parse(read('tools/anime_before_hashes.json')).hashes;
const protectedHashes = JSON.parse(read('tools/anime_protected_hashes.json'));

test('anime style is documented and the rarity samples and AI redraws are recorded', () => {
  assert.equal(manifest.style, 'anime-cel-ink-v1');
  assert.equal(manifest.styleGuide, 'ANIME_STYLE.md');
  const guide = read('ANIME_STYLE.md').toLowerCase();
  for (const key of ['ink lines', 'cel shading', 'dramatic light', 'saturated', 'faces', 'background', 'white rounded card frame', '256x256']) {
    assert.ok(guide.includes(key), `style guide covers ${key}`);
  }
  assert.deepEqual(manifest.redone.ranges, [[1, 500], [502, 1580], [1581, 3080]]);
  assert.deepEqual(manifest.redone.samples.map((s) => s.rarity),
    ['common', 'rare', 'epic', 'legendary', 'mythic', 'celestial']);
  const seen = new Set();
  for (const s of manifest.redone.samples) {
    const card = NORMAL_CARDS[s.n - 1];
    assert.equal(card.id, s.id, `sample #${s.n}`);
    assert.equal(card.rarity, s.rarity, `sample #${s.n} rarity`);
    assert.ok(existsSync(path.join(root, 'tools', 'anime_samples', `${s.id}.jpg`)), `sample source ${s.id}`);
    seen.add(s.id);
  }
  assert.equal(seen.size, 6);
  assert.equal(manifest.redone.aiSamples.length, 51);
  assert.equal(manifest.redone.aiSamples3.length, 82);
  for (const [list, dir, min, max] of [
    [manifest.redone.aiSamples, 'anime_samples2', 502, 1580],
    [manifest.redone.aiSamples3, 'anime_samples3', 1581, 3080],
  ]) {
    const aiSeen = new Set();
    for (const s of list) {
      const card = NORMAL_CARDS[s.n - 1];
      assert.equal(card.id, s.id, `AI sample #${s.n}`);
      assert.ok(s.n >= min && s.n <= max, `AI sample #${s.n} is in range ${min}-${max}`);
      const rel = `tools/${dir}/${s.id}.jpg`;
      const file = path.join(root, rel);
      assert.ok(existsSync(file), `${rel} exists`);
      const bytes = readFileSync(file);
      assert.ok(statSync(file).size > 10000, `${rel} has real detail`);
      assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${rel} JPEG`);
      assert.deepEqual(jpegDims(bytes), { width: 512, height: 512 }, `${rel} is 512x512`);
      aiSeen.add(s.id);
    }
    assert.equal(aiSeen.size, list.length);
  }
});

test('every normal card #1-#3080 (except protected Mire Jaguar cards) has four new anime 256x256 JPEG pictures', () => {
  const protectedSet = new Set(manifest.protected);
  const ids = new Set();
  for (const [a, b] of manifest.redone.ranges) {
    for (let n = a; n <= b; n += 1) {
      const card = NORMAL_CARDS[n - 1];
      if (!protectedSet.has(card.id)) ids.add(card.id);
    }
  }
  for (const s of manifest.redone.samples) ids.add(s.id);
  assert.equal(ids.size, 3068);
  let checked = 0;
  for (const id of ids) {
    for (const dir of ['cards', 'evolved', 'evolved3', 'ascended']) {
      const rel = `app/images/${dir}/${id}.jpg`;
      const file = path.join(root, rel);
      assert.ok(existsSync(file), `${rel} exists`);
      const bytes = readFileSync(file);
      assert.ok(bytes.length > 1000 && bytes.length < 50000, `${rel} size ${bytes.length}`);
      assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${rel} is a JPEG`);
      assert.deepEqual(jpegDims(bytes), { width: 256, height: 256 }, `${rel} is 256x256`);
      const hash = createHash('sha256').update(bytes).digest('hex');
      assert.notEqual(hash, baseline[`${dir}/${id}.jpg`], `${rel} was redrawn in the anime style`);
      checked += 1;
    }
  }
  assert.equal(checked, 3068 * 4);
  // Catch any missed picture: no card in any redone range may still match the old bytes.
  for (const [a, b] of manifest.redone.ranges) {
    for (let n = a; n <= b; n += 1) {
      const id = NORMAL_CARDS[n - 1].id;
      if (protectedSet.has(id)) continue;
      for (const dir of ['cards', 'evolved', 'evolved3', 'ascended']) {
        const rel = `app/images/${dir}/${id}.jpg`;
        const hash = sha(rel);
        assert.notEqual(hash, baseline[`${dir}/${id}.jpg`], `${rel} still matches the old picture`);
      }
    }
  }
});

test('sample cards use 512x512 anime sources and protected pictures are not in the redone set', () => {
  for (const s of manifest.redone.samples) {
    const rel = `tools/anime_samples/${s.id}.jpg`;
    const bytes = readFileSync(path.join(root, rel));
    assert.ok(statSync(path.join(root, rel)).size > 10000, `${rel} has real detail`);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${rel} JPEG`);
    assert.deepEqual(jpegDims(bytes), { width: 512, height: 512 }, `${rel} is 512x512`);
  }
  for (const id of manifest.protected) {
    assert.ok(!(baseline['cards/' + id + '.jpg']), `${id} is not part of the redone range`);
  }
  // Protected hashes stay exactly as they were before the anime redraw (specials + 12 Mire Jaguar cards).
  assert.equal(Object.keys(protectedHashes).length, 55);
  for (const [rel, hash] of Object.entries(protectedHashes)) {
    assert.equal(sha(`app/images/${rel}`), hash, `${rel} protected picture is untouched`);
  }
  assert.equal(sha('app/images/cards/freddie-mercury.jpg'),
    '7844a0fb1dce67a54eb2f1705964a9f839f6e041ca8f5eb12ee802daa4a8df3a');
  assert.equal(sha('app/images/cards/sushi-loser.jpg'),
    '2c20d3cbfe527f8141ec2f2183d61d1b3d92f2bed34a2f0c53c33057d340387c');
  assert.equal(sha('app/images/cards/boss-crown.jpg'),
    '73cc1ec9133e433ccde6e45a6eef06574363b1c97257165f05fe199801c1cd63');
  assert.equal(sha('app/images/cards/season-crown.jpg'),
    '45bc07616e1bcc992d9871d3cdb55c7e75d033f1e29f19b2c04248e4ecd52c75');
  assert.equal(sha('app/images/cards/mire-jaguar.jpg'),
    '52f9bb0049c06e8ab870572ff24412cdbca82488b685676067e3651519e16e5a');
});

test('1.46.0 anime style pass is wired into version, cache, notes and docs', () => {
  assert.equal(JSON.parse(read('app/version.json')).version, '1.46.0');
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.46.0'"));
  assert.ok(read('package.json').includes('"version": "1.46.0"'));
  assert.ok(read('app/sw.js').includes("const CACHE = 'daily-rip-web-v58';"));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.46.0.md')));
  const notes = read('release-notes/1.46.0.md');
  assert.ok(notes.includes('1581-3080') && notes.includes('82') && notes.includes('1,418'));
  const readme = read('README.md');
  for (const text of ['1.46.0', 'daily-rip-web-v58', 'ANIME_STYLE.md', 'test/anime.test.js']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
  const tool = read('tools/anime_restyle.py');
  assert.ok(tool.includes('anime_base') && tool.includes('SAMPLE_IDS') && tool.includes('PROTECTED'));
  assert.ok(tool.includes('anime_samples2') && tool.includes('anime_protected_cards.json'));
  assert.ok(tool.includes('anime_samples3') && tool.includes('--only-ai3'));
});
