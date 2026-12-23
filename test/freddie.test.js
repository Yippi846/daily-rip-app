import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, NORMAL_CARDS, RARITY_INFO, UNTOUCHABLE_ID, getCard, rollCard, rollPack } from '../app/js/cards.js';
import { applyAction, createBattle, getCardMove } from '../app/js/game.js';
import { AI_ID, PLAYER_ID, pickAiCard, chooseAiAction } from '../app/js/ai.js';
import { defaultProfile, openAllRipsForProfile, openRipForProfile } from '../app/js/profile.js';
import {
  SPECIAL_CARD_ID,
  claimUsername,
  createRoom,
  handleOnlineRequest,
  joinRoom,
  memoryStore,
  pickCard,
  simulateOnlineBattle,
  specialGrant,
} from '../app/js/online-core.js';
import { clearOnlineIdentity, createOnlineClient, isSpecialUsername } from '../app/js/online.js';
import { memoryStorage } from '../app/js/storage.js';
import { seededRng, utc } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const FREDDIE = getCard(UNTOUCHABLE_ID);
const BIG = 3939;

// ---------- The card itself ----------

test('Freddie Mercury card exists with 3939 attack and 3939 health, the photo and the two named moves', () => {
  assert.ok(FREDDIE, 'freddie-mercury card is in the catalog');
  assert.equal(FREDDIE.id, 'freddie-mercury');
  assert.equal(FREDDIE.name, 'Freddie Mercury');
  assert.equal(FREDDIE.rarity, 'untouchable');
  assert.equal(RARITY_INFO.untouchable.label, 'Untouchable');
  assert.equal(FREDDIE.attack, BIG);
  assert.equal(FREDDIE.health, BIG);
  assert.equal(Number.isInteger(FREDDIE.attack), true);
  assert.equal(Number.isInteger(FREDDIE.health), true);
  assert.equal(FREDDIE.ability.name, 'Untouchable');
  assert.equal(FREDDIE.ability.type, 'untouchable');
  assert.equal(FREDDIE.image, 'images/cards/freddie-mercury.jpg');

  // Two named moves with the exact spelling and capitals.
  assert.equal(Array.isArray(FREDDIE.moves), true);
  assert.deepEqual(FREDDIE.moves.map((move) => move.name), ['Death on Two Legs', 'Mr. Bad Guy']);
  assert.deepEqual(FREDDIE.moves.map((move) => move.id), ['death-on-two-legs', 'mr-bad-guy']);
  const strike = getCardMove(FREDDIE, 'death-on-two-legs');
  assert.equal(strike.type, 'strike');
  assert.ok(strike.text.includes('3939'));
  const badGuy = getCardMove(FREDDIE, 'mr-bad-guy');
  assert.equal(badGuy.type, 'bad-guy');
  assert.ok(badGuy.boost > 0 && badGuy.heal > 0);

  const file = path.join(root, 'app', FREDDIE.image);
  assert.ok(existsSync(file), 'photo file exists');
  const info = statSync(file);
  assert.ok(info.size > 1000 && info.size < 50000, `photo size ${info.size}`);
  const head = readFileSync(file).subarray(0, 3);
  assert.deepEqual([...head], [0xff, 0xd8, 0xff], 'photo is a JPEG');
  const bytes = readFileSync(file);
  let dims = null;
  for (let i = 2; i < bytes.length - 9; i += 1) {
    if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
      dims = { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      break;
    }
  }
  assert.deepEqual(dims, { width: 256, height: 256 }, 'photo is 256x256');

  // Offline cache lists the photo and the new cache version.
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(sw.includes('images/cards/freddie-mercury.jpg'));
  assert.ok(sw.includes('daily-rip-web-v8'));
});

