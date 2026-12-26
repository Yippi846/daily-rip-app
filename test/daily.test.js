// Tests for daily quests and the login streak: quest rotation, progress,
// claiming once only, streak days, day 7 and day 30 bonuses, missed days,
// UTC reset, server-side checks, HTTP routes, D1 tables and the UI hooks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayKey } from '../app/js/game.js';
import { defaultProfile, mergeProfiles } from '../app/js/profile.js';
import {
  DAILY_QUEST_COUNT,
  DAILY_QUEST_POOL,
  STREAK_BASE_COINS,
  STREAK_DAY7_COINS,
  STREAK_DAY30_COINS,
  nextStreak,
  previousDay,
  questsForDay,
  streakBonus,
  streakLabel,
} from '../app/js/daily.js';
import {
  addFriend,
  claimDailyQuest,
  createTradeOffer,
  acceptTradeOffer,
  d1Store,
  getAccountProgress,
  getDailyStatus,
  handleOnlineRequest,
  memoryStore,
  recordDailyEvent,
  saveAccountProgress,
  signUpAccount,
  visitDaily,
} from '../app/js/online-core.js';
import { ONLINE_MESSAGES } from '../app/js/online.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'queen1977!';
const DAY1 = '2026-07-01';
const noon = (day) => Date.parse(`${day}T12:00:00Z`);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function findDayWithEvent(event, start = DAY1) {
  let day = start;
  for (let i = 0; i < 10; i += 1) {
    if (questsForDay(day).some((quest) => quest.event === event)) return day;
    day = addDays(day, 1);
  }
  throw new Error(`no day has the ${event} quest`);
}

function questFor(day, event) {
  return questsForDay(day).find((quest) => quest.event === event);
}

async function newAccount(store, name = 'Ani', now = noon(DAY1)) {
  const account = await signUpAccount(store, { name, password: PASSWORD, now });
  assert.equal(account.ok, true);
  return account;
}

// ---------------------------------------------------------------------------
// Pure rules
// ---------------------------------------------------------------------------

test('each UTC day gives exactly three different quests from the pool, the same for every account', () => {
  assert.equal(DAILY_QUEST_COUNT, 3);
  assert.equal(DAILY_QUEST_POOL.length, 5);
  for (let i = 0; i < 12; i += 1) {
    const day = addDays(DAY1, i);
    const quests = questsForDay(day);
    assert.equal(quests.length, 3);
    assert.equal(new Set(quests.map((quest) => quest.id)).size, 3, 'three different quests');
    for (const quest of quests) {
      assert.ok(quest.title.length > 3);
      assert.ok(quest.target >= 1);
      assert.ok(quest.reward > 0);
    }
    // Same day: same answer every time (every account gets the same quests).
    assert.deepEqual(questsForDay(day), quests);
  }
  // All five quest kinds come around within five days.
  const seen = new Set();
  for (let i = 0; i < 5; i += 1) {
    for (const quest of questsForDay(addDays(DAY1, i))) seen.add(quest.id);
  }
  assert.deepEqual([...seen].sort(), DAILY_QUEST_POOL.map((quest) => quest.id).sort());
  assert.deepEqual(
    DAILY_QUEST_POOL.map((quest) => quest.event).sort(),
    ['online_battle', 'rip', 'trade', 'upgrade', 'win_battle'],
  );
  // The example quests from the request are all in the pool.
  assert.ok(DAILY_QUEST_POOL.some((quest) => quest.title === 'Rip 3 cards' && quest.target === 3));
  assert.ok(DAILY_QUEST_POOL.some((quest) => quest.title === 'Win 1 battle against the computer'));
  assert.ok(DAILY_QUEST_POOL.some((quest) => quest.title === 'Upgrade a card once'));
  assert.ok(DAILY_QUEST_POOL.some((quest) => quest.title === 'Play 1 online battle'));
  assert.ok(DAILY_QUEST_POOL.some((quest) => quest.title === 'Trade a card'));
});

