// Tests for card trading between friends: offer, list, accept, decline, cancel,
// expiry, copies and evolved forms, special cards refused, server-side safety
// checks, stale-save merge, HTTP routes and the D1 table adapter.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIAL_CARD_IDS, SUSHI_CARD_ID } from '../app/js/cards.js';
import { defaultProfile, mergeProfiles } from '../app/js/profile.js';
import {
  MAX_OPEN_TRADES,
  TRADE_TTL_MS,
  acceptTradeOffer,
  addFriend,
  cancelTradeOffer,
  createTradeOffer,
  d1Store,
  declineTradeOffer,
  getAccountProgress,
  getFriendCollection,
  getTradeOffers,
  handleOnlineRequest,
  memoryStore,
  removeFriend,
  saveAccountProgress,
  signUpAccount,
  swapTradeCards,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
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
    progress: { ...defaultProfile(), collection: { [GIVE]: 2, [EXTRA]: 1 } },
    now: T0 + 1,
  });
  await saveAccountProgress(store, {
    token: bob.token,
    progress: {
      ...defaultProfile(),
      collection: { [WANT]: 2, [OTHER]: 1 },
      evolved: { [WANT]: 2 },
    },
    now: T0 + 1,
  });
  await addFriend(store, { token: ani.token, name: 'Bob', now: T0 + 2 });
  return { store, ani, bob };
}

test('swapTradeCards swaps one copy each way and counts duplicates right', async () => {
  const { store, ani, bob } = await setup();
  const giverProfile = (await getAccountProgress(store, { token: ani.token, now: T0 + 5 })).progress;
  const receiverProfile = (await getAccountProgress(store, { token: bob.token, now: T0 + 5 })).progress;
  const { giver, receiver } = swapTradeCards(giverProfile, receiverProfile, GIVE, WANT, T0 + 10);

  assert.equal(giver.collection[GIVE], 1, 'two copies became one');
  assert.equal(giver.collection[WANT], 1, 'giver got one copy of the wanted card');
  assert.equal(giver.evolved[WANT], 2, 'the evolved form moves with the card');
  assert.equal(giver.collection[EXTRA], 1, 'other cards are untouched');

  assert.equal(receiver.collection[WANT], 1, 'two copies became one');
  assert.equal(receiver.collection[GIVE], 1, 'receiver got one copy of the given card');
  assert.equal(receiver.evolved[WANT], 2, 'receiver keeps the evolved form on the copy left');
  assert.equal(receiver.collection[OTHER], 1, 'other cards are untouched');

  // Both accounts share the same new trade time stamp for both cards.
  for (const id of [GIVE, WANT]) {
    assert.equal(giver.traded[id], receiver.traded[id]);
    assert.ok(giver.traded[id] >= T0 + 10);
  }
  // Coins and other progress do not move.
  assert.equal(giver.coins, giverProfile.coins);
  assert.equal(receiver.coins, receiverProfile.coins);
});

test('trading the last copy moves the evolved form and level to the new owner', () => {
  const giverProfile = {
    ...defaultProfile(),
    collection: { [GIVE]: 1, [EXTRA]: 2 },
    levels: { [GIVE]: 4, [EXTRA]: 2 },
    evolved: { [GIVE]: 3 },
  };
  const receiverProfile = { ...defaultProfile(), collection: { [WANT]: 1 } };
  const { giver, receiver } = swapTradeCards(giverProfile, receiverProfile, GIVE, WANT, T0 + 20);

  assert.equal(giver.collection[GIVE], undefined, 'the last copy left the giver');
  assert.equal(giver.levels[GIVE], undefined);
  assert.equal(giver.evolved[GIVE], undefined);
  assert.equal(giver.collection[EXTRA], 2);
  assert.equal(giver.levels[EXTRA], 2, 'upgrades on other cards stay');

  assert.equal(receiver.collection[GIVE], 1);
  assert.equal(receiver.evolved[GIVE], 3, 'the stage 3 card stays stage 3');
  assert.equal(receiver.levels[GIVE], 4, 'the level moves with the card');
  assert.equal(receiver.collection[WANT], undefined, 'the wanted card left the receiver');
});

