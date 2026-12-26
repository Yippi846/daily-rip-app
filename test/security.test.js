import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BATTLE_DAILY_CAP,
  BATTLE_HOURLY_CAP,
  BATTLE_MIN_INTERVAL_MS,
  SUSHI_DAILY_PULL_LIMIT,
  claimBattleReward,
  claimRipPulls,
  getAccountProgress,
  handleOnlineRequest,
  memoryStore,
  saveAccountProgress,
  signInAccount,
  signUpAccount,
  unlockAccount,
  usernameKey,
} from '../app/js/online-core.js';
import { defaultProfile, normalizeProfile, recordBattle } from '../app/js/profile.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'secret123';
const T0 = Date.UTC(2026, 11, 26, 12, 0, 0);
const DAY0 = '2026-12-26';

async function setup(name = 'Player', now = T0) {
  const store = memoryStore();
  const account = await signUpAccount(store, { name, password: PASSWORD, now });
  assert.equal(account.ok, true);
  return { store, account, key: usernameKey(name) };
}

function baseProfile(overrides = {}) {
  return normalizeProfile({ ...defaultProfile(), ...overrides });
}

test('Sushi old 20,440 total is a baseline and never locks on the first save', async () => {
  const { store, account, key } = await setup('Sushi');
  const oldSave = baseProfile({
    ripsSpent: 20440,
    ripsEarned: 20442,
    extraRips: 2,
    lastRipDay: DAY0,
    record: { wins: 445, losses: 5, streak: 0, bestStreak: 370 },
  });
  // No progress row yet: the very first save with the old total must be accepted.
  const first = await saveAccountProgress(store, { token: account.token, progress: oldSave, now: T0 });
  assert.equal(first.ok, true);
  assert.equal(await store.getAccountLock(key), null);
  // A save that does not add pulls today also stays unlocked.
  const again = await saveAccountProgress(store, { token: account.token, progress: oldSave, now: T0 + 1000 });
  assert.equal(again.ok, true);
  assert.equal(await store.getAccountLock(key), null);
  const pulls = await store.getDailyPulls(key, DAY0);
  assert.equal(pulls.pulls, 0);
  assert.equal(pulls.observed, 0);
});

test('Sushi can pull 10 times a day; the 11th is refused with the exact message and locks', async () => {
  const { store, account, key } = await setup('Sushi');
  for (let i = 0; i < SUSHI_DAILY_PULL_LIMIT; i += 1) {
    const result = await claimRipPulls(store, { token: account.token, count: 1, now: T0 + i * 1000 });
    assert.equal(result.ok, true);
    assert.equal(result.limit, 10);
    assert.equal(result.pulls, i + 1);
  }
  const eleventh = await claimRipPulls(store, { token: account.token, count: 1, now: T0 + 20000 });
  assert.equal(eleventh.ok, false);
  assert.equal(eleventh.error, 'daily_pull_limit');
  assert.equal(eleventh.message, 'Daily pull limit reached (10). Try again tomorrow.');
  assert.equal(eleventh.locked, true);
  assert.ok(await store.getAccountLock(key));

  const signIn = await signInAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 + 21000 });
  assert.equal(signIn.ok, false);
  assert.equal(signIn.error, 'account_locked');
  assert.equal(signIn.message, 'This account is locked.');

  const save = await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({ ripsSpent: 1, lastRipDay: DAY0 }),
    now: T0 + 22000,
  });
  assert.equal(save.ok, false);
  assert.equal(save.error, 'account_locked');
  assert.equal(save.message, 'This account is locked.');

  const progress = await getAccountProgress(store, { token: account.token, now: T0 + 23000 });
  assert.equal(progress.ok, false);
  assert.equal(progress.error, 'account_locked');

  // Only the manual unlock flag reopens it.
  assert.equal(await unlockAccount(store, 'Sushi'), true);
  const back = await signInAccount(store, { name: 'Sushi', password: PASSWORD, now: T0 + 24000 });
  assert.equal(back.ok, true);
});

test('Sushi open-all past the limit is refused and locks the account', async () => {
  const { store, account, key } = await setup('Sushi');
  await claimRipPulls(store, { token: account.token, count: 9, now: T0 });
  const over = await claimRipPulls(store, { token: account.token, count: 2, now: T0 + 1000 });
  assert.equal(over.ok, false);
  assert.equal(over.message, 'Daily pull limit reached (10). Try again tomorrow.');
  assert.ok(await store.getAccountLock(key));
});

