import test from 'node:test';
import assert from 'node:assert/strict';
import { getCard } from '../app/js/cards.js';
import {
  applyAction,
  canAct,
  createBattle,
  dayKey,
  openRip,
  ripStatus,
} from '../app/js/game.js';
import { seededRng, utc } from './helpers.js';

// ---------- Daily rip ----------

test('dayKey uses the UTC date', () => {
  assert.equal(dayKey(utc('2026-03-10T00:00:00Z')), '2026-03-10');
  assert.equal(dayKey(utc('2026-03-10T23:59:59Z')), '2026-03-10');
  assert.equal(dayKey(utc('2026-03-11T00:00:00Z')), '2026-03-11');
});

test('a new user can rip for free', () => {
  const status = ripStatus(null, utc('2026-03-10T12:00:00Z'));
  assert.equal(status.free, true);
  assert.equal(status.canRip, true);
  assert.equal(status.extraRips, 0);
});

test('openRip gives 3 cards and marks the day as used', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const result = openRip(null, now, seededRng(7));
  assert.equal(result.ok, true);
  assert.equal(result.cards.length, 3);
  assert.equal(result.used_extra, false);
  assert.equal(result.user.last_rip_day, '2026-03-10');
  assert.equal(result.user.extra_rips, 0);

  const after = ripStatus(result.user, utc('2026-03-10T23:59:00Z'));
  assert.equal(after.free, false);
  assert.equal(after.canRip, false);
});

test('the daily rip is blocked a second time on the same day', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const first = openRip(null, now, seededRng(8));
  const second = openRip(first.user, utc('2026-03-10T13:00:00Z'), seededRng(9));
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'no_rips');
});

test('the daily rip resets on the next UTC day', () => {
  const first = openRip(null, utc('2026-03-10T23:59:59Z'), seededRng(10));
  const nextDay = openRip(first.user, utc('2026-03-11T00:00:01Z'), seededRng(11));
  assert.equal(nextDay.ok, true);
  assert.equal(nextDay.used_extra, false);
  assert.equal(nextDay.user.last_rip_day, '2026-03-11');
});

test('extra rips can be used on the same day after the free rip', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const first = openRip(null, now, seededRng(12));
  const withExtra = { ...first.user, extra_rips: 2 };

  const second = openRip(withExtra, utc('2026-03-10T14:00:00Z'), seededRng(13));
  assert.equal(second.ok, true);
  assert.equal(second.used_extra, true);
  assert.equal(second.user.extra_rips, 1);
  assert.equal(second.user.last_rip_day, '2026-03-10');

  const third = openRip(second.user, utc('2026-03-10T15:00:00Z'), seededRng(14));
  assert.equal(third.ok, true);
  assert.equal(third.used_extra, true);
  assert.equal(third.user.extra_rips, 0);

  const fourth = openRip(third.user, utc('2026-03-10T16:00:00Z'), seededRng(15));
  assert.equal(fourth.ok, false);
});

test('a new day uses the free rip first and keeps extra rips', () => {
  const user = { last_rip_day: '2026-03-09', extra_rips: 2, coins: 0 };
  const result = openRip(user, utc('2026-03-10T08:00:00Z'), seededRng(16));
  assert.equal(result.ok, true);
  assert.equal(result.used_extra, false);
  assert.equal(result.user.extra_rips, 2);
  assert.equal(result.user.last_rip_day, '2026-03-10');
});

// ---------- Battles ----------

const A = '100'; // challenger
const B = '200'; // opponent

function newBattle(challengerCardId, opponentCardId, now = utc('2026-03-10T12:00:00Z')) {
  return createBattle({
    id: 'battle-1',
    channelId: 'channel-1',
    challenger: { userId: A, name: 'Ani', card: getCard(challengerCardId) },
    opponent: { userId: B, name: 'Sam', card: getCard(opponentCardId) },
    now,
  });
}

test('createBattle starts with full health and the challenger to move', () => {
  const battle = newBattle('crumpet-corgi', 'nibbles-sock-goblin');
  assert.equal(battle.status, 'active');
  assert.equal(battle.turn, A);
  assert.equal(battle.players[A].hp, 8);
  assert.equal(battle.players[B].hp, 6);
  assert.equal(battle.players[A].max_hp, 8);
  assert.equal(battle.players[B].ability_used, false);
  assert.equal(battle.players[B].shield, 0);
  assert.equal(battle.winner_id, null);
  assert.equal(canAct(battle, A), true);
  assert.equal(canAct(battle, B), false);
});