test('only friends can trade, and only cards the player owns can be offered', async () => {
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

  // Not friends yet: Ani cannot trade with Bob.
  assert.equal(
    (await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 2 })).error,
    'not_friends',
  );

  await addFriend(store, { token: ani.token, name: 'Bob', now: T0 + 3 });

  // Bob has not added Ani, so Bob cannot send an offer to Ani.
  assert.equal(
    (await createTradeOffer(store, { token: bob.token, name: 'Ani', giveCard: WANT, wantCard: GIVE, now: T0 + 4 })).error,
    'not_friends',
  );

  assert.equal((await createTradeOffer(store, { token: ani.token, name: 'Ani', giveCard: GIVE, wantCard: WANT, now: T0 + 5 })).error, 'friend_self');
  assert.equal((await createTradeOffer(store, { token: ani.token, name: 'Nobody', giveCard: GIVE, wantCard: WANT, now: T0 + 5 })).error, 'friend_not_found');
  assert.equal((await createTradeOffer(store, { token: ani.token, name: 'bad name!', giveCard: GIVE, wantCard: WANT, now: T0 + 5 })).error, 'username_invalid');
  assert.equal((await createTradeOffer(store, { token: 'wrong', name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 5 })).error, 'bad_session');

  // A card the giver does not own, or the friend does not own, is refused.
  assert.equal((await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: EXTRA, wantCard: WANT, now: T0 + 6 })).error, 'card_not_owned');
  assert.equal((await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: EXTRA, now: T0 + 6 })).error, 'friend_no_card');
  assert.equal((await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: 'not-a-card', wantCard: WANT, now: T0 + 6 })).error, 'bad_card');

  // Wrong password from a valid friend still gives the same ok result only when all checks pass.
  const good = await createTradeOffer(store, { token: ani.token, name: 'bob', giveCard: GIVE, wantCard: WANT, now: T0 + 7 });
  assert.equal(good.ok, true);
  assert.equal(good.offer.from, 'Ani');
  assert.equal(good.offer.to, 'Bob');
  assert.equal(good.offer.giveCard, GIVE);
  assert.equal(good.offer.wantCard, WANT);
  assert.equal(good.offer.expiresAt, T0 + 7 + TRADE_TTL_MS);
});

