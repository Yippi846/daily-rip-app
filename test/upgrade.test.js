import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, getCard, SPECIAL_CARDS } from '../app/js/cards.js';
import { EVOLVED_NAMES } from '../app/js/evolved-names.js';
import { defaultProfile, normalizeProfile, mergeProfiles } from '../app/js/profile.js';
import {
  MAX_LEVEL,
  MAX_STAGE,
  EVOLVE_STAGES,
  EVOLVE_COPIES,
  EVOLVE_COST,
  EVOLVE_STAGE3_COST,
  EVOLVE_STAGE_GAIN,
  STAGE_GAINS,
  UPGRADE_COST,
  canUpgrade,
  cardProgress,
  effectiveCard,
  evolveCard,
  evolvedImage,
  evolvedName,
  normalizeStage,
  normalizeUpgrades,
  statsAt,
  upgradeCard,
  upgradeSpend,
} from '../app/js/upgrade.js';
import { createBattle, applyAction } from '../app/js/game.js';
import {
  getAccountProgress,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
} from '../app/js/online-core.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rich = (extra = {}) => ({ ...defaultProfile(), coins: 9999, coinsEarned: 9999, ...extra });
const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);
const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'];

test('all 3080 normal cards have 3 stages with unique fresh names and art; band cards and Sushi cannot evolve', () => {
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(EVOLVE_STAGES, 3);
  assert.equal(MAX_STAGE, 4);
  const baseNames = new Set(NORMAL_CARDS.map((card) => card.name.toLowerCase()));
  const stageNames = [];
  for (const card of NORMAL_CARDS) {
    assert.equal(canUpgrade(card), true, `${card.id} upgradable`);
    const names = EVOLVED_NAMES[card.id];
    assert.ok(names && names[2] && names[3], `${card.id} has stage 2 and 3 names`);
    for (const stage of [2, 3]) {
      const name = evolvedName(card.id, stage);
      assert.ok(name && typeof name === 'string', `${card.id} stage ${stage} name`);
      assert.notEqual(name, card.name, `${card.id} stage ${stage} name must change`);
      const nameTokens = name.toLowerCase().split(/\s+/);
      const baseTokens = new Set(card.name.toLowerCase().split(/\s+/));
      assert.ok(nameTokens.length >= 2, `${card.id} stage ${stage} name has at least two words`);
      assert.ok(nameTokens.every((token) => !baseTokens.has(token)), `${card.id} stage ${stage} name is a fresh creature name, not the base name with a suffix`);
      assert.ok(!name.toLowerCase().includes(card.name.toLowerCase()), `${card.id} stage ${stage} is not base name plus suffix`);
      assert.ok(!baseNames.has(name.toLowerCase()), `${card.id} stage ${stage} name is not a base card name`);
      const image = evolvedImage(card.id, stage);
      const dir = stage === 2 ? 'evolved' : 'evolved3';
      assert.equal(image, `images/${dir}/${card.id}.jpg`);
      const file = path.join(root, 'app', image);
      assert.ok(existsSync(file), `${card.id} stage ${stage} art missing`);
      const info = statSync(file);
      assert.ok(info.size > 1000 && info.size < 50000, `${card.id} stage ${stage} art size ${info.size}`);
      const head = readFileSync(file).subarray(0, 3);
      assert.deepEqual([...head], [0xff, 0xd8, 0xff], `${card.id} stage ${stage} not a JPEG`);
      stageNames.push(name.toLowerCase());
    }
    assert.notEqual(names[2], names[3], `${card.id} stage 2 and 3 names differ`);
  }
  assert.equal(Object.keys(EVOLVED_NAMES).length, 3080);
  assert.equal(stageNames.length, 6160);
  assert.equal(new Set(stageNames).size, 6160, 'all 6160 evolved names are unique');
  // No two evolved pictures share the same bytes.
  const hashes = new Set();
  for (const card of NORMAL_CARDS) {
    for (const stage of [2, 3]) {
      const bytes = readFileSync(path.join(root, 'app', evolvedImage(card.id, stage)));
      hashes.add(createHash('sha256').update(bytes).digest('hex'));
    }
  }
  assert.equal(hashes.size, 6160, 'all 6160 evolved pictures are unique');
  // Stage 2 and stage 3 pictures differ from the base picture.
  const baseHashes = new Set(
    NORMAL_CARDS.map((card) =>
      createHash('sha256').update(readFileSync(path.join(root, 'app', card.image))).digest('hex'),
    ),
  );
  for (const card of NORMAL_CARDS) {
    for (const stage of [2, 3]) {
      const h = createHash('sha256')
        .update(readFileSync(path.join(root, 'app', evolvedImage(card.id, stage))))
        .digest('hex');
      assert.ok(!baseHashes.has(h), `${card.id} stage ${stage} must differ from base art`);
    }
  }
  for (const card of SPECIAL_CARDS) {
    assert.equal(canUpgrade(card), false, `${card.id} is untouchable`);
    assert.equal(EVOLVED_NAMES[card.id], undefined);
    assert.equal(card.attack, 3939);
    assert.equal(card.health, 3939);
    assert.equal(upgradeCard(rich(), card.id).error, 'cannot_upgrade');
    assert.equal(evolveCard(rich(), card.id).error, 'cannot_evolve');
  }
  assert.equal(canUpgrade(getCard('sushi-loser')), false);
  assert.equal(evolveCard(rich({ collection: { 'sushi-loser': 3 } }), 'sushi-loser').error, 'cannot_evolve');
  assert.equal(EVOLVE_COPIES, 3);
  assert.equal(EVOLVE_STAGE_GAIN, 4);
  assert.deepEqual(STAGE_GAINS[2], { attack: 4, health: 4 });
  assert.deepEqual(STAGE_GAINS[3], { attack: 8, health: 8 });
});

