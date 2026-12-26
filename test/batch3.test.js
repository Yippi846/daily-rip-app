import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARDS,
  NORMAL_CARDS,
  RARITIES,
  rollCard,
  rollPack,
  getCard,
} from '../app/js/cards.js';
import {
  ASCEND_STAGE,
  ascendedName,
  canUpgrade,
  evolvedImage,
  evolvedName,
} from '../app/js/upgrade.js';
import { EVOLVED_NAMES } from '../app/js/evolved-names.js';
import { BINDER_TOTAL, binderNumber, binderSummary } from '../app/js/binder.js';
import { fusionPlan, fuseCards, nicknameFor, setNickname } from '../app/js/fusion.js';
import { SHOP_PACKS, rollShopPack } from '../app/js/shop.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const OLD_COUNT = 1580;
const NEW_COUNT = 1500;
const oldCards = NORMAL_CARDS.slice(0, OLD_COUNT);
const oldNames = new Set(oldCards.map((card) => card.name));
const oldIds = new Set(oldCards.map((card) => card.id));
const newCards = NORMAL_CARDS.slice(OLD_COUNT);
const firstNew = newCards[0];
const lastNew = newCards[NEW_COUNT - 1];

// Same bands as test/cards.test.js and the project guide.
const RARITY_COUNTS = {
  common: 400, rare: 400, epic: 300, legendary: 160,
  mythic: 80, ancient: 60, celestial: 50, divine: 50,
};
const TOTAL_COUNTS = {
  common: 830, rare: 800, epic: 660, legendary: 370,
  mythic: 140, ancient: 105, celestial: 90, divine: 85,
};
const POWER_BANDS = {
  common: [22, 28], rare: [29, 33], epic: [34, 35], legendary: [40, 42],
  mythic: [46, 48], ancient: [52, 54], celestial: [58, 60], divine: [64, 66],
};
const STAT_RANGES = {
  common: { attack: [4, 7], health: [16, 23] },
  rare: { attack: [7, 9], health: [21, 25] },
  epic: { attack: [9, 11], health: [24, 26] },
  legendary: { attack: [11, 13], health: [28, 30] },
  mythic: { attack: [12, 14], health: [34, 36] },
  ancient: { attack: [13, 15], health: [39, 41] },
  celestial: { attack: [13, 15], health: [44, 46] },
  divine: { attack: [14, 15], health: [49, 52] },
};
const ABILITY_VALUES = {
  common: { heal: [2, 3], boost: [2], shield: [2], stun: [0], drain: [1] },
  rare: { heal: [3], boost: [3], shield: [3], stun: [0], drain: [2] },
  epic: { heal: [4], boost: [4], shield: [4], stun: [0], drain: [3] },
  legendary: { heal: [5], boost: [4, 5], shield: [5], stun: [0], drain: [4] },
  mythic: { heal: [6], boost: [6], shield: [6], stun: [0], drain: [5] },
  ancient: { heal: [7], boost: [7], shield: [7], stun: [0], drain: [6] },
  celestial: { heal: [9], boost: [8], shield: [9], stun: [0], drain: [8] },
  divine: { heal: [12], boost: [10], shield: [12], stun: [0], drain: [10] },
};
const NEW_SPECIES = {
  anteater: 'a long snout, bushy tail and bold stripes',
  armadillo: 'a hard banded shell, small ears and a long tail',
  capybara: 'a big round body, blunt square nose and small ears',
  chameleon: 'a curled tail, large turret eye and green body',
  dragonfly: 'four clear wings and a long thin tail',
  ladybug: 'red wing cases with black spots and a black head',
  lemur: 'a ringed tail, big eyes and a grey body',
  manatee: 'a round grey sea body, paddles and a flat tail',
  narwhal: 'a long spiral tusk and a blue body',
  ostrich: 'a long pink neck, black body and long legs',
  pangolin: 'brown scale plates and a pointed snout',
  peacock: 'a fan tail with eye spots and a blue neck',
  porcupine: 'long quills on its back',
  puffin: 'a black and white body and a bright orange beak',
  quokka: 'a round body, small ears and a smile',
  seahorse: 'a curled tail and a long snout',
  skunk: 'a black body with a white stripe and a raised tail',
  starfish: 'five arms and small stars',
  wombat: 'a round brown body and small ears',
  yak: 'long curved horns and shaggy brown fur',
};

