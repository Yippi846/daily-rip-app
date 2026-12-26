import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARDS,
  JOKE_CARDS,
  NORMAL_CARDS,
  SUSHI_CARD_ID,
  SUSHI_RARITY,
  SUSHI_USERNAME,
  SPECIAL_CARDS,
  getCard,
  rollCard,
  rollPack,
} from '../app/js/cards.js';
import { applyAction, createBattle, sideCard } from '../app/js/game.js';
import { chooseAiAction } from '../app/js/ai.js';
import { defaultProfile } from '../app/js/profile.js';
import { grantedCardsFor, specialGrant, isSushiUsername, isFreddieUsername } from '../app/js/online-core.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sushi = getCard(SUSHI_CARD_ID);
const foeCard = getCard('crumpet-corgi');

test('Sushi loser card has real attack -99, health 0.1 and the exact move registered no d', () => {
  assert.equal(SUSHI_USERNAME, 'Sushi');
  assert.equal(sushi.rarity, SUSHI_RARITY);
  assert.equal(sushi.attack, -99);
  assert.equal(sushi.health, 0.1);
  assert.equal(sushi.moves.length, 1);
  assert.equal(sushi.moves[0].name, 'registered no d');
  assert.equal(sushi.moves[0].type, 'heal-foe');
  assert.equal(sushi.moves[0].heal, 99);
  assert.equal(sushi.ability.name, 'registered no d');
  assert.equal(sushi.ability.type, 'heal_foe');
  assert.equal(sushi.ability.value, 99);
  assert.equal(JOKE_CARDS.length, 1);
  assert.deepEqual(JOKE_CARDS.map((c) => c.id), [SUSHI_CARD_ID]);
  assert.ok(existsSync(path.join(root, 'app', sushi.image)));
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'Sushi art is cached on first view');
});

test('Sushi card never comes from rips, Rip all, or computer picks', () => {
  const allIds = [...NORMAL_CARDS, ...SPECIAL_CARDS].map((c) => c.id);
  assert.ok(!allIds.includes(SUSHI_CARD_ID));
  const rng = seededRng(5);
  for (let i = 0; i < 3000; i += 1) {
    for (const card of rollPack(rng)) assert.notEqual(card.id, SUSHI_CARD_ID);
  }
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    for (let i = 0; i < 300; i += 1) assert.notEqual(rollCard(rng, { rarity }).id, SUSHI_CARD_ID);
  }
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (let i = 0; i < 200; i += 1) {
      const battle = createBattle({
        id: 'b',
        channelId: null,
        challenger: { userId: 'p1', name: 'P1', card: foeCard },
        opponent: { userId: 'p2', name: 'AI', card: foeCard, ai: true },
        now: new Date('2026-01-01T00:00:00Z'),
      });
      battle.players.p2.card_id = SUSHI_CARD_ID;
      const action = chooseAiAction(battle, 'p2', { difficulty, rng });
      assert.ok(action);
    }
  }
});

test('Sushi battle logic: negative attack heals the opponent by 99, 0.1 health dies in one hit without NaN', () => {
  const battle = createBattle({
    id: 'b-sushi',
    channelId: null,
    challenger: { userId: 'p1', name: 'P1', card: foeCard },
    opponent: { userId: 'p2', name: 'Sushi', card: sushi },
    now: new Date('2026-01-01T00:00:00Z'),
  });
  assert.equal(battle.players.p2.hp, 0.1);
  // p1 attacks: Sushi dies at once with no NaN.
  const hit = applyAction(battle, 'p1', 'attack');
  assert.equal(hit.ok, true);
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, 'p1');
  assert.equal(battle.players.p2.hp, 0);
  assert.ok(!JSON.stringify(battle).includes('NaN'));
});