test('special cards cannot be traded: Sushi the Loser and the four band cards', async () => {
  const store = memoryStore();
  const ani = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const sushi = await signUpAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 });
  const freddie = await signUpAccount(store, { name: 'Freddie_Mercury', password: PASSWORD, now: T0 });
  await saveAccountProgress(store, {
    token: ani.token,
    progress: { ...defaultProfile(), collection: { [GIVE]: 1 } },
    now: T0 + 1,
  });
  // Sushi and Freddie have their special cards on their accounts.
  const sushiProfile = (await getAccountProgress(store, { token: sushi.token, now: T0 + 1 })).progress;
  assert.equal(sushiProfile.collection[SUSHI_CARD_ID], 1);
  const freddieProfile = (await getAccountProgress(store, { token: freddie.token, now: T0 + 1 })).progress;
  for (const id of SPECIAL_CARD_IDS) assert.equal(freddieProfile.collection[id], 1);
  await saveAccountProgress(store, {
    token: sushi.token,
    progress: { ...sushiProfile, collection: { ...sushiProfile.collection, [WANT]: 1 } },
    now: T0 + 1,
  });
  await addFriend(store, { token: ani.token, name: 'Sushi', now: T0 + 2 });
  await addFriend(store, { token: ani.token, name: 'Freddie_Mercury', now: T0 + 2 });
  await addFriend(store, { token: sushi.token, name: 'Ani', now: T0 + 2 });
  await addFriend(store, { token: freddie.token, name: 'Ani', now: T0 + 2 });

  // Sushi cannot offer the loser card, and Freddie cannot offer any band card.
  const sushiOffer = await createTradeOffer(store, {
    token: sushi.token,
    name: 'Ani',
    giveCard: SUSHI_CARD_ID,
    wantCard: GIVE,
    now: T0 + 3,
  });
  assert.equal(sushiOffer.error, 'card_not_tradable');
  assert.equal(sushiOffer.message, ONLINE_MESSAGES.card_not_tradable);
  assert.equal(
    (await createTradeOffer(store, { token: sushi.token, name: 'Ani', giveCard: SUSHI_CARD_ID, wantCard: GIVE, now: T0 + 4 })).error,
    'card_not_tradable',
  );
  for (const band of SPECIAL_CARD_IDS) {
    const result = await createTradeOffer(store, {
      token: freddie.token,
      name: 'Ani',
      giveCard: band,
      wantCard: GIVE,
      now: T0 + 4,
    });
    assert.equal(result.error, 'card_not_tradable', band);
  }
  // Nobody can ask for a special card either.
  assert.equal(
    (await createTradeOffer(store, { token: ani.token, name: 'Sushi', giveCard: GIVE, wantCard: SUSHI_CARD_ID, now: T0 + 5 })).error,
    'card_not_tradable',
  );
  for (const band of SPECIAL_CARD_IDS) {
    const result = await createTradeOffer(store, {
      token: ani.token,
      name: 'Freddie_Mercury',
      giveCard: GIVE,
      wantCard: band,
      now: T0 + 5,
    });
    assert.equal(result.error, 'card_not_tradable', band);
  }
  // The friend's card list marks the special cards as not tradable.
  const sushiCards = await getFriendCollection(store, { token: ani.token, name: 'Sushi', now: T0 + 6 });
  const loserRow = sushiCards.cards.find((card) => card.id === SUSHI_CARD_ID);
  assert.ok(loserRow);
  assert.equal(loserRow.tradable, false);
  assert.equal(sushiCards.cards.find((card) => card.id === WANT).tradable, true);
});

test('offers list shows both players and cards; expired offers are removed', async () => {
  const { store, ani, bob } = await setup();
  const created = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 10 });
  assert.equal(created.ok, true);

  const bobList = await getTradeOffers(store, { token: bob.token, now: T0 + 20 });
  assert.equal(bobList.ok, true);
  assert.equal(bobList.incoming.length, 1);
  assert.equal(bobList.outgoing.length, 0);
  const offer = bobList.incoming[0];
  assert.equal(offer.from, 'Ani');
  assert.equal(offer.to, 'Bob');
  assert.equal(offer.giveCard, GIVE);
  assert.equal(offer.wantCard, WANT);
  assert.equal(offer.wantStage, 2, 'the friend sees the evolved form');
  assert.equal(offer.wantName, 'Storm Empress');
  assert.equal(offer.giveName, 'Nibbles the Sock Goblin');

  const aniList = await getTradeOffers(store, { token: ani.token, now: T0 + 20 });
  assert.equal(aniList.incoming.length, 0);
  assert.equal(aniList.outgoing.length, 1);
  assert.equal(aniList.outgoing[0].to, 'Bob');

  // After 24 hours the offer is gone from the list and from the store.
  const later = await getTradeOffers(store, { token: bob.token, now: T0 + 10 + TRADE_TTL_MS });
  assert.deepEqual(later.incoming, []);
  assert.equal(await store.getTradeOffer(created.offer.id), null);
});

