import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, NORMAL_CARDS, RARITY_INFO, UNTOUCHABLE_ID, getCard, rollCard, rollPack } from '../app/js/cards.js';
import { applyAction, createBattle } from '../app/js/game.js';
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

// ---------- The card itself ----------

test('Freddie Mercury card exists with its photo, gold style and Untouchable rarity', () => {
  assert.ok(FREDDIE, 'freddie-mercury card is in the catalog');
  assert.equal(FREDDIE.id, 'freddie-mercury');
  assert.equal(FREDDIE.name, 'Freddie Mercury');
  assert.equal(FREDDIE.rarity, 'untouchable');
  assert.equal(RARITY_INFO.untouchable.label, 'Untouchable');
  assert.equal(FREDDIE.attack, 20);
  assert.equal(FREDDIE.health, 20);
  assert.equal(FREDDIE.ability.name, 'Untouchable');
  assert.equal(FREDDIE.ability.type, 'untouchable');
  assert.equal(FREDDIE.image, 'images/cards/freddie-mercury.jpg');

  const file = path.join(root, 'app', FREDDIE.image);
  assert.ok(existsSync(file), 'photo file exists');
  const info = statSync(file);
  assert.ok(info.size > 1000 && info.size < 50000, `photo size ${info.size}`);
  const head = readFileSync(file).subarray(0, 3);
  assert.deepEqual([...head], [0xff, 0xd8, 0xff], 'photo is a JPEG');
  // It is a real photograph, not the flat cartoon style: the JPEG is a 256x256 square.
  const bytes = readFileSync(file);
  let dims = null;
  for (let i = 2; i < bytes.length - 9; i += 1) {
    if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
      dims = { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      break;
    }
  }
  assert.deepEqual(dims, { width: 256, height: 256 }, 'photo is 256x256');

  // Gold style in the stylesheet.
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  assert.ok(css.includes('.r-untouchable'), 'rarity colour class');
  assert.ok(css.includes('#ffd700'), 'gold colour');
  assert.ok(css.includes('gold-shine'), 'shine animation');
  assert.ok(css.includes('.card-face.r-untouchable'), 'gold card face rule');
  // Offline cache lists the new photo.
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(sw.includes('images/cards/freddie-mercury.jpg'));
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
  // A battle with Freddie on the human side: the computer still picks a normal card.
  const battle = createBattle({
    id: 'b1',
    challenger: { userId: PLAYER_ID, name: 'Freddie_Mercury', card: FREDDIE },
    opponent: { userId: AI_ID, name: 'CPU', card: pickAiCard('hard', rng) },
    now: utc('2026-07-01T12:00:00Z'),
  });
  assert.notEqual(battle.players[AI_ID].card_id, UNTOUCHABLE_ID);
  assert.equal(battle.players[PLAYER_ID].card_id, UNTOUCHABLE_ID);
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

  // Another store where the real name is free: the claim gives the card once.
  const freddieStore = memoryStore();
  const first = await claimUsername(freddieStore, 'Freddie_Mercury', { now: T0 });
  assert.deepEqual(first, { ok: true, name: 'Freddie_Mercury', granted: [SPECIAL_CARD_ID] });
  assert.deepEqual(specialGrant('Freddie_Mercury'), { ok: true, name: 'Freddie_Mercury', cards: [SPECIAL_CARD_ID] });
  // The name is now taken for everybody else, so nobody else can get the card.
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
  // Other players are refused, even if they ask for the card by id.
  const store = memoryStore();
  await claimUsername(store, 'Ani', { now: T0 });
  await claimUsername(store, 'Bob', { now: T0 });
  const room = await createRoom(store, { name: 'Ani', now: T0, rng: seededRng(1) });
  const joined = await joinRoom(store, { code: room.code, name: 'Bob', now: T0 + 1000, rng: seededRng(2) });
  const refused = await pickCard(store, { code: room.code, token: room.token, cardId: UNTOUCHABLE_ID, now: T0 + 2000 });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'bad_card');

  // Freddie_Mercury picks it. His friend sees the card and its picture in the battle.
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
  // The picture for the special card exists and is the photo path.
  assert.equal(getCard(lastStep.players.host.card_id).image, 'images/cards/freddie-mercury.jpg');
  assert.equal(getCard(UNTOUCHABLE_ID).image, 'images/cards/freddie-mercury.jpg');
  // The friend never lost HP on the Untouchable side... rather Freddie stayed at full HP.
  assert.equal(lastStep.players.host.hp, 20);
  assert.equal(lastStep.players.host.max_hp, 20);
});