test('Sushi save with more than 10 new pulls today is refused and locks, old app included', async () => {
  const { store, account, key } = await setup('Sushi');
  const oldSave = baseProfile({ ripsSpent: 20440, lastRipDay: DAY0 });
  await saveAccountProgress(store, { token: account.token, progress: oldSave, now: T0 });
  // Simulate an older app saving 11 extra rips in one save (no server claim).
  const cheated = baseProfile({ ripsSpent: 20451, lastRipDay: DAY0 });
  const refused = await saveAccountProgress(store, { token: account.token, progress: cheated, now: T0 + 2000 });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'account_locked');
  assert.equal(refused.message, 'This account is locked.');
  assert.ok(await store.getAccountLock(key));
  // The refused save was not written.
  const stored = await store.getProgress(key);
  assert.equal(normalizeProfile(stored.profile).ripsSpent, 20440);
  // The attempt is logged for review.
  const flags = await store.listSecurityFlags();
  assert.ok(flags.some((flag) => flag.kind === 'sushi_daily_pull_limit' && flag.nameKey === key));
});

test('Sushi old app saving 10 new pulls stays open; the next pull locks', async () => {
  const { store, account, key } = await setup('Sushi');
  await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({ ripsSpent: 20440, lastRipDay: DAY0 }),
    now: T0,
  });
  const ten = await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({ ripsSpent: 20450, lastRipDay: DAY0 }),
    now: T0 + 1000,
  });
  assert.equal(ten.ok, true);
  assert.equal(await store.getAccountLock(key), null);
  const eleven = await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({ ripsSpent: 20451, lastRipDay: DAY0 }),
    now: T0 + 2000,
  });
  assert.equal(eleven.ok, false);
  assert.equal(eleven.error, 'account_locked');
  assert.ok(await store.getAccountLock(key));
});

test('Sushi daily count starts at zero on a new UTC day', async () => {
  const { store, account, key } = await setup('Sushi');
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await claimRipPulls(store, { token: account.token, count: 1, now: T0 })).ok, true);
  }
  const nextDay = Date.UTC(2026, 11, 27, 0, 5, 0);
  const result = await claimRipPulls(store, { token: account.token, count: 1, now: nextDay });
  assert.equal(result.ok, true);
  assert.equal(result.day, '2026-12-27');
  assert.equal(result.pulls, 1);
  assert.equal(result.remaining, 9);
  assert.equal(await store.getAccountLock(key), null);
});

test('other accounts have no 10-pull lock', async () => {
  const { store, account, key } = await setup('Regular');
  for (let i = 0; i < 15; i += 1) {
    const result = await claimRipPulls(store, { token: account.token, count: 1, now: T0 + i * 1000 });
    assert.equal(result.ok, true);
    assert.equal(result.limit, null);
  }
  assert.equal(await store.getAccountLock(key), null);
});

test('computer battle reward pays 25 coins + 1 rip once per win', async () => {
  const { store, account } = await setup('Battler');
  const first = await claimBattleReward(store, { token: account.token, winId: 'win-1', now: T0 });
  assert.equal(first.ok, true);
  assert.equal(first.coins, 25);
  assert.equal(first.extraRips, 1);
  assert.equal(first.progress.coins, 25);
  assert.equal(first.progress.coinsEarned, 25);
  assert.equal(first.progress.extraRips, 1);
  assert.equal(first.progress.ripsEarned, 1);

  // Replaying the same win id does not pay again.
  const replay = await claimBattleReward(store, { token: account.token, winId: 'win-1', now: T0 + 20000 });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.progress.coins, 25);
  assert.equal(replay.progress.extraRips, 1);
  const saved = await store.getProgress(usernameKey('Battler'));
  assert.equal(normalizeProfile(saved.profile).coins, 25);
});

