// Tests for sending a card gift to a friend: one copy moves, the receiver gets
// it at once, only friends can receive gifts, special cards are refused, one
// gift per sender per day, one copy of the same card per receiver per day,
// replay safety, server-side checks (no trust in the device save), stale-save
// merge, HTTP routes, the D1 gifts table adapter and the app hooks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIAL_CARD_IDS, SUSHI_CARD_ID } from '../app/js/cards.js';
import { defaultProfile } from '../app/js/profile.js';
import {
  addFriend,
  d1Store,
  getAccountProgress,
  getGifts,
  giftCard,
  handleOnlineRequest,
  memoryStore,
  removeFriend,
  saveAccountProgress,
  sendGift,
  signUpAccount,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const PASSWORD = 'queen1977!';
const GIVE = 'nibbles-sock-goblin';
const WANT = 'mochi-moth';
const EXTRA = 'pebble-penguin';
const OTHER = 'burp-frog';

async function setup() {
  const store = memoryStore();
  const ani = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const bob = await signUpAccount(store, { name: 'Bob', password: PASSWORD, now: T0 });
  await saveAccountProgress(store, {
    token: ani.token,
    progress: { ...defaultProfile(), collection: { [GIVE]: 3, [EXTRA]: 1 } },
    now: T0 + 1,
  });
  await saveAccountProgress(store, {
    token: bob.token,
    progress: { ...defaultProfile(), collection: { [WANT]: 2, [OTHER]: 1 } },
    now: T0 + 1,
  });
  await addFriend(store, { token: ani.token, name: 'Bob', now: T0 + 2 });
  return { store, ani, bob };
}

test('giftCard moves one copy and carries level and evolved stage to a new owner', () => {
  const sender = {
    ...defaultProfile(),
    collection: { [GIVE]: 2, [EXTRA]: 1 },
    levels: { [GIVE]: 4, [EXTRA]: 2 },
    evolved: { [GIVE]: 3 },
  };
  const receiver = { ...defaultProfile(), collection: { [WANT]: 1 } };
  const first = giftCard(sender, receiver, GIVE, T0 + 10);

  assert.equal(first.sender.collection[GIVE], 1, 'two copies became one');
  assert.equal(first.sender.collection[EXTRA], 1, 'other cards are untouched');
  assert.equal(first.sender.evolved[GIVE], 3, 'the sender keeps the evolved form on the copy left');
  assert.equal(first.sender.levels[GIVE], 4, 'the sender keeps the level on the copy left');
  assert.equal(first.receiver.collection[GIVE], 1, 'the receiver gets one copy');
  assert.equal(first.receiver.evolved[GIVE], 3, 'the stage moves with the card');
  assert.equal(first.receiver.levels[GIVE], 4, 'the level moves with the card');
  assert.equal(first.receiver.collection[WANT], 1, 'the receiver keeps their own cards');
  assert.equal(first.sender.gifted[GIVE], first.receiver.gifted[GIVE], 'both accounts share one gift stamp');
  assert.ok(first.sender.gifted[GIVE] >= T0 + 10 && first.receiver.gifted[GIVE] >= T0 + 10);
  assert.equal(first.sender.traded[GIVE], undefined, 'a gift is not a trade');
  assert.equal(first.receiver.traded[GIVE], undefined, 'a gift is not a trade');
  assert.equal(first.sender.coins, sender.coins);
  assert.equal(first.receiver.coins, receiver.coins);

  // The last copy takes its upgrades away from the sender.
  const last = giftCard(
    { ...defaultProfile(), collection: { [GIVE]: 1, [EXTRA]: 2 }, levels: { [GIVE]: 4, [EXTRA]: 2 }, evolved: { [GIVE]: 3 } },
    { ...defaultProfile(), collection: { [WANT]: 1 } },
    GIVE,
    T0 + 20,
  );
  assert.equal(last.sender.collection[GIVE], undefined);
  assert.equal(last.sender.levels[GIVE], undefined);
  assert.equal(last.sender.evolved[GIVE], undefined);
  assert.equal(last.sender.levels[EXTRA], 2, 'upgrades on other cards stay');
  assert.equal(last.receiver.collection[GIVE], 1);
  assert.equal(last.receiver.evolved[GIVE], 3);
  assert.equal(last.receiver.levels[GIVE], 4);
});

test('only friends can receive gifts and only cards the sender owns can be sent', async () => {
  const store = memoryStore();
  const ani = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const bob = await signUpAccount(store, { name: 'Bob', password: PASSWORD, now: T0 });
  await saveAccountProgress(store, {
    token: ani.token,
    progress: { ...defaultProfile(), collection: { [GIVE]: 1 } },
    now: T0 + 1,
  });
  await saveAccountProgress(store, {
    token: bob.token,
    progress: { ...defaultProfile(), collection: { [WANT]: 1 } },
    now: T0 + 1,
  });

  // Not friends yet: Ani cannot gift Bob.
  assert.equal(
    (await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_0001', now: T0 + 2 })).error,
    'not_friends',
  );
  await addFriend(store, { token: ani.token, name: 'Bob', now: T0 + 3 });
  // Bob has not added Ani, so Bob cannot gift Ani.
  assert.equal(
    (await sendGift(store, { token: bob.token, name: 'Ani', cardId: WANT, giftId: 'gift_0002', now: T0 + 4 })).error,
    'not_friends',
  );

  assert.equal(
    (await sendGift(store, { token: ani.token, name: 'Ani', cardId: GIVE, giftId: 'gift_0003', now: T0 + 5 })).error,
    'friend_self',
  );
  assert.equal(
    (await sendGift(store, { token: ani.token, name: 'Nobody', cardId: GIVE, giftId: 'gift_0004', now: T0 + 5 })).error,
    'friend_not_found',
  );
  assert.equal(
    (await sendGift(store, { token: ani.token, name: 'bad name!', cardId: GIVE, giftId: 'gift_0005', now: T0 + 5 })).error,
    'username_invalid',
  );
  assert.equal(
    (await sendGift(store, { token: 'wrong', name: 'Bob', cardId: GIVE, giftId: 'gift_0006', now: T0 + 5 })).error,
    'bad_session',
  );
  assert.equal(
    (await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: '', now: T0 + 5 })).error,
    'bad_gift',
  );

  // A card Ani does not own is refused, even if the request carries a fake save.
  const notOwned = await sendGift(store, {
    token: ani.token,
    name: 'Bob',
    cardId: WANT,
    giftId: 'gift_0007',
    now: T0 + 6,
    progress: { ...defaultProfile(), collection: { [WANT]: 5 } },
    collection: { [WANT]: 5 },
  });
  assert.equal(notOwned.error, 'card_not_owned');
  assert.equal(notOwned.message, ONLINE_MESSAGES.card_not_owned);

  // Removing the friend stops gifts.
  await removeFriend(store, { token: ani.token, name: 'Bob', now: T0 + 7 });
  assert.equal(
    (await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_0008', now: T0 + 8 })).error,
    'not_friends',
  );
});

test('special cards can never be gifted: Sushi the Loser and the four band cards', async () => {
  const store = memoryStore();
  const ani = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const sushi = await signUpAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 });
  const freddie = await signUpAccount(store, { name: 'Freddie_Mercury', password: PASSWORD, now: T0 });
  await saveAccountProgress(store, {
    token: ani.token,
    progress: { ...defaultProfile(), collection: { [GIVE]: 1 } },
    now: T0 + 1,
  });
  await addFriend(store, { token: sushi.token, name: 'Ani', now: T0 + 2 });
  await addFriend(store, { token: freddie.token, name: 'Ani', now: T0 + 2 });
  await addFriend(store, { token: ani.token, name: 'Sushi', now: T0 + 2 });

  // Sushi and Freddie have their special cards on their accounts.
  const sushiProfile = (await getAccountProgress(store, { token: sushi.token, now: T0 + 3 })).progress;
  const freddieProfile = (await getAccountProgress(store, { token: freddie.token, now: T0 + 3 })).progress;
  assert.equal(sushiProfile.collection[SUSHI_CARD_ID], 1);
  for (const id of SPECIAL_CARD_IDS) assert.equal(freddieProfile.collection[id], 1);

  // Sushi cannot gift the Loser card, and Freddie cannot gift any Queen card.
  const loser = await sendGift(store, {
    token: sushi.token,
    name: 'Ani',
    cardId: SUSHI_CARD_ID,
    giftId: 'gift_sushi_1',
    now: T0 + 4,
  });
  assert.equal(loser.ok, false);
  assert.equal(loser.error, 'card_not_giftable');
  assert.equal(loser.message, ONLINE_MESSAGES.card_not_giftable);
  for (const band of SPECIAL_CARD_IDS) {
    const result = await sendGift(store, {
      token: freddie.token,
      name: 'Ani',
      cardId: band,
      giftId: `gift_band_${band}`,
      now: T0 + 5,
    });
    assert.equal(result.error, 'card_not_giftable', band);
  }
  // Nobody can send a special card id either.
  for (const blocked of [SUSHI_CARD_ID, ...SPECIAL_CARD_IDS]) {
    const result = await sendGift(store, {
      token: ani.token,
      name: 'Sushi',
      cardId: blocked,
      giftId: `gift_blocked_${blocked}`,
      now: T0 + 6,
    });
    assert.equal(result.error, 'card_not_giftable', blocked);
  }
  // Nothing moved.
  for (const id of SPECIAL_CARD_IDS) {
    assert.equal((await getAccountProgress(store, { token: freddie.token, now: T0 + 7 })).progress.collection[id], 1);
  }
});