test('quests reset at 00:00 UTC, the same reset as the free rip', () => {
  assert.equal(dayKey(Date.parse('2026-07-01T23:59:59Z')), '2026-07-01');
  assert.equal(dayKey(Date.parse('2026-07-02T00:00:00Z')), '2026-07-02');
  assert.notDeepEqual(questsForDay('2026-07-01'), questsForDay('2026-07-02'));
  assert.equal(previousDay('2026-07-01'), '2026-06-30');
  assert.equal(previousDay('2026-03-01'), '2026-02-28');
  assert.equal(previousDay('2024-03-01'), '2024-02-29', 'leap year');
});

test('streak bonus is small each day, bigger on day 7 and biggest on day 30', () => {
  assert.equal(streakBonus(0), 0);
  for (const day of [1, 2, 3, 4, 5, 6]) assert.equal(streakBonus(day), STREAK_BASE_COINS);
  assert.ok(STREAK_DAY7_COINS > STREAK_BASE_COINS);
  assert.ok(STREAK_DAY30_COINS > STREAK_DAY7_COINS);
  assert.equal(streakBonus(7), STREAK_DAY7_COINS);
  assert.equal(streakBonus(8), STREAK_BASE_COINS);
  assert.equal(streakBonus(14), STREAK_DAY7_COINS);
  assert.equal(streakBonus(21), STREAK_DAY7_COINS);
  assert.equal(streakBonus(28), STREAK_DAY7_COINS);
  assert.equal(streakBonus(30), STREAK_DAY30_COINS);
  assert.equal(streakBonus(60), STREAK_DAY30_COINS);
  assert.equal(streakBonus(31), STREAK_BASE_COINS);
});

test('nextStreak counts days in a row, gives no second bonus on the same day and resets after a missed day', () => {
  const first = nextStreak(null, DAY1);
  assert.deepEqual(first, { streak: 1, bonus: STREAK_BASE_COINS, newDay: true });

  const again = nextStreak({ streak: 1, lastDay: DAY1 }, DAY1);
  assert.deepEqual(again, { streak: 1, bonus: 0, newDay: false });

  let prev = { streak: 3, lastDay: DAY1 };
  const day2 = nextStreak(prev, addDays(DAY1, 1));
  assert.equal(day2.streak, 4);
  assert.equal(day2.bonus, STREAK_BASE_COINS);
  assert.equal(day2.newDay, true);

  // Skip a day: the streak starts again at 1.
  const missed = nextStreak({ streak: 6, lastDay: DAY1 }, addDays(DAY1, 2));
  assert.deepEqual(missed, { streak: 1, bonus: STREAK_BASE_COINS, newDay: true });

  // Day 7 gives the bigger bonus.
  const day7 = nextStreak({ streak: 6, lastDay: addDays(DAY1, 5) }, addDays(DAY1, 6));
  assert.equal(day7.streak, 7);
  assert.equal(day7.bonus, STREAK_DAY7_COINS);

  assert.equal(streakLabel(4), 'Day 4 streak');
  assert.equal(streakLabel(0), 'No streak yet');
});

// ---------------------------------------------------------------------------
// Server: login streak
// ---------------------------------------------------------------------------