test('Sushi move registered no d and attack heal the opponent; AI can play the card', () => {
  // Sushi heals the foe with its move.
  const battle = createBattle({
    id: 'b-heal',
    channelId: null,
    challenger: { userId: 'p1', name: 'P1', card: foeCard },
    opponent: { userId: 'p2', name: 'Sushi', card: sushi },
    now: new Date('2026-01-01T00:00:00Z'),
  });
  applyAction(battle, 'p1', 'attack'); // foeCard hits Sushi... Sushi dies; build fresh with Sushi first
  const b2 = createBattle({
    id: 'b-heal2',
    channelId: null,
    challenger: { userId: 'p1', name: 'Sushi', card: sushi },
    opponent: { userId: 'p2', name: 'Foe', card: foeCard },
    now: new Date('2026-01-01T00:00:00Z'),
  });
  b2.players.p2.hp = 5;
  const move = applyAction(b2, 'p1', 'move:registered-no-d');
  assert.equal(move.ok, true);
  assert.equal(b2.players.p2.hp, 5 + 99 > b2.players.p2.max_hp ? b2.players.p2.max_hp : 5 + 99);
  // Attack with negative attack heals the foe too.
  const b3 = createBattle({
    id: 'b-heal3',
    channelId: null,
    challenger: { userId: 'p1', name: 'Sushi', card: sushi },
    opponent: { userId: 'p2', name: 'Foe', card: foeCard },
    now: new Date('2026-01-01T00:00:00Z'),
  });
  b3.players.p2.hp = 4;
  const atk = applyAction(b3, 'p1', 'attack');
  assert.equal(atk.ok, true);
  assert.equal(b3.players.p2.hp, Math.min(b3.players.p2.max_hp, 4 + 99));
  // Ability heals the foe by 99.
  const b4 = createBattle({
    id: 'b-heal4',
    channelId: null,
    challenger: { userId: 'p1', name: 'Sushi', card: sushi },
    opponent: { userId: 'p2', name: 'Foe', card: foeCard },
    now: new Date('2026-01-01T00:00:00Z'),
  });
  b4.players.p2.hp = 3;
  const ab = applyAction(b4, 'p1', 'ability');
  assert.equal(ab.ok, true);
  assert.equal(b4.players.p2.hp, Math.min(b4.players.p2.max_hp, 3 + 99));
  // AI plays Sushi without crashing.
  const b5 = createBattle({
    id: 'b-ai',
    channelId: null,
    challenger: { userId: 'p1', name: 'P1', card: foeCard },
    opponent: { userId: 'p2', name: 'Sushi', card: sushi, ai: true },
    now: new Date('2026-01-01T00:00:00Z'),
  });
  const act = chooseAiAction(b5, 'p2', { difficulty: 'hard', rng: seededRng(1) });
  assert.ok(act);
  assert.equal(sideCard(b5.players.p2).id, SUSHI_CARD_ID);
});

test('only the Sushi account gets the card from the server; band and Sushi grants are separate', () => {
  assert.equal(isSushiUsername('Sushi'), true);
  assert.equal(isSushiUsername('sushi'), true);
  assert.equal(isSushiUsername('Sushi2'), false);
  assert.equal(isFreddieUsername('sushi'), false);
  assert.deepEqual(grantedCardsFor('Sushi'), [SUSHI_CARD_ID]);
  assert.deepEqual(grantedCardsFor('sushi'), [SUSHI_CARD_ID]);
  assert.deepEqual(grantedCardsFor('Someone'), []);
  assert.deepEqual(specialGrant('Sushi').cards, [SUSHI_CARD_ID]);
  assert.deepEqual(specialGrant('Someone').cards, []);
  assert.equal(grantedCardsFor('Freddie_Mercury').includes(SUSHI_CARD_ID), false);
  assert.equal(grantedCardsFor('Sushi').includes('freddie-mercury'), false);
});

test('Sushi card UI hides real numbers and shows big fake stats', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  assert.ok(main.includes('const shownAttack = (card) => (isLoserCard(card) ? 9999 : card.attack)'));
  assert.ok(main.includes('const shownHealth = (card) => (isLoserCard(card) ? 9999 : card.health)'));
  assert.ok(main.includes('loser-card'));
  assert.ok(main.includes('show'));
  assert.ok(css.includes('.loser-card'));
  assert.ok(css.includes('.fake-stats'));
  assert.ok(main.includes('Heals the opponent by'));
  assert.ok(main.includes('syncSpecialGrant'));
});
