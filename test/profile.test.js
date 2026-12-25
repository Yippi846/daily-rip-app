import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, getCard } from '../app/js/cards.js';
import { BATTLE_REWARD } from '../app/js/game.js';
import {
  catalogRows,
  collectionRows,
  defaultProfile,
  normalizeProfile,
  openRipForProfile,
  ownedCardsByPower,
  profileRipStatus,
  recordBattle,
  strongestCard,
  totalCards,
} from '../app/js/profile.js';
import { STORAGE_KEY, memoryStorage } from '../app/js/storage.js';
import { seededRng, utc } from './helpers.js';

// ---------- Daily rip on a saved profile ----------

test('a new profile starts empty and can rip for free', () => {
  const profile = defaultProfile();
  assert.equal(profile.coins, 0);
  assert.equal(profile.extraRips, 0);
  assert.equal(profile.lastRipDay, null);
  assert.deepEqual(profile.collection, {});
  const status = profileRipStatus(profile, utc('2026-03-10T12:00:00Z'));
  assert.equal(status.free, true);
  assert.equal(status.canRip, true);
});

test('openRipForProfile gives 3 cards, saves them and marks the UTC day', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const result = openRipForProfile(defaultProfile(), now, seededRng(21));
  assert.equal(result.ok, true);
  assert.equal(result.cards.length, 3);
  assert.equal(result.usedExtra, false);
  assert.equal(result.profile.lastRipDay, '2026-03-10');
  assert.equal(totalCards(result.profile), 3);
  for (const card of result.cards) {
    assert.ok(result.profile.collection[card.id] >= 1, 'ripped card is in the collection');
  }
  // All 3 cards are new for an empty collection.
  assert.equal(result.newCardIds.length, new Set(result.cards.map((c) => c.id)).size);
});

test('the third card of every rip is never common', () => {
  const rng = seededRng(77);
  for (let day = 1; day <= 200; day += 1) {
    const result = openRipForProfile(defaultProfile(), utc(`2026-01-01T00:00:00Z`), rng);
    assert.equal(result.ok, true);
    assert.notEqual(result.cards[2].rarity, 'common', `pack ${day} had a common third card`);
  }
});

test('a second free rip on the same UTC day is blocked', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const first = openRipForProfile(defaultProfile(), now, seededRng(22));
  const second = openRipForProfile(first.profile, utc('2026-03-10T23:59:59Z'), seededRng(23));
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'no_rips');
  assert.equal(totalCards(second.profile), 3, 'a blocked rip does not change the profile');
});

test('the free rip resets at 00:00 UTC the next day', () => {
  const first = openRipForProfile(defaultProfile(), utc('2026-03-10T23:59:59Z'), seededRng(24));
  const nextDay = openRipForProfile(first.profile, utc('2026-03-11T00:00:00Z'), seededRng(25));
  assert.equal(nextDay.ok, true);
  assert.equal(nextDay.usedExtra, false);
  assert.equal(nextDay.profile.lastRipDay, '2026-03-11');
  assert.equal(totalCards(nextDay.profile), 6);
});

test('extra rips are spent after the free rip and duplicates add up', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const first = openRipForProfile({ ...defaultProfile(), extraRips: 1 }, now, seededRng(26));
  assert.equal(first.usedExtra, false);
  assert.equal(first.profile.extraRips, 1, 'free rip is used first');

  const second = openRipForProfile(first.profile, utc('2026-03-10T13:00:00Z'), seededRng(27));
  assert.equal(second.ok, true);
  assert.equal(second.usedExtra, true);
  assert.equal(second.profile.extraRips, 0);
  assert.equal(totalCards(second.profile), 6);

  const third = openRipForProfile(second.profile, utc('2026-03-10T14:00:00Z'), seededRng(28));
  assert.equal(third.ok, false);

  // Counts per card add up to the 6 ripped cards.
  const sum = Object.values(second.profile.collection).reduce((a, b) => a + b, 0);
  assert.equal(sum, 6);
});

test('duplicate cards are not listed as new twice', () => {
  // rng that always returns 0 gives the same first card of every pool.
  const fixed = () => 0;
  const first = openRipForProfile({ ...defaultProfile(), extraRips: 1 }, utc('2026-03-10T12:00:00Z'), fixed);
  const second = openRipForProfile(first.profile, utc('2026-03-10T13:00:00Z'), fixed);
  assert.equal(second.ok, true);
  // The same common and rare come up again; only cards not owned before are "new".
  const newSet = new Set(second.newCardIds);
  for (const id of newSet) {
    assert.equal(first.profile.collection[id], undefined, 'a new card was not owned before');
  }
});

// ---------- Saving ----------

test('save and load keep collection, coins, extra rips and last rip time', () => {
  const storage = memoryStorage();
  const result = openRipForProfile({ ...defaultProfile(), coins: 40 }, utc('2026-03-10T12:00:00Z'), seededRng(29));
  storage.setItem(STORAGE_KEY, JSON.stringify(result.profile));

  // Simulate closing and reopening the app.
  const loaded = normalizeProfile(JSON.parse(storage.getItem(STORAGE_KEY)));
  assert.deepEqual(loaded, result.profile);
  assert.equal(loaded.coins, 40);
  assert.equal(loaded.lastRipDay, '2026-03-10');
});