test('a gift arrives at once and both players see it in gift history', async () => {
  const { store, ani, bob } = await setup();
  const sent = await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_arrive_1', now: T0 + 10 });
  assert.equal(sent.ok, true);
  assert.equal(sent.gift.from, 'Ani');
  assert.equal(sent.gift.to, 'Bob');
  assert.equal(sent.gift.cardId, GIVE);
  assert.equal(sent.gift.cardName, 'Nibbles the Sock Goblin');
  assert.equal(sent.gift.createdAt, T0 + 10);
  assert.equal(sent.progress.collection[GIVE], 2, 'one copy left the sender');

  // Bob has the card straight away, with no accept step.
  const bobAfter = (await getAccountProgress(store, { token: bob.token, now: T0 + 11 })).progress;
  assert.equal(bobAfter.collection[GIVE], 1);
  assert.equal(bobAfter.collection[WANT], 2);
  assert.equal(bobAfter.collection[OTHER], 1);
  assert.equal(bobAfter.gifted[GIVE], sent.progress.gifted[GIVE]);
  assert.equal(bobAfter.traded[GIVE], undefined, 'a gift is not a trade');
  // A gift does not earn the First Trade badge.
  const saved = await saveAccountProgress(store, { token: ani.token, progress: sent.progress, now: T0 + 13 });
  assert.equal(saved.ok, true);
  assert.ok(!(saved.newAchievements || []).includes('first-trade'), 'gifting does not grant First Trade');
  assert.ok(!(saved.achievements || []).some((item) => item.id === 'first-trade'));

  const bobGifts = await getGifts(store, { token: bob.token, now: T0 + 12 });
  assert.equal(bobGifts.ok, true);
  assert.equal(bobGifts.received.length, 1);
  assert.equal(bobGifts.sent.length, 0);
  assert.equal(bobGifts.received[0].from, 'Ani');
  assert.equal(bobGifts.received[0].cardName, 'Nibbles the Sock Goblin');
  assert.equal(bobGifts.received[0].cardId, GIVE);

  const aniGifts = await getGifts(store, { token: ani.token, now: T0 + 12 });
  assert.equal(aniGifts.received.length, 0);
  assert.equal(aniGifts.sent.length, 1);
  assert.equal(aniGifts.sent[0].to, 'Bob');
  assert.equal(aniGifts.sent[0].cardName, 'Nibbles the Sock Goblin');
  assert.equal((await getGifts(store, { token: 'wrong', now: T0 + 12 })).error, 'bad_session');
});

