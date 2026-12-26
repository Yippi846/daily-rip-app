import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, getCard } from '../app/js/cards.js';
import {
  AWAY_MS,
  ROOM_TTL_MS,
  createRoom,
  getAccountProgress,
  getRoomState,
  joinRoom,
  memoryStore,
  pickCard,
  saveAccountProgress,
  signUpAccount,
  simulateOnlineBattle,
  usernameKey,
} from '../app/js/online-core.js';
import {
  ONLINE_MESSAGES,
  ONLINE_ROOM_KEY,
  ONLINE_TEAM_SIZE,
  clearOnlineRoom,
  createOnlineClient,
  loadOnlineRoom,
  saveOnlineRoom,
} from '../app/js/online.js';
import {
  defaultProfile,
  mergeProfiles,
  normalizeOnlineTeam,
  normalizeProfile,
} from '../app/js/profile.js';
import { memoryStorage } from '../app/js/storage.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);
const PASSWORD = 'secret123';

const CARD_POOL = [
  'abyss-dragon', 'star-whale', 'crumpet-corgi', 'nibbles-sock-goblin',
  'mochi-moth', 'pebble-penguin', 'knight-owl', 'dust-bunny',
  'candy-crab', 'ember-fox', 'moss-golem', 'copper-fish', 'pearl-parrot',
];

function team(ids) {
  return ids.map((id) => ({ cardId: id, card: getCard(id) }));
}

function collection(ids = CARD_POOL) {
  return Object.fromEntries(ids.map((id) => [id, 1]));
}

/** Two signed-in accounts with cards, a room and a guest. */
async function setupAccounts(names = ['Ani', 'Bob'], cardIds = CARD_POOL) {
  const store = memoryStore();
  const first = await signUpAccount(store, { name: names[0], password: PASSWORD, now: T0 });
  const second = await signUpAccount(store, { name: names[1], password: PASSWORD, now: T0 });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  await saveAccountProgress(store, {
    token: first.token,
    progress: normalizeProfile({ collection: collection(cardIds) }),
    now: T0 + 10,
  });
  await saveAccountProgress(store, {
    token: second.token,
    progress: normalizeProfile({ collection: collection(cardIds) }),
    now: T0 + 20,
  });
  const created = await createRoom(store, { name: names[0], now: T0 + 100, rng: seededRng(1) });
  assert.equal(created.ok, true);
  const joined = await joinRoom(store, {
    code: created.code,
    name: names[1],
    now: T0 + 1000,
    rng: seededRng(2),
  });
  assert.equal(joined.ok, true);
  return { store, first, second, created, joined };
}

