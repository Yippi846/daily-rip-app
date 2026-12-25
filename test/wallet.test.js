import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, mergeProfiles, normalizeProfile, openAllRipsForProfile, openRipForProfile, recordBattle, spendCoins } from '../app/js/profile.js';
import { getAccountProgress, memoryStore, saveAccountProgress, signUpAccount } from '../app/js/online-core.js';
import { loadPendingProgress, savePendingProgress } from '../app/js/auth.js';
import { STORAGE_KEY, memoryStorage } from '../app/js/storage.js';
import { seededRng, utc } from './helpers.js';

const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);
const PASSWORD = 'queen1977!';
const NOW = utc('2026-07-01T12:00:00Z');
const NEXT_DAY = utc('2026-07-02T12:00:00Z');

// An old save from 1.12.0: only the balances, no wallet counters.
function oldSave(extraRips, coins = 0) {
  return {
    version: 1,
    name: 'Ani',
    coins,
    extraRips,
    lastRipDay: '2026-07-01',
    collection: { 'mochi-moth': 1 },
    record: { wins: 35, losses: 0, streak: 0, bestStreak: 35 },
  };
}

function useExtraRip(profile) {
  const result = openRipForProfile(profile, NOW, seededRng(5));
  assert.equal(result.ok, true);
  assert.equal(result.usedExtra, true, 'the free rip was already used today');
  return result.profile;
}

test('an old save with 35 tickets keeps 35 tickets and counts them as earned', () => {
  const profile = normalizeProfile(oldSave(35));
  assert.equal(profile.extraRips, 35);
  assert.equal(profile.ripsEarned, 35);
  assert.equal(profile.ripsSpent, 0);
});

test('opening an extra rip lowers the ticket count and the spend is never undone by sync or an old save', () => {
  const oldServer = normalizeProfile(oldSave(35));
  const afterRip = useExtraRip(oldServer);
  assert.equal(afterRip.extraRips, 34);
  assert.equal(afterRip.ripsSpent, 1);

  // The old account save still says 35. Merging must keep the spend.
  const merged = mergeProfiles(oldServer, afterRip);
  assert.equal(merged.extraRips, 34);
  assert.equal(merged.ripsSpent, 1);
  assert.equal(merged.ripsEarned, 35);

  // Merging the same saves again changes nothing.
  assert.deepEqual(mergeProfiles(merged, oldServer), merged);
  assert.deepEqual(mergeProfiles(merged, afterRip), merged);
  assert.deepEqual(mergeProfiles(afterRip, oldServer), merged);
  assert.deepEqual(mergeProfiles(defaultProfile(), afterRip), afterRip);

  // The next rip lowers it again, also against the stale save.
  const afterSecond = useExtraRip(afterRip);
  assert.equal(afterSecond.extraRips, 33);
  assert.equal(mergeProfiles(oldServer, afterSecond).extraRips, 33);
  assert.equal(mergeProfiles(merged, afterSecond).extraRips, 33);

  // Save and reload (app reopen) keeps the lower count.
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, JSON.stringify(afterSecond));
  assert.equal(normalizeProfile(JSON.parse(storage.getItem(STORAGE_KEY))).extraRips, 33);
});

test('Rip all spends every extra rip and the lower count sticks', () => {
  const profile = normalizeProfile(oldSave(35));
  const result = openAllRipsForProfile(profile, NOW, seededRng(9));
  assert.equal(result.ok, true);
  assert.equal(result.ripsOpened, 35);
  assert.equal(result.profile.extraRips, 0);
  assert.equal(result.profile.ripsSpent, 35);
  assert.equal(mergeProfiles(profile, result.profile).extraRips, 0);
  assert.equal(mergeProfiles(result.profile, profile).extraRips, 0);
});

test('a free rip does not spend an extra rip, and new days keep the counter', () => {
  const fresh = normalizeProfile({ ...oldSave(3), lastRipDay: null });
  const free = openRipForProfile(fresh, NOW, seededRng(3));
  assert.equal(free.ok, true);
  assert.equal(free.usedExtra, false);
  assert.equal(free.profile.extraRips, 3);
  assert.equal(free.profile.ripsSpent, 0);
  const nextDay = openRipForProfile(fresh, NEXT_DAY, seededRng(4));
  assert.equal(nextDay.usedExtra, false);
  assert.equal(nextDay.profile.extraRips, 3);
  assert.equal(nextDay.profile.ripsSpent, 0);
});

