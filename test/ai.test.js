import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, getCard } from '../app/js/cards.js';
import { applyAction, createBattle } from '../app/js/game.js';
import { AI_ID, DIFFICULTIES, PLAYER_ID, chooseAiAction, pickAiCard } from '../app/js/ai.js';
import { seededRng, utc } from './helpers.js';

function battleWith(playerCardId, aiCardId) {
  return createBattle({
    id: 'b-ai',
    challenger: { userId: PLAYER_ID, name: 'You', card: getCard(playerCardId) },
    opponent: { userId: AI_ID, name: 'CPU', card: getCard(aiCardId) },
    now: utc('2026-03-10T12:00:00Z'),
  });
}

/** Let the player pass until it is the AI's turn. */
function giveAiTurn(battle) {
  if (battle.turn === PLAYER_ID) applyAction(battle, PLAYER_ID, 'pass');
  assert.equal(battle.turn, AI_ID);
}

test('the three difficulties exist and pick cards from the right pools', () => {
  assert.deepEqual(
    DIFFICULTIES.map((d) => d.id),
    ['easy', 'normal', 'hard'],
  );
  const rng = seededRng(101);
  for (let i = 0; i < 100; i += 1) {
    const easy = pickAiCard('easy', rng);
    const hard = pickAiCard('hard', rng);
    assert.ok(easy.attack + easy.health <= 24, `easy picked a strong card: ${easy.id}`);
    assert.ok(hard.attack + hard.health >= 34, `hard picked a weak card: ${hard.id}`);
  }
  const seen = new Set();
  const rng2 = seededRng(102);
  for (let i = 0; i < 200; i += 1) seen.add(pickAiCard('normal', rng2).id);
  assert.ok(seen.size > 10, 'normal should pick from the whole catalog');
});

test('hard AI attacks to finish a weak foe instead of using its ability', () => {
  const battle = battleWith('nibbles-sock-goblin', 'star-whale'); // whale 12 atk vs 18 hp
  giveAiTurn(battle);
  assert.equal(battle.players[PLAYER_ID].hp, 18);
  battle.players[PLAYER_ID].hp = 12; // one whale hit can finish the foe now
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'attack');
});

test('hard AI uses stun before attacking so the foe skips a turn', () => {
  const battle = battleWith('crumpet-corgi', 'burp-frog'); // frog: stun
  giveAiTurn(battle);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'ability');
});

test('hard AI does not waste a stun on a foe that is already stunned', () => {
  const battle = battleWith('crumpet-corgi', 'burp-frog');
  giveAiTurn(battle);
  applyAction(battle, AI_ID, 'ability'); // keeps the turn, foe is stunned
  assert.equal(battle.turn, AI_ID);
  assert.equal(battle.players[PLAYER_ID].skip, true);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'attack');
});

test('hard AI heals when it is hurt and attacks when healthy', () => {
  const battle = battleWith('sir-waffles', 'sleepy-snail'); // snail 4 atk, 20 hp, heal 3
  applyAction(battle, PLAYER_ID, 'attack'); // AI snail 20 -> 13
  assert.equal(battle.turn, AI_ID);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'ability');

  const healthy = battleWith('nibbles-sock-goblin', 'sleepy-snail');
  giveAiTurn(healthy);
  assert.equal(chooseAiAction(healthy, AI_ID, 'hard', seededRng(1)), 'attack');
});

test('hard AI uses boost when an attack alone does not kill', () => {
  const battle = battleWith('star-whale', 'mochi-moth'); // moth 2 atk, boost +2, whale 14 hp
  giveAiTurn(battle);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'ability');
});

test('hard AI uses drain as free damage when nothing better is needed', () => {
  const battle = battleWith('star-whale', 'gremlin-toaster'); // toaster 5 atk, drain 2, whale 14 hp
  giveAiTurn(battle);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'ability');
});