test('stage numbers in saves are cleaned: bad values and special cards are dropped, old true counts as stage 2', () => {
  const card = NORMAL_CARDS[0];
  assert.equal(normalizeStage(true), 2);
  assert.equal(normalizeStage(2), 2);
  assert.equal(normalizeStage(3), 3);
  assert.equal(normalizeStage(4), 4);
  assert.equal(normalizeStage(5), 4);
  assert.equal(normalizeStage(0), 1);
  assert.equal(normalizeStage('x'), 1);
  assert.equal(normalizeStage(null), 1);
  const cleaned = normalizeUpgrades(
    { [card.id]: 3, 'freddie-mercury': 3 },
    { [card.id]: 3, 'freddie-mercury': 3, 'sushi-loser': 3, 'fake-card': 2 },
  );
  assert.equal(cleaned.evolved[card.id], 3);
  assert.equal(cleaned.levels[card.id], 3);
  assert.equal(cleaned.evolved['freddie-mercury'], undefined);
  assert.equal(cleaned.evolved['sushi-loser'], undefined);
  assert.equal(cleaned.evolved['fake-card'], undefined);
  const old = normalizeProfile({ ...defaultProfile(), evolved: { [card.id]: true } });
  assert.equal(old.evolved[card.id], 2, 'old evolved:true saves load as stage 2');
});