test('first visit starts the streak at day 1 and gives the small coin bonus once', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const before = await getAccountProgress(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(before.progress.coins, 0);

  const visit = await visitDaily(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(visit.ok, true);
  assert.equal(visit.day, DAY1);
  assert.equal(visit.streak.count, 1);
  assert.equal(visit.streak.today, true);
  assert.equal(visit.bonus, STREAK_BASE_COINS);
  assert.equal(visit.granted, true);
  assert.equal(visit.progress.coins, STREAK_BASE_COINS);
  assert.equal(visit.progress.coinsEarned, STREAK_BASE_COINS);
  assert.equal(visit.quests.length, 3);

  // Second visit on the same day: no new bonus, coins unchanged.
  const again = await visitDaily(store, { token: ani.token, now: noon(DAY1) + 3600000 });
  assert.equal(again.ok, true);
  assert.equal(again.streak.count, 1);
  assert.equal(again.bonus, 0);
  assert.equal(again.granted, false);
  assert.equal(again.progress, undefined);
  const after = await getAccountProgress(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(after.progress.coins, STREAK_BASE_COINS);
  assert.equal(after.progress.coinsEarned, STREAK_BASE_COINS);
});

test('streak goes up on the next day, gives day 7 and day 30 bonuses, and resets to 1 after a missed day', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  let coins = 0;
  let bonusDay7 = 0;
  let bonusDay30 = 0;
  for (let i = 0; i < 30; i += 1) {
    const day = addDays(DAY1, i);
    const result = await visitDaily(store, { token: ani.token, now: noon(day) });
    assert.equal(result.streak.count, i + 1, `streak on day ${i + 1}`);
    assert.equal(result.streak.today, true);
    coins += result.bonus;
    if (i + 1 === 7) bonusDay7 = result.bonus;
    if (i + 1 === 30) bonusDay30 = result.bonus;
    // A second visit the same day gives nothing.
    const again = await visitDaily(store, { token: ani.token, now: noon(day) + 1000 });
    assert.equal(again.bonus, 0);
  }
  assert.equal(bonusDay7, STREAK_DAY7_COINS);
  assert.equal(bonusDay30, STREAK_DAY30_COINS);
  // Days 1-29: 25 small days and 4 day-7 bonuses; day 30 gives the big bonus.
  assert.equal(coins, 25 * STREAK_BASE_COINS + 4 * STREAK_DAY7_COINS + STREAK_DAY30_COINS);
  const acc = await getAccountProgress(store, { token: ani.token, now: noon(addDays(DAY1, 29)) });
  assert.equal(acc.progress.coins, coins);
  assert.equal(acc.progress.coinsEarned, coins);

  // Day 32 (day 31 missed): back to 1 with the small bonus.
  const missed = await visitDaily(store, { token: ani.token, now: noon(addDays(DAY1, 31)) });
  assert.equal(missed.streak.count, 1);
  assert.equal(missed.bonus, STREAK_BASE_COINS);
  assert.equal(missed.progress.coins, coins + STREAK_BASE_COINS);
});

test('two visits at the same time on a new day give the streak bonus once only', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const day = noon(DAY1);
  const [a, b] = await Promise.all([
    visitDaily(store, { token: ani.token, now: day }),
    visitDaily(store, { token: ani.token, now: day }),
  ]);
  const granted = [a, b].filter((result) => result.granted);
  assert.equal(granted.length, 1, 'only one call grants the bonus');
  assert.equal(a.bonus + b.bonus, STREAK_BASE_COINS);
  const acc = await getAccountProgress(store, { token: ani.token, now: day });
  assert.equal(acc.progress.coins, STREAK_BASE_COINS);
  assert.equal(acc.progress.coinsEarned, STREAK_BASE_COINS);
  const status = await getDailyStatus(store, { token: ani.token, now: day });
  assert.equal(status.streak.count, 1);
});

test('a stale save from another device cannot take away quest or streak coins', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const stale = (await getAccountProgress(store, { token: ani.token, now: noon(DAY1) })).progress;
  const visit = await visitDaily(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(visit.bonus, STREAK_BASE_COINS);
  // The old device has earned 0 coins and sends its save.
  await saveAccountProgress(store, { token: ani.token, progress: stale, now: noon(DAY1) + 10 });
  const acc = await getAccountProgress(store, { token: ani.token, now: noon(DAY1) + 20 });
  assert.equal(acc.progress.coins, STREAK_BASE_COINS);
  assert.equal(acc.progress.coinsEarned, STREAK_BASE_COINS);
  assert.equal(mergeProfiles(stale, acc.progress).coins, STREAK_BASE_COINS);
});

// ---------------------------------------------------------------------------
// Server: daily quests
// ---------------------------------------------------------------------------

test('daily status returns three quests with progress and streak for the signed-in account', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const status = await getDailyStatus(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(status.ok, true);
  assert.equal(status.day, DAY1);
  assert.equal(status.quests.length, 3);
  assert.deepEqual(status.quests.map((quest) => quest.id), questsForDay(DAY1).map((quest) => quest.id));
  for (const quest of status.quests) {
    assert.equal(quest.progress, 0);
    assert.equal(quest.claimed, false);
    assert.equal(quest.done, false);
    assert.ok(quest.title && quest.target > 0 && quest.reward > 0);
  }
  assert.equal(status.streak.count, 0);
  assert.equal(status.streak.today, false);

  // Another account has its own progress.
  const bob = await newAccount(store, 'Bob');
  const rip = questFor(DAY1, 'rip');
  await recordDailyEvent(store, { token: ani.token, event: 'rip', count: 2, now: noon(DAY1) });
  const bobStatus = await getDailyStatus(store, { token: bob.token, now: noon(DAY1) });
  const bobRip = bobStatus.quests.find((quest) => quest.id === rip.id);
  assert.equal(bobRip.progress, 0, 'progress is saved per account');
});