test('the holographic diamond border class is only on the Freddie card and the other 100 cards are unchanged', () => {
  // Only one card has the untouchable rarity (the class that draws the holo border).
  assert.deepEqual(CARDS.filter((card) => card.rarity === 'untouchable').map((card) => card.id), [UNTOUCHABLE_ID]);
  for (const card of NORMAL_CARDS) {
    assert.notEqual(card.rarity, 'untouchable', `${card.id} must not carry the holo class`);
    assert.equal(card.moves, undefined, `${card.id} must stay a normal one-ability card`);
    assert.ok(['common', 'rare', 'epic', 'legendary'].includes(card.rarity));
  }
  // The stylesheet draws the holo ring only for .r-untouchable selectors.
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  assert.ok(css.includes('@property --holo-angle'), 'animatable holo angle');
  assert.ok(css.includes('conic-gradient(from var(--holo-angle)'), 'rainbow holo gradient');
  assert.ok(css.includes('@keyframes holo-spin'), 'slow moving shine');
  assert.ok(css.includes('.card-face.r-untouchable') && css.includes('.card-tile.r-untouchable'), 'holo on card face and collection tile');
  assert.ok(css.includes('.fighter .f-art.r-untouchable'), 'holo in battle');
  assert.ok(css.includes('.pick-card.r-untouchable'), 'holo in pickers');
  assert.ok(!css.includes('gold-shine'), 'old gold shine is replaced by the holo border');
  const holoBlock = css.slice(css.indexOf('@property --holo-angle'), css.indexOf('.special-note'));
  assert.equal(holoBlock.includes('.r-common') || holoBlock.includes('.r-legendary') || holoBlock.includes('.r-epic'), false);
  // Gold label stays readable.
  assert.ok(css.includes('.r-untouchable { --rc: #ffd700; }'), 'gold label colour');
  // The UI takes the class from the card rarity only, and there is no audio.
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  assert.ok(main.includes('r-${card.rarity}'));
  assert.ok(!/new Audio|AudioContext|\.play\(\)/.test(main), 'no sound effect was added');
});

// ---------- Large numbers show as 3939, never rounded ----------

test('3939 shows as the real value in card, battle and detail text; never rounded', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  // Stats are printed from the real card values (no rounding or shortening functions).
  assert.ok(main.includes('⚔️ ${card.attack}') && main.includes('❤️ ${card.health}'));
  assert.ok(main.includes('${side.hp} / ${side.max_hp} HP'));
  assert.ok(!/Math\.round\(card\.attack|toFixed\(|formatNumber/.test(main), 'no rounded stat format');
  // Large numbers get a smaller font class so the layout holds.
  assert.ok(main.includes('big-num'));
  assert.ok(readFileSync(path.join(root, 'app', 'styles.css'), 'utf8').includes('.big-num'));
});

// ---------- Never in rips, Rip all, rewards or computer picks ----------

test('the Freddie Mercury card never comes out of a rip or Rip all', () => {
  assert.equal(NORMAL_CARDS.length, 100);
  assert.ok(!NORMAL_CARDS.some((card) => card.id === UNTOUCHABLE_ID));

  const rng = seededRng(7);
  for (let i = 0; i < 4000; i += 1) {
    for (const card of rollPack(rng)) {
      assert.notEqual(card.id, UNTOUCHABLE_ID, 'pack must never hold the special card');
    }
  }
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    for (let i = 0; i < 500; i += 1) {
      assert.notEqual(rollCard(rng, { rarity }).id, UNTOUCHABLE_ID);
    }
  }

  let profile = defaultProfile();
  const now = utc('2026-07-01T12:00:00Z');
  for (let i = 0; i < 200; i += 1) {
    const result = openRipForProfile(profile, now, rng);
    assert.equal(result.ok, true);
    for (const card of result.cards) assert.notEqual(card.id, UNTOUCHABLE_ID);
    profile = { ...result.profile, lastRipDay: null };
  }
  let all = { ...defaultProfile(), extraRips: 5 };
  for (let i = 0; i < 40; i += 1) {
    const result = openAllRipsForProfile(all, now, rng);
    assert.equal(result.ok, true);
    for (const item of result.pulled) assert.notEqual(item.card.id, UNTOUCHABLE_ID);
    all = { ...result.profile, lastRipDay: null, extraRips: 5 };
  }
});

