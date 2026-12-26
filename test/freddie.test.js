import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARDS,
  NORMAL_CARDS,
  RARITY_INFO,
  SPECIAL_CARD_IDS,
  SPECIAL_CARDS,
  UNTOUCHABLE_ID,
  getCard,
  rollCard,
  rollPack,
} from '../app/js/cards.js';
import { MAX_BATTLE_TURNS, applyAction, createBattle, getCardMove } from '../app/js/game.js';
import { AI_ID, PLAYER_ID, pickAiCard, chooseAiAction } from '../app/js/ai.js';
import { defaultProfile, normalizeProfile, openAllRipsForProfile, openRipForProfile } from '../app/js/profile.js';
import {
  claimUsername,
  createRoom,
  handleOnlineRequest,
  joinRoom,
  memoryStore,
  pickCard,
  simulateOnlineBattle,
  specialGrant,
  usernameKey,
} from '../app/js/online-core.js';
import { clearOnlineIdentity, createOnlineClient, isSpecialUsername } from '../app/js/online.js';
import { memoryStorage } from '../app/js/storage.js';
import { seededRng, utc } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const BIG = 3939;

// The four special cards, with the exact move names and effects.
const BAND = [
  {
    id: 'freddie-mercury',
    name: 'Freddie Mercury',
    emoji: '🎤',
    moves: [
      { id: 'death-on-two-legs', name: 'Death on Two Legs', type: 'strike', bonus: 0 },
      { id: 'mr-bad-guy', name: 'Mr. Bad Guy', type: 'power-up', boost: 500, heal: 500 },
    ],
  },
  {
    id: 'brian-may',
    name: 'Brian May',
    emoji: '🎸',
    moves: [
      { id: 'all-dead-all-dead', name: 'All Dead, All Dead', type: 'strike', bonus: 500 },
      {
        id: 'too-much-love-will-kill-you',
        name: 'Too Much Love Will Kill You',
        type: 'power-up',
        boost: 400,
        heal: 700,
      },
    ],
  },
  {
    id: 'roger-taylor',
    name: 'Roger Taylor',
    emoji: '🥁',
    moves: [
      { id: 'im-in-love-with-my-car', name: "I'm in Love with My Car", type: 'strike', bonus: 900 },
      { id: 'we-will-rock-you', name: 'We Will Rock You', type: 'power-up', boost: 900, heal: 200 },
    ],
  },
  {
    id: 'john-deacon',
    name: 'John Deacon',
    emoji: '🎹',
    moves: [
      { id: 'youre-my-best-friend', name: "You're My Best Friend", type: 'power-up', boost: 300, heal: 1000 },
      { id: 'i-want-to-break-free', name: 'I Want to Break Free', type: 'strike', bonus: 300 },
    ],
  },
];
const SPECIAL_NAMES = BAND.map((member) => member.moves.map((move) => move.name));
const FREDDIE = getCard(UNTOUCHABLE_ID);

function strikeOf(member) {
  return member.moves.find((move) => move.type === 'strike');
}
function boostOf(member) {
  return member.moves.find((move) => move.type === 'power-up');
}

function squareDims(bytes) {
  let dims = null;
  for (let i = 2; i < bytes.length - 9; i += 1) {
    if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) {
      dims = { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      break;
    }
  }
  return dims;
}

// ---------- The cards themselves ----------

test('the sign in example username is neutral and ani_2026 is gone from the app and docs', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const index = readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(main.includes('placeholder="e.g. RipFan_42"'), 'sign in example is RipFan_42');
  assert.ok(!/ani_2026/i.test(main), 'main.js must not show ani_2026');
  assert.ok(!/ani_2026/i.test(index), 'index.html must not show ani_2026');
  assert.ok(!/ani_2026/i.test(readme), 'README must not show ani_2026');
});

