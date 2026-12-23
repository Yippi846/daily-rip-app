import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../app/js/cards.js';
import {
  availableRips,
  defaultProfile,
  normalizeProfile,
  openAllRipsForProfile,
  openRipForProfile,
  profileRipStatus,
  recordBattle,
  totalCards,
} from '../app/js/profile.js';
import { seededRng, utc } from './helpers.js';

const DAY = utc('2026-05-10T12:00:00Z');

test('availableRips counts the free rip plus extra rips', () => {
  assert.equal(availableRips(defaultProfile(), DAY), 1);
  assert.equal(availableRips({ ...defaultProfile(), extraRips: 3 }, DAY), 4);
  const usedToday = { ...defaultProfile(), lastRipDay: '2026-05-10', extraRips: 2 };
  assert.equal(availableRips(usedToday, DAY), 2);
  assert.equal(availableRips({ ...defaultProfile(), lastRipDay: '2026-05-10', extraRips: 0 }, DAY), 0);
  assert.equal(availableRips({ ...defaultProfile(), lastRipDay: '2026-05-09', extraRips: 2 }, DAY), 3);
});

test('open all with no rips left does nothing', () => {
  const profile = {
    ...defaultProfile(),
    lastRipDay: '2026-05-10',
    extraRips: 0,
    coins: 30,
    collection: { 'star-whale': 2 },
  };
  const result = openAllRipsForProfile(profile, DAY, seededRng(1));
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'no_rips');
  assert.equal(result.ripsOpened, 0);
  assert.equal(result.totalCards, 0);
  assert.deepEqual(result.rows, []);
  assert.deepEqual(result.profile.collection, { 'star-whale': 2 });
  assert.equal(result.profile.coins, 30);
  assert.equal(result.profile.extraRips, 0);
});

test('open all with one rip opens one pack (the free rip)', () => {
  const result = openAllRipsForProfile(defaultProfile(), DAY, seededRng(2));
  assert.equal(result.ok, true);
  assert.equal(result.ripsOpened, 1);
  assert.equal(result.freeUsed, 1);
  assert.equal(result.extraUsed, 0);
  assert.equal(result.totalCards, 3);
  assert.equal(result.packs[0].cards.length, 3);
  assert.equal(result.profile.lastRipDay, '2026-05-10');
  assert.equal(result.profile.extraRips, 0);
  assert.equal(totalCards(result.profile), 3);
  // No second open on the same day.
  assert.equal(openAllRipsForProfile(result.profile, DAY, seededRng(3)).ok, false);
});

test('open all with several rips opens the free rip and every extra rip', () => {
  const profile = { ...defaultProfile(), extraRips: 3, coins: 50 };
  const result = openAllRipsForProfile(profile, DAY, seededRng(4));
  assert.equal(result.ok, true);
  assert.equal(result.ripsOpened, 4);
  assert.equal(result.freeUsed, 1);
  assert.equal(result.extraUsed, 3);
  assert.equal(result.packs.length, 4);
  assert.equal(result.totalCards, 12);
  assert.equal(result.profile.extraRips, 0);
  assert.equal(result.profile.lastRipDay, '2026-05-10');
  assert.equal(result.profile.coins, 50, 'opening rips gives no coins');
  assert.equal(result.coinsBefore, 50);
  assert.equal(result.coinsAfter, 50);
  assert.equal(result.extraBefore, 3);
  assert.equal(result.extraAfter, 0);
  assert.equal(totalCards(result.profile), 12);
  // Every pack has 3 cards and its third card is never Common.
  for (const pack of result.packs) {
    assert.equal(pack.cards.length, 3);
    assert.notEqual(pack.cards[2].rarity, 'common');
  }
  // Rips are used up: the daily limit and extra rips hold.
  assert.equal(availableRips(result.profile, DAY), 0);
  const again = openAllRipsForProfile(result.profile, DAY, seededRng(5));
  assert.equal(again.ok, false);
  assert.equal(totalCards(again.profile), 12);
});

test('open all with extra rips only does not use a free rip again', () => {
  const profile = { ...defaultProfile(), lastRipDay: '2026-05-10', extraRips: 2 };
  const result = openAllRipsForProfile(profile, DAY, seededRng(6));
  assert.equal(result.ok, true);
  assert.equal(result.ripsOpened, 2);
  assert.equal(result.freeUsed, 0);
  assert.equal(result.extraUsed, 2);
  assert.equal(result.totalCards, 6);
  assert.equal(result.profile.extraRips, 0);
});

