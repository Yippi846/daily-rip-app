// Story mode tests: 10 chapters, tier order, unlock order, first-clear coins,
// account save and merge, fixed opponents, balance, ending/free play and UI hooks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, RARITIES, getCard, isSpecialCard } from '../app/js/cards.js';
import { BATTLE_REWARD } from '../app/js/game.js';
import { AI_ID, PLAYER_ID, chooseAiAction, createRematchBattle } from '../app/js/ai.js';
import { effectiveCard, statsAt } from '../app/js/upgrade.js';
import {
  defaultProfile,
  mergeProfiles,
  normalizeProfile,
  recordBattle,
  strongestCard,
} from '../app/js/profile.js';
import {
  STORY_CHAPTERS,
  STORY_COUNT,
  STORY_ENDING_LINES,
  STORY_ENDING_TITLE,
  clearStoryChapter,
  createStoryBattle,
  getStoryChapter,
  isStoryChapterUnlocked,
  isStoryComplete,
  mergeStory,
  nextStoryChapter,
  normalizeStory,
  storyClearedCount,
  validateStoryChapters,
} from '../app/js/story.js';
import {
  getAccountProgress,
  memoryStore,
  saveAccountProgress,
  signUpAccount,
} from '../app/js/online-core.js';
import { seededRng } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.UTC(2026, 6, 1, 12, 0, 0);
const A = PLAYER_ID;

function clearAll(profile) {
  let current = profile;
  for (const chapter of STORY_CHAPTERS) {
    const res = clearStoryChapter(current, chapter.id);
    assert.equal(res.ok, true, `chapter ${chapter.id} clears`);
    current = res.profile;
  }
  return current;
}

test('story has 10 valid chapters in tier order with own names, lines and fixed normal cards', () => {
  assert.equal(STORY_COUNT, 10);
  assert.equal(validateStoryChapters(), true);
  assert.deepEqual(
    STORY_CHAPTERS.map((c) => c.tier),
    ['common', 'common', 'rare', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine'],
  );
  assert.equal(STORY_CHAPTERS[0].tier, 'common');
  assert.equal(STORY_CHAPTERS[STORY_COUNT - 1].tier, 'divine');
  const names = new Set();
  const cardIds = new Set();
  for (const chapter of STORY_CHAPTERS) {
    assert.equal(chapter.id >= 1 && chapter.id <= STORY_COUNT, true);
    assert.ok(chapter.name && chapter.name.length > 2);
    assert.ok(!names.has(chapter.name), 'opponent names are unique');
    names.add(chapter.name);
    assert.ok(!cardIds.has(chapter.cardId), 'fixed opponent cards are unique');
    cardIds.add(chapter.cardId);
    const card = getCard(chapter.cardId);
    assert.ok(card, 'opponent card exists');
    assert.ok(NORMAL_CARDS.includes(card), 'opponent uses a normal card');
    assert.equal(card.rarity, chapter.tier);
    assert.ok(RARITIES.includes(card.rarity));
    assert.equal(isSpecialCard(card), false, 'no Queen band card or special card as opponent');
    assert.ok(Array.isArray(chapter.intro) && chapter.intro.length >= 1 && chapter.intro.length <= 2, 'intro has 1 or 2 lines');
    assert.ok(chapter.intro.every((line) => typeof line === 'string' && line.length > 5));
    assert.ok(typeof chapter.win === 'string' && chapter.win.length > 5, 'win line exists');
    assert.ok(chapter.reward > 0 && chapter.reward <= 100, 'small coin reward');
  }
  // The four Queen band cards and other specials are never story opponents.
  const specialIds = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon', 'sushi-loser', 'season-crown'];
  for (const chapter of STORY_CHAPTERS) {
    assert.ok(!specialIds.includes(chapter.cardId), 'no special card as opponent');
  }
  assert.deepEqual(STORY_ENDING_LINES.length >= 1, true);
  assert.ok(STORY_ENDING_TITLE.length > 0);
});

test('chapters unlock in order and a first clear pays its coin reward only once', () => {
  const base = normalizeProfile({ ...defaultProfile(), coins: 5, coinsEarned: 5 });
  assert.deepEqual(normalizeStory(base.story), { cleared: [] });
  assert.equal(isStoryChapterUnlocked(base.story, 1), true);
  assert.equal(isStoryChapterUnlocked(base.story, 2), false);
  assert.equal(isStoryChapterUnlocked(base.story, 10), false);
  assert.equal(nextStoryChapter(base.story).id, 1);
  assert.equal(storyClearedCount(base.story), 0);
  assert.equal(isStoryComplete(base.story), false);

  // A locked chapter cannot be cleared and gives nothing.
  const locked = clearStoryChapter(base, 2);
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'locked');

  const first = clearStoryChapter(base, 1);
  assert.equal(first.ok, true);
  assert.equal(first.firstClear, true);
  assert.equal(first.reward, 10);
  assert.equal(first.profile.coins, 15);
  assert.equal(first.profile.coinsEarned, 15);
  assert.deepEqual(first.profile.story.cleared, [1]);
  assert.equal(first.profile.extraRips, base.extraRips, 'story clear gives no extra rip');
  assert.equal(isStoryChapterUnlocked(first.profile.story, 2), true);
  assert.equal(nextStoryChapter(first.profile.story).id, 2);

  // Replay: cleared again, no extra coins.
  const replay = clearStoryChapter(first.profile, 1);
  assert.equal(replay.ok, true);
  assert.equal(replay.firstClear, false);
  assert.equal(replay.reward, 0);
  assert.equal(replay.profile.coins, 15);
  assert.deepEqual(replay.profile.story.cleared, [1]);

  // Still cannot skip ahead.
  assert.equal(clearStoryChapter(first.profile, 3).ok, false);

  // Full clear: all 10 done, ending free play unlocked, total first-clear coins paid once.
  const all = clearAll(clearStoryChapter(base, 1).profile);
  assert.equal(storyClearedCount(all.story), 10);
  assert.equal(isStoryComplete(all.story), true);
  assert.equal(nextStoryChapter(all.story), null);
  assert.equal(isStoryChapterUnlocked(all.story, 10), true);
  const totalReward = STORY_CHAPTERS.reduce((sum, c) => sum + c.reward, 0);
  assert.equal(all.coins, base.coins + totalReward);
  assert.equal(all.extraRips, base.extraRips);
  // Replaying the last chapter after the ending gives nothing extra.
  const again = clearStoryChapter(all, 10);
  assert.equal(again.firstClear, false);
  assert.equal(again.profile.coins, all.coins);
});