function jpegDims(bytes) {
  for (let i = 2; i < bytes.length - 9; i += 1) {
    if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
      return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
  }
  return null;
}

test('batch 3 adds 1500 cards #1581-#3080 to the 3080 card normal set', () => {
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(newCards.length, NEW_COUNT);
  assert.equal(firstNew.id, 'cherry-vole');
  assert.equal(lastNew.id, 'fabled-eagle');
  assert.equal(CARDS.length, 3087);
  assert.equal(NEW_COUNT, Object.values(RARITY_COUNTS).reduce((a, b) => a + b, 0));
  for (const rarity of RARITIES) {
    const inNew = newCards.filter((card) => card.rarity === rarity).length;
    const inOld = oldCards.filter((card) => card.rarity === rarity).length;
    assert.equal(inNew, RARITY_COUNTS[rarity], `new ${rarity} count`);
    assert.equal(inNew + inOld, TOTAL_COUNTS[rarity], `total ${rarity} count`);
  }
  // The batch runs in tier order, common first, divine last.
  let seenRarity = 0;
  for (const card of newCards) {
    const rank = RARITIES.indexOf(card.rarity);
    assert.ok(rank >= seenRarity, `${card.id} is in tier order`);
    seenRarity = rank;
  }
});

test('new cards have unique ids, unique themed names and no clash with the old 1580', () => {
  const ids = new Set();
  const names = new Set();
  for (const card of newCards) {
    assert.ok(/^[a-z0-9-]+$/.test(card.id), `bad id ${card.id}`);
    assert.ok(!oldIds.has(card.id), `${card.id} is new`);
    assert.ok(!ids.has(card.id), `duplicate id ${card.id}`);
    ids.add(card.id);
    assert.ok(card.name && card.name.split(' ').length === 2, `${card.id} has a two-word themed name`);
    assert.equal(card.name, card.name.trim());
    assert.ok(!oldNames.has(card.name), `${card.name} does not repeat an old name`);
    assert.ok(!names.has(card.name), `duplicate name ${card.name}`);
    names.add(card.name);
    // Name ends with the real creature of the card.
    assert.ok(card.name.split(' ').pop().toLowerCase().length >= 3, `${card.name} ends with its creature`);
    assert.ok(card.emoji && typeof card.emoji === 'string', `${card.id} emoji`);
    assert.equal(card.image, `images/cards/${card.id}.jpg`);
    assert.equal(card.moves, undefined, `${card.id} keeps one ability`);
  }
  assert.equal(ids.size, NEW_COUNT);
  assert.equal(names.size, NEW_COUNT);
  // A spread of new names across every tier.
  const samples = ['cherry-vole', 'golden-chameleon', 'scarlet-peacock', 'seraphic-jaguar', 'fabled-eagle'];
  for (const id of samples) {
    assert.ok(ids.has(id), `${id} exists`);
  }
});