test('the computer never picks the Freddie Mercury card', () => {
  const rng = seededRng(11);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (let i = 0; i < 1000; i += 1) {
      assert.notEqual(pickAiCard(difficulty, rng).id, UNTOUCHABLE_ID);
    }
  }
  const battle = createBattle({
    id: 'b1',
    challenger: { userId: PLAYER_ID, name: 'Freddie_Mercury', card: FREDDIE },
    opponent: { userId: AI_ID, name: 'CPU', card: pickAiCard('hard', rng) },
    now: utc('2026-07-01T12:00:00Z'),
  });
  assert.notEqual(battle.players[AI_ID].card_id, UNTOUCHABLE_ID);
  assert.equal(battle.players[PLAYER_ID].card_id, UNTOUCHABLE_ID);
  assert.equal(battle.players[PLAYER_ID].hp, BIG);
  assert.equal(battle.players[PLAYER_ID].max_hp, BIG);
});

// ---------- Only the username Freddie_Mercury gets the card ----------

test('the online service gives the card only when Freddie_Mercury is claimed', async () => {
  const store = memoryStore();
  for (const name of ['Ani', 'Freddie', 'Freddie_Mercury2', 'FreddieMercury', 'xFreddie_Merc', 'Ani_Freddie_Merc']) {
    const claimed = await claimUsername(store, name, { now: T0 });
    assert.equal(claimed.ok, true, `${name} can be claimed`);
    assert.equal(claimed.granted, undefined, `${name} must not get the special card`);
    assert.deepEqual(specialGrant(name), { ok: true, cards: [] });
  }

  const freddieStore = memoryStore();
  const first = await claimUsername(freddieStore, 'Freddie_Mercury', { now: T0 });
  assert.deepEqual(first, { ok: true, name: 'Freddie_Mercury', granted: [SPECIAL_CARD_ID] });
  assert.deepEqual(specialGrant('Freddie_Mercury'), { ok: true, name: 'Freddie_Mercury', cards: [SPECIAL_CARD_ID] });
  for (const attempt of ['Freddie_Mercury', 'freddie_mercury', 'FREDDIE_MERCURY', 'Ani']) {
    if (attempt === 'Ani') {
      const other = await claimUsername(freddieStore, attempt, { now: T0 + 1 });
      assert.equal(other.ok, true);
      assert.equal(other.granted, undefined);
    } else {
      const again = await claimUsername(freddieStore, attempt, { now: T0 + 1 });
      assert.equal(again.ok, false);
      assert.equal(again.error, 'username_taken');
    }
  }
});

test('the /api/grant endpoint returns the card for Freddie_Mercury only', async () => {
  const store = memoryStore();
  const ask = async (name) => {
    const request = new Request(`https://example.test/api/grant?name=${encodeURIComponent(name)}`);
    const response = await handleOnlineRequest(request, store, { now: () => T0 });
    return response.json();
  };
  assert.deepEqual(await ask('Freddie_Mercury'), {
    ok: true,
    name: 'Freddie_Mercury',
    cards: [SPECIAL_CARD_ID],
  });
  assert.deepEqual(await ask('Ani'), { ok: true, cards: [] });
  assert.deepEqual(await ask('Freddie'), { ok: true, cards: [] });
  assert.deepEqual(await ask(''), { ok: true, cards: [] });
});