test('one gift per sender per day is enforced by the server', async () => {
  const { store, ani, bob } = await setup();
  const first = await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_day_1', now: T0 + 10 });
  assert.equal(first.ok, true);

  // A second gift to the same friend on the same day is refused.
  const sameDay = await sendGift(store, { token: ani.token, name: 'Bob', cardId: EXTRA, giftId: 'gift_day_2', now: T0 + 11 });
  assert.equal(sameDay.ok, false);
  assert.equal(sameDay.error, 'gift_limit');
  assert.equal(sameDay.message, ONLINE_MESSAGES.gift_limit);

  // A second gift to another friend on the same day is refused too.
  const cara = await signUpAccount(store, { name: 'Cara', password: PASSWORD, now: T0 });
  await saveAccountProgress(store, { token: cara.token, progress: { ...defaultProfile(), collection: {} }, now: T0 + 1 });
  await addFriend(store, { token: ani.token, name: 'Cara', now: T0 + 12 });
  const otherFriend = await sendGift(store, { token: ani.token, name: 'Cara', cardId: EXTRA, giftId: 'gift_day_3', now: T0 + 13 });
  assert.equal(otherFriend.error, 'gift_limit');

  // Nothing else moved.
  const aniAfter = (await getAccountProgress(store, { token: ani.token, now: T0 + 14 })).progress;
  assert.equal(aniAfter.collection[GIVE], 2);
  assert.equal(aniAfter.collection[EXTRA], 1);
  const bobAfter = (await getAccountProgress(store, { token: bob.token, now: T0 + 14 })).progress;
  assert.equal(bobAfter.collection[GIVE], 1);
  const caraAfter = (await getAccountProgress(store, { token: cara.token, now: T0 + 14 })).progress;
  assert.equal(caraAfter.collection[EXTRA], undefined);

  // The next day Ani can send again.
  const nextDay = await sendGift(store, {
    token: ani.token,
    name: 'Bob',
    cardId: EXTRA,
    giftId: 'gift_day_4',
    now: T0 + DAY + 10,
  });
  assert.equal(nextDay.ok, true);
  const bobNext = (await getAccountProgress(store, { token: bob.token, now: T0 + DAY + 11 })).progress;
  assert.equal(bobNext.collection[EXTRA], 1);
  assert.deepEqual((await getGifts(store, { token: bob.token, now: T0 + DAY + 12 })).received.map((g) => g.cardId).sort(), [EXTRA, GIVE].sort());
});