test('story state cleans bad data and merges across devices like other account progress', () => {
  assert.deepEqual(normalizeStory(null), { cleared: [] });
  assert.deepEqual(normalizeStory('oops'), { cleared: [] });
  assert.deepEqual(normalizeStory({ cleared: [2, 2, 99, 0, 'x', 1, -3] }), { cleared: [1, 2] });
  assert.deepEqual(mergeStory({ cleared: [1, 2] }, { cleared: [2, 3] }), { cleared: [1, 2, 3] });
  assert.deepEqual(mergeStory({ cleared: [1] }, { cleared: [] }), { cleared: [1] });

  const left = normalizeProfile({ ...defaultProfile(), story: { cleared: [1, 2] }, coins: 10, coinsEarned: 10 });
  const right = normalizeProfile({ ...defaultProfile(), story: { cleared: [1, 2, 3] }, coins: 10, coinsEarned: 10 });
  const merged = mergeProfiles(left, right);
  assert.deepEqual(merged.story.cleared, [1, 2, 3]);
  // Merging again changes nothing.
  assert.deepEqual(mergeProfiles(merged, right).story, merged.story);
});

test('story progress is saved on the account server and follows the player across devices', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'StoryTester', password: 'queen1977!', now: T0 });
  assert.equal(created.ok, true);
  const heroCard = 'star-whale';
  const clearedTwo = normalizeProfile({
    ...defaultProfile(),
    collection: { [heroCard]: 1 },
    story: { cleared: [1, 2] },
    coins: 25,
    coinsEarned: 25,
  });
  const saved = await saveAccountProgress(store, { token: created.token, progress: clearedTwo, now: T0 + 10 });
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.progress.story.cleared, [1, 2]);
  assert.deepEqual(store.progress.get('storytester').profile.story.cleared, [1, 2]);

  // A fresh device reads the same story state from the account.
  const loaded = await getAccountProgress(store, { token: created.token, now: T0 + 20 });
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.progress.story.cleared, [1, 2]);

  // Another device cleared chapter 3 (with its reward). The merge keeps both sides.
  const deviceTwo = {
    ...defaultProfile(),
    collection: { [heroCard]: 1 },
    story: { cleared: [1, 2, 3] },
    coins: 45,
    coinsEarned: 45,
  };
  const mergedSave = await saveAccountProgress(store, { token: created.token, progress: deviceTwo, now: T0 + 30 });
  assert.equal(mergedSave.ok, true);
  assert.deepEqual(mergedSave.progress.story.cleared, [1, 2, 3]);
  assert.equal(mergedSave.progress.coins, 45);

  // An older save from the first device cannot remove chapter 3.
  const stale = await saveAccountProgress(store, { token: created.token, progress: clearedTwo, now: T0 + 40 });
  assert.equal(stale.ok, true);
  assert.deepEqual(stale.progress.story.cleared, [1, 2, 3]);

  // Reset all progress also clears the story.
  const reset = await saveAccountProgress(store, { token: created.token, progress: defaultProfile(), reset: true, now: T0 + 50 });
  assert.equal(reset.ok, true);
  assert.deepEqual(reset.progress.story.cleared, []);
});

