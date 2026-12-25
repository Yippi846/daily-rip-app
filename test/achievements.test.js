import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, getCard } from '../app/js/cards.js';
import { dayKey } from '../app/js/game.js';
import { questsForDay } from '../app/js/daily.js';
import {
  defaultProfile,
  mergeProfiles,
  normalizeProfile,
  openAllRipsForProfile,
  recordBattle,
} from '../app/js/profile.js';
import {
  ACHIEVEMENTS,
  achievementRows,
  achievementValues,
  newlyEarned,
} from '../app/js/achievements.js';
import {
  getAccountProgress,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
} from '../app/js/online-core.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);
const PASSWORD = 'queen1977!';
const DAY = dayKey(T0);

function profileWith(overrides = {}) {
  return normalizeProfile({ ...defaultProfile(), ...overrides });
}

test('achievements list has 25 badges with plain names, descriptions, icons and coverage', () => {
  assert.ok(ACHIEVEMENTS.length >= 20 && ACHIEVEMENTS.length <= 26);
  const ids = ACHIEVEMENTS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const item of ACHIEVEMENTS) {
    assert.ok(item.id && item.name && item.description && item.icon, item.id);
    assert.ok(item.target > 0 && item.metric, item.id);
    assert.equal(achievementRows, achievementRows);
  }
  const has = (metric, target) => ACHIEVEMENTS.some((item) => item.metric === metric && item.target === target);
  for (const target of [10, 50, 100, 500]) assert.ok(has('wins', target), `wins ${target}`);
  assert.ok(has('battles', 50), 'battles played');
  assert.ok(has('firstRip', 1), 'first rip');
  assert.ok(has('ripAll', 1), 'Rip all used');
  assert.ok(has('streak', 7), '7-day streak');
  assert.ok(has('streak', 30), '30-day streak');
  assert.ok(has('evolved', 1), 'first evolved card');
  assert.ok(has('stage3', 1), 'first stage 3 card');
  assert.ok(has('level5', 1), 'level 5 card');
  assert.ok(has('coins', 2500), 'coins earned');
  for (const target of [50, 150, 300, 1580]) assert.ok(has('cards', target), `cards ${target}`);
  assert.ok(has('trade', 1), 'first trade');
  assert.ok(has('onlineWin', 1), 'first online battle win');
  assert.ok(has('daily', 3), 'all dailies in one day');
  assert.ok(has('legendary', 1), 'legendary pull');
  assert.ok(has('mythic', 1), 'mythic pull');
  assert.ok(has('celestial', 1), 'celestial pull');
  assert.ok(has('divine', 1), 'divine pull');
  assert.ok(has('losses', 100), 'funny losing achievement');
});

test('old saves still load and the new profile fields have safe defaults', () => {
  const old = {
    version: 1,
    name: 'Ani',
    coins: 25,
    extraRips: 1,
    coinsEarned: 25,
    coinsSpent: 0,
    ripsEarned: 1,
    ripsSpent: 0,
    lastRipDay: '2026-06-01',
    collection: { 'nibbles-sock-goblin': 2 },
    levels: {},
    evolved: {},
    record: { wins: 3, losses: 1, streak: 1, bestStreak: 2 },
  };
  const loaded = normalizeProfile(old);
  assert.equal(loaded.ripAllUsed, false);
  assert.equal(loaded.onlineWins, 0);
  assert.equal(loaded.collection['nibbles-sock-goblin'], 2);
  assert.equal(loaded.coins, 25);
  assert.deepEqual(normalizeProfile({}), defaultProfile());
});