test('winning a battle adds to the earned counters and does not undo a spend', () => {
  let profile = normalizeProfile(oldSave(35, 100));
  profile = useExtraRip(profile); // 34 tickets
  profile = normalizeProfile(recordBattle(profile, { won: true, reward: true }));
  assert.equal(profile.extraRips, 35, '34 left + 1 earned');
  assert.equal(profile.ripsEarned, 36);
  assert.equal(profile.ripsSpent, 1);
  assert.equal(profile.coins, 125);
  assert.equal(profile.coinsEarned, 125);
  // Merge with the old account save (35 tickets, 100 coins): the spent ticket stays spent.
  assert.equal(mergeProfiles(oldSave(35, 100), profile).extraRips, 35);
  assert.equal(mergeProfiles(oldSave(35, 100), profile).coins, 125);
});

test('spending coins lowers the balance and the spend is never undone by sync or an old save', () => {
  const account = normalizeProfile(oldSave(0, 100));
  const spent = spendCoins(account, 60);
  assert.equal(spent.ok, true);
  assert.equal(spent.profile.coins, 40);
  assert.equal(spent.profile.coinsSpent, 60);

  const merged = mergeProfiles(account, spent.profile);
  assert.equal(merged.coins, 40, 'the spent coins stay spent');
  assert.equal(merged.coinsSpent, 60);
  assert.deepEqual(mergeProfiles(merged, account), merged);
  assert.deepEqual(mergeProfiles(merged, spent.profile), merged);

  // A new win after the spend adds 25 coins.
  const won = normalizeProfile(recordBattle(spent.profile, { won: true, reward: true }));
  assert.equal(won.coins, 65);
  assert.equal(won.coinsEarned, 125);
  assert.equal(mergeProfiles(account, won).coins, 65);

  // Not enough coins is refused and changes nothing.
  const poor = spendCoins({ ...spent.profile, coins: 5, coinsEarned: 65 }, 10);
  assert.equal(poor.ok, false);
  assert.equal(poor.error, 'not_enough_coins');
});

test('offline spend from one device is kept when it syncs with the account, and loads on a second device', async () => {
  const store = memoryStore();
  const { token } = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });

  // The account already has 35 tickets from battle wins (old save without counters).
  const first = await saveAccountProgress(store, {
    token,
    progress: oldSave(35, 100),
    reset: true,
    now: T0 + 10,
  });
  assert.equal(first.ok, true);
  assert.equal(first.progress.extraRips, 35);
  assert.equal(first.progress.ripsEarned, 35);

  // The device opens one extra rip while online and syncs.
  const device = normalizeProfile(first.progress);
  const afterRip = useExtraRip(device);
  const synced = await saveAccountProgress(store, { token, progress: afterRip, now: T0 + 20 });
  assert.equal(synced.ok, true);
  assert.equal(synced.progress.extraRips, 34, 'the ticket count stays at 34 after sync');
  assert.equal(synced.progress.ripsSpent, 1);

  // The server keeps 34 even when the older save (35) arrives again.
  const stale = await saveAccountProgress(store, { token, progress: oldSave(35, 100), now: T0 + 30 });
  assert.equal(stale.ok, true);
  assert.equal(stale.progress.extraRips, 34, 'a stale save never brings the ticket back');

  // A second device signs in and loads 34.
  const loaded = await getAccountProgress(store, { token, now: T0 + 30 });
  assert.equal(loaded.progress.extraRips, 34);

  // Coins spent on the device also stick after sync and on the second device.
  const bought = spendCoins(loaded.progress, 60);
  assert.equal(bought.ok, true);
  const syncedCoins = await saveAccountProgress(store, { token, progress: bought.profile, now: T0 + 40 });
  assert.equal(syncedCoins.progress.coins, 40);
  assert.equal((await getAccountProgress(store, { token, now: T0 + 50 })).progress.coins, 40);
  const staleCoins = await saveAccountProgress(store, { token, progress: oldSave(35, 100), now: T0 + 50 });
  assert.equal(staleCoins.progress.coins, 40, 'a stale coin balance never comes back');
  assert.equal(staleCoins.progress.extraRips, 34);
});

test('unsynced offline spend kept for the next sign in stays spent after the merge', () => {
  const storage = memoryStorage();
  const server = normalizeProfile(oldSave(35, 100));
  savePendingProgress(storage, 'Ani', useExtraRip(normalizeProfile(oldSave(35, 100))));
  const pending = loadPendingProgress(storage, 'Ani');
  const merged = mergeProfiles(server, pending);
  assert.equal(merged.extraRips, 34);
  // Sign out and in again with the same account save.
  assert.equal(mergeProfiles(merged, server).extraRips, 34);
});

test('Reset all progress clears the wallet counters too', () => {
  const spent = useExtraRip(normalizeProfile(oldSave(35, 100)));
  const reset = normalizeProfile({ ...defaultProfile(), coins: 0, extraRips: 0, coinsSpent: 0, ripsSpent: 0 });
  assert.deepEqual(reset, defaultProfile());
  assert.notEqual(spent.ripsSpent, reset.ripsSpent);
  assert.equal(mergeProfiles(reset, spent).extraRips, 34, 'a reset merge with a real save keeps the real save');
});