test('3v3 fight: cards fight in order, winners carry remaining HP, side with cards left wins', () => {
  const hostIds = ['abyss-dragon', 'nibbles-sock-goblin', 'mochi-moth'];
  const guestIds = ['star-whale', 'dust-bunny', 'candy-crab'];
  let carryCheck = 0;
  let switchFirstTurn = 0;
  let winners = { host: 0, guest: 0, draw: 0 };
  for (let seed = 1; seed <= 30; seed += 1) {
    const result = simulateOnlineBattle({
      host: { name: 'Ani', team: team(hostIds) },
      guest: { name: 'Bob', team: team(guestIds) },
      now: T0,
      rng: seededRng(seed),
    });
    assert.deepEqual(result.teams, { host: hostIds, guest: guestIds });
    assert.equal(result.cards.host, hostIds[0]);
    assert.equal(result.cards.guest, guestIds[0]);
    assert.ok(result.steps.length > 0);
    assert.ok(result.duels.length >= 3 && result.duels.length <= 5, `duels ${result.duels.length}`);
    winners[result.winnerRole === null ? 'draw' : result.winnerRole] += 1;

    // Duels follow the team order: a card only loses once, and the next card comes in after it.
    let hi = 0;
    let gi = 0;
    for (const duel of result.duels) {
      if (duel.winnerRole === 'host') {
        assert.equal(duel.winnerRole, 'host');
        assert.equal(duel.winnerCardId, hostIds[hi]);
        assert.equal(duel.loserRole, 'guest');
        assert.equal(duel.loserCardId, guestIds[gi]);
        assert.equal(duel.loserName, 'Bob');
        assert.equal(duel.winnerName, 'Ani');
        gi += 1;
      } else {
        assert.equal(duel.winnerRole, 'guest');
        assert.equal(duel.winnerCardId, guestIds[gi]);
        assert.equal(duel.loserRole, 'host');
        assert.equal(duel.loserCardId, hostIds[hi]);
        hi += 1;
      }
    }
    // The fight ends when one side has no cards left.
    const winnerIndex = result.winnerRole === 'host' ? hi : gi;
    const loserIndex = result.winnerRole === 'host' ? gi : hi;
    assert.equal(loserIndex, 3, 'the losing side has no cards left');
    assert.ok(winnerIndex < 3, 'the winning side still has a card');
    assert.equal(result.duels.filter((duel) => duel.winnerRole === result.winnerRole).length, 3);
    assert.equal(result.winnerName, result.winnerRole === 'host' ? 'Ani' : 'Bob');
    assert.equal(result.draw, false);
    const last = result.steps[result.steps.length - 1];
    assert.equal(last.status, 'finished');
    assert.equal(last.winner, result.winnerRole);
    const loserRole = result.winnerRole === 'host' ? 'guest' : 'host';
    assert.equal(last.players[loserRole].hp, 0);
    assert.ok(result.log.some((line) => line.includes("'s team wins")));
    assert.ok(result.steps.some((step) => step.action === 'switch'), 'a knocked-out card is replaced');

    // On every switch: the winner keeps its remaining HP and ability use; the new card enters at full HP.
    for (let i = 0; i < result.steps.length - 1; i += 1) {
      const ko = result.steps[i];
      const next = result.steps[i + 1];
      if (next.action !== 'switch') continue;
      const winnerRole = ko.actor;
      const loserRole = winnerRole === 'host' ? 'guest' : 'host';
      assert.equal(next.turn, loserRole, 'the new card gets the first move');
      assert.equal(next.players[winnerRole].card_id, ko.players[winnerRole].card_id);
      assert.equal(next.players[winnerRole].hp, ko.players[winnerRole].hp, 'the survivor keeps its remaining HP');
      assert.equal(next.players[winnerRole].ability_used, ko.players[winnerRole].ability_used);
      assert.ok(next.players[winnerRole].hp > 0);
      assert.notEqual(next.players[loserRole].card_id, ko.players[loserRole].card_id, 'the next card comes in');
      assert.equal(next.players[loserRole].hp, next.players[loserRole].max_hp, 'the new card starts at full HP');
      if (next.players[loserRole].hp < next.players[loserRole].max_hp) {
        // A new card has its own max HP; full health always equals max health.
        assert.fail('new card must be at full health');
      }
      carryCheck += 1;
      if (next.turn === loserRole) switchFirstTurn += 1;
    }
  }
  assert.ok(carryCheck > 0, 'at least one fight carried a survivor into the next fight');
  assert.equal(switchFirstTurn, carryCheck);
  assert.ok(winners.host + winners.guest > 0);
  assert.equal(winners.draw, 0);
});

test('3v3 fight: card 1 of each side starts and each step uses the normal battle rules', () => {
  const result = simulateOnlineBattle({
    host: { name: 'Ani', team: team(['knight-owl', 'mochi-moth', 'dust-bunny']) },
    guest: { name: 'Bob', team: team(['pebble-penguin', 'candy-crab', 'star-whale']) },
    now: T0,
    rng: seededRng(7),
  });
  const first = result.steps[0];
  assert.equal(first.players.host.card_id, 'knight-owl');
  assert.equal(first.players.guest.card_id, 'pebble-penguin');
  assert.equal(first.actor, 'host', 'the room creator moves first');
  assert.equal(first.players.host.hp, getCard('knight-owl').health);
  assert.equal(first.players.guest.hp, getCard('pebble-penguin').health);
  const switchSteps = result.steps.filter((step) => step.action === 'switch');
  assert.equal(switchSteps.length, result.duels.length - 1, 'one switch step for every knock-out except the last');
  for (const step of result.steps) {
    if (step.action !== 'switch') assert.ok(step.events.length > 0);
    assert.ok(step.players && step.players.host && step.players.guest);
    assert.ok(['active', 'finished'].includes(step.status));
  }
});