test('computer battle rewards enforce the minimum gap and log too-fast attempts', async () => {
  const { store, account, key } = await setup('Fast');
  assert.equal((await claimBattleReward(store, { token: account.token, winId: 'w1', now: T0 })).ok, true);
  const fast = await claimBattleReward(store, {
    token: account.token,
    winId: 'w2',
    now: T0 + BATTLE_MIN_INTERVAL_MS - 1,
  });
  assert.equal(fast.ok, false);
  assert.equal(fast.error, 'battle_too_fast');
  assert.ok(fast.waitMs > 0);
  const flags = await store.listSecurityFlags();
  assert.ok(flags.some((flag) => flag.kind === 'battle_too_fast' && flag.nameKey === key));
  // Normal fast play: a win every 10 seconds is fine.
  const ok = await claimBattleReward(store, {
    token: account.token,
    winId: 'w3',
    now: T0 + BATTLE_MIN_INTERVAL_MS,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.progress.coins, 50);
});

test('computer battle rewards cap at 30 paid wins per hour and 100 per day', async () => {
  const { store, account, key } = await setup('Grinder');
  for (let i = 0; i < BATTLE_HOURLY_CAP; i += 1) {
    const result = await claimBattleReward(store, {
      token: account.token,
      winId: `hour-${i}`,
      now: T0 + i * BATTLE_MIN_INTERVAL_MS,
    });
    assert.equal(result.ok, true, `win ${i} should pay`);
  }
  const overHour = await claimBattleReward(store, {
    token: account.token,
    winId: 'hour-over',
    now: T0 + BATTLE_HOURLY_CAP * BATTLE_MIN_INTERVAL_MS,
  });
  assert.equal(overHour.ok, false);
  assert.equal(overHour.error, 'battle_reward_limit');
  const flags = await store.listSecurityFlags();
  assert.ok(flags.some((flag) => flag.kind === 'battle_reward_limit' && flag.nameKey === key));

  // A new hour opens again, and the daily cap closes after 100 paid wins.
  const { store: store2, account: account2 } = await setup('Daily');
  let time = T0;
  let paid = 0;
  for (let i = 0; i < BATTLE_DAILY_CAP; i += 1) {
    // 130 seconds apart keeps each rolling hour at ~27 wins.
    const result = await claimBattleReward(store2, {
      token: account2.token,
      winId: `day-${i}`,
      now: time,
    });
    assert.equal(result.ok, true, `daily win ${i} should pay`);
    paid += 1;
    time += 130 * 1000;
  }
  assert.equal(paid, BATTLE_DAILY_CAP);
  const overDay = await claimBattleReward(store2, {
    token: account2.token,
    winId: 'day-over',
    now: time,
  });
  assert.equal(overDay.ok, false);
  assert.equal(overDay.error, 'battle_reward_limit');
});

test('suspicious wallet jump without new wins is flagged for review', async () => {
  const { store, account, key } = await setup('Sneaky');
  await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({ coins: 0, coinsEarned: 0, ripsEarned: 0, record: { wins: 0, losses: 0 } }),
    now: T0,
  });
  const jumped = await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({
      coins: 5000,
      coinsEarned: 5000,
      ripsEarned: 50,
      extraRips: 50,
      record: { wins: 0, losses: 0 },
    }),
    now: T0 + 2000,
  });
  assert.equal(jumped.ok, true);
  const flags = await store.listSecurityFlags();
  const flag = flags.find((row) => row.kind === 'wallet_jump_no_wins' && row.nameKey === key);
  assert.ok(flag);
  assert.match(flag.detail, /coinsEarned 0->5000/);
  assert.match(flag.detail, /ripsEarned 0->50/);
  assert.equal(flag.reviewed, false);
});

test('normal win save and server-paid reward do not flag', async () => {
  const { store, account } = await setup('Legit');
  await saveAccountProgress(store, {
    token: account.token,
    progress: baseProfile({ record: { wins: 0, losses: 0 } }),
    now: T0,
  });
  const reward = await claimBattleReward(store, { token: account.token, winId: 'legit-1', now: T0 + 1000 });
  assert.equal(reward.ok, true);
  const won = recordBattle(reward.progress, { won: true, reward: false, now: T0 + 1000 });
  const saved = await saveAccountProgress(store, { token: account.token, progress: won, now: T0 + 2000 });
  assert.equal(saved.ok, true);
  const flags = await store.listSecurityFlags();
  assert.equal(flags.some((flag) => flag.kind === 'wallet_jump_no_wins'), false);
});

test('old app save endpoint still gets the server checks and routes return the right status', async () => {
  const { store, account } = await setup('Sushi');
  const post = async (pathname, body) => {
    const request = new Request(`https://example.test${pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return handleOnlineRequest(request, store, { now: () => T0 });
  };
  let response = await post('/api/rip/claim', { token: account.token, count: 1 });
  assert.equal(response.status, 200);
  let data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.pulls, 1);

  // An old app tries to save 11 extra rips today.
  await post('/api/progress', {
    token: account.token,
    progress: baseProfile({ ripsSpent: 20440, lastRipDay: DAY0 }),
  });
  response = await post('/api/progress', {
    token: account.token,
    progress: baseProfile({ ripsSpent: 20451, lastRipDay: DAY0 }),
  });
  assert.equal(response.status, 403);
  data = await response.json();
  assert.equal(data.error, 'account_locked');
  assert.equal(data.message, 'This account is locked.');

  // Locked sign in and locked saves get the same exact message.
  response = await post('/api/account/signin', { name: 'Sushi', password: PASSWORD });
  assert.equal(response.status, 403);
  data = await response.json();
  assert.equal(data.message, 'This account is locked.');

  response = await post('/api/battle/reward', { token: account.token, winId: 'locked-win' });
  assert.equal(response.status, 403);
  data = await response.json();
  assert.equal(data.message, 'This account is locked.');
});

test('client and server messages match exactly', () => {
  assert.equal(ONLINE_MESSAGES.daily_pull_limit, 'Daily pull limit reached (10). Try again tomorrow.');
  assert.equal(ONLINE_MESSAGES.account_locked, 'This account is locked.');
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  assert.ok(main.includes('renderLocked'));
  assert.ok(main.includes('This account is locked.'));
  assert.ok(main.includes('claimRipPullsFor'));
  assert.ok(main.includes('claimAiBattleReward'));
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  for (const table of ['account_locks', 'daily_pulls', 'battle_rewards', 'security_flags']) {
    assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `schema has ${table}`);
  }
});