test('events add quest progress and stop at the target; a quest cannot be claimed before it is done', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const trip = questFor(DAY1, 'rip');
  assert.ok(trip, 'the rip quest is in today’s three');

  // Not done yet.
  const early = await claimDailyQuest(store, { token: ani.token, questId: trip.id, now: noon(DAY1) });
  assert.equal(early.ok, false);
  assert.equal(early.error, 'quest_not_done');
  assert.equal(early.message, ONLINE_MESSAGES.quest_not_done);

  let result = await recordDailyEvent(store, { token: ani.token, event: 'rip', count: 1, now: noon(DAY1) });
  let quest = result.quests.find((item) => item.id === trip.id);
  assert.equal(quest.progress, 1);
  assert.equal(quest.done, false);

  result = await recordDailyEvent(store, { token: ani.token, event: 'rip', count: 5, now: noon(DAY1) });
  quest = result.quests.find((item) => item.id === trip.id);
  assert.equal(quest.progress, trip.target, 'progress stops at the target');
  assert.equal(quest.done, true);

  // Extra reports cannot push progress over the target.
  result = await recordDailyEvent(store, { token: ani.token, event: 'rip', count: 3, now: noon(DAY1) });
  quest = result.quests.find((item) => item.id === trip.id);
  assert.equal(quest.progress, trip.target);

  // An event that is not one of today’s three quests changes nothing.
  const notToday = DAILY_QUEST_POOL.find((item) => !questsForDay(DAY1).some((q) => q.id === item.id));
  const ignored = await recordDailyEvent(store, {
    token: ani.token,
    event: notToday.event,
    count: 1,
    now: noon(DAY1),
  });
  assert.equal(ignored.ok, true);
  assert.equal(ignored.quests.find((item) => item.id === notToday.id), undefined);
});

test('claiming a finished quest gives the coins once only', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const quest = questFor(DAY1, 'rip');
  await recordDailyEvent(store, { token: ani.token, event: 'rip', count: quest.target, now: noon(DAY1) });
  const before = await getAccountProgress(store, { token: ani.token, now: noon(DAY1) });

  const claimed = await claimDailyQuest(store, { token: ani.token, questId: quest.id, now: noon(DAY1) });
  assert.equal(claimed.ok, true);
  assert.equal(claimed.reward, quest.reward);
  assert.equal(claimed.progress.coins, before.progress.coins + quest.reward);
  assert.equal(claimed.progress.coinsEarned, before.progress.coinsEarned + quest.reward);
  assert.equal(claimed.quests.find((item) => item.id === quest.id).claimed, true);

  // Second claim: refused and no coins.
  const again = await claimDailyQuest(store, { token: ani.token, questId: quest.id, now: noon(DAY1) });
  assert.equal(again.ok, false);
  assert.equal(again.error, 'quest_already_claimed');
  assert.equal(again.message, ONLINE_MESSAGES.quest_already_claimed);
  const after = await getAccountProgress(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(after.progress.coins, before.progress.coins + quest.reward);
  assert.equal(after.progress.coinsEarned, before.progress.coinsEarned + quest.reward);
});

test('two claims at the same time on a finished quest give the reward once only', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const quest = questFor(DAY1, 'rip');
  await recordDailyEvent(store, { token: ani.token, event: 'rip', count: quest.target, now: noon(DAY1) });
  const [a, b] = await Promise.all([
    claimDailyQuest(store, { token: ani.token, questId: quest.id, now: noon(DAY1) }),
    claimDailyQuest(store, { token: ani.token, questId: quest.id, now: noon(DAY1) }),
  ]);
  const won = [a, b].filter((result) => result.ok);
  const lost = [a, b].filter((result) => !result.ok);
  assert.equal(won.length, 1);
  assert.equal(lost.length, 1);
  assert.equal(lost[0].error, 'quest_already_claimed');
  const acc = await getAccountProgress(store, { token: ani.token, now: noon(DAY1) });
  assert.equal(acc.progress.coins, quest.reward);
  assert.equal(acc.progress.coinsEarned, quest.reward);
});