test('hard AI uses drain to heal when it is hurt', () => {
  const battle = battleWith('pebble-penguin', 'gremlin-toaster'); // penguin 5 atk, 18 hp
  applyAction(battle, PLAYER_ID, 'attack'); // toaster 21 -> 16
  assert.equal(battle.players[AI_ID].hp, 16);
  assert.equal(battle.turn, AI_ID);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'ability');
});

test('hard AI shields against a big hit', () => {
  const battle = battleWith('star-whale', 'sir-waffles'); // waffles 4 atk, shield 3, whale hits for 7
  giveAiTurn(battle);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'ability');
});

test('every AI action is legal and never uses an ability twice', () => {
  const difficulties = ['easy', 'normal', 'hard'];
  for (const difficulty of difficulties) {
    for (let seed = 1; seed <= 15; seed += 1) {
      const rng = seededRng(seed * 31);
      const battle = battleWith('rainbow-axolotl', 'ghost-pickle');
      let guard = 0;
      while (battle.status === 'active' && guard < 300) {
        guard += 1;
        const action = battle.turn === AI_ID ? chooseAiAction(battle, AI_ID, difficulty, rng) : 'attack';
        if (battle.turn === AI_ID) {
          assert.ok(['attack', 'ability', 'pass'].includes(action), 'AI must return a known action');
          if (battle.players[AI_ID].ability_used) {
            assert.notEqual(action, 'ability', 'AI must not reuse its ability');
          }
        }
        const result = applyAction(battle, battle.turn, action);
        assert.equal(result.ok, true, `illegal AI action ${action}: ${result.error}`);
      }
      assert.equal(battle.status, 'finished', 'battle should end');
    }
  }
});

test('chooseAiAction falls back to attack when it is not the AI turn', () => {
  const battle = battleWith('star-whale', 'ghost-pickle');
  assert.equal(battle.turn, PLAYER_ID);
  assert.equal(chooseAiAction(battle, AI_ID, 'hard', seededRng(1)), 'attack');
});

test('normal AI mostly plays well but sometimes does something else', () => {
  const battle = battleWith('star-whale', 'sir-waffles'); // shield is the smart move
  giveAiTurn(battle);
  const rng = seededRng(9);
  const counts = { smart: 0, other: 0 };
  for (let i = 0; i < 400; i += 1) {
    // Fresh copy each time so the smart move stays "ability".
    const copy = JSON.parse(JSON.stringify(battle));
    const action = chooseAiAction(copy, AI_ID, 'normal', rng);
    if (action === 'ability') counts.smart += 1;
    else counts.other += 1;
  }
  assert.ok(counts.smart > counts.other, 'normal should mostly pick the smart move');
  assert.ok(counts.other > 0, 'normal should not be perfect');
});

test('easy AI can pass and can use its ability', () => {
  const battle = battleWith('star-whale', 'mochi-moth');
  giveAiTurn(battle);
  const rng = seededRng(5);
  const seen = new Set();
  for (let i = 0; i < 300; i += 1) {
    const copy = JSON.parse(JSON.stringify(battle));
    seen.add(chooseAiAction(copy, AI_ID, 'easy', rng));
  }
  assert.ok(seen.has('attack'));
  assert.ok(seen.has('pass'));
  assert.ok(seen.has('ability'));
  assert.equal(seen.size, 3);
});

test('catalog check: all 3080 normal cards are present and AI pools are filled', () => {
  assert.equal(CARDS.length, 3086);
  const normal = CARDS.filter((card) => ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'].includes(card.rarity));
  assert.equal(normal.length, 3080);
  assert.ok(normal.filter((card) => card.attack + card.health <= 24).length >= 20, 'easy pool');
  assert.ok(normal.filter((card) => card.attack + card.health >= 34).length >= 15, 'hard pool');
  // The four Untouchable band cards are never picked by the computer.
  const specialIds = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon'];
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const rng = seededRng(99);
    for (let i = 0; i < 500; i += 1) {
      assert.ok(!specialIds.includes(pickAiCard(difficulty, rng).id));
    }
  }
});