test('client helpers: only Freddie_Mercury is special, and the save can be cleared', async () => {
  assert.equal(isSpecialUsername('Freddie_Mercury'), true);
  assert.equal(isSpecialUsername('Ani'), false);
  assert.equal(isSpecialUsername(''), false);
  assert.equal(isSpecialUsername(null), false);

  const calls = [];
  const client = createOnlineClient({
    base: 'https://example.test',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true, cards: [SPECIAL_CARD_ID] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const grant = await client.getGrant('Freddie_Mercury');
  assert.deepEqual(grant, { ok: true, cards: [SPECIAL_CARD_ID] });
  assert.equal(calls[0].url, 'https://example.test/api/grant?name=Freddie_Mercury');

  const storage = memoryStorage();
  storage.setItem('daily-rip-app-online-v1', JSON.stringify({ username: 'Ani' }));
  clearOnlineIdentity(storage);
  assert.equal(storage.getItem('daily-rip-app-online-v1'), null);
});

test('online rooms: only Freddie_Mercury can pick the special card and the photo shows in the battle', async () => {
  const store = memoryStore();
  await claimUsername(store, 'Ani', { now: T0 });
  await claimUsername(store, 'Bob', { now: T0 });
  const room = await createRoom(store, { name: 'Ani', now: T0, rng: seededRng(1) });
  const joined = await joinRoom(store, { code: room.code, name: 'Bob', now: T0 + 1000, rng: seededRng(2) });
  assert.equal(joined.ok, true);
  const refused = await pickCard(store, { code: room.code, token: room.token, cardId: UNTOUCHABLE_ID, now: T0 + 2000 });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'bad_card');

  await claimUsername(store, 'Freddie_Mercury', { now: T0 });
  const freddieRoom = await createRoom(store, { name: 'Freddie_Mercury', now: T0 + 3000, rng: seededRng(3) });
  assert.equal(freddieRoom.ok, true);
  const friend = await joinRoom(store, { code: freddieRoom.code, name: 'Bob', now: T0 + 4000, rng: seededRng(4) });
  assert.equal(friend.ok, true);
  const picked = await pickCard(store, {
    code: freddieRoom.code,
    token: freddieRoom.token,
    cardId: UNTOUCHABLE_ID,
    now: T0 + 5000,
    rng: seededRng(5),
  });
  assert.equal(picked.ok, true);
  assert.equal(picked.picks.host, UNTOUCHABLE_ID);
  const friendPick = await pickCard(store, {
    code: freddieRoom.code,
    token: friend.token,
    cardId: 'abyss-dragon',
    now: T0 + 6000,
    rng: seededRng(6),
  });
  assert.equal(friendPick.status, 'finished');
  assert.ok(friendPick.battle, 'battle finished');
  assert.equal(friendPick.battle.cards.host, UNTOUCHABLE_ID);
  assert.equal(friendPick.battle.winnerRole, 'host', 'Freddie Mercury is Untouchable and wins');
  const lastStep = friendPick.battle.steps[friendPick.battle.steps.length - 1];
  assert.equal(lastStep.players.host.card_id, UNTOUCHABLE_ID);
  assert.equal(getCard(lastStep.players.host.card_id).image, 'images/cards/freddie-mercury.jpg');
  assert.equal(lastStep.players.host.hp, BIG);
  assert.equal(lastStep.players.host.max_hp, BIG);
  assert.ok(friendPick.battle.steps.some((step) => String(step.action).startsWith('move:')), 'named moves are used');
});

// ---------- Untouchable in battle ----------

function battleWithFreddie(foeId, freddieFirst = false) {
  return freddieFirst
    ? createBattle({
        id: `b-${foeId}`,
        challenger: { userId: 'freddie', name: 'Freddie_Mercury', card: FREDDIE },
        opponent: { userId: 'foe', name: 'Foe', card: getCard(foeId) },
        now: utc('2026-07-01T12:00:00Z'),
      })
    : createBattle({
        id: `b-${foeId}`,
        challenger: { userId: 'foe', name: 'Foe', card: getCard(foeId) },
        opponent: { userId: 'freddie', name: 'Freddie_Mercury', card: FREDDIE },
        now: utc('2026-07-01T12:00:00Z'),
      });
}

test('Untouchable takes no damage from an attack, even a boosted one', () => {
  const battle = battleWithFreddie('solar-lion'); // attack 8, boost +5
  assert.equal(applyAction(battle, 'foe', 'ability').ok, true);
  assert.equal(battle.players.foe.boost, 5);
  assert.equal(applyAction(battle, 'freddie', 'pass').ok, true);
  assert.equal(applyAction(battle, 'foe', 'attack').ok, true);
  assert.equal(battle.players.freddie.hp, BIG, 'boosted attack deals no damage');
  assert.equal(battle.players.freddie.shield, 0);
  assert.ok(battle.log.some((line) => line.includes('Untouchable')), 'log says Untouchable');
});

test('Untouchable cannot be stunned or drained, and the stun does not keep the turn', () => {
  const stunBattle = battleWithFreddie('abyss-dragon');
  assert.equal(applyAction(stunBattle, 'foe', 'ability').ok, true);
  assert.equal(stunBattle.players.freddie.skip, false, 'no stun');
  assert.equal(stunBattle.turn, 'freddie', 'foe does not get a free turn');
  assert.equal(stunBattle.players.freddie.hp, BIG);

  const drainBattle = battleWithFreddie('elder-phoenix');
  const before = drainBattle.players.foe.hp;
  assert.equal(applyAction(drainBattle, 'foe', 'ability').ok, true);
  assert.equal(drainBattle.players.freddie.hp, BIG, 'drain deals no damage');
  assert.ok(drainBattle.players.foe.hp >= before, 'the attacker still heals its own drain');
});

// ---------- The two named moves ----------

test('Death on Two Legs hits hard: 3939 damage kills a normal card', () => {
  const battle = battleWithFreddie('world-turtle', true);
  assert.equal(battle.turn, 'freddie');
  assert.equal(applyAction(battle, 'freddie', 'move:death-on-two-legs').ok, true);
  assert.equal(battle.players.foe.hp, 0);
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, 'freddie');
  assert.ok(battle.log.some((line) => line.includes('Death on Two Legs') && line.includes('3939 damage')));
  assert.ok(Number.isInteger(battle.players.foe.hp));
});