test('accept swaps the cards in both accounts and the same offer cannot be accepted twice', async () => {
  const { store, ani, bob } = await setup();
  const created = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 10 });
  const id = created.offer.id;

  // The sender cannot accept their own offer.
  assert.equal((await acceptTradeOffer(store, { token: ani.token, id, now: T0 + 20 })).error, 'not_your_trade');

  const accepted = await acceptTradeOffer(store, { token: bob.token, id, now: T0 + 20 });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.offer.from, 'Ani');
  assert.equal(accepted.offer.giveCard, GIVE);
  assert.equal(accepted.progress.collection[GIVE], 1);
  assert.equal(accepted.progress.collection[WANT], 1);

  const aniAfter = (await getAccountProgress(store, { token: ani.token, now: T0 + 30 })).progress;
  const bobAfter = (await getAccountProgress(store, { token: bob.token, now: T0 + 30 })).progress;
  assert.equal(aniAfter.collection[GIVE], 1);
  assert.equal(aniAfter.collection[WANT], 1);
  assert.equal(aniAfter.evolved[WANT], 2);
  assert.equal(bobAfter.collection[WANT], 1);
  assert.equal(bobAfter.collection[GIVE], 1);
  assert.equal(bobAfter.collection[OTHER], 1);
  assert.equal(bobAfter.evolved[WANT], 2);

  // Never accepted twice.
  const again = await acceptTradeOffer(store, { token: bob.token, id, now: T0 + 40 });
  assert.equal(again.ok, false);
  assert.equal(again.error, 'trade_not_found');
  assert.deepEqual((await getTradeOffers(store, { token: bob.token, now: T0 + 40 })).incoming, []);

  // The sender can cancel their own offer; the receiver cannot cancel it.
  const second = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 50 });
  assert.equal((await cancelTradeOffer(store, { token: bob.token, id: second.offer.id, now: T0 + 60 })).error, 'not_your_trade');
  assert.equal((await cancelTradeOffer(store, { token: ani.token, id: second.offer.id, now: T0 + 60 })).ok, true);
  assert.equal((await acceptTradeOffer(store, { token: bob.token, id: second.offer.id, now: T0 + 70 })).error, 'trade_not_found');

  // The receiver can decline; the sender cannot decline their own offer.
  const third = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 80 });
  assert.equal((await declineTradeOffer(store, { token: ani.token, id: third.offer.id, now: T0 + 90 })).error, 'not_your_trade');
  assert.equal((await declineTradeOffer(store, { token: bob.token, id: third.offer.id, now: T0 + 90 })).ok, true);
  assert.equal((await acceptTradeOffer(store, { token: bob.token, id: third.offer.id, now: T0 + 100 })).error, 'trade_not_found');
});

test('only the two players involved can touch an offer', async () => {
  const { store, ani, bob } = await setup();
  const cara = await signUpAccount(store, { name: 'Cara', password: PASSWORD, now: T0 });
  const created = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 10 });
  const id = created.offer.id;
  assert.equal((await acceptTradeOffer(store, { token: cara.token, id, now: T0 + 20 })).error, 'trade_not_found');
  assert.equal((await declineTradeOffer(store, { token: cara.token, id, now: T0 + 20 })).error, 'trade_not_found');
  assert.equal((await cancelTradeOffer(store, { token: cara.token, id, now: T0 + 20 })).error, 'trade_not_found');
  // Cara does not see the offer in her list and cannot see Bob's cards.
  const caraList = await getTradeOffers(store, { token: cara.token, now: T0 + 20 });
  assert.deepEqual(caraList.incoming, []);
  assert.deepEqual(caraList.outgoing, []);
  assert.equal((await getFriendCollection(store, { token: cara.token, name: 'Bob', now: T0 + 20 })).error, 'not_friends');
});

test('an expired offer cannot be accepted and is removed', async () => {
  const { store, ani, bob } = await setup();
  const created = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 10 });
  const late = T0 + 10 + TRADE_TTL_MS;
  const result = await acceptTradeOffer(store, { token: bob.token, id: created.offer.id, now: late });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'trade_expired');
  assert.equal(await store.getTradeOffer(created.offer.id), null);
  // Nothing moved.
  const aniAfter = (await getAccountProgress(store, { token: ani.token, now: late })).progress;
  assert.equal(aniAfter.collection[GIVE], 2);
  assert.equal(aniAfter.collection[WANT], undefined);
});

