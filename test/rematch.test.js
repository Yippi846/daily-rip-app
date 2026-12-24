import test from 'node:test';
import assert from 'node:assert/strict';
import { getCard } from '../app/js/cards.js';
import { BATTLE_REWARD, applyAction } from '../app/js/game.js';
import {
  AI_ID,
  DIFFICULTIES,
  PLAYER_ID,
  createRematchBattle,
  rematchSetup,
} from '../app/js/ai.js';
import { defaultProfile, recordBattle } from '../app/js/profile.js';
import { seededRng, utc } from './helpers.js';

const OWNED = ['star-whale', 'mossy-turtle', 'nibbles-sock-goblin', 'candy-crab'];
const NOW = utc('2026-06-01T12:00:00Z');

/** Play a battle to the end with plain attacks and return the winner id. */
function playOut(battle) {
  let guard = 0;
  while (battle.status === 'active' && guard < 200) {
    const actor = battle.turn;
    if (!applyAction(battle, actor, 'attack').ok) applyAction(battle, actor, 'pass');
    guard += 1;
  }
  assert.equal(battle.status, 'finished');
  return battle.winner_id;
}

// ---------- Setup: same difficulty and same card ----------

test('rematch keeps the same difficulty and the same picked card', () => {
  for (const id of ['easy', 'normal', 'hard']) {
    const next = rematchSetup({ mode: 'ai', difficulty: id, p1CardId: 'mossy-turtle' }, OWNED);
    assert.equal(next.mode, 'ai');
    assert.equal(next.difficulty, id);
    assert.equal(next.p1CardId, 'mossy-turtle');
  }
});

test('rematch always uses computer mode, even if the old setup was pass-and-play', () => {
  const next = rematchSetup({ mode: 'pvp', difficulty: 'hard', p1CardId: 'candy-crab', p2CardId: 'star-whale' }, OWNED);
  assert.equal(next.mode, 'ai');
  assert.equal(next.difficulty, 'hard');
  assert.equal(next.p1CardId, 'candy-crab');
});

test('rematch falls back safely for an unknown difficulty or a card no longer owned', () => {
  const unknown = rematchSetup({ mode: 'ai', difficulty: 'impossible', p1CardId: 'star-whale' }, OWNED);
  assert.equal(unknown.difficulty, 'normal');
  assert.equal(unknown.p1CardId, 'star-whale');

  const notOwned = rematchSetup({ mode: 'ai', difficulty: 'easy', p1CardId: 'abyss-dragon' }, OWNED);
  assert.equal(notOwned.p1CardId, OWNED[0]);

  const none = rematchSetup({ mode: 'ai', difficulty: 'easy', p1CardId: 'star-whale' }, []);
  assert.equal(none.p1CardId, null);
});

// ---------- A new battle starts ----------