test('a receiver cannot be gifted the same card twice in one day, but other cards still arrive', async () => {
  const { store, ani, bob } = await setup();
  const cara = await signUpAccount(store, { name: 'Cara', password: PASSWORD, now: T0 });
  await saveAccountProgress(store, {
    token: cara.token,
    progress: { ...defaultProfile(), collection: { [GIVE]: 1, [OTHER]: 1 } },
    now: T0 + 1,
  });
  await addFriend(store, { token: cara.token, name: 'Bob', now: T0 + 2 });

  const first = await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_dup_1', now: T0 + 10 });
  assert.equal(first.ok, true);

  // A different sender tries to give Bob the same card on the same day.
  const sameCard = await sendGift(store, { token: cara.token, name: 'Bob', cardId: GIVE, giftId: 'gift_dup_2', now: T0 + 11 });
  assert.equal(sameCard.ok, false);
  assert.equal(sameCard.error, 'gift_card_today');
  assert.equal(sameCard.message, ONLINE_MESSAGES.gift_card_today);

  // Bob got only one copy, and Cara keeps her copy.
  let bobNow = (await getAccountProgress(store, { token: bob.token, now: T0 + 12 })).progress;
  assert.equal(bobNow.collection[GIVE], 1);
  let caraNow = (await getAccountProgress(store, { token: cara.token, now: T0 + 12 })).progress;
  assert.equal(caraNow.collection[GIVE], 1);

  // Cara can still send Bob a different card today.
  const otherCard = await sendGift(store, { token: cara.token, name: 'Bob', cardId: OTHER, giftId: 'gift_dup_3', now: T0 + 13 });
  assert.equal(otherCard.ok, true);
  bobNow = (await getAccountProgress(store, { token: bob.token, now: T0 + 14 })).progress;
  assert.equal(bobNow.collection[GIVE], 1);
  assert.equal(bobNow.collection[OTHER], 2, 'Bob keeps his own copy and gets one more');
  caraNow = (await getAccountProgress(store, { token: cara.token, now: T0 + 14 })).progress;
  assert.equal(caraNow.collection[OTHER], undefined);
});