test('a card already traded away or no longer available cancels the offer', async () => {
  const { store, ani, bob } = await setup();
  // Ani has one EXTRA copy. Two offers both ask for it.
  const first = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: EXTRA, wantCard: OTHER, now: T0 + 10 });
  const second = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: EXTRA, wantCard: WANT, now: T0 + 11 });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);

  const accepted = await acceptTradeOffer(store, { token: bob.token, id: first.offer.id, now: T0 + 20 });
  assert.equal(accepted.ok, true);
  const aniAfter = (await getAccountProgress(store, { token: ani.token, now: T0 + 21 })).progress;
  assert.equal(aniAfter.collection[EXTRA], undefined);
  assert.equal(aniAfter.collection[OTHER], 1);

  // The second offer is cancelled because Ani no longer has the card.
  const stale = await acceptTradeOffer(store, { token: bob.token, id: second.offer.id, now: T0 + 30 });
  assert.equal(stale.ok, false);
  assert.equal(stale.error, 'trade_unavailable');
  assert.equal(stale.message, ONLINE_MESSAGES.trade_unavailable);
  assert.equal(await store.getTradeOffer(second.offer.id), null);
  const bobAfter = (await getAccountProgress(store, { token: bob.token, now: T0 + 31 })).progress;
  assert.equal(bobAfter.collection[WANT], 2, 'Bob kept both copies of the wanted card');

  // The same when the wanted card is gone: Bob gives OTHER to Ani first.
  await addFriend(store, { token: bob.token, name: 'Ani', now: T0 + 40 });
  const offer = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 41 });
  const bobOffer = await createTradeOffer(store, { token: bob.token, name: 'Ani', giveCard: WANT, wantCard: GIVE, now: T0 + 42 });
  // Ani accepts Bob's offer that takes one WANT; Bob still has one WANT left.
  assert.equal((await acceptTradeOffer(store, { token: ani.token, id: bobOffer.offer.id, now: T0 + 43 })).ok, true);
  // Remove Bob's last WANT by another accepted trade: Bob offers WANT for Ani's GIVE.
  const bobLast = await createTradeOffer(store, { token: bob.token, name: 'Ani', giveCard: WANT, wantCard: GIVE, now: T0 + 44 });
  assert.equal(bobLast.ok, true);
  // Ani gives away one GIVE and gets the last WANT.
  assert.equal((await acceptTradeOffer(store, { token: ani.token, id: bobLast.offer.id, now: T0 + 45 })).ok, true);
  // Ani's older offer wants WANT from Bob, but Bob has none left.
  const gone = await acceptTradeOffer(store, { token: bob.token, id: offer.offer.id, now: T0 + 46 });
  assert.equal(gone.ok, false);
  assert.equal(gone.error, 'trade_unavailable');
  assert.equal(await store.getTradeOffer(offer.offer.id), null);
});

test('removing the friend cancels pending offers and stops accepting', async () => {
  const { store, ani, bob } = await setup();
  const created = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 10 });
  await removeFriend(store, { token: ani.token, name: 'Bob', now: T0 + 20 });
  const result = await acceptTradeOffer(store, { token: bob.token, id: created.offer.id, now: T0 + 30 });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'not_friends');
  assert.equal(await store.getTradeOffer(created.offer.id), null);
});

test('a friend\'s collection lists copies and stages, and friends only', async () => {
  const { store, ani } = await setup();
  const cards = await getFriendCollection(store, { token: ani.token, name: 'Bob', now: T0 + 10 });
  assert.equal(cards.ok, true);
  assert.equal(cards.name, 'Bob');
  const want = cards.cards.find((card) => card.id === WANT);
  assert.equal(want.quantity, 2);
  assert.equal(want.stage, 2);
  assert.equal(want.tradable, true);
  assert.equal(cards.cards.find((card) => card.id === OTHER).stage, 1);
  // Not a friend, self and unknown name are refused.
  assert.equal((await getFriendCollection(store, { token: ani.token, name: 'Cara', now: T0 + 10 })).ok, false);
  assert.equal((await getFriendCollection(store, { token: ani.token, name: 'Ani', now: T0 + 10 })).error, 'friend_self');
  assert.equal((await getFriendCollection(store, { token: 'wrong', name: 'Bob', now: T0 + 10 })).error, 'bad_session');
});