test('players cannot act out of turn, and strangers cannot act', () => {
  const battle = newBattle('crumpet-corgi', 'nibbles-sock-goblin');
  const outOfTurn = applyAction(battle, B, 'attack');
  assert.equal(outOfTurn.ok, false);
  assert.match(outOfTurn.error, /Ani's turn/);
  assert.equal(battle.players[A].hp, 8, 'failed action must not change the battle');

  const stranger = applyAction(battle, '999', 'attack');
  assert.equal(stranger.ok, false);
  assert.match(stranger.error, /not in this battle/);

  const unknown = applyAction(battle, A, 'dance');
  assert.equal(unknown.ok, false);
  assert.equal(battle.turn, A);
});

test('attack deals damage and passes the turn', () => {
  const battle = newBattle('crumpet-corgi', 'nibbles-sock-goblin'); // 4 atk vs 6 hp
  const first = applyAction(battle, A, 'attack');
  assert.equal(first.ok, true);
  assert.equal(battle.players[B].hp, 2);
  assert.equal(battle.turn, B);

  const second = applyAction(battle, B, 'attack'); // 3 atk vs 8 hp
  assert.equal(second.ok, true);
  assert.equal(battle.players[A].hp, 5);
  assert.equal(battle.turn, A);
});

test('a card at 0 HP loses and the winner is recorded', () => {
  const battle = newBattle('crumpet-corgi', 'nibbles-sock-goblin');
  applyAction(battle, A, 'attack'); // B: 6 -> 2
  applyAction(battle, B, 'attack'); // A: 8 -> 5
  const final = applyAction(battle, A, 'attack'); // B: 2 -> 0
  assert.equal(final.ok, true);
  assert.equal(battle.players[B].hp, 0);
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, A);
  assert.match(final.events.at(-1), /Ani wins/);
  assert.ok(battle.log.some((line) => line.includes('wins the battle')));

  // No more moves after the battle is over.
  const after = applyAction(battle, B, 'attack');
  assert.equal(after.ok, false);
  assert.match(after.error, /already over/);
  assert.equal(battle.players[A].hp, 5, 'hp must not change after the battle ends');
});

test('overkill damage does not push HP below zero', () => {
  const battle = newBattle('king-gummy', 'bubble-bee'); // 8 atk vs 4 hp
  applyAction(battle, A, 'attack');
  assert.equal(battle.players[B].hp, 0);
  assert.equal(battle.status, 'finished');
});

test('shield blocks damage and is used up', () => {
  const battle = newBattle('crumpet-corgi', 'pebble-penguin'); // 4 atk vs 6 hp, shield 2
  applyAction(battle, A, 'pass'); // A passes -> B's turn
  assert.equal(battle.turn, B);
  const shield = applyAction(battle, B, 'ability');
  assert.equal(shield.ok, true);
  assert.equal(battle.players[B].shield, 2);
  assert.equal(battle.turn, A);

  const attack = applyAction(battle, A, 'attack'); // 4 dmg, 2 blocked
  assert.equal(battle.players[B].hp, 4);
  assert.equal(battle.players[B].shield, 0);
  assert.match(attack.events[0], /2 blocked/);

  applyAction(battle, B, 'pass');
  applyAction(battle, A, 'attack'); // full 4 dmg now, no shield
  assert.equal(battle.players[B].hp, 0);
  assert.equal(battle.status, 'finished');
});

test('shield absorbs a whole hit and keeps what is left over', () => {
  const battle = newBattle('bubble-bee', 'star-whale'); // bee 4 atk, whale shield 5
  applyAction(battle, A, 'pass');
  applyAction(battle, B, 'ability'); // whale shield 5
  assert.equal(battle.players[B].shield, 5);
  applyAction(battle, A, 'attack'); // 4 dmg vs 5 shield
  assert.equal(battle.players[B].hp, 14);
  assert.equal(battle.players[B].shield, 1);
});

test('boost adds damage to the next attack only', () => {
  const battle = newBattle('mochi-moth', 'cuddle-kraken'); // moth 2 atk, boost +2
  const boost = applyAction(battle, A, 'ability');
  assert.equal(boost.ok, true);
  assert.equal(battle.players[A].boost, 2);
  assert.equal(battle.turn, B);

  applyAction(battle, B, 'pass');
  applyAction(battle, A, 'attack'); // 2 + 2 = 4
  assert.equal(battle.players[B].hp, 11 - 4);
  assert.equal(battle.players[A].boost, 0, 'boost is used up by the attack');

  applyAction(battle, B, 'pass');
  applyAction(battle, A, 'attack'); // back to 2
  assert.equal(battle.players[B].hp, 7 - 2);
});