test('stage costs and stat gains match the chosen rules', () => {
  for (const rarity of RARITIES) {
    const card = NORMAL_CARDS.find((c) => c.rarity === rarity);
    assert.ok(card);
    // Stage 1 -> 2 costs EVOLVE_COST, stage 2 -> 3 costs EVOLVE_STAGE3_COST (double).
    assert.equal(EVOLVE_COST[rarity] * 2, EVOLVE_STAGE3_COST[rarity]);
    const start = normalizeProfile(rich({ collection: { [card.id]: 3 } }));
    const i1 = cardProgress(start, card.id);
    assert.equal(i1.stage, 1);
    assert.equal(i1.evolveCost, EVOLVE_COST[rarity]);
    assert.equal(i1.evolveName, evolvedName(card.id, 2));
    const e1 = evolveCard(start, card.id);
    assert.equal(e1.ok, true);
    assert.equal(e1.cost, EVOLVE_COST[rarity]);
    assert.equal(e1.stage, 2);
    assert.equal(e1.name, evolvedName(card.id, 2));
    assert.equal(e1.attack, card.attack + STAGE_GAINS[2].attack);
    assert.equal(e1.health, card.health + STAGE_GAINS[2].health);
    const p2 = { ...e1.profile, collection: { ...e1.profile.collection, [card.id]: 3 } };
    const i2 = cardProgress(p2, card.id);
    assert.equal(i2.stage, 2);
    assert.equal(i2.evolveCost, EVOLVE_STAGE3_COST[rarity]);
    assert.equal(i2.evolveName, evolvedName(card.id, 3));
    const e2 = evolveCard(p2, card.id);
    assert.equal(e2.ok, true);
    assert.equal(e2.cost, EVOLVE_STAGE3_COST[rarity]);
    assert.equal(e2.stage, 3);
    assert.equal(e2.name, evolvedName(card.id, 3));
    assert.equal(e2.attack, card.attack + STAGE_GAINS[3].attack);
    assert.equal(e2.health, card.health + STAGE_GAINS[3].health);
    assert.equal(e2.profile.coins, 9999 - EVOLVE_COST[rarity] - EVOLVE_STAGE3_COST[rarity]);
    const i3 = cardProgress(e2.profile, card.id);
    assert.equal(i3.stage, 3);
    assert.equal(i3.evolveCost, null);
    assert.equal(i3.nextStage, null);
    assert.equal(i3.ascendCost, { common: 200, rare: 300, epic: 400, legendary: 600, mythic: 1500, ancient: 2200, celestial: 3000, divine: 4500 }[rarity]);
    assert.equal(i3.image, `images/evolved3/${card.id}.jpg`);
    assert.equal(evolveCard({ ...e2.profile, collection: { [card.id]: 3 } }, card.id).error, 'max_stage');
  }
  // Leveling still adds +1 attack / +1 health per level at every stage.
  const card = getCard('nibbles-sock-goblin');
  for (const stage of [1, 2, 3]) {
    for (const level of [1, 3, MAX_LEVEL]) {
      const s = statsAt(card, level, stage);
      assert.equal(s.attack, card.attack + (level - 1) + (stage - 1) * 4);
      assert.equal(s.health, card.health + (level - 1) + (stage - 1) * 4);
    }
    assert.deepEqual(statsAt(card, 1, true), statsAt(card, 1, 2));
  }
});

test('level costs and growth match the chosen rules', () => {
  const card = getCard('nibbles-sock-goblin'); // common
  let profile = rich({ collection: { [card.id]: EVOLVE_COPIES } });
  let expectedCoins = 9999;
  for (let level = 1; level < MAX_LEVEL; level += 1) {
    const info = cardProgress(profile, card.id);
    assert.equal(info.level, level);
    assert.equal(info.stage, 1);
    assert.equal(info.attack, card.attack + level - 1);
    assert.equal(info.health, card.health + level - 1);
    assert.equal(info.upgradeCost, UPGRADE_COST.common * level);
    const out = upgradeCard(profile, card.id);
    assert.equal(out.ok, true);
    expectedCoins -= UPGRADE_COST.common * level;
    assert.equal(out.profile.coins, expectedCoins);
    assert.equal(out.profile.coinsSpent, 9999 - expectedCoins);
    profile = out.profile;
  }
  assert.equal(upgradeCard(profile, card.id).error, 'max_level');
  assert.equal(cardProgress(profile, card.id).upgradeCost, null);
  const out = evolveCard(profile, card.id);
  assert.equal(out.ok, true);
  assert.equal(out.level, MAX_LEVEL, 'level is kept');
  const info = cardProgress(out.profile, card.id);
  assert.equal(info.stage, 2);
  assert.equal(info.evolved, true);
  assert.equal(info.name, evolvedName(card.id, 2));
  assert.equal(info.attack, card.attack + (MAX_LEVEL - 1) + 4);
  assert.equal(info.health, card.health + (MAX_LEVEL - 1) + 4);
  const eff = effectiveCard(out.profile, card.id);
  assert.equal(eff.name, evolvedName(card.id, 2));
  assert.equal(eff.stage, 2);
  assert.equal(eff.ability.name, card.ability.name);
  assert.equal(eff.moves, card.moves);
  assert.equal(eff.attack, info.attack);
  assert.equal(eff.health, info.health);
});