test('a stale save from another device cannot bring a traded card back', async () => {
  const { store, ani, bob } = await setup();
  const aniStale = (await getAccountProgress(store, { token: ani.token, now: T0 + 5 })).progress;
  const bobStale = (await getAccountProgress(store, { token: bob.token, now: T0 + 5 })).progress;
  const created = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 10 });
  assert.equal((await acceptTradeOffer(store, { token: bob.token, id: created.offer.id, now: T0 + 20 })).ok, true);

  const aniServer = (await getAccountProgress(store, { token: ani.token, now: T0 + 30 })).progress;
  const bobServer = (await getAccountProgress(store, { token: bob.token, now: T0 + 30 })).progress;

  // Ani's other device still has 2 GIVE copies and no WANT. The merge keeps the trade.
  const aniMerged = mergeProfiles(aniStale, aniServer);
  assert.equal(aniMerged.collection[GIVE], 1, 'the traded-away copy does not come back');
  assert.equal(aniMerged.collection[WANT], 1, 'the received card is kept');
  assert.equal(aniMerged.evolved[WANT], 2);

  // Bob's other device still has 2 WANT copies and no GIVE.
  const bobMerged = mergeProfiles(bobStale, bobServer);
  assert.equal(bobMerged.collection[WANT], 1, 'the traded-away copy does not come back');
  assert.equal(bobMerged.collection[GIVE], 1, 'the received card is kept');

  // Saving the stale Ani save to the account also keeps the trade.
  const saved = await saveAccountProgress(store, { token: ani.token, progress: aniStale, now: T0 + 40 });
  assert.equal(saved.ok, true);
  assert.equal(saved.progress.collection[GIVE], 1);
  assert.equal(saved.progress.collection[WANT], 1);
});

test('one player can have only a limited number of open offers', async () => {
  const { store, ani } = await setup();
  for (let i = 0; i < MAX_OPEN_TRADES; i += 1) {
    const result = await createTradeOffer(store, {
      token: ani.token,
      name: 'Bob',
      giveCard: GIVE,
      wantCard: WANT,
      now: T0 + 10 + i,
    });
    assert.equal(result.ok, true, `offer ${i + 1}`);
  }
  const over = await createTradeOffer(store, { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT, now: T0 + 50 });
  assert.equal(over.ok, false);
  assert.equal(over.error, 'trade_limit');
});

test('HTTP routes for trade offers, accept, decline and cancel work with a session token', async () => {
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

  let res = await get(`/api/trades/friend?token=${ani.token}&name=Bob`);
  assert.equal(res.status, 200);
  let data = await res.json();
  assert.equal(data.ok, true);
  assert.ok(data.cards.some((card) => card.id === WANT && card.stage === 2));

  res = await post('/api/trades', { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT });
  assert.equal(res.status, 200);
  data = await res.json();
  assert.equal(data.ok, true);
  const id = data.offer.id;

  res = await get(`/api/trades?token=${bob.token}`);
  data = await res.json();
  assert.equal(data.incoming.length, 1);
  assert.equal(data.incoming[0].from, 'Ani');

  res = await post('/api/trades/accept', { token: bob.token, id });
  assert.equal(res.status, 200);
  data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.progress.collection[GIVE], 1);

  // Bad session gives 401; special cards give 400 with a plain message.
  res = await get('/api/trades?token=wrong');
  assert.equal(res.status, 401);
  res = await post('/api/trades', { token: ani.token, name: 'Bob', giveCard: SUSHI_CARD_ID, wantCard: WANT });
  assert.equal(res.status, 400);
  data = await res.json();
  assert.equal(data.error, 'card_not_tradable');
  assert.equal(data.message, 'Special cards cannot be traded.');

  // Decline and cancel routes.
  res = await post('/api/trades', { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT });
  const first = await res.json();
  res = await post('/api/trades/decline', { token: bob.token, id: first.offer.id });
  assert.equal((await res.json()).ok, true);
  res = await post('/api/trades', { token: ani.token, name: 'Bob', giveCard: GIVE, wantCard: WANT });
  const second = await res.json();
  res = await post('/api/trades/cancel', { token: ani.token, id: second.offer.id });
  assert.equal((await res.json()).ok, true);
  res = await post('/api/trades/accept', { token: bob.token, id: second.offer.id });
  data = await res.json();
  assert.equal(data.error, 'trade_not_found');
});