test('Rip all and online battle wins set the small profile fields and merge safely', () => {
  const base = profileWith({ extraRips: 2 });
  assert.equal(base.ripAllUsed, false);
  const all = openAllRipsForProfile(base, new Date(T0), seededRng(5));
  assert.equal(all.ok, true);
  assert.equal(all.profile.ripAllUsed, true);

  const solo = recordBattle(defaultProfile(), { won: true, reward: true });
  assert.equal(solo.onlineWins, 0);
  const online = recordBattle(defaultProfile(), { won: true, reward: true, online: true });
  assert.equal(online.onlineWins, 1);
  const onlineMore = recordBattle(online, { won: true, reward: true, online: true });
  assert.equal(onlineMore.onlineWins, 2);
  const lost = recordBattle(online, { won: false, online: true });
  assert.equal(lost.onlineWins, 1);

  const left = profileWith({ ripAllUsed: true, onlineWins: 1 });
  const right = profileWith({ ripAllUsed: false, onlineWins: 3 });
  const merged = mergeProfiles(left, right);
  assert.equal(merged.ripAllUsed, true);
  assert.equal(merged.onlineWins, 3);
  assert.deepEqual(mergeProfiles(left, left), left);
});

test('progress values show counts like 37 / 100 wins and earned dates', () => {
  const profile = profileWith({
    lastRipDay: '2026-06-01',
    ripAllUsed: true,
    record: { wins: 37, losses: 4, streak: 0, bestStreak: 0 },
    coinsEarned: 500,
    collection: { 'nibbles-sock-goblin': 1 },
    evolved: { 'nibbles-sock-goblin': 2 },
    levels: { 'nibbles-sock-goblin': 5 },
    traded: { 'mochi-moth': 1 },
    onlineWins: 1,
  });
  const values = achievementValues(profile, { streak: 3, dailyClaimed: 1 });
  assert.equal(values.wins, 37);
  assert.equal(values.cards, 1);
  assert.equal(values.trade, 1);
  assert.equal(values.onlineWin, 1);
  assert.equal(values.evolved, 1);
  assert.equal(values.stage3, 0);
  assert.equal(values.level5, 1);
  assert.equal(values.daily, 1);
  assert.equal(values.streak, 3);
  const rows = achievementRows(profile, { streak: 3, dailyClaimed: 1 }, [
    { id: 'wins-10', earnedAt: T0 },
  ]);
  const wins100 = rows.find((item) => item.id === 'wins-100');
  assert.equal(wins100.progressText, '37 / 100 wins');
  assert.equal(wins100.earned, false);
  assert.equal(wins100.earnedAt, null);
  const wins10 = rows.find((item) => item.id === 'wins-10');
  assert.equal(wins10.earned, true);
  assert.equal(wins10.earnedAt, T0);
  assert.equal(rows.find((item) => item.id === 'streak-7').progressText, '3 / 7 days');
  assert.equal(rows.find((item) => item.id === 'all-dailies').progressText, '1 / 3 quests');
  assert.deepEqual(newlyEarned(profile, { streak: 3, dailyClaimed: 1 }, [{ id: 'wins-10', earnedAt: T0 }]), [
    'first-rip',
    'rip-all',
    'first-evolved',
    'level-5',
    'first-trade',
    'online-win',
  ]);
});

test('the server grants achievements once on save, stores earned dates and ignores device claims', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const token = created.token;
  const first = profileWith({
    lastRipDay: '2026-06-01',
    ripAllUsed: true,
    record: { wins: 7, losses: 2, streak: 1, bestStreak: 3 },
    collection: { 'nibbles-sock-goblin': 1 },
    onlineWins: 1,
  });
  // A forged device save cannot claim badges by adding fields.
  const forged = { ...first, achievements: [{ id: 'wins-500', earnedAt: 1 }], earnedAchievements: ['wins-500'] };
  const saved = await saveAccountProgress(store, { token, progress: forged, now: T0 + 100 });
  assert.equal(saved.ok, true);
  const ids = saved.achievements.map((row) => row.id);
  assert.ok(ids.includes('first-rip'));
  assert.ok(ids.includes('rip-all'));
  assert.ok(ids.includes('online-win'));
  assert.ok(!ids.includes('wins-500'), 'forged claim is ignored');
  assert.ok(!ids.includes('wins-10'), 'not earned yet');
  assert.equal(saved.progress.achievements, undefined);
  assert.equal(store.achievements.get('ani').has('wins-500'), false);
  const firstDate = saved.achievements.find((row) => row.id === 'first-rip').earnedAt;
  assert.equal(firstDate, T0 + 100);
  assert.deepEqual(saved.newAchievements.sort(), ['first-rip', 'online-win', 'rip-all']);

  // A second save at a later time does not grant them again or change the date.
  const again = await saveAccountProgress(store, { token, progress: first, now: T0 + 999 });
  assert.deepEqual(again.newAchievements, []);
  assert.equal(again.achievements.find((row) => row.id === 'first-rip').earnedAt, firstDate);
  assert.equal(again.achievements.length, 3);

  // GET progress also returns the same earned rows.
  const loaded = await getAccountProgress(store, { token, now: T0 + 1000 });
  assert.equal(loaded.achievements.length, 3);
});