test('3 copies and coins evolve stage 1 to 2 and stage 2 to 3 at any level; each step turns 3 copies into 1 card', () => {
  const card = getCard('nibbles-sock-goblin'); // common: 80 then 160 coins
  let profile = normalizeProfile(
    rich({ coins: 500, coinsEarned: 500, collection: { [card.id]: 3 } }),
  );
  const before = cardProgress(profile, card.id);
  assert.equal(before.level, 1, 'level 5 is not needed');
  assert.equal(before.stage, 1);
  assert.equal(before.canEvolve, true);
  assert.equal(before.evolveCost, 80);

  const out1 = evolveCard(profile, card.id);
  assert.equal(out1.ok, true);
  assert.equal(out1.cost, 80);
  assert.equal(out1.stage, 2);
  assert.equal(out1.name, evolvedName(card.id, 2));
  assert.equal(out1.copies, 1, '3 copies become 1 stage 2 card');
  assert.equal(out1.profile.coins, 420);
  assert.equal(out1.profile.coinsSpent, 80);
  assert.equal(out1.profile.collection[card.id], 1);
  assert.equal(out1.profile.evolved[card.id], 2);

  // Stage 2 -> 3 needs 3 copies of the stage 2 card.
  const short2 = evolveCard(out1.profile, card.id);
  assert.equal(short2.ok, false);
  assert.equal(short2.error, 'not_enough_copies');
  assert.equal(short2.needed, 2);
  assert.equal(short2.stage, 2);
  assert.equal(short2.cost, 160);
  profile = { ...out1.profile, collection: { ...out1.profile.collection, [card.id]: 3 } };
  const mid = cardProgress(profile, card.id);
  assert.equal(mid.stage, 2);
  assert.equal(mid.name, evolvedName(card.id, 2));
  assert.equal(mid.attack, card.attack + 4);
  assert.equal(mid.health, card.health + 4);
  assert.equal(mid.evolveCost, 160);
  assert.equal(mid.evolveName, evolvedName(card.id, 3));
  assert.equal(mid.image, `images/evolved/${card.id}.jpg`);

  const out2 = evolveCard(profile, card.id);
  assert.equal(out2.ok, true);
  assert.equal(out2.cost, 160);
  assert.equal(out2.stage, 3);
  assert.equal(out2.name, evolvedName(card.id, 3));
  assert.equal(out2.copies, 1, '3 copies become 1 stage 3 card');
  assert.equal(out2.profile.coins, 260);
  assert.equal(out2.profile.coinsSpent, 240);
  assert.equal(out2.profile.collection[card.id], 1);
  assert.equal(out2.profile.evolved[card.id], 3);

  const info = cardProgress(out2.profile, card.id);
  assert.equal(info.stage, 3);
  assert.equal(info.level, 1);
  assert.equal(info.evolved, true);
  assert.equal(info.copies, 1);
  assert.equal(info.attack, card.attack + 8);
  assert.equal(info.health, card.health + 8);
  assert.equal(info.image, `images/evolved3/${card.id}.jpg`);
  assert.equal(info.name, evolvedName(card.id, 3));
  const eff = effectiveCard(out2.profile, card.id);
  assert.equal(eff.stage, 3);
  assert.equal(eff.evolved, true);
  assert.equal(eff.name, evolvedName(card.id, 3));
  assert.equal(eff.image, `images/evolved3/${card.id}.jpg`);
  assert.equal(eff.attack, card.attack + 8);
  assert.equal(eff.health, card.health + 8);
  assert.equal(eff.ability.name, card.ability.name);
  assert.equal(eff.moves, card.moves);

  // A mixed level mix keeps the highest level of the copies (the card level).
  const high = normalizeProfile(
    rich({ collection: { [card.id]: 3 }, levels: { [card.id]: 4 } }),
  );
  const outHigh = evolveCard(high, card.id);
  assert.equal(outHigh.ok, true);
  assert.equal(outHigh.level, 4);
  const highInfo = cardProgress(outHigh.profile, card.id);
  assert.equal(highInfo.level, 4);
  assert.equal(highInfo.attack, card.attack + 3 + 4);
  assert.equal(highInfo.health, card.health + 3 + 4);

  // A stage 3 card below level 5 stays below level 5 after loading a save.
  const saved = normalizeProfile(JSON.parse(JSON.stringify(out2.profile)));
  assert.equal(saved.evolved[card.id], 3);
  assert.equal(saved.levels[card.id], 1);
  assert.equal(saved.collection[card.id], 1);
  assert.equal(cardProgress(saved, card.id).stage, 3);
  assert.equal(cardProgress(saved, card.id).level, 1);
});