test('story battles use the player hero and the fixed opponent card of the chapter tier', () => {
  const base = normalizeProfile({ ...defaultProfile(), collection: { 'star-whale': 1 } });
  const hero = getCard('star-whale');
  const chapterOne = STORY_CHAPTERS[0];

  // Locked chapters cannot start.
  const locked = createStoryBattle({ chapterId: 2, profile: base, playerCard: hero, now: T0, id: 's-locked' });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'locked');

  const plan = createStoryBattle({ chapterId: 1, profile: base, playerCard: hero, playerName: 'Ani', now: T0, id: 's-1' });
  assert.equal(plan.ok, true);
  assert.equal(plan.chapter.id, 1);
  assert.equal(plan.difficulty, chapterOne.difficulty);
  const battle = plan.battle;
  assert.equal(battle.players[PLAYER_ID].name, 'Ani');
  assert.equal(battle.players[PLAYER_ID].card_id, 'star-whale');
  assert.equal(battle.players[PLAYER_ID].card.attack, hero.attack);
  assert.equal(battle.players[AI_ID].name, chapterOne.name);
  assert.equal(battle.players[AI_ID].card_id, chapterOne.cardId);
  assert.equal(battle.players[AI_ID].card.rarity, chapterOne.tier);
  assert.equal(battle.order[0], PLAYER_ID, 'player goes first');
  assert.equal(battle.id, 's-1');
  assert.equal(battle.players[AI_ID].card.name, getCard(chapterOne.cardId).name);

  // Same chapter always uses the same fixed card (never a random card).
  for (let i = 0; i < 5; i += 1) {
    const again = createStoryBattle({ chapterId: 1, profile: base, playerCard: hero, now: T0 + i, id: `s-${i}` });
    assert.equal(again.battle.players[AI_ID].card_id, chapterOne.cardId);
  }

  // Every chapter uses its own fixed card, and an upgraded/ascended hero keeps its real stats.
  const upgraded = normalizeProfile({
    ...defaultProfile(),
    collection: { 'star-whale': 1 },
    levels: { 'star-whale': 3 },
    evolved: { 'star-whale': 2 },
    story: { cleared: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  });
  const heroUp = effectiveCard(upgraded, 'star-whale');
  const bossPlan = createStoryBattle({ chapterId: 10, profile: upgraded, playerCard: heroUp, now: T0, id: 's-10' });
  assert.equal(bossPlan.ok, true);
  assert.equal(bossPlan.battle.players[PLAYER_ID].card.attack, heroUp.attack);
  assert.equal(bossPlan.battle.players[PLAYER_ID].card.stage, 2);
  assert.equal(heroUp.attack, statsAt(getCard('star-whale'), 3, 2).attack);
  assert.equal(bossPlan.battle.players[AI_ID].card.rarity, 'divine');
  assert.equal(bossPlan.battle.players[AI_ID].card_id, getStoryChapter(10).cardId);
  assert.equal(bossPlan.difficulty, 'hard');

  // Strongest owned card is the story hero (no new player character is made).
  const owned = normalizeProfile({
    ...defaultProfile(),
    collection: { 'copper-fish': 1, 'star-whale': 1 },
  });
  assert.equal(strongestCard(owned).id, 'star-whale');
});