test('quests reset at 00:00 UTC: progress does not carry to the next day and yesterday’s quest cannot be claimed', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const quest = questFor(DAY1, 'rip');
  await recordDailyEvent(store, { token: ani.token, event: 'rip', count: quest.target, now: noon(DAY1) });

  // Just before midnight UTC the quest is still done and can be claimed.
  const beforeMidnight = Date.parse(`${DAY1}T23:59:59Z`);
  const statusLate = await getDailyStatus(store, { token: ani.token, now: beforeMidnight });
  assert.equal(statusLate.day, DAY1);
  assert.equal(statusLate.quests.find((item) => item.id === quest.id).progress, quest.target);

  // One second later the day changed: new quests with zero progress.
  const nextDay = addDays(DAY1, 1);
  const atMidnight = Date.parse(`${nextDay}T00:00:00Z`);
  const statusNew = await getDailyStatus(store, { token: ani.token, now: atMidnight });
  assert.equal(statusNew.day, nextDay);
  assert.deepEqual(statusNew.quests.map((item) => item.id), questsForDay(nextDay).map((item) => item.id));
  for (const item of statusNew.quests) {
    assert.equal(item.progress, 0);
    assert.equal(item.claimed, false);
  }
  // Claiming yesterday’s quest now is refused: it is not one of today’s quests.
  const late = await claimDailyQuest(store, { token: ani.token, questId: quest.id, now: atMidnight });
  if (questsForDay(nextDay).some((item) => item.id === quest.id)) {
    assert.equal(late.error, 'quest_not_done');
  } else {
    assert.equal(late.error, 'quest_not_found');
  }
  const acc = await getAccountProgress(store, { token: ani.token, now: atMidnight });
  assert.equal(acc.progress.coins, 0, 'no reward for yesterday’s quest');
});

test('unknown quest ids and bad sessions are refused', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const unknown = await claimDailyQuest(store, { token: ani.token, questId: 'nope', now: noon(DAY1) });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error, 'quest_not_found');
  for (const result of [
    await getDailyStatus(store, { token: 'bad', now: noon(DAY1) }),
    await visitDaily(store, { token: 'bad', now: noon(DAY1) }),
    await recordDailyEvent(store, { token: 'bad', event: 'rip', now: noon(DAY1) }),
    await claimDailyQuest(store, { token: 'bad', questId: 'rip3', now: noon(DAY1) }),
  ]) {
    assert.equal(result.ok, false);
    assert.equal(result.error, 'bad_session');
  }
});

test('accepting a trade adds the trade quest progress for both players when it is one of today’s quests', async () => {
  const store = memoryStore();
  const day = findDayWithEvent('trade');
  const now = noon(day);
  const ani = await newAccount(store, 'Ani', now);
  const bob = await newAccount(store, 'Bob', now);
  const GIVE = 'nibbles-sock-goblin';
  const WANT = 'mochi-moth';
  await saveAccountProgress(store, {
    token: ani.token,
    progress: { ...defaultProfile(), collection: { [GIVE]: 1 } },
    now: now + 1,
  });
  await saveAccountProgress(store, {
    token: bob.token,
    progress: { ...defaultProfile(), collection: { [WANT]: 1 } },
    now: now + 1,
  });
  await addFriend(store, { token: ani.token, name: 'Bob', now: now + 2 });
  const offer = await createTradeOffer(store, {
    token: ani.token,
    name: 'Bob',
    giveCard: GIVE,
    wantCard: WANT,
    now: now + 3,
  });
  assert.equal(offer.ok, true);
  const accepted = await acceptTradeOffer(store, { token: bob.token, id: offer.offer.id, now: now + 4 });
  assert.equal(accepted.ok, true);

  const def = questFor(day, 'trade');
  for (const account of [ani, bob]) {
    const status = await getDailyStatus(store, { token: account.token, now: now + 5 });
    const quest = status.quests.find((item) => item.id === def.id);
    assert.equal(quest.progress, 1, `${account.name} got trade quest progress`);
    assert.equal(quest.done, true);
  }
});

// ---------------------------------------------------------------------------
// HTTP routes and D1 adapter
// ---------------------------------------------------------------------------