test('evolve needs 3 copies and enough coins at every stage; upgrade needs enough coins', () => {
  const card = NORMAL_CARDS.find((c) => c.rarity === 'legendary');
  const poor = { ...defaultProfile(), coins: 1, coinsEarned: 1 };

  // Stage 1 -> 2: short copies.
  const twoCopies = rich({ collection: { [card.id]: 2 } });
  assert.equal(cardProgress(twoCopies, card.id).canEvolve, false);
  assert.equal(cardProgress(twoCopies, card.id).copiesNeeded, 1);
  const short = evolveCard(twoCopies, card.id);
  assert.equal(short.ok, false);
  assert.equal(short.error, 'not_enough_copies');
  assert.equal(short.needed, 1);
  assert.equal(short.copies, 2);
  assert.equal(evolveCard(poor, card.id).error, 'not_enough_copies');

  // Stage 1 -> 2: short coins.
  const threeCopies = rich({ collection: { [card.id]: 3 } });
  const low = { ...threeCopies, coins: EVOLVE_COST.legendary - 1 };
  const noCoins = evolveCard(low, card.id);
  assert.equal(noCoins.ok, false);
  assert.equal(noCoins.error, 'not_enough_coins');
  assert.equal(noCoins.cost, EVOLVE_COST.legendary);
  assert.equal(noCoins.stage, 1);
  assert.equal(low.collection[card.id], 3, 'copies stay when coins are short');
  assert.equal(low.evolved[card.id], undefined);

  // Stage 2 -> 3: short copies.
  const stage2Two = rich({ collection: { [card.id]: 2 }, evolved: { [card.id]: 2 } });
  assert.equal(cardProgress(stage2Two, card.id).canEvolve, false);
  assert.equal(cardProgress(stage2Two, card.id).copiesNeeded, 1);
  const short23 = evolveCard(stage2Two, card.id);
  assert.equal(short23.ok, false);
  assert.equal(short23.error, 'not_enough_copies');
  assert.equal(short23.needed, 1);
  assert.equal(short23.stage, 2);
  assert.equal(short23.cost, EVOLVE_STAGE3_COST.legendary);
  assert.equal(short23.profile, undefined);

  // Stage 2 -> 3: short coins.
  const stage2Three = rich({ collection: { [card.id]: 3 }, evolved: { [card.id]: 2 } });
  const low2 = { ...stage2Three, coins: EVOLVE_STAGE3_COST.legendary - 1 };
  const noCoins23 = evolveCard(low2, card.id);
  assert.equal(noCoins23.ok, false);
  assert.equal(noCoins23.error, 'not_enough_coins');
  assert.equal(noCoins23.cost, EVOLVE_STAGE3_COST.legendary);
  assert.equal(noCoins23.stage, 2);
  assert.equal(noCoins23.nextStage, 3);
  assert.equal(low2.collection[card.id], 3, 'copies stay when coins are short');
  assert.equal(low2.evolved[card.id], 2, 'stage stays the same when coins are short');
  assert.equal(cardProgress(low2, card.id).stage, 2);

  assert.equal(upgradeCard(poor, card.id).error, 'not_enough_coins');

  // Total cost to level 5 for each rarity: base * (1 + 2 + 3 + 4) = base * 10.
  for (const rarity of RARITIES) {
    const sample = NORMAL_CARDS.find((c) => c.rarity === rarity);
    assert.equal(upgradeSpend({ levels: { [sample.id]: 5 }, evolved: {} }), UPGRADE_COST[rarity] * 10);
    assert.equal(upgradeSpend({ levels: { [sample.id]: 5 }, evolved: { [sample.id]: 2 } }), UPGRADE_COST[rarity] * 10 + EVOLVE_COST[rarity]);
    assert.equal(upgradeSpend({ levels: {}, evolved: { [sample.id]: 3 } }), EVOLVE_COST[rarity] + EVOLVE_STAGE3_COST[rarity]);
    assert.equal(upgradeSpend({ levels: {}, evolved: { [sample.id]: true } }), EVOLVE_COST[rarity], 'old true costs the stage 2 price');
  }
});