test('the four band cards exist with 3939 attack, 3939 health, a real 256x256 photo and exact move names', () => {
  assert.deepEqual(SPECIAL_CARD_IDS, ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon']);
  assert.deepEqual(SPECIAL_CARDS.map((card) => card.id), SPECIAL_CARD_IDS);
  assert.equal(CARDS.length, 3087);
  assert.equal(NORMAL_CARDS.length, 3080);
  assert.equal(RARITY_INFO.untouchable.label, 'Untouchable');

  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(sw.includes('daily-rip-web-v51'), 'new offline cache version');
  assert.ok(sw.includes("url.pathname.startsWith('/images/')"), 'Freddie photo is cached on first view');

  for (const member of BAND) {
    const card = getCard(member.id);
    assert.ok(card, `${member.id} is in the catalog`);
    assert.equal(card.id, member.id);
    assert.equal(card.name, member.name);
    assert.equal(card.emoji, member.emoji);
    assert.equal(card.rarity, 'untouchable', `${member.id} is Untouchable`);
    assert.equal(card.attack, BIG, `${member.id} attack is 3939`);
    assert.equal(card.health, BIG, `${member.id} health is 3939`);
    assert.equal(Number.isInteger(card.attack), true);
    assert.equal(Number.isInteger(card.health), true);
    assert.equal(card.ability.name, 'Untouchable');
    assert.equal(card.ability.type, 'untouchable');
    assert.equal(card.image, `images/cards/${member.id}.jpg`);
    assert.ok(existsSync(path.join(root, 'app', card.image)), `${card.image} exists for offline play`);

    // Two named moves with the exact spelling and capitals.
    assert.equal(Array.isArray(card.moves), true);
    assert.deepEqual(card.moves.map((move) => move.name), SPECIAL_NAMES[BAND.indexOf(member)]);
    assert.deepEqual(card.moves.map((move) => move.id), member.moves.map((move) => move.id));
    assert.deepEqual(card.moves.map((move) => move.type), member.moves.map((move) => move.type));
    for (const expected of member.moves) {
      const move = getCardMove(card, expected.id);
      assert.ok(move, `${member.id} has move ${expected.id}`);
      if (expected.type === 'strike') {
        const damage = BIG + expected.bonus;
        assert.equal(move.bonus ?? 0, expected.bonus, `${member.id} strike bonus`);
        assert.ok(move.text.includes(String(damage)), `${member.id} strike text shows ${damage}`);
      } else {
        assert.equal(move.boost, expected.boost, `${member.id} boost`);
        assert.equal(move.heal, expected.heal, `${member.id} heal`);
        assert.ok(move.text.includes(`+${expected.boost}`) && move.text.includes(String(expected.heal)));
      }
    }

    // Real photo: 256x256 JPEG, small enough for phones.
    const file = path.join(root, 'app', card.image);
    assert.ok(existsSync(file), `${member.id} photo exists`);
    const info = statSync(file);
    assert.ok(info.size > 1000 && info.size < 50000, `${member.id} photo size ${info.size}`);
    const bytes = readFileSync(file);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], `${member.id} photo is a JPEG`);
    assert.deepEqual(squareDims(bytes), { width: 256, height: 256 }, `${member.id} photo is 256x256`);
  }
  // The three new photos are different files with different bytes.
  const hashes = new Set(BAND.map((member) => readFileSync(path.join(root, 'app', 'images', 'cards', `${member.id}.jpg`)).toString('base64')));
  assert.equal(hashes.size, 4, 'all four photos are different pictures');
});