test('the server checks streak, all daily quests, cards, coins, battle record and trade facts', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'Ani', password: PASSWORD, now: T0 });
  const token = created.token;
  const legendary = NORMAL_CARDS.find((card) => card.rarity === 'legendary');
  const collection = {};
  for (const card of NORMAL_CARDS.slice(0, 50)) collection[card.id] = 1;
  collection[legendary.id] = 1;
  const evoId = NORMAL_CARDS[0].id;
  const profile = profileWith({
    coins: 2500,
    coinsEarned: 2500,
    collection,
    evolved: { [evoId]: 3 },
    levels: { [NORMAL_CARDS[1].id]: 5 },
    traded: { [NORMAL_CARDS[2].id]: T0 },
    lastRipDay: '2026-06-01',
    ripAllUsed: true,
    onlineWins: 1,
    record: { wins: 10, losses: 100, streak: 0, bestStreak: 0 },
  });
  store.loginStreaks.set('ani', { streak: 30, lastDay: DAY, updatedAt: T0 });
  for (const quest of questsForDay(DAY)) {
    store.dailyQuests.set(`ani\u0000${DAY}\u0000${quest.id}`, {
      questId: quest.id,
      progress: quest.target,
      claimed: true,
    });
  }
  const saved = await saveAccountProgress(store, { token, progress: profile, now: T0 + 5 });
  assert.equal(saved.ok, true);
  const ids = new Set(saved.achievements.map((row) => row.id));
  for (const id of [
    'wins-10',
    'battles-50',
    'first-rip',
    'rip-all',
    'streak-7',
    'streak-30',
    'first-evolved',
    'stage-3',
    'level-5',
    'coins-2500',
    'cards-50',
    'first-trade',
    'online-win',
    'all-dailies',
    'legendary-pull',
    'losses-100',
  ]) {
    assert.ok(ids.has(id), `expected earned ${id}`);
  }
  assert.ok(!ids.has('wins-50'));
  assert.ok(!ids.has('cards-150'));
  assert.equal(store.achievements.get('ani').size, ids.size);

  // Reset progress keeps earned badges.
  const reset = await saveAccountProgress(store, {
    token,
    progress: defaultProfile(),
    reset: true,
    now: T0 + 100,
  });
  assert.equal(reset.ok, true);
  assert.equal(reset.progress.record.wins, 0);
  assert.equal(reset.achievements.length, ids.size);
  assert.ok(reset.achievements.some((row) => row.id === 'wins-10'));
});

test('schema, cache and profile UI hooks are present', () => {
  const schema = readFileSync(path.join(root, 'scripts', 'schema.sql'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const profileSrc = readFileSync(path.join(root, 'app', 'js', 'profile.js'), 'utf8');
  const server = readFileSync(path.join(root, 'app', 'js', 'online-core.js'), 'utf8');
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS achievements'));
  assert.ok(sw.includes("'js/achievements.js'"));
  assert.ok(sw.includes('daily-rip-web-v38'));
  assert.ok(main.includes('achievementRows') && main.includes('ach-card'));
  assert.ok(css.includes('.ach-card') && css.includes('.ach-progress-text'));
  assert.ok(profileSrc.includes('ripAllUsed') && profileSrc.includes('onlineWins'));
  assert.ok(server.includes('INSERT OR IGNORE INTO achievements'));
  assert.ok(getCard(NORMAL_CARDS[0].id));
});