test('Mr. Bad Guy boosts the next attack and heals; both moves work on every turn', () => {
  const battle = battleWithFreddie('world-turtle', true);
  // Use Mr. Bad Guy twice on two turns (not limited to once per battle).
  assert.equal(applyAction(battle, 'freddie', 'move:mr-bad-guy').ok, true);
  assert.equal(battle.players.freddie.boost, 500);
  assert.equal(battle.players.freddie.hp, BIG);
  assert.equal(battle.turn, 'foe');
  assert.equal(applyAction(battle, 'foe', 'attack').ok, true);
  assert.equal(battle.players.freddie.hp, BIG, 'the foe still cannot hurt him');
  assert.equal(applyAction(battle, 'freddie', 'move:mr-bad-guy').ok, true, 'usable again next turn');
  assert.equal(battle.players.freddie.boost, 1000);
  assert.equal(battle.players.freddie.ability_used, false, 'the passive Untouchable ability is not used up');
  assert.equal(applyAction(battle, 'foe', 'attack').ok, true);
  // Death on Two Legs includes the boost: 3939 + 1000.
  assert.equal(applyAction(battle, 'freddie', 'move:death-on-two-legs').ok, true);
  assert.equal(battle.players.foe.hp, 0);
  assert.equal(battle.status, 'finished');
  assert.ok(battle.log.some((line) => line.includes('Death on Two Legs') && line.includes('+1000 boost')));
});

test('Mr. Bad Guy heals up to max HP and both moves stay safe numbers', () => {
  const battle = battleWithFreddie('world-turtle', true);
  battle.players.freddie.hp = 1000;
  assert.equal(applyAction(battle, 'freddie', 'move:mr-bad-guy').ok, true);
  assert.equal(battle.players.freddie.hp, 1500, 'heals 500');
  assert.equal(applyAction(battle, 'foe', 'pass').ok, true);
  assert.equal(applyAction(battle, 'freddie', 'move:mr-bad-guy').ok, true);
  assert.equal(battle.players.freddie.hp, 2000);
  for (const value of Object.values(battle.players.freddie)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), 'no NaN or Infinity');
  }
});

test('unknown moves and moves on normal cards are refused without changing the battle', () => {
  const freddieBattle = battleWithFreddie('world-turtle', true);
  const bad = applyAction(freddieBattle, 'freddie', 'move:no-such-move');
  assert.equal(bad.ok, false);
  assert.equal(freddieBattle.turn, 'freddie');
  assert.equal(freddieBattle.players.foe.hp, 14);

  const normal = createBattle({
    id: 'b-normal',
    challenger: { userId: 'p1', name: 'P1', card: getCard('world-turtle') },
    opponent: { userId: 'p2', name: 'P2', card: getCard('star-whale') },
    now: utc('2026-07-01T12:00:00Z'),
  });
  const refused = applyAction(normal, 'p1', 'move:death-on-two-legs');
  assert.equal(refused.ok, false);
  assert.equal(normal.turn, 'p1');
});