test('players with fewer than 3 cards see a clear message; a team must be 3 different owned cards', async () => {
  const { store, first, second, created, joined } = await setupAccounts(['Ani', 'Bob'], [
    'nibbles-sock-goblin',
    'mochi-moth',
  ]);
  // Two cards are not enough.
  const few = await pickCard(store, {
    code: created.code,
    token: created.token,
    cardIds: ['nibbles-sock-goblin', 'mochi-moth', 'pebble-penguin'],
    now: T0 + 2000,
  });
  assert.equal(few.ok, false);
  assert.equal(few.error, 'need_three_cards');
  assert.equal(few.message, ONLINE_MESSAGES.need_three_cards);
  assert.match(few.message, /need 3 cards to fight online/i);
  const roomAfter = await getRoomState(store, { code: created.code, token: created.token, now: T0 + 2100 });
  assert.equal(roomAfter.status, 'picking');
  assert.equal(roomAfter.you.confirmed, false);
  assert.equal(roomAfter.battle, null);

  // Give both players a third card.
  const three = collection(['nibbles-sock-goblin', 'mochi-moth', 'pebble-penguin']);
  await saveAccountProgress(store, { token: first.token, progress: normalizeProfile({ collection: three }), now: T0 + 2200 });
  await saveAccountProgress(store, { token: second.token, progress: normalizeProfile({ collection: three }), now: T0 + 2300 });

  // Wrong shapes are refused with a plain message.
  for (const bad of [
    ['nibbles-sock-goblin', 'mochi-moth'],
    ['nibbles-sock-goblin', 'mochi-moth', 'pebble-penguin', 'star-whale'],
    ['nibbles-sock-goblin', 'nibbles-sock-goblin', 'mochi-moth'],
  ]) {
    const result = await pickCard(store, { code: created.code, token: created.token, cardIds: bad, now: T0 + 2400 });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'bad_team');
    assert.equal(result.message, ONLINE_MESSAGES.bad_team);
  }
  // A single card (the old 1v1 request) is refused too.
  const oldStyle = await pickCard(store, { code: created.code, token: created.token, cardId: 'mochi-moth', now: T0 + 2450 });
  assert.equal(oldStyle.ok, false);
  assert.equal(oldStyle.error, 'bad_team');
  // A card the player does not own is refused.
  const notOwned = await pickCard(store, {
    code: created.code,
    token: created.token,
    cardIds: ['nibbles-sock-goblin', 'mochi-moth', 'star-whale'],
    now: T0 + 2500,
  });
  assert.equal(notOwned.ok, false);
  assert.equal(notOwned.error, 'bad_card');
  assert.equal(notOwned.message, ONLINE_MESSAGES.bad_card);

  // A valid team of 3 is accepted, but only the second confirm starts the fight.
  const firstTeam = ['pebble-penguin', 'nibbles-sock-goblin', 'mochi-moth'];
  const okFirst = await pickCard(store, { code: created.code, token: created.token, cardIds: firstTeam, now: T0 + 3000 });
  assert.equal(okFirst.ok, true);
  assert.equal(okFirst.status, 'picking');
  assert.equal(okFirst.you.confirmed, true);
  assert.deepEqual(okFirst.you.team, firstTeam);
  assert.equal(okFirst.battle, null);
  const secondTeam = ['mochi-moth', 'pebble-penguin', 'nibbles-sock-goblin'];
  const okSecond = await pickCard(store, { code: created.code, token: joined.token, cardIds: secondTeam, now: T0 + 3100, rng: seededRng(5) });
  assert.equal(okSecond.ok, true);
  assert.equal(okSecond.status, 'finished');
  assert.ok(okSecond.battle);
  assert.deepEqual(okSecond.battle.teams, { host: firstTeam, guest: secondTeam });
});