// ---------- Untouchable in battle ----------

function battleWithFreddie(foeId) {
  return createBattle({
    id: `b-${foeId}`,
    challenger: { userId: 'foe', name: 'Foe', card: getCard(foeId) },
    opponent: { userId: 'freddie', name: 'Freddie_Mercury', card: FREDDIE },
    now: utc('2026-07-01T12:00:00Z'),
  });
}

test('Untouchable takes no damage from an attack, even with boost', () => {
  const battle = battleWithFreddie('solar-lion'); // attack 8, boost +5
  assert.equal(applyAction(battle, 'foe', 'ability').ok, true);
  assert.equal(battle.players.foe.boost, 5);
  assert.equal(applyAction(battle, 'freddie', 'pass').ok, true);
  assert.equal(applyAction(battle, 'foe', 'attack').ok, true);
  assert.equal(battle.players.freddie.hp, 20, 'boosted attack deals no damage');
  assert.equal(battle.players.freddie.shield, 0);
  assert.ok(battle.log.some((line) => line.includes('Untouchable')), 'log says Untouchable');
});

test('Untouchable cannot be stunned or drained, and the stun does not keep the turn', () => {
  // Stun: abyss-dragon. Freddie must not skip and the turn moves to Freddie.
  const stunBattle = battleWithFreddie('abyss-dragon');
  assert.equal(applyAction(stunBattle, 'foe', 'ability').ok, true);
  assert.equal(stunBattle.players.freddie.skip, false, 'no stun');
  assert.equal(stunBattle.turn, 'freddie', 'foe does not get a free turn');
  assert.equal(applyAction(stunBattle, 'freddie', 'attack').ok, true, 'Freddie can act');
  assert.equal(stunBattle.players.foe.hp, 0, 'Freddie hits for 20 and wins');
  assert.equal(stunBattle.status, 'finished');

  // Drain: elder-phoenix deals 4 and heals 4. Freddie loses nothing.
  const drainBattle = battleWithFreddie('elder-phoenix');
  const before = drainBattle.players.foe.hp;
  assert.equal(applyAction(drainBattle, 'foe', 'ability').ok, true);
  assert.equal(drainBattle.players.freddie.hp, 20, 'drain deals no damage');
  assert.ok(drainBattle.players.foe.hp >= before, 'the attacker still heals its own drain');
});

test('Untouchable wins a normal battle; his own ability is a taunt and works once', () => {
  const battle = createBattle({
    id: 'b-win',
    challenger: { userId: 'freddie', name: 'Freddie_Mercury', card: FREDDIE },
    opponent: { userId: 'foe', name: 'Foe', card: getCard('world-turtle') },
    now: utc('2026-07-01T12:00:00Z'),
  });
  assert.equal(battle.turn, 'freddie');
  assert.equal(applyAction(battle, 'freddie', 'ability').ok, true);
  assert.equal(battle.players.freddie.hp, 20);
  assert.equal(battle.turn, 'foe', 'using the taunt passes the turn');
  assert.equal(applyAction(battle, 'freddie', 'ability').ok, false, 'ability works once per battle');
  assert.equal(applyAction(battle, 'foe', 'attack').ok, true);
  assert.equal(battle.players.freddie.hp, 20);
  assert.equal(applyAction(battle, 'freddie', 'attack').ok, true);
  assert.equal(battle.status, 'finished', '20 damage ends the fight');
  assert.equal(battle.winner_id, 'freddie');
});

test('online battle simulation with Freddie: full HP at the end and the friend sees the card', () => {
  const battle = simulateOnlineBattle({
    host: { name: 'Freddie_Mercury', cardId: UNTOUCHABLE_ID },
    guest: { name: 'Bob', cardId: 'chaos-kitty' },
    now: T0,
    rng: seededRng(21),
  });
  assert.equal(battle.winnerRole, 'host');
  assert.equal(battle.cards.host, UNTOUCHABLE_ID);
  for (const step of battle.steps) {
    assert.equal(step.players.host.hp, 20, 'Freddie never loses HP');
  }
  assert.equal(getCard(battle.cards.host).image, 'images/cards/freddie-mercury.jpg');
});

test('the AI still makes legal moves against Freddie', () => {
  const battle = battleWithFreddie('abyss-dragon');
  const rng = seededRng(31);
  for (let i = 0; i < 10 && battle.status === 'active'; i += 1) {
    const actor = battle.turn;
    const action = chooseAiAction(battle, actor, 'hard', rng);
    const result = applyAction(battle, actor, action);
    assert.equal(result.ok, true, `action ${action} is legal`);
  }
});