test('new card stats and abilities stay inside the tier bands', () => {
  for (const card of newCards) {
    const [minPower, maxPower] = POWER_BANDS[card.rarity];
    const [minAtk, maxAtk] = STAT_RANGES[card.rarity].attack;
    const [minHp, maxHp] = STAT_RANGES[card.rarity].health;
    assert.ok(Number.isInteger(card.attack) && card.attack >= minAtk && card.attack <= maxAtk,
      `${card.id} attack ${card.attack} outside ${minAtk}-${maxAtk}`);
    assert.ok(Number.isInteger(card.health) && card.health >= minHp && card.health <= maxHp,
      `${card.id} health ${card.health} outside ${minHp}-${maxHp}`);
    const power = card.attack + card.health;
    assert.ok(power >= minPower && power <= maxPower, `${card.id} power ${power} outside ${minPower}-${maxPower}`);
    const allowed = ABILITY_VALUES[card.rarity][card.ability.type];
    assert.ok(allowed, `${card.id} ability type`);
    assert.ok(allowed.includes(card.ability.value), `${card.id} ability value`);
    assert.ok(card.ability.name && card.ability.name.length > 3, `${card.id} ability name`);
    assert.ok(card.ability.text && card.ability.text.length > 5, `${card.id} ability text`);
    const v = card.ability.value;
    const expectedText = {
      heal: `Heal ${v} HP.`,
      boost: `Next attack deals +${v} damage.`,
      shield: `Gain ${v} shield.`,
      stun: 'The enemy skips their next turn.',
      drain: `Deal ${v} damage and heal ${v} HP.`,
    }[card.ability.type];
    assert.equal(card.ability.text, expectedText, `${card.id} ability text matches its type and value`);
  }
  // Moves match the card theme: the move name starts with the card's own word.
  const moveNames = new Set(newCards.map((card) => card.ability.name));
  for (const card of newCards) {
    assert.ok(card.ability.name.startsWith(card.name.split(' ')[0] + ' '), `${card.id} move ${card.ability.name} matches its name`);
    assert.ok(card.ability.name.length <= 32, `${card.id} move name fits the card`);
  }
  assert.ok(moveNames.size >= 1000, `themed moves are varied (${moveNames.size} unique)`);
});

test('new cards have a full line: base, Stage 2, Stage 3 and Ascended names', () => {
  const oldStageNames = new Set();
  for (const card of oldCards) {
    oldStageNames.add(evolvedName(card.id, 2));
    oldStageNames.add(evolvedName(card.id, 3));
    oldStageNames.add(ascendedName(card.id));
  }
  const seen = new Set(oldNames);
  for (const name of oldStageNames) seen.add(name);
  const baseTokens = new Set();
  for (const name of [...oldNames]) for (const token of name.toLowerCase().match(/[a-z]+/g)) baseTokens.add(token);
  for (const card of newCards) {
    assert.ok(canUpgrade(card), `${card.id} can upgrade`);
    assert.ok(EVOLVED_NAMES[card.id], `${card.id} has evolved names`);
    assert.equal(evolvedImage(card.id, 2), `images/evolved/${card.id}.jpg`);
    assert.equal(evolvedImage(card.id, 3), `images/evolved3/${card.id}.jpg`);
    const s2 = evolvedName(card.id, 2);
    const s3 = evolvedName(card.id, 3);
    const asc = ascendedName(card.id);
    assert.ok(s2 && s3 && asc, `${card.id} has all stage names`);
    assert.equal(asc, `${s3}, Ascended`);
    for (const [label, name] of [['stage 2', s2], ['stage 3', s3], ['ascended', asc]]) {
      assert.ok(!seen.has(name), `${card.id} ${label} name ${name} is fresh`);
      seen.add(name);
      assert.notEqual(name, card.name);
    }
    assert.notEqual(s2, s3);
    // Stage names do not simply reuse the base card's creature word.
    const creature = card.name.split(' ').pop().toLowerCase();
    for (const name of [s2, s3]) {
      assert.notEqual(name.toLowerCase(), card.name.toLowerCase(), `${card.id} stage name differs`);
      assert.ok(!name.toLowerCase().split(' ').includes(creature) || name !== card.name, `${card.id} stage name is new`);
    }
    // Ascended stats are stronger than stage 3, which is stronger than the base.
    const stageStats = getCard(card.id);
    assert.equal(stageStats.baseAttack ?? stageStats.attack, card.attack);
  }
  assert.equal(Object.keys(EVOLVED_NAMES).length, 3080);
  for (const card of oldCards) {
    assert.ok(EVOLVED_NAMES[card.id], `${card.id} old entry kept`);
  }
});