test('a repeated gift request never sends twice, even when it repeats at the same time', async () => {
  const { store, ani, bob } = await setup();
  const payload = { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_replay_1', now: T0 + 10 };
  const first = await sendGift(store, payload);
  assert.equal(first.ok, true);

  const repeat = await sendGift(store, payload);
  assert.equal(repeat.ok, false);
  assert.equal(repeat.error, 'gift_used');
  assert.equal(repeat.message, ONLINE_MESSAGES.gift_used);
  let aniNow = (await getAccountProgress(store, { token: ani.token, now: T0 + 11 })).progress;
  let bobNow = (await getAccountProgress(store, { token: bob.token, now: T0 + 11 })).progress;
  assert.equal(aniNow.collection[GIVE], 2, 'the sender lost one copy only');
  assert.equal(bobNow.collection[GIVE], 1, 'the receiver got one copy only');

  // The same request repeated at the same time, with two fresh friends.
  const store2 = memoryStore();
  const a2 = await signUpAccount(store2, { name: 'Ani', password: PASSWORD, now: T0 });
  const b2 = await signUpAccount(store2, { name: 'Bob', password: PASSWORD, now: T0 });
  await saveAccountProgress(store2, { token: a2.token, progress: { ...defaultProfile(), collection: { [GIVE]: 3 } }, now: T0 + 1 });
  await saveAccountProgress(store2, { token: b2.token, progress: { ...defaultProfile(), collection: {} }, now: T0 + 1 });
  await addFriend(store2, { token: a2.token, name: 'Bob', now: T0 + 2 });
  const same = { token: a2.token, name: 'Bob', cardId: GIVE, giftId: 'gift_race_1', now: T0 + 10 };
  const results = await Promise.all([sendGift(store2, same), sendGift(store2, same)]);
  const wins = results.filter((r) => r.ok);
  assert.equal(wins.length, 1, 'exactly one request wins');
  assert.equal(results.filter((r) => r.error === 'gift_used').length, 1);
  const a2Now = (await getAccountProgress(store2, { token: a2.token, now: T0 + 11 })).progress;
  const b2Now = (await getAccountProgress(store2, { token: b2.token, now: T0 + 11 })).progress;
  assert.equal(a2Now.collection[GIVE], 2, 'only one copy left the sender');
  assert.equal(b2Now.collection[GIVE], 1, 'only one copy reached the receiver');

  // Reusing a used giftId for a different friend or card is refused.
  const second = await sendGift(store, { token: ani.token, name: 'Bob', cardId: EXTRA, giftId: 'gift_replay_1', now: T0 + 12 });
  assert.equal(second.error, 'gift_used');
  aniNow = (await getAccountProgress(store, { token: ani.token, now: T0 + 13 })).progress;
  assert.equal(aniNow.collection[EXTRA], 1);
});

test('a stale save from another device cannot undo a gift', async () => {
  const { store, ani, bob } = await setup();
  // Both devices hold an older copy of the account saves.
  const aniStale = (await getAccountProgress(store, { token: ani.token, now: T0 + 5 })).progress;
  const bobStale = (await getAccountProgress(store, { token: bob.token, now: T0 + 5 })).progress;
  assert.equal(aniStale.collection[GIVE], 3);
  assert.equal(bobStale.collection[GIVE], undefined);

  const sent = await sendGift(store, { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_stale_1', now: T0 + 10 });
  assert.equal(sent.ok, true);
  const aniServer = (await getAccountProgress(store, { token: ani.token, now: T0 + 20 })).progress;
  const bobServer = (await getAccountProgress(store, { token: bob.token, now: T0 + 20 })).progress;

  // The old sender save tries to bring the gifted copy back.
  const aniSaved = await saveAccountProgress(store, { token: ani.token, progress: aniStale, now: T0 + 30 });
  assert.equal(aniSaved.ok, true);
  assert.equal(aniSaved.progress.collection[GIVE], 2, 'the stale sender save cannot restore the gift copy');
  assert.equal(aniSaved.progress.gifted[GIVE], aniServer.gifted[GIVE]);
  // The old receiver save tries to remove the gift it never saw.
  const bobSaved = await saveAccountProgress(store, { token: bob.token, progress: bobStale, now: T0 + 31 });
  assert.equal(bobSaved.ok, true);
  assert.equal(bobSaved.progress.collection[GIVE], 1, 'the stale receiver save cannot remove the gift');
  assert.equal(bobSaved.progress.gifted[GIVE], bobServer.gifted[GIVE]);
  // Both new saves still carry the gift on the server.
  assert.equal((await getAccountProgress(store, { token: ani.token, now: T0 + 32 })).progress.collection[GIVE], 2);
  assert.equal((await getAccountProgress(store, { token: bob.token, now: T0 + 32 })).progress.collection[GIVE], 1);
});

test('HTTP routes for sending gifts and gift history work with a session token', async () => {
  const { store, ani, bob } = await setup();
  const now = () => T0 + 100;
  const post = (url, body) =>
    handleOnlineRequest(
      new Request(`https://daily-rip.test${url}`, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
      store,
      { now },
    );
  const get = (url) => handleOnlineRequest(new Request(`https://daily-rip.test${url}`), store, { now });

  let res = await post('/api/gifts', {
    token: ani.token,
    name: 'Bob',
    cardId: GIVE,
    giftId: 'gift_http_1',
  });
  assert.equal(res.status, 200);
  let data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.gift.from, 'Ani');
  assert.equal(data.gift.to, 'Bob');
  assert.equal(data.gift.cardId, GIVE);
  assert.equal(data.progress.collection[GIVE], 2);

  res = await get(`/api/gifts?token=${bob.token}`);
  assert.equal(res.status, 200);
  data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.received.length, 1);
  assert.equal(data.received[0].from, 'Ani');
  assert.equal(data.received[0].cardName, 'Nibbles the Sock Goblin');
  assert.equal(data.sent.length, 0);

  // Bad session gives 401.
  res = await get('/api/gifts?token=wrong');
  assert.equal(res.status, 401);
  res = await post('/api/gifts', { token: 'wrong', name: 'Bob', cardId: GIVE, giftId: 'gift_http_bad' });
  assert.equal(res.status, 401);

  // A repeated request gives 400 gift_used, and the daily limit gives 400 gift_limit.
  res = await post('/api/gifts', { token: ani.token, name: 'Bob', cardId: GIVE, giftId: 'gift_http_1' });
  assert.equal(res.status, 400);
  data = await res.json();
  assert.equal(data.error, 'gift_used');
  assert.equal(data.message, ONLINE_MESSAGES.gift_used);
  res = await post('/api/gifts', { token: ani.token, name: 'Bob', cardId: EXTRA, giftId: 'gift_http_2' });
  assert.equal(res.status, 400);
  data = await res.json();
  assert.equal(data.error, 'gift_limit');
  assert.equal(data.message, ONLINE_MESSAGES.gift_limit);

  // A blocked special card gives 400 with a plain message.
  const sushi = await signUpAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 });
  await addFriend(store, { token: sushi.token, name: 'Bob', now: T0 + 2 });
  res = await post('/api/gifts', {
    token: sushi.token,
    name: 'Bob',
    cardId: SUSHI_CARD_ID,
    giftId: 'gift_http_sushi',
  });
  assert.equal(res.status, 400);
  data = await res.json();
  assert.equal(data.error, 'card_not_giftable');
  assert.equal(data.message, 'Special cards cannot be gifted.');
});