test('normalizeProfile repairs broken or missing save data', () => {
  assert.deepEqual(normalizeProfile(null), defaultProfile());
  assert.deepEqual(normalizeProfile('oops'), defaultProfile());

  const repaired = normalizeProfile({
    coins: -5,
    extraRips: '3',
    lastRipDay: 'yesterday',
    name: '   ',
    collection: { 'star-whale': 2, 'not-a-card': 9, 'burp-frog': 0, 'orbit-otter': -1 },
    record: { wins: 4, losses: -2, streak: 2, bestStreak: 1 },
  });
  assert.equal(repaired.coins, 0);
  assert.equal(repaired.extraRips, 3);
  assert.equal(repaired.lastRipDay, null);
  assert.equal(repaired.name, 'Player');
  assert.deepEqual(repaired.collection, { 'star-whale': 2 });
  assert.deepEqual(repaired.record, { wins: 4, losses: 0, streak: 2, bestStreak: 2 });
});

test('broken JSON in storage falls back to a fresh profile', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{not json' });
  let loaded;
  try {
    loaded = normalizeProfile(JSON.parse(storage.getItem(STORAGE_KEY)));
  } catch {
    loaded = defaultProfile();
  }
  assert.deepEqual(loaded, defaultProfile());
});

// ---------- Battle rewards and record ----------

test('a win gives 25 coins and 1 extra rip', () => {
  const after = recordBattle(defaultProfile(), { won: true });
  assert.equal(after.coins, BATTLE_REWARD.coins);
  assert.equal(after.extraRips, BATTLE_REWARD.extraRips);
  assert.equal(after.record.wins, 1);
  assert.equal(after.record.losses, 0);
  assert.equal(after.record.streak, 1);
  assert.equal(after.record.bestStreak, 1);
});

test('a loss gives no reward and resets the streak', () => {
  let profile = defaultProfile();
  profile = recordBattle(profile, { won: true });
  profile = recordBattle(profile, { won: true });
  assert.equal(profile.record.streak, 2);
  assert.equal(profile.coins, 50);
  assert.equal(profile.extraRips, 2);

  profile = recordBattle(profile, { won: false });
  assert.equal(profile.record.wins, 2);
  assert.equal(profile.record.losses, 1);
  assert.equal(profile.record.streak, 0);
  assert.equal(profile.record.bestStreak, 2);
  assert.equal(profile.coins, 50);
  assert.equal(profile.extraRips, 2);
});

test('pass-and-play wins give no reward', () => {
  const after = recordBattle({ ...defaultProfile(), coins: 10, extraRips: 1 }, { won: true, reward: false });
  assert.equal(after.coins, 10);
  assert.equal(after.extraRips, 1);
  assert.equal(after.record.wins, 1);
});

test('battle coins and extra rips can be used for another rip on the same day', () => {
  const now = utc('2026-03-10T12:00:00Z');
  const first = openRipForProfile(defaultProfile(), now, seededRng(30));
  let profile = recordBattle(first.profile, { won: true });
  const second = openRipForProfile(profile, utc('2026-03-10T18:00:00Z'), seededRng(31));
  assert.equal(second.ok, true);
  assert.equal(second.usedExtra, true);
  assert.equal(second.profile.extraRips, 0);
  assert.equal(second.profile.coins, 25);
});

// ---------- Collection helpers ----------

test('collection rows list owned cards best rarity first; catalog lists all 1080', () => {
  const profile = { ...defaultProfile(), collection: { 'nibbles-sock-goblin': 2, 'star-whale': 1 } };
  const rows = collectionRows(profile);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].card.id, 'star-whale');
  assert.equal(rows[0].quantity, 1);
  assert.equal(rows[1].card.id, 'nibbles-sock-goblin');
  assert.equal(rows[1].quantity, 2);

  const catalog = catalogRows(profile);
  assert.equal(catalog.length, 1080);
  assert.equal(catalog.find((row) => row.card.id === 'star-whale').quantity, 1);
  assert.equal(catalog.find((row) => row.card.id === 'burp-frog').quantity, 0);
  // The four special band cards stay hidden until they are owned.
  const specialIds = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon'];
  for (const id of specialIds) assert.equal(catalog.find((row) => row.card.id === id), undefined);
  const owner = catalogRows({
    ...profile,
    collection: {
      ...profile.collection,
      'freddie-mercury': 1,
      'brian-may': 1,
      'roger-taylor': 1,
      'john-deacon': 1,
    },
  });
  assert.equal(owner.length, CARDS.length - 2);
  assert.equal(owner.length, 1080 + 4);
  for (const id of specialIds) assert.equal(owner.find((row) => row.card.id === id).quantity, 1);
});

test('strongest card and power order pick the best owned card', () => {
  assert.equal(strongestCard(defaultProfile()), null);
  const profile = {
    ...defaultProfile(),
    collection: { 'nibbles-sock-goblin': 1, 'crumpet-corgi': 1, 'ghost-pickle': 1 },
  };
  const ordered = ownedCardsByPower(profile);
  assert.deepEqual(
    ordered.map((card) => card.id),
    ['ghost-pickle', 'crumpet-corgi', 'nibbles-sock-goblin'],
  );
  assert.equal(strongestCard(profile).id, 'ghost-pickle');
  assert.equal(getCard(strongestCard(profile).id).id, 'ghost-pickle');
});