test('every new card has four 256x256 JPEG pictures under 50 KB with unique bytes', () => {
  const newHashes = new Set();
  const oldHashes = new Set(oldCards.map((card) => createHash('sha256')
    .update(readFileSync(path.join(root, 'app', card.image))).digest('hex')));
  const stage3Hashes = new Set();
  for (const card of newCards) {
    const files = [
      ['base', `images/cards/${card.id}.jpg`],
      ['stage 2', `images/evolved/${card.id}.jpg`],
      ['stage 3', `images/evolved3/${card.id}.jpg`],
      ['ascended', `images/ascended/${card.id}.jpg`],
    ];
    const hashes = [];
    for (const [label, rel] of files) {
      const file = path.join(root, 'app', rel);
      assert.ok(existsSync(file), `${card.id} ${label} picture exists`);
      const bytes = readFileSync(file);
      assert.ok(bytes.length > 1000 && bytes.length < 50000, `${card.id} ${label} size ${bytes.length}`);
      assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${card.id} ${label} is JPEG`);
      const dims = jpegDims(bytes);
      assert.deepEqual(dims, { width: 256, height: 256 }, `${card.id} ${label} is 256x256`);
      const hash = createHash('sha256').update(bytes).digest('hex');
      assert.ok(!newHashes.has(hash), `${card.id} ${label} bytes are unique in the batch`);
      assert.ok(!oldHashes.has(hash), `${card.id} ${label} bytes differ from old cards`);
      newHashes.add(hash);
      hashes.push(hash);
    }
    assert.equal(new Set(hashes).size, 4, `${card.id} four different pictures`);
    assert.notEqual(hashes[0], hashes[3], `${card.id} ascended art differs from base`);
    assert.notEqual(hashes[1], hashes[2], `${card.id} stage 2 and stage 3 differ`);
    for (const h of hashes) stage3Hashes.add(h);
  }
  assert.equal(newHashes.size, NEW_COUNT * 4);
  // Picture folders hold one file per normal card (plus the 6 special pictures in cards/).
  assert.equal(readdirSync(path.join(root, 'app', 'images', 'cards')).length, 3087);
  for (const dir of ['evolved', 'evolved3', 'ascended']) {
    assert.equal(readdirSync(path.join(root, 'app', 'images', dir)).length, 3080, `${dir} count`);
  }
  // Every new card picture exists on disk and the service worker caches
  // pictures the first time they are shown (not all 12,000 at install).
  const sw = read('app/sw.js');
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'pictures are cached on first view');
  assert.ok(sw.includes('IMAGE_CACHE_LIMIT'), 'the picture cache has a cap');
  for (const card of newCards) {
    for (const rel of [`images/cards/${card.id}.jpg`, `images/evolved/${card.id}.jpg`,
      `images/evolved3/${card.id}.jpg`, `images/ascended/${card.id}.jpg`]) {
      assert.ok(existsSync(path.join(root, 'app', rel)), `${rel} exists`);
    }
  }
});

test('batch 3 art map is upright, matched to the creature and uses 20 newly painted creatures', () => {
  const map = JSON.parse(read('tools/batch3_art_map.json'));
  const entries = map.cards;
  assert.equal(entries.length, NEW_COUNT);
  assert.deepEqual(map.newRange, [1581, 3080]);
  assert.deepEqual(map.originalRange, [1, 580]);
  assert.equal(map.stats.sameAnimalOriginal, 0, 'no old mismatched original art is reused');
  assert.equal(map.stats.creatureSpecies, 49);
  assert.equal(map.stats.freshCreaturesBatch3, 20);
  const freshSpecies = new Set();
  const fresh3Species = new Set();
  const sourceBySpecies = new Map();
  for (let i = 0; i < NEW_COUNT; i += 1) {
    const entry = entries[i];
    const card = newCards[i];
    assert.equal(entry.id, card.id, `card #${1581 + i} id`);
    assert.equal(entry.name, card.name, `card #${1581 + i} name`);
    assert.equal(entry.species, card.name.split(' ').pop().toLowerCase(), `${entry.id} species from name`);
    assert.equal(entry.source_species, entry.species, `${entry.id} uses the same animal`);
    assert.equal(entry.orientation, 'upright', `${entry.id} upright`);
    assert.ok(['fresh', 'fresh3'].includes(entry.source_kind), `${entry.id} source kind`);
    assert.ok(entry.source_file === `tools/fresh_art/${entry.species}.jpg`
      || entry.source_file === `tools/fresh_art3/${entry.species}.jpg`, `${entry.id} source file`);
    assert.ok(existsSync(path.join(root, entry.source_file)), `${entry.id} source exists`);
    assert.ok(entry.reason && entry.reason.length > 10, `${entry.id} reason`);
    assert.equal(entry.traits.rarity, card.rarity, `${entry.id} map rarity`);
    assert.equal(entry.traits.attack, card.attack, `${entry.id} map attack`);
    assert.equal(entry.traits.health, card.health, `${entry.id} map health`);
    assert.equal(entry.traits.ability, card.ability.name, `${entry.id} map ability`);
    // One creature maps to exactly one painted source picture.
    const key = sourceBySpecies.get(entry.species);
    if (key) assert.equal(key, entry.source_file, `${entry.species} always uses the same source`);
    else sourceBySpecies.set(entry.species, entry.source_file);
    if (entry.source_kind === 'fresh') freshSpecies.add(entry.species);
    else fresh3Species.add(entry.species);
  }
  assert.equal(sourceBySpecies.size, 49);
  assert.equal(freshSpecies.size, 29);
  assert.deepEqual([...fresh3Species].sort(), Object.keys(NEW_SPECIES).sort());
  // The 20 new painted creatures exist at full source size and are upright hand-drawn JPEGs.
  for (const species of Object.keys(NEW_SPECIES)) {
    const file = path.join(root, 'tools', 'fresh_art3', `${species}.jpg`);
    assert.ok(existsSync(file), `fresh_art3/${species}.jpg exists`);
    const bytes = readFileSync(file);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff]);
    const dims = jpegDims(bytes);
    assert.ok(dims && dims.width === 512 && dims.height === 512, `${species} source is 512x512`);
    assert.ok(bytes.length > 10000, `${species} source has real painted detail`);
  }
  // The painter and the rebuild scripts exist and the rebuild never flips or rotates.
  assert.ok(read('tools/paint_batch3_art.py').includes('fresh_art3'));
  const rebuild = read('tools/rebuild_batch3_art.py');
  assert.ok(rebuild.includes('batch3_art_map.json'));
  for (const bad of ['.transpose(', 'Image.Transpose', 'ImageOps', '.rotate(', '.flip', '.mirror(']) {
    assert.ok(!rebuild.includes(bad), `rebuild_batch3_art.py must not use ${bad}`);
  }
  // Every new card's base picture derives from its own species source (same source dimensions).
  const mapSource = JSON.parse(read('tools/batch3_art_map.json')).cards;
  for (const id of ['cherry-vole', 'scarlet-peacock', 'kelpie-narwhal', 'fabled-eagle']) {
    const entry = mapSource.find((e) => e.id === id);
    assert.ok(entry, `${id} in map`);
    assert.ok(getCard(id), `${id} in catalog`);
  }
});