test('each ability can be used only once per battle', () => {
  const battle = newBattle('crumpet-corgi', 'nibbles-sock-goblin');
  applyAction(battle, A, 'ability'); // corgi: boost +3
  applyAction(battle, B, 'pass');
  applyAction(battle, A, 'ability'); // not allowed now
  assert.equal(battle.players[A].ability_used, true);
  assert.equal(battle.turn, A, 'failed ability must not end the turn');
  const again = applyAction(battle, A, 'ability');
  assert.equal(again.ok, false);
  assert.match(again.error, /already used/);
});

test('heal restores HP but never goes over max HP', () => {
  const battle = newBattle('sleepy-snail', 'sir-waffles'); // snail 2 atk, 8 hp, heal 3
  applyAction(battle, A, 'pass');
  applyAction(battle, B, 'attack'); // snail 8 -> 4
  assert.equal(battle.players[A].hp, 4);

  const heal = applyAction(battle, A, 'ability');
  assert.equal(heal.ok, true);
  assert.equal(battle.players[A].hp, 7);
});

test('heal at full HP does nothing but still uses the ability', () => {
  const battle = newBattle('sleepy-snail', 'sir-waffles');
  applyAction(battle, A, 'ability'); // snail already at 8/8
  assert.equal(battle.players[A].hp, 8);
  assert.equal(battle.players[A].ability_used, true);
  assert.equal(battle.turn, B);
});

test('stun makes the enemy skip their next turn', () => {
  const battle = newBattle('burp-frog', 'crumpet-corgi'); // frog: stun
  const stun = applyAction(battle, A, 'ability');
  assert.equal(stun.ok, true);
  assert.equal(battle.players[B].skip, true);
  assert.equal(battle.turn, A, 'frog keeps the turn while the corgi is stunned');
  assert.ok(stun.events.some((line) => line.includes('stunned')));

  // Frog attacks, then the stunned corgi skips, so the frog moves again.
  const attack = applyAction(battle, A, 'attack'); // corgi 8 -> 5
  assert.equal(attack.ok, true);
  assert.equal(battle.players[B].hp, 5);
  assert.equal(battle.players[B].skip, false, 'the stun is used up');
  assert.equal(battle.turn, A);
  assert.ok(attack.events.some((line) => line.includes('skips their turn')));

  // Frog passes, so now the corgi can move again.
  assert.equal(applyAction(battle, A, 'pass').ok, true);
  assert.equal(battle.turn, B);
  const corgiTurn = applyAction(battle, B, 'attack');
  assert.equal(corgiTurn.ok, true);
  assert.equal(battle.players[A].hp, 5 - 4);
});

test('drain deals damage and heals the attacker', () => {
  const battle = newBattle('gremlin-toaster', 'cuddle-kraken'); // toaster 5 atk, 7 hp, drain 2
  applyAction(battle, A, 'pass');
  applyAction(battle, B, 'attack'); // toaster 7 -> 2
  assert.equal(battle.players[A].hp, 2);

  const drain = applyAction(battle, A, 'ability'); // kraken 11 -> 9, toaster 2 -> 4
  assert.equal(drain.ok, true);
  assert.equal(battle.players[B].hp, 9);
  assert.equal(battle.players[A].hp, 4);
  assert.equal(battle.turn, B);
});

test('drain cannot heal over max HP and can win the battle', () => {
  const battle = newBattle('gremlin-toaster', 'burp-frog'); // frog 5 hp, drain 2
  const first = applyAction(battle, A, 'ability');
  assert.equal(battle.players[A].hp, 7, 'heal is capped at max HP');
  assert.equal(battle.players[B].hp, 3);
  assert.equal(battle.turn, B);
  assert.equal(first.ok, true);

  // Second drain would finish the frog, but the ability is already used, so
  // attack instead: 5 damage vs 3 hp.
  applyAction(battle, B, 'pass');
  const win = applyAction(battle, A, 'attack');
  assert.equal(win.ok, true);
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, A);
});

test('pass changes the turn and nothing else', () => {
  const battle = newBattle('crumpet-corgi', 'nibbles-sock-goblin');
  const before = JSON.stringify({ a: battle.players[A], b: battle.players[B] });
  const result = applyAction(battle, A, 'pass');
  assert.equal(result.ok, true);
  assert.equal(battle.turn, B);
  assert.equal(JSON.stringify({ a: battle.players[A], b: battle.players[B] }), before);
  assert.match(result.events[0], /passes/);
});

test('log is capped so a long battle does not grow forever', () => {
  const battle = newBattle('star-whale', 'rainbow-axolotl'); // tanky cards
  for (let i = 0; i < 40 && battle.status === 'active'; i += 1) {
    applyAction(battle, battle.turn, i % 3 === 2 ? 'pass' : 'attack');
  }
  assert.ok(battle.log.length <= 30);
});