test('the holographic border class is only on the four band cards and the normal cards are unchanged', () => {
  // Only the four special cards have the untouchable rarity (the class that draws the holo border).
  assert.deepEqual(CARDS.filter((card) => card.rarity === 'untouchable').map((card) => card.id), SPECIAL_CARD_IDS);
  for (const card of NORMAL_CARDS) {
    assert.notEqual(card.rarity, 'untouchable', `${card.id} must not carry the holo class`);
    assert.equal(card.moves, undefined, `${card.id} must stay a normal one-ability card`);
    assert.ok(['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'].includes(card.rarity));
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
  // Normal and band cards print real values; the fake Sushi display is separate.
  assert.ok(main.includes('const shownAttack = (card) => (isLoserCard(card) ? 9999 : card.attack)'));
  assert.ok(main.includes('const shownHealth = (card) => (isLoserCard(card) ? 9999 : card.health)'));
  assert.ok(main.includes('⚔️ ${card.attack}') || main.includes('⚔️ ${shownAttack'));
  assert.ok(main.includes('${side.hp} / ${side.max_hp} HP'));
  assert.ok(!/Math\.round\(card\.attack|toFixed\(|formatNumber/.test(main), 'no rounded stat format');
  // Large numbers get a smaller font class so the layout holds.
  assert.ok(main.includes('big-num'));
  assert.ok(readFileSync(path.join(root, 'app', 'styles.css'), 'utf8').includes('.big-num'));
});

// ---------- Never in rips, Rip all, rewards or computer picks ----------

test('the band cards never come out of a rip or Rip all', () => {
  assert.equal(NORMAL_CARDS.length, 3080);
  for (const id of SPECIAL_CARD_IDS) {
    assert.ok(!NORMAL_CARDS.some((card) => card.id === id), `${id} is not a normal card`);
  }

  const rng = seededRng(7);
  for (let i = 0; i < 4000; i += 1) {
    for (const card of rollPack(rng)) {
      assert.ok(!SPECIAL_CARD_IDS.includes(card.id), `pack must never hold ${card.id}`);
      assert.ok(['common', 'rare', 'epic', 'legendary'].includes(card.rarity), `free rip must stay on the base rarities: ${card.rarity}`);
    }
  }
  for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
    for (let i = 0; i < 500; i += 1) {
      assert.ok(!SPECIAL_CARD_IDS.includes(rollCard(rng, { rarity }).id));
    }
  }

  let profile = defaultProfile();
  const now = utc('2026-07-01T12:00:00Z');
  for (let i = 0; i < 200; i += 1) {
    const result = openRipForProfile(profile, now, rng);
    assert.equal(result.ok, true);
    for (const card of result.cards) assert.ok(!SPECIAL_CARD_IDS.includes(card.id));
    profile = { ...result.profile, lastRipDay: null };
  }
  let all = { ...defaultProfile(), extraRips: 5 };
  for (let i = 0; i < 40; i += 1) {
    const result = openAllRipsForProfile(all, now, rng);
    assert.equal(result.ok, true);
    for (const item of result.pulled) assert.ok(!SPECIAL_CARD_IDS.includes(item.card.id));
    all = { ...result.profile, lastRipDay: null, extraRips: 5 };
  }
});

test('the computer never picks a band card', () => {
  const rng = seededRng(11);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (let i = 0; i < 1000; i += 1) {
      assert.ok(!SPECIAL_CARD_IDS.includes(pickAiCard(difficulty, rng).id));
    }
  }
  for (const member of BAND) {
    const battle = createBattle({
      id: `b-${member.id}`,
      challenger: { userId: PLAYER_ID, name: 'Freddie_Mercury', card: getCard(member.id) },
      opponent: { userId: AI_ID, name: 'CPU', card: pickAiCard('hard', rng) },
      now: utc('2026-07-01T12:00:00Z'),
    });
    assert.ok(!SPECIAL_CARD_IDS.includes(battle.players[AI_ID].card_id));
    assert.equal(battle.players[PLAYER_ID].card_id, member.id);
    assert.equal(battle.players[PLAYER_ID].hp, BIG);
    assert.equal(battle.players[PLAYER_ID].max_hp, BIG);
  }
});

// ---------- Only the username Freddie_Mercury gets the cards ----------

test('the online service gives all four cards only when Freddie_Mercury is claimed', async () => {
  const store = memoryStore();
  for (const name of ['Ani', 'Freddie', 'Freddie_Mercury2', 'FreddieMercury', 'xFreddie_Merc', 'Ani_Freddie_Merc']) {
    const claimed = await claimUsername(store, name, { now: T0 });
    assert.equal(claimed.ok, true, `${name} can be claimed`);
    assert.equal(claimed.granted, undefined, `${name} must not get the special cards`);
    assert.deepEqual(specialGrant(name), { ok: true, cards: [] });
  }

  const freddieStore = memoryStore();
  const first = await claimUsername(freddieStore, 'Freddie_Mercury', { now: T0 });
  assert.deepEqual(first, { ok: true, name: 'Freddie_Mercury', granted: SPECIAL_CARD_IDS });
  assert.deepEqual(specialGrant('Freddie_Mercury'), {
    ok: true,
    name: 'Freddie_Mercury',
    cards: SPECIAL_CARD_IDS,
  });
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

test('the /api/grant endpoint returns the four cards for Freddie_Mercury only', async () => {
  const store = memoryStore();
  const ask = async (name) => {
    const request = new Request(`https://example.test/api/grant?name=${encodeURIComponent(name)}`);
    const response = await handleOnlineRequest(request, store, { now: () => T0 });
    return response.json();
  };
  assert.deepEqual(await ask('Freddie_Mercury'), {
    ok: true,
    name: 'Freddie_Mercury',
    cards: SPECIAL_CARD_IDS,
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
      return new Response(JSON.stringify({ ok: true, cards: SPECIAL_CARD_IDS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const grant = await client.getGrant('Freddie_Mercury');
  assert.deepEqual(grant, { ok: true, cards: SPECIAL_CARD_IDS });
  assert.equal(calls[0].url, 'https://example.test/api/grant?name=Freddie_Mercury');

  const storage = memoryStorage();
  storage.setItem('daily-rip-app-online-v1', JSON.stringify({ username: 'Ani' }));
  clearOnlineIdentity(storage);
  assert.equal(storage.getItem('daily-rip-app-online-v1'), null);
});

test('online rooms: other players cannot pick any band card; Freddie_Mercury can, and the friend sees the photo card', async () => {
  const store = memoryStore();
  await claimUsername(store, 'Ani', { now: T0 });
  await claimUsername(store, 'Bob', { now: T0 });
  await claimUsername(store, 'Freddie_Mercury', { now: T0 });
  // Each test player owns at least 3 normal cards for a 3v3 team.
  const teamCards = ['nibbles-sock-goblin', 'mochi-moth', 'pebble-penguin', 'abyss-dragon', 'dust-bunny', 'candy-crab'];
  for (const name of ['Ani', 'Bob', 'Freddie_Mercury']) {
    await store.putProgress(
      usernameKey(name),
      normalizeProfile({ collection: Object.fromEntries(teamCards.map((id) => [id, 1])) }),
      T0,
    );
  }

  // Other players are refused for every special card, as host or as guest.
  for (const id of SPECIAL_CARD_IDS) {
    const room = await createRoom(store, { name: 'Ani', now: T0 + 100, rng: seededRng(1) });
    const joined = await joinRoom(store, { code: room.code, name: 'Bob', now: T0 + 1000, rng: seededRng(2) });
    assert.equal(joined.ok, true);
    const refusedHost = await pickCard(store, {
      code: room.code,
      token: room.token,
      cardIds: [id, 'nibbles-sock-goblin', 'mochi-moth'],
      now: T0 + 2000,
    });
    assert.equal(refusedHost.ok, false);
    assert.equal(refusedHost.error, 'bad_card', `Ani cannot pick ${id}`);
    const refusedGuest = await pickCard(store, {
      code: room.code,
      token: joined.token,
      cardIds: [id, 'abyss-dragon', 'dust-bunny'],
      now: T0 + 2500,
    });
    assert.equal(refusedGuest.ok, false);
    assert.equal(refusedGuest.error, 'bad_card', `Bob cannot pick ${id}`);
  }

  // Freddie_Mercury can pick each card, and the friend sees the photo card in the battle.
  let seed = 10;
  for (const member of BAND) {
    seed += 1;
    const freddieRoom = await createRoom(store, { name: 'Freddie_Mercury', now: T0 + 3000 + seed, rng: seededRng(seed++) });
    assert.equal(freddieRoom.ok, true);
    const friend = await joinRoom(store, {
      code: freddieRoom.code,
      name: 'Bob',
      now: T0 + 4000 + seed,
      rng: seededRng(seed++),
    });
    assert.equal(friend.ok, true);
    const picked = await pickCard(store, {
      code: freddieRoom.code,
      token: freddieRoom.token,
      cardIds: [member.id, 'nibbles-sock-goblin', 'mochi-moth'],
      now: T0 + 5000 + seed,
      rng: seededRng(seed++),
    });
    assert.equal(picked.ok, true, `Freddie_Mercury can pick ${member.id}`);
    assert.equal(picked.picks.host[0], member.id);
    const friendPick = await pickCard(store, {
      code: freddieRoom.code,
      token: friend.token,
      cardIds: ['abyss-dragon', 'dust-bunny', 'candy-crab'],
      now: T0 + 6000 + seed,
      rng: seededRng(seed++),
    });
    assert.equal(friendPick.status, 'finished');
    assert.ok(friendPick.battle, 'battle finished');
    assert.equal(friendPick.battle.cards.host, member.id);
    assert.equal(friendPick.battle.winnerRole, 'host', `${member.id} is Untouchable and wins`);
    const lastStep = friendPick.battle.steps[friendPick.battle.steps.length - 1];
    // The friend's view has the host side with card id, photo path, name and 3939 HP.
    assert.equal(lastStep.players.host.card_id, member.id);
    const shown = getCard(lastStep.players.host.card_id);
    assert.equal(shown.name, member.name);
    assert.equal(shown.image, `images/cards/${member.id}.jpg`);
    assert.equal(lastStep.players.host.hp, BIG);
    assert.equal(lastStep.players.host.max_hp, BIG);
    assert.ok(friendPick.battle.steps.some((step) => String(step.action).startsWith('move:')), 'named moves are used');
  }
});

// ---------- Untouchable in battle ----------

function battleWithBand(memberId, foeId, bandFirst = false) {
  const bandCard = getCard(memberId);
  return bandFirst
    ? createBattle({
        id: `b-${memberId}-${foeId}`,
        challenger: { userId: 'band', name: 'Freddie_Mercury', card: bandCard },
        opponent: { userId: 'foe', name: 'Foe', card: getCard(foeId) },
        now: utc('2026-07-01T12:00:00Z'),
      })
    : createBattle({
        id: `b-${foeId}-${memberId}`,
        challenger: { userId: 'foe', name: 'Foe', card: getCard(foeId) },
        opponent: { userId: 'band', name: 'Freddie_Mercury', card: bandCard },
        now: utc('2026-07-01T12:00:00Z'),
      });
}

test('Untouchable works for each band card: no damage from an attack, a boost, a stun or a drain', () => {
  for (const member of BAND) {
    // Boosted attack does nothing.
    const hitBattle = battleWithBand(member.id, 'solar-lion'); // attack 13, boost +5
    assert.equal(applyAction(hitBattle, 'foe', 'ability').ok, true);
    assert.equal(hitBattle.players.foe.boost, 5);
    assert.equal(applyAction(hitBattle, 'band', 'pass').ok, true);
    assert.equal(applyAction(hitBattle, 'foe', 'attack').ok, true);
    assert.equal(hitBattle.players.band.hp, BIG, `${member.id} takes no damage`);
    assert.equal(hitBattle.players.band.max_hp, BIG);
    assert.equal(hitBattle.players.band.shield, 0);
    assert.ok(hitBattle.log.some((line) => line.includes('Untouchable')), 'log says Untouchable');

    // Stun does not stun and does not give a free turn.
    const stunBattle = battleWithBand(member.id, 'abyss-dragon');
    assert.equal(applyAction(stunBattle, 'foe', 'ability').ok, true);
    assert.equal(stunBattle.players.band.skip, false, `${member.id} cannot be stunned`);
    assert.equal(stunBattle.turn, 'band', 'foe does not get a free turn');
    assert.equal(stunBattle.players.band.hp, BIG);

    // Drain does no damage.
    const drainBattle = battleWithBand(member.id, 'elder-phoenix');
    assert.equal(applyAction(drainBattle, 'foe', 'ability').ok, true);
    assert.equal(drainBattle.players.band.hp, BIG, `${member.id} is not drained`);
  }
});

// ---------- Named moves for all four cards ----------

test('each band card has a hard strike move that kills a normal card with the right damage', () => {
  for (const member of BAND) {
    const strike = strikeOf(member);
    const battle = battleWithBand(member.id, 'world-turtle', true);
    assert.equal(battle.turn, 'band');
    assert.equal(applyAction(battle, 'band', `move:${strike.id}`).ok, true);
    assert.equal(battle.players.foe.hp, 0);
    assert.equal(battle.status, 'finished');
    assert.equal(battle.winner_id, 'band');
    assert.ok(
      battle.log.some((line) => line.includes(strike.name) && line.includes(`${BIG + strike.bonus} damage`)),
      `${member.id} log shows ${strike.name} and ${BIG + strike.bonus} damage`,
    );
    assert.ok(Number.isInteger(battle.players.foe.hp));
  }
});

test('each band card has a power-up move that boosts the next strike and heals; both moves work on every turn', () => {
  for (const member of BAND) {
    const strike = strikeOf(member);
    const boostMove = boostOf(member);
    const battle = battleWithBand(member.id, 'world-turtle', true);
    const startHp = 1000;
    battle.players.band.hp = startHp;

    // Use the power-up move twice on two turns (not limited to once per battle).
    assert.equal(applyAction(battle, 'band', `move:${boostMove.id}`).ok, true);
    assert.equal(battle.players.band.boost, boostMove.boost, `${member.id} boost`);
    assert.equal(battle.players.band.hp, Math.min(BIG, startHp + boostMove.heal), `${member.id} heals`);
    assert.equal(battle.turn, 'foe');
    assert.equal(applyAction(battle, 'foe', 'attack').ok, true);
    assert.equal(battle.players.band.hp, Math.min(BIG, startHp + boostMove.heal), 'the foe still cannot hurt them');
    assert.equal(applyAction(battle, 'band', `move:${boostMove.id}`).ok, true, 'usable again next turn');
    assert.equal(battle.players.band.boost, boostMove.boost * 2);
    assert.equal(battle.players.band.ability_used, false, 'the passive Untouchable ability is not used up');
    assert.equal(applyAction(battle, 'foe', 'attack').ok, true);

    // The strike includes the boost and the move bonus.
    assert.equal(applyAction(battle, 'band', `move:${strike.id}`).ok, true);
    assert.equal(battle.players.foe.hp, 0);
    assert.equal(battle.status, 'finished');
    assert.ok(
      battle.log.some(
        (line) =>
          line.includes(strike.name) &&
          line.includes(`${BIG + strike.bonus + boostMove.boost * 2} damage`) &&
          line.includes(`+${boostMove.boost * 2} boost`),
      ),
      `${member.id} strike includes the boost`,
    );
  }
});

test('power-up heals up to max HP and both moves stay safe numbers', () => {
  for (const member of BAND) {
    const boostMove = boostOf(member);
    const battle = battleWithBand(member.id, 'world-turtle', true);
    // Healing never goes over 3939.
    battle.players.band.hp = BIG - 100;
    assert.equal(applyAction(battle, 'band', `move:${boostMove.id}`).ok, true);
    assert.equal(battle.players.band.hp, BIG, 'heal is capped at max HP');
    assert.equal(applyAction(battle, 'foe', 'pass').ok, true);
    // A second use adds the boost again.
    battle.players.band.hp = 500;
    assert.equal(applyAction(battle, 'band', `move:${boostMove.id}`).ok, true);
    assert.equal(battle.players.band.hp, 500 + boostMove.heal);
    assert.equal(battle.players.band.boost, boostMove.boost * 2);
    for (const value of Object.values(battle.players.band)) {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), 'no NaN or Infinity');
    }
  }
});

test('unknown moves and moves on normal cards are refused without changing the battle', () => {
  for (const member of BAND) {
    const battle = battleWithBand(member.id, 'world-turtle', true);
    const bad = applyAction(battle, 'band', 'move:no-such-move');
    assert.equal(bad.ok, false);
    assert.equal(battle.turn, 'band');
    assert.equal(battle.players.foe.hp, 30);
    assert.equal(battle.turns, 0, 'a refused move does not count');
    // A move from another band card is not on this card.
    const other = BAND.find((entry) => entry.id !== member.id);
    const foreign = applyAction(battle, 'band', `move:${other.moves[0].id}`);
    assert.equal(foreign.ok, false);
  }

  const normal = battleWithBand('brian-may', 'world-turtle', true);
  normal.players.band.card_id = 'world-turtle';
  normal.players.foe.card_id = 'star-whale';
  const refused = applyAction(normal, 'band', 'move:death-on-two-legs');
  assert.equal(refused.ok, false);
  assert.equal(normal.turn, 'band');
});

test('a strike against another Untouchable card does no damage and does not end the battle', () => {
  for (const member of BAND) {
    const strike = strikeOf(member);
    const battle = battleWithBand(member.id, 'freddie-mercury', true);
    assert.equal(applyAction(battle, 'band', `move:${strike.id}`).ok, true);
    assert.equal(battle.players.foe.hp, BIG, 'the other card is Untouchable too');
    assert.equal(battle.status, 'active');
    assert.ok(battle.log.some((line) => line.includes('Untouchable') && line.includes('takes no damage')));
  }
});

// ---------- 3939 vs 3939 ends cleanly ----------

test('a 3939 vs 3939 battle ends as a draw at the move limit (player moves picked by hand)', () => {
  for (let i = 0; i < BAND.length; i += 1) {
    for (let j = i + 1; j < BAND.length; j += 1) {
      const a = BAND[i];
      const b = BAND[j];
      const battle = battleWithBand(a.id, b.id, true);
      const moves = { band: `move:${strikeOf(a).id}`, foe: `move:${strikeOf(b).id}` };
      let guard = 0;
      while (battle.status === 'active' && guard < MAX_BATTLE_TURNS + 5) {
        assert.equal(applyAction(battle, battle.turn, moves[battle.turn]).ok, true);
        guard += 1;
      }
      assert.equal(battle.status, 'finished', `${a.name} vs ${b.name} must end`);
      assert.equal(battle.winner_id, null, `${a.name} vs ${b.name} is a draw`);
      assert.equal(battle.turns, MAX_BATTLE_TURNS, 'ends exactly at the move limit');
      assert.equal(guard, MAX_BATTLE_TURNS);
      assert.equal(battle.players.band.hp, BIG);
      assert.equal(battle.players.foe.hp, BIG);
      assert.ok(battle.log.some((line) => line.includes('move limit') && line.includes('draw')));
      assert.equal(applyAction(battle, battle.turn, 'pass').ok, false, 'no moves after the draw');
    }
  }
});

test('a 3939 vs 3939 battle played by computer logic on every difficulty ends cleanly as a draw', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (const a of BAND) {
      for (const b of BAND) {
        const rng = seededRng(200 + BAND.indexOf(a) * 13 + BAND.indexOf(b));
        const battle = battleWithBand(a.id, b.id, true);
        let guard = 0;
        while (battle.status === 'active' && guard < MAX_BATTLE_TURNS + 5) {
          const actor = battle.turn;
          const action = chooseAiAction(battle, actor, difficulty, rng);
          const result = applyAction(battle, actor, action);
          if (!result.ok) assert.equal(applyAction(battle, actor, 'attack').ok, true);
          for (const side of Object.values(battle.players)) {
            assert.ok(Number.isFinite(side.hp) && side.hp >= 0 && side.hp <= side.max_hp);
            assert.ok(Number.isFinite(side.boost) && Number.isFinite(side.shield));
          }
          guard += 1;
        }
        assert.equal(battle.status, 'finished', `${a.name} vs ${b.name} (${difficulty}) must end`);
        assert.equal(battle.winner_id, null, `${a.name} vs ${b.name} (${difficulty}) is a draw`);
        assert.ok(guard <= MAX_BATTLE_TURNS, 'ends within the move limit');
        assert.equal(battle.players.band.hp, BIG);
        assert.equal(battle.players.foe.hp, BIG);
      }
    }
  }
});

test('online simulation of two 3939 cards ends as a draw and does not crash', () => {
  for (const a of BAND) {
    for (const b of BAND) {
      const battle = simulateOnlineBattle({
        host: { name: 'Freddie_Mercury', cardId: a.id },
        guest: { name: 'Friend', cardId: b.id },
        now: T0,
        rng: seededRng(31),
      });
      assert.equal(battle.winnerRole, null, `${a.id} vs ${b.id} is a draw`);
      assert.equal(battle.winnerName, null);
      assert.equal(battle.draw, true);
      assert.equal(battle.steps.length, MAX_BATTLE_TURNS);
      for (const step of battle.steps) {
        assert.equal(step.players.host.hp, BIG);
        assert.equal(step.players.guest.hp, BIG);
        assert.ok(Number.isFinite(step.players.host.boost) && Number.isFinite(step.players.guest.boost));
      }
      assert.ok(battle.steps.some((step) => String(step.action).startsWith('move:')), 'named moves are used');
    }
  }
});

// ---------- The computer against 3939 ----------

test('the computer does not crash against 3939 on any difficulty', () => {
  for (const member of BAND) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      for (let round = 0; round < 6; round += 1) {
        const rng = seededRng(100 + round);
        const battle = battleWithBand(member.id, 'chaos-kitty');
        let guard = 0;
        while (battle.status === 'active' && guard < MAX_BATTLE_TURNS + 5) {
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
        assert.equal(battle.status, 'finished', `battle must end (${member.id}, ${difficulty})`);
        assert.equal(battle.winner_id, 'band', `${member.id} wins vs a normal card`);
        assert.equal(battle.players.band.hp, BIG);
        assert.equal(battle.players.band.max_hp, BIG);
      }
    }
  }
});

test('the computer plays a band card without a crash and still only fights normal cards', () => {
  for (const member of BAND) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const rng = seededRng(55);
      const battle = createBattle({
        id: `cpu-${member.id}`,
        challenger: { userId: 'foe', name: 'Foe', card: getCard('solar-lion') },
        opponent: { userId: AI_ID, name: 'CPU', card: getCard(member.id) },
        now: utc('2026-07-01T12:00:00Z'),
      });
      let guard = 0;
      while (battle.status === 'active' && guard < MAX_BATTLE_TURNS + 5) {
        const action = chooseAiAction(battle, battle.turn, difficulty, rng);
        const result = applyAction(battle, battle.turn, action);
        if (!result.ok) assert.equal(applyAction(battle, battle.turn, 'pass').ok, true);
        guard += 1;
      }
      assert.equal(battle.status, 'finished');
      assert.equal(battle.winner_id, AI_ID);
      assert.equal(battle.players[AI_ID].hp, BIG);
      assert.equal(battle.players[AI_ID].max_hp, BIG);
    }
  }
});

test('AI legal actions on a band card are the two moves and pass only', () => {
  for (const member of BAND) {
    const battle = battleWithBand(member.id, 'chaos-kitty', true);
    const seen = new Set();
    for (let i = 0; i < 300; i += 1) {
      seen.add(chooseAiAction(battle, 'band', 'easy', seededRng(900 + i)));
    }
    for (const action of seen) {
      assert.ok(
        ['pass', ...member.moves.map((move) => `move:${move.id}`)].includes(action),
        `${member.id} legal action ${action}`,
      );
    }
    assert.ok(seen.has(`move:${member.moves[0].id}`));
  }
});

test('online battle simulation with each band card: 3939 HP at the end and the friend sees the photo card', () => {
  for (const member of BAND) {
    for (const guestCard of ['chaos-kitty', 'star-whale', 'abyss-dragon', 'nibbles-sock-goblin']) {
      const battle = simulateOnlineBattle({
        host: { name: 'Freddie_Mercury', cardId: member.id },
        guest: { name: 'Bob', cardId: guestCard },
        now: T0,
        rng: seededRng(21),
      });
      assert.equal(battle.winnerRole, 'host');
      assert.equal(battle.winnerName, 'Freddie_Mercury');
      assert.equal(battle.draw, false);
      assert.equal(battle.cards.host, member.id);
      for (const step of battle.steps) {
        assert.equal(step.players.host.card_id, member.id);
        assert.equal(step.players.host.hp, BIG, `${member.id} never loses HP`);
        assert.equal(step.players.host.max_hp, BIG);
        assert.ok(Number.isFinite(step.players.guest.hp));
      }
      assert.equal(getCard(battle.cards.host).image, `images/cards/${member.id}.jpg`);
      assert.ok(battle.steps.some((step) => String(step.action).startsWith('move:')), 'named moves are used');
    }
  }
});

test('a band card still wins a battle when the player controls it (moves selected by hand)', () => {
  for (const member of BAND) {
    const battle = battleWithBand(member.id, 'world-turtle', true);
    assert.equal(applyAction(battle, 'band', `move:${strikeOf(member).id}`).ok, true);
    assert.equal(battle.status, 'finished');
    assert.equal(battle.winner_id, 'band');
    assert.equal(battle.players.band.hp, BIG);
  }
});

test('normal battles still finish before the move limit', () => {
  const battle = createBattle({
    id: 'b-normal',
    challenger: { userId: 'p1', name: 'P1', card: FREDDIE },
    opponent: { userId: 'p2', name: 'P2', card: getCard('nibbles-sock-goblin') },
    now: utc('2026-07-01T12:00:00Z'),
  });
  assert.equal(applyAction(battle, 'p1', 'move:death-on-two-legs').ok, true);
  assert.equal(battle.turns, 1);
  assert.equal(battle.winner_id, 'p1');
});