test('Battle again starts a brand new battle with the same card and difficulty', () => {
  const setup = { mode: 'ai', difficulty: 'hard', p1CardId: 'mossy-turtle' };
  const plan = createRematchBattle({
    setup,
    ownedCardIds: OWNED,
    playerName: 'Ani',
    now: NOW,
    rng: seededRng(7),
    id: 'b-rematch-1',
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.setup.difficulty, 'hard');
  assert.equal(plan.setup.p1CardId, 'mossy-turtle');

  const { battle } = plan;
  assert.equal(battle.id, 'b-rematch-1');
  assert.equal(battle.status, 'active');
  assert.equal(battle.winner_id, null);
  assert.equal(battle.rewarded, false);
  assert.deepEqual(battle.log, []);
  assert.equal(battle.turn, PLAYER_ID);

  const me = battle.players[PLAYER_ID];
  const cpu = battle.players[AI_ID];
  assert.equal(me.card_id, 'mossy-turtle');
  assert.equal(me.name, 'Ani');
  assert.equal(me.hp, getCard('mossy-turtle').health);
  assert.equal(me.max_hp, getCard('mossy-turtle').health);
  assert.equal(me.ability_used, false);
  assert.equal(me.boost, 0);
  assert.equal(me.shield, 0);

  assert.equal(cpu.name, 'CPU · Hard');
  const cpuCard = getCard(cpu.card_id);
  assert.ok(cpuCard.attack + cpuCard.health >= 34, `hard CPU picked a weak card: ${cpu.card_id}`);
  assert.equal(cpu.hp, cpuCard.health);
});

test('a rematch battle is a fresh battle and can be played to the end', () => {
  const setup = { mode: 'ai', difficulty: 'normal', p1CardId: 'star-whale' };
  const first = createRematchBattle({ setup, ownedCardIds: OWNED, now: NOW, rng: seededRng(11), id: 'b-1' });
  assert.equal(first.ok, true);
  playOut(first.battle);
  assert.equal(first.battle.status, 'finished');

  const second = createRematchBattle({ setup, ownedCardIds: OWNED, now: NOW, rng: seededRng(12), id: 'b-2' });
  assert.equal(second.ok, true);
  assert.equal(second.battle.id, 'b-2');
  assert.equal(second.battle.status, 'active');
  assert.equal(second.battle.players[PLAYER_ID].hp, getCard('star-whale').health);
  assert.equal(second.battle.players[AI_ID].hp, getCard(second.battle.players[AI_ID].card_id).health);
  assert.equal(playOut(second.battle) === PLAYER_ID || second.battle.status === 'finished', true);
});

test('rematch reports no_cards when nothing is owned', () => {
  const plan = createRematchBattle({ setup: { mode: 'ai', difficulty: 'easy', p1CardId: null }, ownedCardIds: [] });
  assert.equal(plan.ok, false);
  assert.equal(plan.error, 'no_cards');
  assert.equal(plan.battle, undefined);
});

// ---------- Reward only on a win, once per win ----------

test('a win in a rematch battle gives 25 coins and 1 extra rip once; a loss gives nothing', () => {
  let profile = defaultProfile();
  const won = recordBattle(profile, { won: true, reward: true });
  assert.equal(won.coins, BATTLE_REWARD.coins);
  assert.equal(won.coins, 25);
  assert.equal(won.extraRips, 1);
  assert.equal(won.record.wins, 1);
  assert.equal(won.record.streak, 1);

  // Rematch loss: no coins, no extra rip, streak resets.
  const lost = recordBattle(won, { won: false, reward: true });
  assert.equal(lost.coins, 25);
  assert.equal(lost.extraRips, 1);
  assert.equal(lost.record.wins, 1);
  assert.equal(lost.record.losses, 1);
  assert.equal(lost.record.streak, 0);

  // Rematch win again: reward once more (one reward per win), not twice for the same win.
  profile = recordBattle(lost, { won: true, reward: true });
  assert.equal(profile.coins, 50);
  assert.equal(profile.extraRips, 2);
  assert.equal(profile.record.wins, 2);
  assert.equal(profile.record.losses, 1);
  assert.equal(profile.record.bestStreak, 1);
});

test('a rematch win decides the reward from the battle winner, and a loss gives none', () => {
  const setup = { mode: 'ai', difficulty: 'hard', p1CardId: 'nibbles-sock-goblin' };
  const plan = createRematchBattle({ setup, ownedCardIds: OWNED, now: NOW, rng: seededRng(3), id: 'b-reward' });
  assert.equal(plan.ok, true);
  const winnerId = playOut(plan.battle);
  const won = winnerId === PLAYER_ID;

  const before = defaultProfile();
  const after = recordBattle(before, { won, reward: true });
  assert.equal(after.coins, won ? 25 : 0);
  assert.equal(after.extraRips, won ? 1 : 0);
  assert.equal(after.record.wins, won ? 1 : 0);
  assert.equal(after.record.losses, won ? 0 : 1);
});

test('the result screen offers Battle again only for computer battles', async () => {
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../app/js/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("data-action=\"rematch\""), 'rematch button missing');
  assert.ok(main.includes("mode === 'ai'"), 'rematch should be limited to AI battles');
  assert.ok(!/data-action="rematch"[\s\S]{0,400}online-/.test(main), 'online result should not use rematch');
  const start = main.indexOf('function showResultOverlay');
  const end = main.indexOf('function clearBattle', start);
  const body = main.slice(start, end);
  assert.ok(body.includes("mode === 'ai'"), 'result overlay must check the mode');
  assert.ok(body.indexOf("data-action=\"rematch\"") < body.indexOf('result-alt'), 'rematch is the main button for AI battles');
  assert.ok(body.includes('Back to battle screen') && body.includes('Back home'), 'other ways out must stay');
  assert.ok(DIFFICULTIES.length === 3);
});