test('stage 3 stats stay in balance, keep rarity order and stage 3 battles last 3 to 9 turns', () => {
  // Base bands: common 22-28 (new #581-#830 at 27-28), rare 29-33 (new #831-#1080 at 31-33),
  // epic 34-35, legendary 40-42, mythic 46-48, ancient 52-54, celestial 58-60, divine 64-66.
  const band = { common: [22, 28], rare: [29, 33], epic: [34, 35], legendary: [40, 42], mythic: [46, 48], ancient: [52, 54], celestial: [58, 60], divine: [64, 66] };
  const avg = {};
  for (const stage of [1, 2, 3]) {
    for (const rarity of RARITIES) {
      const list = NORMAL_CARDS.filter((c) => c.rarity === rarity);
      let sum = 0;
      for (const card of list) {
        const s = statsAt(card, 1, stage);
        const gain = (stage - 1) * 8;
        const [min, max] = band[rarity];
        const power = s.attack + s.health;
        assert.equal(power, card.attack + card.health + gain, `${card.id} stage ${stage} power`);
        assert.ok(power >= min + gain && power <= max + gain, `${card.id} stage ${stage} out of band`);
        assert.equal(s.attack, card.attack + (stage - 1) * 4, `${card.id} stage ${stage} attack`);
        assert.equal(s.health, card.health + (stage - 1) * 4, `${card.id} stage ${stage} health`);
        sum += power;
      }
      avg[`${stage}-${rarity}`] = sum / list.length;
      if (stage > 1) {
        assert.ok(avg[`${stage}-${rarity}`] > avg[`${stage - 1}-${rarity}`], `${rarity} grows at stage ${stage}`);
      }
    }
    assert.ok(avg[`${stage}-common`] < avg[`${stage}-rare`]);
    assert.ok(avg[`${stage}-rare`] < avg[`${stage}-epic`]);
    assert.ok(avg[`${stage}-epic`] < avg[`${stage}-legendary`]);
    assert.ok(avg[`${stage}-legendary`] < avg[`${stage}-mythic`]);
    assert.ok(avg[`${stage}-mythic`] < avg[`${stage}-ancient`]);
    assert.ok(avg[`${stage}-ancient`] < avg[`${stage}-celestial`]);
    assert.ok(avg[`${stage}-celestial`] < avg[`${stage}-divine`]);
  }
  // Every stage 3 card has more health than the highest stage 3 attack, so a
  // stage 3 battle cannot end in one hit.
  let maxAtk = 0;
  let minHp = Infinity;
  let minAtk = Infinity;
  let maxHp = 0;
  for (const card of NORMAL_CARDS) {
    const s = statsAt(card, 1, 3);
    maxAtk = Math.max(maxAtk, s.attack);
    minHp = Math.min(minHp, s.health);
    minAtk = Math.min(minAtk, s.attack);
    maxHp = Math.max(maxHp, s.health);
  }
  assert.ok(minHp > maxAtk, `stage 3 lowest health ${minHp} > highest attack ${maxAtk}`);
  // Fastest stage 3 battle needs at least 2 hits (3 turns). Slowest takes at most 9 turns.
  assert.ok(Math.ceil(minHp / maxAtk) >= 2, 'fastest stage 3 kill is 2 hits');
  assert.ok(2 * Math.ceil(maxHp / minAtk) - 1 <= 9, `slowest stage 3 battle <= 9 turns (${2 * Math.ceil(maxHp / minAtk) - 1})`);
  const play = (aCard, bCard) => {
    const a = { ...aCard, ...statsAt(aCard, 1, 3), stage: 3, evolved: true };
    const b = { ...bCard, ...statsAt(bCard, 1, 3), stage: 3, evolved: true };
    const battle = createBattle({
      id: 'b-stage3',
      challenger: { userId: 'a', name: 'A', card: a },
      opponent: { userId: 'b', name: 'B', card: b },
      now: new Date('2026-03-10T12:00:00Z'),
    });
    let guard = 0;
    while (battle.status === 'active' && guard < 60) {
      guard += 1;
      applyAction(battle, battle.turn, 'attack');
    }
    return battle;
  };
  const strongest = NORMAL_CARDS.reduce((best, c) => (statsAt(c, 1, 3).attack > statsAt(best, 1, 3).attack ? c : best));
  const weakest = NORMAL_CARDS.reduce((best, c) => (statsAt(c, 1, 3).attack < statsAt(best, 1, 3).attack ? c : best));
  const mostHp = NORMAL_CARDS.reduce((best, c) => (statsAt(c, 1, 3).health > statsAt(best, 1, 3).health ? c : best));
  const leastHp = NORMAL_CARDS.reduce((best, c) => (statsAt(c, 1, 3).health < statsAt(best, 1, 3).health ? c : best));
  const fast = play(strongest, leastHp);
  assert.equal(fast.status, 'finished');
  assert.ok(fast.turns >= 3, `fastest stage 3 battle ${fast.turns} turns >= 3`);
  const slow = play(weakest, mostHp);
  assert.equal(slow.status, 'finished');
  assert.ok(slow.turns <= 9, `slowest stage 3 battle ${slow.turns} turns <= 9`);
  // A spread of stage 3 matchups across rarities stays in 3 to 9 turns.
  const rng = seededRng(4242);
  for (let i = 0; i < 80; i += 1) {
    const a = NORMAL_CARDS[Math.floor(rng() * NORMAL_CARDS.length)];
    const b = NORMAL_CARDS[Math.floor(rng() * NORMAL_CARDS.length)];
    const battle = play(a, b);
    assert.equal(battle.status, 'finished');
    assert.ok(battle.turns >= 3 && battle.turns <= 9, `${a.id} vs ${b.id} stage 3 took ${battle.turns} turns`);
  }
});