// ---------- The computer against 3939 ----------

test('the computer does not crash against 3939 on any difficulty', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (let round = 0; round < 10; round += 1) {
      const rng = seededRng(100 + round);
      const battle = battleWithFreddie('chaos-kitty');
      let guard = 0;
      while (battle.status === 'active' && guard < 120) {
        const actor = battle.turn;
        const action = chooseAiAction(battle, actor, difficulty, rng);
        const result = applyAction(battle, actor, action);
        if (!result.ok) {
          const fallback = applyAction(battle, actor, 'attack');
          assert.equal(fallback.ok, true, `fallback attack failed after ${action}`);
        }
        for (const side of Object.values(battle.players)) {
          assert.ok(Number.isFinite(side.hp), 'HP must be a real number');
          assert.ok(Number.isFinite(side.max_hp), 'max HP must be a real number');
          assert.ok(side.hp >= 0 && side.hp <= side.max_hp, 'HP stays in range');
          assert.ok(Number.isFinite(side.boost) && Number.isFinite(side.shield), 'no NaN in boost or shield');
        }
        guard += 1;
      }
      assert.equal(battle.status, 'finished', `battle must end (${difficulty})`);
      assert.equal(battle.winner_id, 'freddie');
      assert.equal(battle.players.freddie.hp, BIG);
      assert.equal(battle.players.freddie.max_hp, BIG);
    }
  }
});

test('the AI still makes legal moves while it only faces Freddie', () => {
  const rng = seededRng(31);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (const foeId of ['abyss-dragon', 'solar-lion', 'world-turtle', 'nibbles-sock-goblin']) {
      const battle = battleWithFreddie(foeId);
      for (let i = 0; i < 12 && battle.status === 'active'; i += 1) {
        const actor = battle.turn;
        if (actor === 'freddie') {
          assert.equal(applyAction(battle, 'freddie', 'pass').ok, true);
          continue;
        }
        const action = chooseAiAction(battle, actor, difficulty, rng);
        const result = applyAction(battle, actor, action);
        if (!result.ok) assert.equal(applyAction(battle, actor, 'attack').ok, true);
        assert.equal(battle.players.freddie.hp, BIG, 'Freddie takes no damage');
        assert.equal(Number.isFinite(battle.players[actor].hp), true);
      }
    }
  }
});

test('online battle simulation with Freddie: 3939 HP at the end and the friend sees the card', () => {
  for (const guestCard of ['chaos-kitty', 'star-whale', 'abyss-dragon', 'nibbles-sock-goblin']) {
    const battle = simulateOnlineBattle({
      host: { name: 'Freddie_Mercury', cardId: UNTOUCHABLE_ID },
      guest: { name: 'Bob', cardId: guestCard },
      now: T0,
      rng: seededRng(21),
    });
    assert.equal(battle.winnerRole, 'host');
    assert.equal(battle.cards.host, UNTOUCHABLE_ID);
    for (const step of battle.steps) {
      assert.equal(step.players.host.hp, BIG, 'Freddie never loses HP');
      assert.equal(step.players.host.max_hp, BIG);
      assert.ok(Number.isFinite(step.players.guest.hp));
    }
    assert.equal(getCard(battle.cards.host).image, 'images/cards/freddie-mercury.jpg');
    assert.ok(battle.steps.some((step) => String(step.action).startsWith('move:')), 'Freddie uses his named moves');
  }
});

test('Freddie still wins a battle when the player controls him (moves selected by hand)', () => {
  const battle = createBattle({
    id: 'b-win',
    challenger: { userId: 'freddie', name: 'Freddie_Mercury', card: FREDDIE },
    opponent: { userId: 'foe', name: 'Foe', card: getCard('world-turtle') },
    now: utc('2026-07-01T12:00:00Z'),
  });
  assert.equal(applyAction(battle, 'freddie', 'move:death-on-two-legs').ok, true);
  assert.equal(battle.status, 'finished');
  assert.equal(battle.winner_id, 'freddie');
  assert.equal(battle.players.freddie.hp, BIG);
});