test('HTTP routes for daily visit, status, event and claim work with a session token', async () => {
  const store = memoryStore();
  const ani = await newAccount(store);
  const now = () => noon(DAY1);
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

  let res = await post('/api/daily/visit', { token: ani.token });
  assert.equal(res.status, 200);
  let data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.streak.count, 1);
  assert.equal(data.bonus, STREAK_BASE_COINS);
  assert.equal(data.progress.coins, STREAK_BASE_COINS);

  res = await get(`/api/daily?token=${ani.token}`);
  assert.equal(res.status, 200);
  data = await res.json();
  assert.equal(data.quests.length, 3);
  assert.equal(data.streak.count, 1);

  const quest = questFor(DAY1, 'rip');
  res = await post('/api/daily/event', { token: ani.token, event: 'rip', count: 3 });
  assert.equal(res.status, 200);
  data = await res.json();
  assert.equal(data.quests.find((item) => item.id === quest.id).done, true);

  res = await post('/api/daily/claim', { token: ani.token, questId: quest.id });
  assert.equal(res.status, 200);
  data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.reward, quest.reward);
  assert.equal(data.progress.coins, STREAK_BASE_COINS + quest.reward);

  // Second claim over HTTP is refused with a plain message and no extra coins.
  res = await post('/api/daily/claim', { token: ani.token, questId: quest.id });
  assert.equal(res.status, 400);
  data = await res.json();
  assert.equal(data.error, 'quest_already_claimed');
  assert.equal(data.message, ONLINE_MESSAGES.quest_already_claimed);

  res = await get('/api/daily?token=wrong');
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error, 'bad_session');
});