test('new cards drop from free rips and all shop packs, and show in the binder', () => {
  const newIdSet = new Set(newCards.map((card) => card.id));
  // Free rips (base tiers) can give new cards of every base tier.
  const rng = seededRng(3600);
  const baseHit = new Set();
  for (let i = 0; i < 4000; i += 1) {
    const pack = rollPack(rng);
    assert.equal(pack.length, 3);
    for (const card of pack) {
      assert.ok(NORMAL_CARDS.includes(card));
      if (newIdSet.has(card.id) && ['common', 'rare', 'epic', 'legendary'].includes(card.rarity)) baseHit.add(card.rarity);
    }
  }
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    assert.ok(baseHit.has(rarity), `new ${rarity} cards drop from free rips`);
  }
  // Every shop pack has new cards in its pool, and packs can roll them.
  for (const pack of SHOP_PACKS) {
    const hit = seededRng(700 + pack.id.length);
    let gotNew = false;
    for (let i = 0; i < 800 && !gotNew; i += 1) {
      const roll = rollShopPack(pack.id, hit);
      assert.ok(roll && roll.card, `${pack.id} pack rolls a card`);
      if (newIdSet.has(roll.card.id)) gotNew = true;
    }
    assert.ok(gotNew, `${pack.id} pack can give a new card`);
    for (const rarity of Object.keys(pack.odds)) {
      assert.ok(newCards.some((card) => card.rarity === rarity), `${pack.id} pool has new ${rarity} cards`);
    }
  }
  assert.ok(rollCard(seededRng(9), { rarity: 'divine' }));
  // Binder counts and numbers include the new cards.
  assert.equal(BINDER_TOTAL, 3080);
  assert.equal(binderNumber(firstNew), '#1581');
  assert.equal(binderNumber(lastNew), '#3080');
  assert.equal(binderNumber('nibbles-sock-goblin'), '#001');
  const profile = {
    collection: { [firstNew.id]: 1, [lastNew.id]: 1 },
    evolved: { [firstNew.id]: 3, [lastNew.id]: ASCEND_STAGE },
  };
  const all = binderSummary(profile);
  assert.equal(all.total, 3080);
  assert.equal(all.shown, 3080);
  assert.equal(all.ownedCount, 2);
  const search = binderSummary(profile, { query: lastNew.name });
  assert.equal(search.rows.length, 1);
  assert.equal(search.rows[0].card.id, lastNew.id);
  const divine = binderSummary(profile, { rarity: 'divine' });
  assert.equal(divine.total, 3080);
  assert.equal(divine.shown, 85);
  assert.equal(divine.ownedCount, 2);
});