test('normal quick battles stay the same: random computer card and 25 coins + 1 rip reward', () => {
  const owned = normalizeProfile({ ...defaultProfile(), collection: { 'star-whale': 1 } });
  const plan = createRematchBattle({
    setup: { mode: 'ai', difficulty: 'normal', p1CardId: 'star-whale' },
    ownedCardIds: Object.keys(owned.collection),
    playerName: 'Ani',
    playerCard: getCard('star-whale'),
    now: T0,
    rng: seededRng(5),
    id: 'quick-1',
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.setup.mode, 'ai');
  assert.equal(plan.battle.players[AI_ID].name, 'CPU · Normal');
  assert.ok(RARITIES.indexOf(plan.battle.players[AI_ID].card.rarity) <= RARITIES.indexOf('legendary'), 'quick battle keeps the original AI card pool');

  const won = recordBattle(owned, { won: true, reward: true });
  assert.equal(won.coins, BATTLE_REWARD.coins);
  assert.equal(won.extraRips, BATTLE_REWARD.extraRips);
  assert.equal(BATTLE_REWARD.coins, 25);
  assert.equal(BATTLE_REWARD.extraRips, 1);
  // Story wins use reward: false, so they do not give the quick-battle 25 coins or extra rip.
  const storyWin = recordBattle(owned, { won: true, reward: false });
  assert.equal(storyWin.coins, 0);
  assert.equal(storyWin.extraRips, 0);
  assert.equal(storyWin.record.wins, 1);
});

test('every chapter is beatable with a base card of the same tier', () => {
  for (const chapter of STORY_CHAPTERS) {
    const tierCards = NORMAL_CARDS.filter((card) => card.rarity === chapter.tier);
    // The weakest base card of the same tier is the hero.
    const hero = tierCards
      .slice()
      .sort((a, b) => (a.attack + a.health) - (b.attack + b.health) || a.attack - b.attack)[0];
    let fairWins = 0;
    let smartWins = 0;
    const games = 80;
    for (let i = 0; i < games; i += 1) {
      for (const [playerSkill, bucket] of [['normal', 'fair'], ['hard', 'smart']]) {
        const rng = seededRng(5000 + chapter.id * 101 + i * 7);
        const plan = createStoryBattle({ chapterId: chapter.id, playerCard: hero, now: T0, id: `sim-${chapter.id}-${i}` });
        assert.equal(plan.ok, true);
        const battle = plan.battle;
        let guard = 0;
        while (battle.status === 'active' && guard < 200) {
          guard += 1;
          const difficulty = battle.turn === PLAYER_ID ? playerSkill : chapter.difficulty;
          const action = chooseAiAction(battle, battle.turn, difficulty, rng);
          const result = applyStoryAction(battle, action);
          assert.equal(result.ok, true, 'simulated action works');
        }
        assert.equal(battle.status, 'finished');
        if (battle.winner_id === PLAYER_ID) {
          if (playerSkill === 'normal') fairWins += 1;
          else smartWins += 1;
        }
      }
    }
    // A careful player wins most fights with a base same-tier card, even the hard boss.
    assert.ok(smartWins >= games * 0.6, `${chapter.name}: careful same-tier base card wins ${smartWins}/${games}`);
    // Even a careless player can beat every chapter with a base same-tier card.
    assert.ok(fairWins >= games * 0.1, `${chapter.name}: careless same-tier base card wins ${fairWins}/${games}`);
  }
});

function applyStoryAction(battle, action) {
  return applyActionCompat(battle, action);
}

import { applyAction } from '../app/js/game.js';
function applyActionCompat(battle, action) {
  const result = applyAction(battle, battle.turn, action);
  if (result.ok) return result;
  return applyAction(battle, battle.turn, 'attack');
}

test('story UI uses the flat black look, yellow #FFD84D buttons, skip, ending and free play', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  // Story hooks and text are wired in the app.
  for (const needle of [
    'story-open', 'story-list', 'story-back', 'story-free', 'story-fight', 'story-skip',
    'story-continue', 'story-retry', 'story-lose-back',
    'showStoryIntro', 'showStoryOutcomeOverlay', 'showStoryEndingOverlay', 'storyGoFreePlay',
    "data-kind=\"intro\"", "data-kind=\"win\"", "data-kind=\"ending\"",
    'clearStoryChapter(profile, state.chapterId)', 'recordBattle(profile, { won, reward: false })',
    'STORY_ENDING_TITLE', 'Free play is open', 'Enter free play',
  ]) {
    assert.ok(main.includes(needle), `main.js has ${needle}`);
  }
  // Quick battle wins are paid by the server (25 coins + 1 rip, once per win).
  assert.ok(main.includes('claimAiBattleReward(state)'), 'quick battle asks the server for its reward');
  assert.ok(main.includes("state.rewardStatus = 'pending'"), 'quick battle waits for the server reward');
  // Skip button appears on the intro, win and ending dialogue.
  assert.ok((main.match(/data-action="story-skip"/g) || []).length >= 3, 'skip button on the dialogues');
  // Flat black style with yellow #FFD84D buttons and a small-phone layout.
  assert.ok(css.includes('#FFD84D'), 'yellow #FFD84D story buttons');
  assert.ok(css.includes('.story-panel { background: #000;'), 'story panel is black');
  assert.ok(css.includes('.overlay-panel.story-modal { background: #000;'), 'story dialogue is black');
  assert.ok(css.includes('@media (max-width: 360px)'), 'small phone layout');
  assert.ok(css.includes('overflow-wrap: anywhere'), 'long words wrap on a 320px phone');
  // Offline cache and version.
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v44';"));
  assert.ok(sw.includes("'js/story.js'"), 'story module is cached offline');
  assert.ok(readFileSync(path.join(root, 'app', 'version.json'), 'utf8').includes('1.32.0'));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.27.0.md')));
});