test('upgrades and evolutions save, reconcile and merge across devices and stages', () => {
  const card = NORMAL_CARDS[0];
  let a = rich({ collection: { [card.id]: 3 } });
  for (let i = 1; i < MAX_LEVEL; i += 1) a = upgradeCard(a, card.id).profile;
  a = evolveCard(a, card.id).profile;
  a = { ...a, collection: { ...a.collection, [card.id]: 3 } };
  a = evolveCard(a, card.id).profile;
  const saved = normalizeProfile(JSON.parse(JSON.stringify(a)));
  assert.equal(saved.levels[card.id], MAX_LEVEL);
  assert.equal(saved.evolved[card.id], 3);
  assert.equal(saved.collection[card.id], 1);
  assert.equal(saved.coins, a.coins);

  // Offline edit: levels without coinsSpent must not create free coins.
  const forged = normalizeProfile({ ...defaultProfile(), coins: 0, coinsEarned: 0, coinsSpent: 0, levels: { [card.id]: MAX_LEVEL } });
  assert.equal(forged.coins, 0);
  assert.ok(forged.coinsSpent >= upgradeSpend(forged));

  // Two devices upgraded different cards; merge keeps both and pays for both.
  const base = { ...defaultProfile(), coins: 1000, coinsEarned: 1000 };
  const c1 = NORMAL_CARDS[0];
  const c2 = NORMAL_CARDS[1];
  const left = upgradeCard(base, c1.id).profile;
  const right = upgradeCard(base, c2.id).profile;
  const merged = mergeProfiles(left, right);
  assert.equal(merged.levels[c1.id], 2);
  assert.equal(merged.levels[c2.id], 2);
  assert.ok(merged.coins <= 1000 - upgradeSpend(merged));
  assert.equal(merged.coins, merged.coinsEarned - merged.coinsSpent);
  assert.ok(merged.coinsEarned >= upgradeSpend(merged));

  // Stage 3 save merged with an older stage 1 save keeps stage 3 and its copies.
  const older = rich({ collection: { [c1.id]: 3 } });
  const both = mergeProfiles(a, older);
  assert.equal(both.evolved[c1.id], 3);
  assert.equal(both.collection[c1.id], 1, 'an older save with 3 copies does not give back copies spent evolving');
  // Stage 3 merged with stage 2 keeps stage 3 and pays for both steps.
  const stage2 = { ...rich({ collection: { [c1.id]: 3 } }), evolved: { [c1.id]: 2 } };
  const merged23 = mergeProfiles(stage2, older);
  assert.equal(merged23.evolved[c1.id], 2);
  const s3 = { ...rich({ collection: { [c1.id]: 1 } }), evolved: { [c1.id]: 3 } };
  const m3 = mergeProfiles(s3, stage2);
  assert.equal(m3.evolved[c1.id], 3);
  assert.equal(m3.collection[c1.id], 1);
  assert.ok(m3.coinsSpent >= upgradeSpend(m3));
});