test('the last team choice is saved on the account and follows the account across devices', async () => {
  const { store, first, second, created, joined } = await setupAccounts();
  const teamA = ['star-whale', 'nibbles-sock-goblin', 'mochi-moth'];
  const teamB = ['knight-owl', 'dust-bunny', 'candy-crab'];
  const pickA = await pickCard(store, { code: created.code, token: created.token, cardIds: teamA, now: T0 + 3000 });
  assert.equal(pickA.ok, true);
  const pickB = await pickCard(store, { code: created.code, token: joined.token, cardIds: teamB, now: T0 + 4000, rng: seededRng(21) });
  assert.equal(pickB.ok, true);
  const accountA = await getAccountProgress(store, { token: first.token, now: T0 + 5000 });
  assert.equal(accountA.ok, true);
  assert.deepEqual(accountA.progress.onlineTeam, teamA);
  const accountB = await getAccountProgress(store, { token: second.token, now: T0 + 5100 });
  assert.deepEqual(accountB.progress.onlineTeam, teamB);

  // A stale save from another device (no team choice) cannot erase the saved team.
  const stale = normalizeProfile({ collection: collection(), onlineTeam: [] });
  await saveAccountProgress(store, { token: first.token, progress: stale, now: T0 + 6000 });
  const stillA = await getAccountProgress(store, { token: first.token, now: T0 + 6100 });
  assert.deepEqual(stillA.progress.onlineTeam, teamA);

  // A newer save from another device with a full team replaces the old choice.
  const newTeam = ['candy-crab', 'star-whale', 'copper-fish'];
  const newer = normalizeProfile({ collection: collection(), onlineTeam: newTeam });
  const saved = await saveAccountProgress(store, { token: first.token, progress: newer, now: T0 + 7000 });
  assert.deepEqual(saved.progress.onlineTeam, newTeam);
  const loaded = await getAccountProgress(store, { token: first.token, now: T0 + 7100 });
  assert.deepEqual(loaded.progress.onlineTeam, newTeam);

  // Profile helpers: clean up bad ids, duplicates and extra cards; merge keeps a full right team.
  assert.equal(ONLINE_TEAM_SIZE, 3);
  assert.deepEqual(defaultProfile().onlineTeam, []);
  assert.deepEqual(
    normalizeOnlineTeam(['mochi-moth', 'mochi-moth', 'not-a-card', 'nibbles-sock-goblin', 'pebble-penguin', 'star-whale']),
    ['mochi-moth', 'nibbles-sock-goblin', 'pebble-penguin'],
  );
  assert.deepEqual(normalizeOnlineTeam('oops'), []);
  const left = normalizeProfile({ onlineTeam: teamA });
  const right = normalizeProfile({ onlineTeam: [] });
  assert.deepEqual(mergeProfiles(left, right).onlineTeam, teamA);
  assert.deepEqual(mergeProfiles(right, left).onlineTeam, teamA);
  assert.deepEqual(mergeProfiles(left, normalizeProfile({ onlineTeam: teamB })).onlineTeam, teamB);
});

test('reconnect: the open room stays alive while picking and a saved room rejoins cleanly', async () => {
  // Saved room helpers on the device.
  const storage = memoryStorage();
  assert.equal(loadOnlineRoom(storage, 'Ani'), null);
  const saved = saveOnlineRoom(storage, { code: 'ABC234', token: 'tok-1', role: 'guest', name: 'Ani' });
  assert.deepEqual(saved, { code: 'ABC234', token: 'tok-1', role: 'guest', name: 'Ani' });
  assert.deepEqual(loadOnlineRoom(storage, 'ani'), saved);
  assert.equal(loadOnlineRoom(storage, 'Bob'), null, 'another account on the device does not rejoin this room');
  assert.equal(saveOnlineRoom(storage, { code: 'bad', token: 'tok', role: 'host', name: 'Ani' }), null);
  clearOnlineRoom(storage);
  assert.equal(storage.getItem(ONLINE_ROOM_KEY), null);
  assert.equal(loadOnlineRoom(storage, 'Ani'), null);

  // Room stays open while the two players pick, even after the first 10 minutes.
  const { store, first, second, created, joined } = await setupAccounts();
  const createAgain = await createRoom(store, { name: 'Ani', now: T0, rng: seededRng(9) });
  assert.equal(createAgain.ok, true);
  const lateJoinAt = T0 + ROOM_TTL_MS - 1000;
  const lateJoin = await joinRoom(store, { code: createAgain.code, name: 'Bob', now: lateJoinAt, rng: seededRng(10) });
  assert.equal(lateJoin.ok, true);
  assert.ok(lateJoin.expiresAt >= lateJoinAt + ROOM_TTL_MS, 'picking gets a full 10 minutes from the join');

  const afterOldExpiry = T0 + ROOM_TTL_MS + 120000;
  const hostBefore = await getRoomState(store, { code: createAgain.code, token: createAgain.token, now: afterOldExpiry });
  assert.equal(hostBefore.ok, true);
  assert.equal(hostBefore.status, 'picking');
  const hostTeam = ['star-whale', 'nibbles-sock-goblin', 'mochi-moth'];
  const guestTeam = ['knight-owl', 'dust-bunny', 'candy-crab'];
  const okHost = await pickCard(store, { code: createAgain.code, token: createAgain.token, cardIds: hostTeam, now: afterOldExpiry + 1000 });
  assert.equal(okHost.ok, true);
  // The host drops and comes back with the same token: the locked team is still shown.
  const hostBack = await getRoomState(store, { code: createAgain.code, token: createAgain.token, now: afterOldExpiry + 5000 });
  assert.equal(hostBack.ok, true);
  assert.equal(hostBack.status, 'picking');
  assert.equal(hostBack.you.confirmed, true);
  assert.deepEqual(hostBack.you.team, hostTeam);
  // The guest still has not confirmed, so the fight has not started.
  const guestView = await getRoomState(store, { code: createAgain.code, token: lateJoin.token, now: afterOldExpiry + 6000 });
  assert.equal(guestView.ok, true);
  assert.equal(guestView.opponent.confirmed, true);
  assert.equal(guestView.battle, null);
  const okGuest = await pickCard(store, { code: createAgain.code, token: lateJoin.token, cardIds: guestTeam, now: afterOldExpiry + 7000, rng: seededRng(11) });
  assert.equal(okGuest.ok, true);
  assert.equal(okGuest.status, 'finished');
  // After a reload the guest polls the finished room and gets the same fight to watch.
  const guestBack = await getRoomState(store, { code: createAgain.code, token: lateJoin.token, now: afterOldExpiry + 8000 });
  assert.equal(guestBack.status, 'finished');
  assert.equal(guestBack.battle.winnerRole, okGuest.battle.winnerRole);
  assert.deepEqual(guestBack.battle.teams, { host: hostTeam, guest: guestTeam });
  // The opponent's away flag shows when their last poll is old.
  const away = await getRoomState(store, { code: createAgain.code, token: lateJoin.token, now: afterOldExpiry + 8000 + AWAY_MS + 1000 });
  assert.equal(away.opponent.away, true);

  // A dropped player who left already sees the room closed when they try to rejoin.
  const left = await leaveRoomForTest(store, created.code, joined.token);
  assert.equal(left.ok, true);
  const closed = await getRoomState(store, { code: created.code, token: created.token, now: T0 + 9000 });
  assert.equal(closed.status, 'closed');
});