test('d1 store adapter reads and writes login_streaks and daily_quests', async () => {
  const streaks = new Map();
  const quests = new Map();
  const questKey = (key, day, questId) => `${key}|${day}|${questId}`;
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
          if (sql.startsWith('INSERT OR IGNORE INTO login_streaks')) {
            const [key, streak, day, now] = stmt.args;
            if (streaks.has(key)) return { meta: { changes: 0 } };
            streaks.set(key, { streak, last_day: day, updated_at: now });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE login_streaks SET streak = ?, last_day = ?, updated_at = ? WHERE name_key = ? AND last_day = ?')) {
            const [streak, day, now, key, expected] = stmt.args;
            const row = streaks.get(key);
            if (!row || row.last_day !== expected) return { meta: { changes: 0 } };
            streaks.set(key, { streak, last_day: day, updated_at: now });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO daily_quests')) {
            const [key, day, questId, add, cap] = stmt.args;
            const k = questKey(key, day, questId);
            const row = quests.get(k) || { quest_id: questId, progress: 0, claimed: 0 };
            row.progress = Math.min(cap, row.progress + add);
            quests.set(k, row);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE daily_quests SET claimed = 1')) {
            const [key, day, questId, target] = stmt.args;
            const row = quests.get(questKey(key, day, questId));
            if (!row || row.claimed || row.progress < target) return { meta: { changes: 0 } };
            row.claimed = 1;
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async first() {
          if (sql.startsWith('SELECT streak, last_day, updated_at FROM login_streaks WHERE name_key = ?')) {
            return streaks.get(stmt.args[0]) || null;
          }
          if (sql.startsWith('SELECT progress, claimed FROM daily_quests WHERE name_key = ? AND day = ? AND quest_id = ?')) {
            const [key, day, questId] = stmt.args;
            const row = quests.get(questKey(key, day, questId));
            return row ? { progress: row.progress, claimed: row.claimed } : null;
          }
          if (sql.startsWith('SELECT progress FROM daily_quests WHERE name_key = ? AND day = ? AND quest_id = ?')) {
            const [key, day, questId] = stmt.args;
            const row = quests.get(questKey(key, day, questId));
            return row ? { progress: row.progress } : null;
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS boss_') || sql.startsWith('CREATE INDEX IF NOT EXISTS boss_rewards_name') || sql.startsWith('CREATE TABLE IF NOT EXISTS seasons') || sql.startsWith('CREATE TABLE IF NOT EXISTS season_rewards') || sql.startsWith('CREATE INDEX IF NOT EXISTS season_rewards_name') || sql.startsWith('INSERT INTO seasons') || sql.startsWith('INSERT OR IGNORE INTO season_rewards') || sql.startsWith('INSERT INTO season_rewards')) return sql.startsWith('SELECT') ? null : { meta: { changes: 0 } };
          if (/^(INSERT|UPDATE|DELETE)/.test(sql) && / boss_[a-z]+/.test(sql)) return { meta: { changes: 1 } };
          if (sql.startsWith('SELECT ') && / FROM boss_[a-z]+/.test(sql)) return sql.trim().toUpperCase().startsWith('SELECT') && !sql.includes('UPDATE') ? null : null;
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async all() {
          if (sql.startsWith('SELECT quest_id, progress, claimed FROM daily_quests WHERE name_key = ? AND day = ?')) {
            const [key, day] = stmt.args;
            const prefix = `${key}|${day}|`;
            return {
              results: [...quests.entries()]
                .filter(([k]) => k.startsWith(prefix))
                .map(([, row]) => ({ ...row })),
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

  assert.equal(await store.getLoginStreak('ani'), null);
  assert.equal(await store.claimLoginStreak('ani', null, 1, DAY1, 1000), true);
  assert.equal(await store.claimLoginStreak('ani', null, 1, DAY1, 1001), false, 'second insert loses');
  assert.deepEqual(await store.getLoginStreak('ani'), { streak: 1, lastDay: DAY1, updatedAt: 1000 });
  assert.equal(await store.claimLoginStreak('ani', DAY1, 2, addDays(DAY1, 1), 2000), true);
  assert.equal(await store.claimLoginStreak('ani', DAY1, 2, addDays(DAY1, 1), 2001), false, 'old day loses');
  assert.equal((await store.getLoginStreak('ani')).streak, 2);

  assert.deepEqual(await store.getDailyQuests('ani', DAY1), []);
  assert.equal(await store.addDailyQuestProgress('ani', DAY1, 'rip3', 2, 3), 2);
  assert.equal(await store.addDailyQuestProgress('ani', DAY1, 'rip3', 5, 3), 3, 'stops at target');
  assert.deepEqual(await store.getDailyQuest('ani', DAY1, 'rip3'), { progress: 3, claimed: false });
  assert.equal((await store.getDailyQuests('ani', DAY1)).length, 1);
  assert.equal((await store.getDailyQuests('ani', addDays(DAY1, 1))).length, 0, 'other day is empty');
  assert.equal(await store.claimDailyQuest('ani', DAY1, 'rip3', 3), true);
  assert.equal(await store.claimDailyQuest('ani', DAY1, 'rip3', 3), false, 'second claim loses');
  assert.deepEqual(await store.getDailyQuest('ani', DAY1, 'rip3'), { progress: 3, claimed: true });
  assert.equal(await store.claimDailyQuest('ani', DAY1, 'missing', 1), false);
});

test('daily quests UI, schema, cache and messages are present in the app', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  const index = readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');

  for (const fn of ['getDaily', 'visitDaily', 'dailyEvent', 'claimDailyQuest']) {
    assert.ok(online.includes(fn), fn);
  }
  assert.ok(online.includes('You already claimed this quest.'));
  assert.ok(main.includes('data-action="quest-claim"'), 'quests have a Claim button');
  assert.ok(main.includes("case 'quest-claim'"));
  assert.ok(main.includes('data-tab="quests"'), 'home links to the quests screen');
  assert.ok(main.includes('homeStreak'), 'home screen has the streak bit');
  assert.ok(main.includes('streakLabel'), 'uses the shared Day N streak label');
  assert.ok(main.includes("reportDailyEvent('rip'"));
  assert.ok(main.includes("reportDailyEvent('win_battle'"));
  assert.ok(main.includes("reportDailyEvent('upgrade'"));
  assert.ok(main.includes("reportDailyEvent('online_battle'"));
  assert.ok(main.includes('Quest done! +'), 'claim shows the coin reward');
  assert.ok(main.includes('Daily quests'));
  assert.ok(index.includes('data-tab="quests"'));
  assert.ok(sw.includes("'js/daily.js'"), 'daily rules are cached for offline use');
  assert.ok(css.includes('.quest-row'));
  assert.ok(css.includes('.streak-chip'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS daily_quests'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS login_streaks'));
});