test('d1 store adapter reads and writes the gifts table', async () => {
  const rows = new Map();
  const db = {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async run() {
          if (sql.startsWith('CREATE TABLE')) return { success: true };
          if (sql.startsWith('INSERT OR IGNORE INTO gifts')) {
            const [id, sender_key, receiver_key, card_id, stage, day, created_at] = stmt.args;
            if (rows.has(id)) return { meta: { changes: 0 } };
            for (const row of rows.values()) {
              if (row.sender_key === sender_key && row.day === day) return { meta: { changes: 0 } };
              if (row.receiver_key === receiver_key && row.card_id === card_id && row.day === day) {
                return { meta: { changes: 0 } };
              }
            }
            rows.set(id, { id, sender_key, receiver_key, card_id, stage, day, created_at });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM gifts WHERE id = ?')) {
            const had = rows.delete(stmt.args[0]);
            return { meta: { changes: had ? 1 : 0 } };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async first() {
          if (sql.startsWith('SELECT * FROM gifts WHERE id = ?')) {
            return rows.get(stmt.args[0]) || null;
          }
          if (sql.startsWith('SELECT * FROM gifts WHERE sender_key = ? AND day = ?')) {
            const [sender, day] = stmt.args;
            return [...rows.values()].find((row) => row.sender_key === sender && row.day === day) || null;
          }
          if (sql.startsWith('SELECT * FROM gifts WHERE receiver_key = ? AND card_id = ? AND day = ?')) {
            const [receiver, card, day] = stmt.args;
            return (
              [...rows.values()].find(
                (row) => row.receiver_key === receiver && row.card_id === card && row.day === day,
              ) || null
            );
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          if (sql.startsWith('SELECT * FROM gifts WHERE sender_key = ? OR receiver_key = ?')) {
            const [a, b] = stmt.args;
            return {
              results: [...rows.values()]
                .filter((row) => row.sender_key === a || row.receiver_key === b)
                .sort((x, y) => y.created_at - x.created_at),
            };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      };
      return stmt;
    },
  };
  const store = d1Store(db);
  await store.init();
  const gift = {
    id: 'gift123',
    senderKey: 'ani',
    receiverKey: 'bob',
    cardId: GIVE,
    stage: 2,
    day: '2026-07-01',
    createdAt: T0,
  };
  assert.equal(await store.getGift('gift123'), null);
  assert.equal(await store.putGift(gift), true);
  assert.deepEqual(await store.getGift('gift123'), gift);
  assert.equal(await store.putGift(gift), false, 'same gift id is refused');
  assert.equal(
    await store.putGift({ ...gift, id: 'gift456', receiverKey: 'cara', createdAt: T0 + 1 }),
    false,
    'second gift from the same sender on the same day is refused',
  );
  assert.equal(
    await store.putGift({ ...gift, id: 'gift789', senderKey: 'cara', createdAt: T0 + 2 }),
    false,
    'same card to the same receiver on the same day is refused',
  );
  assert.deepEqual(await store.getGiftForSenderDay('ani', '2026-07-01'), gift);
  assert.deepEqual(await store.getGiftForReceiverCardDay('bob', GIVE, '2026-07-01'), gift);
  assert.equal((await store.listGifts('bob')).length, 1);
  assert.equal((await store.listGifts('ani')).length, 1);
  assert.equal((await store.listGifts('cara')).length, 0);
  assert.equal(await store.deleteGift('gift123'), true);
  assert.equal(await store.deleteGift('gift123'), false);
  assert.equal(await store.getGift('gift123'), null);
});

test('gift UI, history, schema, cache and messages are present in the app', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');

  for (const action of ['gift-open', 'gift-pick', 'gift-send', 'gift-back']) {
    assert.ok(main.includes(`case '${action}'`), action);
    assert.ok(main.includes(`data-action="${action}"`), action);
  }
  for (const fn of ['getGifts', 'sendGift']) assert.ok(online.includes(fn), fn);
  for (const key of ['card_not_giftable', 'gift_limit', 'gift_card_today', 'gift_used', 'bad_gift']) {
    assert.ok(online.includes(`${key}:`), `online message ${key}`);
    assert.ok(ONLINE_MESSAGES[key], `message text ${key}`);
  }
  assert.ok(main.includes('Special cards cannot be gifted'), 'the gift screen says special cards are not giftable');
  assert.ok(main.includes('>Gift</button>'), 'a friend row has a Gift button');
  assert.ok(main.includes('Gift to ${esc(gift.friend)}'), 'a gift screen exists');
  assert.ok(main.includes('giftsHistoryHtml') && main.includes('gift-list'), 'gift history is shown');
  assert.ok(main.includes("onlineClient.getGifts(auth.token)"), 'the friend list loads gift history');
  assert.ok(css.includes('.gift-list') && css.includes('.gift-row'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS gifts'));
  assert.ok(schema.includes('UNIQUE(sender_key, day)'));
  assert.ok(schema.includes('UNIQUE(receiver_key, card_id, day)'));
  assert.ok(sw.includes('daily-rip-web-v49'), 'new offline cache version');
});
