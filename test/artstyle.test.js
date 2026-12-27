import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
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

function checkJpeg(rel, width, height, minSize, maxSize) {
  const file = path.join(root, rel);
  assert.ok(existsSync(file), `${rel} exists`);
  const bytes = readFileSync(file);
  assert.ok(bytes.length >= minSize && bytes.length <= maxSize, `${rel} size ${bytes.length}`);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${rel} is a JPEG`);
  assert.deepEqual([...bytes.subarray(bytes.length - 2)], [0xff, 0xd9], `${rel} has a JPEG end mark`);
  assert.deepEqual(jpegDims(bytes), { width, height }, `${rel} is ${width}x${height}`);
  return bytes;
}

const SPECIAL_IDS = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon',
  'sushi-loser', 'boss-crown', 'season-crown'];

test('every card picture is a valid 256x256 JPEG with the same 4 forms and file names', () => {
  assert.equal(NORMAL_CARDS.length, 3080);
  let count = 0;
  for (const card of NORMAL_CARDS) {
    for (const dir of ['cards', 'evolved', 'evolved3', 'ascended']) {
      checkJpeg(`app/images/${dir}/${card.id}.jpg`, 256, 256, 1000, 50000);
      count += 1;
    }
  }
  assert.equal(count, 3080 * 4);
  assert.equal(readdirSync(path.join(root, 'app', 'images', 'cards')).length, 3087);
  for (const dir of ['evolved', 'evolved3', 'ascended']) {
    assert.equal(readdirSync(path.join(root, 'app', 'images', dir)).length, 3080, `${dir} count`);
  }
  // The 7 special-card pictures share the same 256x256 JPEG format.
  for (const id of SPECIAL_IDS) {
    checkJpeg(`app/images/cards/${id}.jpg`, 256, 256, 1000, 50000);
  }
});

test('all 48 restyled fresh creatures use 512x512 JPEG sources, and Mire Jaguar stays repainted', () => {
  const map12 = JSON.parse(read('tools/new_card_art_map.json'));
  const map3 = JSON.parse(read('tools/batch3_art_map.json'));
  const fresh1 = Object.keys(map12.fresh);
  const fresh3 = Object.keys(map3.fresh);
  assert.equal(fresh1.length, 29);
  assert.equal(fresh3.length, 20);
  for (const sp of fresh1) {
    const rel = `tools/fresh_art/${sp}.jpg`;
    if (sp === 'jaguar') continue;
    checkJpeg(rel, 512, 512, 10000, 400000);
    assert.ok(statSync(path.join(root, rel)).size >= 10000, `${sp} source has painted detail`);
  }
  for (const sp of fresh3) checkJpeg(`tools/fresh_art3/${sp}.jpg`, 512, 512, 10000, 400000);
  // The 1.34.0 Mire Jaguar repaint and its four forms are not changed.
  assert.equal(sha('tools/fresh_art/jaguar.jpg'),
    'a1cdfdac272767cd461a5958b2520d21618c916557a0b441731b9743d7561408');
  assert.equal(sha('app/images/cards/mire-jaguar.jpg'),
    '52f9bb0049c06e8ab870572ff24412cdbca82488b685676067e3651519e16e5a');
  assert.equal(sha('app/images/evolved/mire-jaguar.jpg'),
    '088c77211eef6241b794759ba7b30779ebe41b75684685b1e249ea12da800185');
  assert.equal(sha('app/images/evolved3/mire-jaguar.jpg'),
    '3e26299688466ac82e025a0bcd5d95df10670e4b260376d5287780d163cfa135');
  assert.equal(sha('app/images/ascended/mire-jaguar.jpg'),
    '11411415ab6e5eecea1b9cc68ae9b221e97034792c94fdca34256fa49dcb6b77');
  // Queen band, Sushi the Loser, Boss Crown and Season Crown pictures are not changed.
  const kept = {
    'app/images/cards/freddie-mercury.jpg': '7844a0fb1dce67a54eb2f1705964a9f839f6e041ca8f5eb12ee802daa4a8df3a',
    'app/images/cards/brian-may.jpg': 'aabf9b1a82ad285dccdea9975b19a557a8c79968ec5936595b70b0ab894fca19',
    'app/images/cards/roger-taylor.jpg': '9fed0b25a6c778193a872bc43d19179523db06e20621f575ab73602b863c6bc4',
    'app/images/cards/john-deacon.jpg': '652414af760af650036c6a387c4ac3594fb379060c6c5bf2b410ec260270b2f0',
    'app/images/cards/sushi-loser.jpg': '2c20d3cbfe527f8141ec2f2183d61d1b3d92f2bed34a2f0c53c33057d340387c',
    'app/images/cards/boss-crown.jpg': '73cc1ec9133e433ccde6e45a6eef06574363b1c97257165f05fe199801c1cd63',
    'app/images/cards/season-crown.jpg': '45bc07616e1bcc992d9871d3cdb55c7e75d033f1e29f19b2c04248e4ecd52c75',
  };
  for (const [rel, hash] of Object.entries(kept)) assert.equal(sha(rel), hash, `${rel} kept`);
});

test('restyled cards are the same detailed painted style as the older cards, not flat clip art', () => {
  // Every card whose creature comes from a restyled fresh source is rebuilt
  // from that detailed picture, so its base picture carries real detail
  // (file suggests texture) and the same white rounded card frame.
  const map12 = JSON.parse(read('tools/new_card_art_map.json')).cards;
  const map3 = JSON.parse(read('tools/batch3_art_map.json')).cards;
  const repaired = new Set();
  for (const entry of map12) {
    if (entry.source_kind === 'fresh' && entry.species !== 'jaguar') repaired.add(entry.id);
  }
  for (const entry of map3) {
    if (entry.species !== 'jaguar') repaired.add(entry.id);
  }
  assert.equal(repaired.size, 1779, '1779 cards use the 48 restyled creatures');
  for (const id of repaired) {
    const bytes = checkJpeg(`app/images/cards/${id}.jpg`, 256, 256, 8000, 50000);
    assert.ok(bytes.length >= 8000, `${id} detailed base picture size ${bytes.length}`);
  }
  // The restyle helper exists, keeps the jaguar repaint and writes 512x512 sources.
  const helper = read('tools/restyle_fresh_art.py');
  assert.ok(helper.includes('fresh_art3') && helper.includes('fresh_art'));
  assert.ok(helper.includes("KEEP = {'jaguar'}"));
});

test('1.44.0 art quality fix is wired into the version, offline cache and notes', () => {
  assert.equal(JSON.parse(read('app/version.json')).version, '1.44.0');
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.44.0'"));
  assert.ok(read('package.json').includes('"version": "1.44.0"'));
  assert.ok(read('app/sw.js').includes("const CACHE = 'daily-rip-web-v56';"));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.44.0.md')));
  const notes = read('release-notes/1.44.0.md').toLowerCase();
  assert.ok(notes.includes('1779') || notes.includes('1,779'), 'notes give the number of cards fixed');
  const readme = read('README.md');
  for (const text of ['1.44.0', 'daily-rip-web-v56', 'test/artstyle.test.js']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
});