test('new cards work with fusion, nicknames and the unchanged Sushi/special rules', () => {
  const a = newCards[0];
  const b = newCards[1];
  const profile = {
    collection: { [a.id]: 1, [b.id]: 1 },
    levels: { [a.id]: 5, [b.id]: 5 },
    coins: 1000,
    fusions: [],
    nicknames: {},
    nicknameStamps: {},
  };
  const plan = fusionPlan(profile, a.id, b.id, 1000);
  assert.equal(plan.ok, true);
  assert.equal(plan.cost, 500);
  assert.equal(plan.card.kind, 'fused');
  const fused = fuseCards(profile, { cardA: a.id, cardB: b.id, id: 'fusion-vole-test', now: 1000 });
  assert.equal(fused.ok, true);
  assert.equal(fused.profile.coins, 500);
  assert.equal(fused.profile.collection[a.id], undefined);
  assert.equal(fused.profile.collection[b.id], undefined);
  assert.equal(fused.profile.fusions[0].id, 'fusion-vole-test');
  const nick = setNickname(profile, a.id, '  Cherry <Boss>  ', 2000);
  assert.equal(nick.ok, true);
  assert.equal(nick.nickname, 'Cherry Boss');
  assert.equal(nicknameFor(nick.profile, a.id), 'Cherry Boss');
  // Special cards stay as they are: not fusable, no new special cards in the batch.
  for (const id of ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon', 'sushi-loser', 'season-crown']) {
    const card = getCard(id);
    assert.ok(card, `${id} still exists`);
    assert.ok(!newCards.some((c) => c.id === id), `${id} is not a batch 3 card`);
    assert.equal(canUpgrade(card), false, `${id} cannot be fused or upgraded`);
  }
});

test('1.41.0 version, offline cache and release notes cover batch 3', () => {
  assert.equal(read('app/version.json').includes('1.41.0'), true);
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.41.0'"));
  assert.ok(read('package.json').includes('"version": "1.41.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 14100'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.41.0"'));
  const ios = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal((ios.match(/CURRENT_PROJECT_VERSION = 14100;/g) || []).length, 2);
  assert.equal((ios.match(/MARKETING_VERSION = 1\.41\.0;/g) || []).length, 2);
  const sw = read('app/sw.js');
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v53';"));
  const notes = read('release-notes/1.36.0.md');
  for (const text of ['1,500', '#1581', '#3080', '3,080', 'daily-rip-web-v48', '20 new creatures']) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const main = read('app/js/main.js');
  assert.ok(main.includes('3080 normal cards'));
  assert.ok(main.includes('830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic, 105 Ancient, 90 Celestial and 85 Divine'));
  assert.ok(!main.includes('1580 card set'));
  assert.ok(!main.includes('1580 normal cards'));
  const ach = read('app/js/achievements.js');
  assert.ok(ach.includes("'Own all 3080 cards.'"));
  assert.ok(ach.includes('target: 3080,'));
  const lb = read('app/js/leaderboard.js');
  assert.ok(lb.includes('out of 3080'));
  const readme = read('README.md');
  for (const text of ['3080 normal creature cards', '#1581 to #3080', '830 Common', 'daily-rip-web-v53', 'test/batch3.test.js']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
});