test('open all updates the collection and counts new cards and duplicates', () => {
  const profile = {
    ...defaultProfile(),
    collection: { 'star-whale': 1, 'nibbles-sock-goblin': 2 },
  };
  const result = openAllRipsForProfile(profile, DAY, seededRng(7));
  assert.equal(result.ok, true);
  // Collection total = old copies + opened cards, and duplicates add up.
  assert.equal(totalCards(result.profile), 3 + result.totalCards);
  // Every opened card added one copy to the collection.
  const expected = { ...profile.collection };
  for (const item of result.pulled) {
    expected[item.card.id] = (expected[item.card.id] ?? 0) + 1;
  }
  assert.deepEqual(result.profile.collection, expected);
  // New + duplicates = all pulled cards, and rows add up to all pulled cards.
  assert.equal(result.newCount + result.duplicates, result.totalCards);
  assert.equal(result.rows.reduce((sum, row) => sum + row.count, 0), result.totalCards);
  assert.equal(result.newCount, result.rows.filter((row) => row.isNew).length);
  assert.ok(result.rows.every((row) => CARDS.some((card) => card.id === row.card.id)));
  // A card already owned before this run is never marked new.
  const owned = new Set(Object.keys(profile.collection));
  assert.ok(result.rows.filter((row) => owned.has(row.card.id)).every((row) => row.isNew === false));
});

test('open all marks repeats from the same run as duplicates, not new', () => {
  // rng 0 always picks the first card of each rarity pool: every pack is the same.
  const fixed = () => 0;
  const profile = { ...defaultProfile(), extraRips: 1 };
  const result = openAllRipsForProfile(profile, DAY, fixed);
  assert.equal(result.ripsOpened, 2);
  assert.equal(result.totalCards, 6);
  // The same pack comes out twice. Only the first copy of each card is new.
  const packIds = result.packs[0].cards.map((card) => card.id);
  const uniqueIds = new Set(packIds);
  assert.equal(result.rows.length, uniqueIds.size);
  assert.ok(result.rows.every((row) => row.isNew === true));
  for (const row of result.rows) {
    const perPack = packIds.filter((id) => id === row.card.id).length;
    assert.equal(row.count, perPack * 2, `${row.card.id} count`);
  }
  assert.equal(result.newCount, uniqueIds.size);
  assert.equal(result.duplicates, 6 - uniqueIds.size);
  assert.equal(totalCards(result.profile), 6);
});

test('open all respects the 00:00 UTC reset and battle extra rips', () => {
  const first = openAllRipsForProfile(defaultProfile(), utc('2026-05-10T23:59:59Z'), seededRng(8));
  assert.equal(first.ripsOpened, 1);
  assert.equal(availableRips(first.profile, utc('2026-05-10T23:59:59Z')), 0);
  // Same UTC day: still no rip.
  assert.equal(
    openAllRipsForProfile(first.profile, utc('2026-05-10T23:59:59Z'), seededRng(9)).ok,
    false,
  );
  // Next UTC day: the free rip is back.
  const nextDay = openAllRipsForProfile(first.profile, utc('2026-05-11T00:00:00Z'), seededRng(10));
  assert.equal(nextDay.ok, true);
  assert.equal(nextDay.ripsOpened, 1);
  assert.equal(nextDay.freeUsed, 1);

  // A battle win gives 25 coins and 1 extra rip; open all uses the free rip and all extra rips.
  const withWin = recordBattle({ ...defaultProfile(), extraRips: 1 }, { won: true });
  assert.equal(withWin.coins, 25);
  assert.equal(withWin.extraRips, 2);
  const opened = openAllRipsForProfile(withWin, DAY, seededRng(11));
  assert.equal(opened.ripsOpened, 3);
  assert.equal(opened.freeUsed, 1);
  assert.equal(opened.extraUsed, 2);
  assert.equal(opened.profile.coins, 25, 'coins stay the same');
  assert.equal(opened.profile.extraRips, 0);
});

test('the single rip flow still opens and saves as before', () => {
  const first = openRipForProfile(defaultProfile(), DAY, seededRng(12));
  assert.equal(first.ok, true);
  assert.equal(first.cards.length, 3);
  assert.equal(first.profile.lastRipDay, '2026-05-10');
  const second = openRipForProfile(first.profile, DAY, seededRng(13));
  assert.equal(second.ok, false);
  assert.equal(profileRipStatus(first.profile, DAY).free, false);
  assert.deepEqual(normalizeProfile(first.profile), first.profile);
});