test('d1 store adapter reads and writes the trade_offers table', async () => {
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
          if (sql.startsWith('CREATE TABLE') || sql.startsWith('CREATE INDEX')) return { success: true };
          if (sql.startsWith('INSERT INTO trade_offers')) {
            const [id, from_key, to_key, give_card, want_card, give_stage, want_stage, created_at, expires_at] = stmt.args;
            rows.set(id, { id, from_key, to_key, give_card, want_card, give_stage, want_stage, created_at, expires_at });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM trade_offers WHERE id = ?')) {
            const had = rows.delete(stmt.args[0]);
            return { meta: { changes: had ? 1 : 0 } };
          }
          if (sql.startsWith('DELETE FROM trade_offers WHERE expires_at <= ?')) {
            let changes = 0;
            for (const [id, row] of rows) {
              if (row.expires_at <= stmt.args[0]) {
                rows.delete(id);
                changes += 1;
              }
            }
            return { meta: { changes } };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async first() {
          if (sql.startsWith('SELECT * FROM trade_offers WHERE id = ?')) {
            return rows.get(stmt.args[0]) || null;
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          if (sql.startsWith('SELECT * FROM trade_offers WHERE from_key = ? OR to_key = ?')) {
            const [a, b] = stmt.args;
            return { results: [...rows.values()].filter((row) => row.from_key === a || row.to_key === b) };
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
  const offer = {
    id: 'abc123',
    fromKey: 'ani',
    toKey: 'bob',
    giveCard: GIVE,
    wantCard: WANT,
    giveStage: 1,
    wantStage: 2,
    createdAt: T0,
    expiresAt: T0 + TRADE_TTL_MS,
  };
  assert.equal(await store.putTradeOffer(offer), true);
  assert.deepEqual(await store.getTradeOffer('abc123'), offer);
  assert.equal((await store.listTradeOffers('bob')).length, 1);
  assert.equal((await store.listTradeOffers('ani')).length, 1);
  assert.equal((await store.listTradeOffers('cara')).length, 0);
  assert.equal(await store.deleteTradeOffer('abc123'), true);
  assert.equal(await store.deleteTradeOffer('abc123'), false, 'a second delete reports no change');
  assert.equal(await store.getTradeOffer('abc123'), null);
  await store.putTradeOffer({ ...offer, id: 'old', expiresAt: T0 - 1 });
  await store.pruneTradeOffers(T0);
  assert.equal(await store.getTradeOffer('old'), null);
});

test('trade UI and schema are present and keep the simple flat style', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  for (const action of [
    'trade-open',
    'trade-pick-give',
    'trade-pick-want',
    'trade-send',
    'trade-accept',
    'trade-decline',
    'trade-cancel',
    'trade-back',
  ]) {
    assert.ok(main.includes(`case '${action}'`) || main.includes(`data-action="${action}"`), action);
  }
  for (const fn of ['getTrades', 'getFriendCards', 'createTrade', 'acceptTrade', 'declineTrade', 'cancelTrade']) {
    assert.ok(online.includes(fn), fn);
  }
  assert.ok(main.includes('Special cards cannot be traded'), 'the trade screen says special cards are not tradable');
  assert.ok(main.includes('data-action="trade-open"'), 'a friend row has a Trade button');
  assert.ok(main.includes('>Trade</button>'));
  assert.ok(main.includes('Accept') && main.includes('Decline') && main.includes('Cancel'));
  assert.ok(css.includes('.trade-row'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS trade_offers'));
});