async function leaveRoomForTest(store, code, token) {
  const { leaveRoom } = await import('../app/js/online-core.js');
  return leaveRoom(store, { code, token, now: T0 + 8000 });
}

test('online client sends the 3-card team; UI, CSS, cache and version hooks are in place', async () => {
  const calls = [];
  const client = createOnlineClient({
    base: 'https://example.test',
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  await client.pickCard('ABC234', 'tok', ['star-whale', 'mochi-moth', 'dust-bunny']);
  assert.equal(calls[0].url, 'https://example.test/api/rooms/pick');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, { code: 'ABC234', token: 'tok', cardIds: ['star-whale', 'mochi-moth', 'dust-bunny'] });
  assert.equal('cardId' in calls[0].body, false, 'no 1v1 single-card request');

  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  for (const text of [
    'Pick your team of 3 cards',
    'Confirm team',
    'online-team-toggle',
    'online-team-up',
    'online-team-down',
    'online-team-remove',
    'online-team-confirm',
    'Team fight log',
    '3 vs 3 team battle',
    'Connection lost. Reconnecting…',
    'onlineSavedTeam',
    'loadOnlineRoom(',
    'onlineConfirmTeam',
    'ONLINE_MESSAGES.need_three_cards',
    'You need 3 cards to fight online',
  ]) {
    assert.ok(main.includes(text), `main.js has ${text}`);
  }
  for (const oldText of ['Pick one card for the battle', 'onlinePickCard', 'picks one card from your own collection', 'Both pick one card. Then the battle starts']) {
    assert.equal(main.includes(oldText), false, `main.js has no old 1v1 text: ${oldText}`);
  }
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const teamCss = css.slice(css.indexOf('1.28.0: online 3v3 team battles'));
  for (const rule of ['.online-team-slot', '.online-team-chip.active', '.online-duel-log', '.online-rosters', '@media (max-width: 360px)']) {
    assert.ok(teamCss.includes(rule), `3v3 CSS has ${rule}`);
  }
  const onlineJs = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  assert.ok(onlineJs.includes('ONLINE_TEAM_SIZE = 3'));
  assert.ok(onlineJs.includes('ONLINE_ROOM_KEY'));
  assert.ok(onlineJs.includes('saveOnlineRoom'));
  assert.ok(onlineJs.includes("need_three_cards: 'You need 3 cards to fight online. Open rips to get more cards.'"));
  const core = readFileSync(path.join(root, 'app', 'js', 'online-core.js'), 'utf8');
  assert.ok(core.includes('need_three_cards'));
  assert.ok(core.includes('onlineTeam'));
  assert.ok(core.includes('cardIds: body.cardIds'));
  assert.ok(core.includes('duels'));
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v40';"));
  assert.ok(sw.includes("'js/story.js'"), 'story mode is still in the offline cache');
  assert.ok(readFileSync(path.join(root, 'app', 'version.json'), 'utf8').includes('1.28.0'));
  assert.ok(readFileSync(path.join(root, 'app', 'js', 'version.js'), 'utf8').includes("APP_VERSION = '1.28.0'"));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.28.0.md')));
});