test('the account service saves stage 3 and online battles use the real stage 3 form', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: 'queen1977!', now: T0 });
  assert.equal(created.ok, true);
  const card = getCard('nibbles-sock-goblin'); // common: 80 then 160 coins
  let start = normalizeProfile(
    rich({ coins: 500, coinsEarned: 500, collection: { [card.id]: 3 }, levels: { [card.id]: 2 } }),
  );
  const step1 = evolveCard(start, card.id);
  assert.equal(step1.ok, true);
  const p2 = { ...step1.profile, collection: { ...step1.profile.collection, [card.id]: 3 } };
  const step2 = evolveCard(p2, card.id);
  assert.equal(step2.ok, true);
  const out = step2;

  const saved = await saveAccountProgress(store, { token: created.token, progress: out.profile, now: T0 + 10 });
  assert.equal(saved.ok, true);
  assert.equal(saved.progress.evolved[card.id], 3);
  assert.equal(saved.progress.collection[card.id], 1);
  assert.equal(saved.progress.levels[card.id], 2);
  // 500 - 15 (level 2) - 80 - 160 = 245
  assert.equal(saved.progress.coins, 245);
  assert.equal(store.progress.get('ani').profile.evolved[card.id], 3);

  const loaded = await getAccountProgress(store, { token: created.token, now: T0 + 15 });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.progress.evolved[card.id], 3);
  assert.equal(loaded.progress.collection[card.id], 1);
  assert.equal(loaded.progress.levels[card.id], 2);

  // The server builds the online battle card from the saved progress.
  const online = effectiveCard(loaded.progress, card.id);
  assert.equal(online.evolved, true);
  assert.equal(online.stage, 3);
  assert.equal(online.level, 2);
  assert.equal(online.name, evolvedName(card.id, 3));
  assert.equal(online.image, `images/evolved3/${card.id}.jpg`);
  assert.equal(online.attack, card.attack + 1 + 8);
  assert.equal(online.health, card.health + 1 + 8);
  assert.equal(online.ability.name, card.ability.name);
  assert.equal(online.moves, card.moves);

  // A stale stage 1 or stage 2 save does not undo stage 3 or its copies.
  const stale = await saveAccountProgress(store, {
    token: created.token,
    progress: p2,
    now: T0 + 20,
  });
  assert.equal(stale.progress.evolved[card.id], 3);
  assert.equal(stale.progress.collection[card.id], 1, 'a stale save does not give back evolved copies');
  // A stage 2 card saved on another device still works in an online battle.
  const stage2Battle = effectiveCard(p2, card.id);
  assert.equal(stage2Battle.stage, 2);
  assert.equal(stage2Battle.name, evolvedName(card.id, 2));
  assert.equal(stage2Battle.image, `images/evolved/${card.id}.jpg`);
});

test('the 2980 newer cards also have full 3-stage chains with unique names and art', () => {
  const newer = NORMAL_CARDS.slice(100);
  assert.equal(newer.length, 2980);
  for (const rarity of RARITIES) {
    const card = newer.find((c) => c.rarity === rarity);
    assert.ok(card, `a new ${rarity} card exists`);
    let profile = normalizeProfile(rich({ coins: 5000, coinsEarned: 5000, collection: { [card.id]: 3 } }));
    const up = upgradeCard(profile, card.id);
    assert.equal(up.ok, true);
    profile = { ...up.profile, collection: { ...up.profile.collection, [card.id]: 3 } };
    const ev1 = evolveCard(profile, card.id);
    assert.equal(ev1.ok, true);
    assert.equal(ev1.stage, 2);
    assert.equal(ev1.name, evolvedName(card.id, 2));
    profile = { ...ev1.profile, collection: { ...ev1.profile.collection, [card.id]: 3 } };
    const ev2 = evolveCard(profile, card.id);
    assert.equal(ev2.ok, true);
    assert.equal(ev2.stage, 3);
    assert.equal(ev2.name, evolvedName(card.id, 3));
    assert.equal(ev2.name === ev1.name, false);
    const info = cardProgress(ev2.profile, card.id);
    assert.equal(info.level, 2, 'level is kept through both stages');
    assert.equal(info.attack, card.attack + 1 + 8);
    assert.equal(info.health, card.health + 1 + 8);
    assert.equal(info.image, `images/evolved3/${card.id}.jpg`);
    assert.equal(effectiveCard(ev2.profile, card.id).stage, 3);
  }
});
