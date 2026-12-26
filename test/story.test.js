// Story mode tests: 20 chapters in four acts, scenes and dialogue, lore and
// Codex, binder choice and endings, unlock order, first-clear coins, account
// save and merge, fixed bosses, balance, and UI hooks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_CARDS, RARITIES, getCard, isSpecialCard } from '../app/js/cards.js';
import { BATTLE_REWARD, applyAction } from '../app/js/game.js';
import { AI_ID, PLAYER_ID, chooseAiAction } from '../app/js/ai.js';
import { effectiveCard, statsAt } from '../app/js/upgrade.js';
import { defaultProfile, mergeProfiles, normalizeProfile, recordBattle } from '../app/js/profile.js';
import {
  CODEX_ENTRIES,
  STORY_ACTS,
  STORY_CHAPTERS,
  STORY_CHARACTERS,
  STORY_CHOICES,
  STORY_COUNT,
  STORY_ENDINGS,
  STORY_ENDING_LINES,
  STORY_ENDING_TITLE,
  STORY_TWIST_CHAPTER,
  chapterCodexIds,
  clearStoryChapter,
  codexRows,
  createStoryBattle,
  getCodexEntry,
  getStoryAct,
  getStoryChapter,
  isStoryChapterUnlocked,
  isStoryComplete,
  mergeStory,
  nextStoryChapter,
  normalizeStory,
  setStoryChoice,
  storyClearedCount,
  storyEnding,
  unlockedCodex,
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

function clearAll(profile) {
  let current = profile;
  for (const chapter of STORY_CHAPTERS) {
    const res = clearStoryChapter(current, chapter.id);
    assert.equal(res.ok, true, `chapter ${chapter.id} clears`);
    current = res.profile;
  }
  return current;
}

test('story has 20 valid chapters in four acts, climbing all eight tiers in order', () => {
  assert.equal(STORY_COUNT, 20);
  assert.equal(STORY_ACTS.length, 4);
  assert.equal(validateStoryChapters(), true);
  assert.deepEqual(
    STORY_CHAPTERS.map((c) => c.tier),
    [
      'common', 'common', 'common', 'rare', 'rare', 'rare', 'rare',
      'epic', 'epic', 'legendary', 'legendary', 'mythic', 'mythic', 'mythic',
      'ancient', 'ancient', 'celestial', 'celestial', 'divine', 'divine',
    ],
  );
  assert.equal(STORY_CHAPTERS[0].tier, 'common');
  assert.equal(STORY_CHAPTERS[STORY_COUNT - 1].tier, 'divine');
  const titles = new Set();
  const cardIds = new Set();
  const actsSeen = new Set();
  for (const chapter of STORY_CHAPTERS) {
    assert.equal(chapter.id >= 1 && chapter.id <= STORY_COUNT, true);
    assert.ok(chapter.title && chapter.title.length > 2);
    assert.ok(!titles.has(chapter.title), 'chapter titles are unique');
    titles.add(chapter.title);
    assert.equal(chapter.name, chapter.title);
    assert.ok(chapter.act >= 1 && chapter.act <= 4);
    assert.equal(chapter.actTitle, getStoryAct(chapter.act).title);
    actsSeen.add(chapter.act);
    assert.ok(chapter.boss && chapter.boss.length > 2, 'boss name exists');
    assert.ok(!cardIds.has(chapter.cardId), 'fixed boss cards are unique');
    cardIds.add(chapter.cardId);
    const card = getCard(chapter.cardId);
    assert.ok(card, 'boss card exists');
    assert.ok(NORMAL_CARDS.includes(card), 'boss uses a normal card');
    assert.equal(card.rarity, chapter.tier);
    assert.equal(isSpecialCard(card), false, 'no Queen band card or special card as boss');
    // Each chapter has 3 to 6 short dialogue scenes with a speaker and portrait.
    assert.ok(Array.isArray(chapter.scenes));
    assert.ok(chapter.scenes.length >= 3 && chapter.scenes.length <= 6, `chapter ${chapter.id} scene count`);
    for (const scene of chapter.scenes) {
      assert.ok(typeof scene.speaker === 'string' && scene.speaker.length > 1, 'speaker name');
      assert.ok(typeof scene.text === 'string' && scene.text.length >= 3 && scene.text.length <= 190, 'short scene line');
      assert.ok(scene.portrait && getCard(scene.portrait), 'scene portrait card image');
      assert.ok(scene.speakerKey, 'speaker key');
    }
    assert.ok(typeof chapter.win === 'string' && chapter.win.length > 5, 'win line exists');
    assert.ok(typeof chapter.lore === 'string' && chapter.lore.length > 10, 'lore line exists');
    assert.ok(chapter.reward > 0 && chapter.reward <= 100, 'small coin reward');
    assert.ok(chapterCodexIds(chapter).length >= 1, 'chapter unlocks Codex entries');
    assert.ok(chapter.difficulty === 'easy' || chapter.difficulty === 'normal' || chapter.difficulty === 'hard');
  }
  assert.deepEqual([...actsSeen].sort(), [1, 2, 3, 4]);
  // The four Queen band cards and other specials are never story opponents.
  const specialIds = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon', 'sushi-loser', 'season-crown'];
  for (const chapter of STORY_CHAPTERS) {
    assert.ok(!specialIds.includes(chapter.cardId), 'no special card as opponent');
  }
  assert.ok(STORY_ENDING_LINES.length >= 1);
  assert.ok(STORY_ENDING_TITLE.length > 0);
});

test('story has a rival fought three times, a mentor, a betraying friend and real boss motives', () => {
  const rivalChapters = STORY_CHAPTERS.filter((c) => c.boss === 'Kestrel Dune').map((c) => c.id);
  assert.deepEqual(rivalChapters, [4, 9, 14], 'rival fights three times');
  assert.ok(STORY_CHARACTERS.rival.name === 'Kestrel Dune');
  assert.ok(STORY_CHARACTERS.mentor.name === 'Seren Vail');
  const mentorChapters = STORY_CHAPTERS.filter((c) => c.scenes.some((s) => s.speakerKey === 'mentor'));
  assert.ok(mentorChapters.length >= 8, 'mentor recurs through the story');
  // Friend betrayal.
  const traitor = getStoryChapter(8);
  assert.equal(traitor.boss, 'Brann Hollow');
  assert.ok(traitor.scenes.some((s) => s.speakerKey === 'brann'));
  assert.ok(traitor.title.toLowerCase().includes('friend'));
  // The twist around the middle: mentor opened the Rip, cards are stolen lives.
  const twist = getStoryChapter(STORY_TWIST_CHAPTER);
  assert.equal(STORY_TWIST_CHAPTER, 10);
  const twistText = twist.scenes.map((s) => s.text).join(' ');
  assert.ok(twistText.includes('opened the Rip') && twistText.includes('life taken'));
  assert.ok(twistText.includes('Elowen'));
  // Mirelle wants to close the Rip and thinks the player is the danger.
  const mirelleChapter = STORY_CHAPTERS.find((c) => c.boss === 'High Warden Mirelle');
  assert.ok(mirelleChapter);
  const mirelleText = mirelleChapter.scenes.map((s) => s.text).join(' ').toLowerCase();
  assert.ok(mirelleText.includes('close') && mirelleText.includes('danger'));
  // Vaelor wants to keep it open.
  const finalChapter = STORY_CHAPTERS[STORY_COUNT - 1];
  assert.equal(finalChapter.boss, 'Lord Vaelor');
  assert.ok(finalChapter.scenes.map((s) => s.text).join(' ').toLowerCase().includes('keep it open'));
  assert.equal(finalChapter.difficulty, 'hard');
});

test('each act ends on a cliffhanger and the rival turns from enemy to ally', () => {
  const actEnds = [5, 10, 15, 20].map((id) => getStoryChapter(id));
  for (const chapter of actEnds) {
    const tail = `${chapter.scenes[chapter.scenes.length - 1].text} ${chapter.win}`.toLowerCase();
    assert.ok(
      tail.includes('ask your mentor') || tail.includes('what will you do') || tail.includes('vaelor is awake') || tail.includes('bright and waiting'),
      `Act ending clue in chapter ${chapter.id}`,
    );
  }
  const ally = getStoryChapter(14);
  assert.equal(ally.boss, 'Kestrel Dune');
  assert.ok(ally.win.toLowerCase().includes('allies'));
  assert.ok(ally.scenes.some((s) => s.speakerKey === 'rival' && s.text.includes('stand with you')));
  const after = getStoryChapter(20);
  assert.ok(after.scenes.some((s) => s.speakerKey === 'rival'));
});

test('Codex entries cover the Rip, Conclave, tiers, rival, mentor and bosses, and unlock as chapters clear', () => {
  assert.ok(CODEX_ENTRIES.length >= 15);
  const categories = new Set(CODEX_ENTRIES.map((entry) => entry.category));
  for (const category of ['The Rip', 'The Conclave', 'The Ranks', 'People', 'Bosses']) {
    assert.ok(categories.has(category), `Codex category ${category}`);
  }
  const text = CODEX_ENTRIES.map((entry) => `${entry.title} ${entry.text}`).join(' ').toLowerCase();
  for (const word of ['rip', 'conclave', 'common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine', 'kestrel', 'seren', 'vaelor']) {
    assert.ok(text.includes(word), `Codex mentions ${word}`);
  }
  const base = normalizeProfile(defaultProfile());
  assert.equal(unlockedCodex(base.story).length, 0);
  assert.equal(codexRows(base.story).filter((row) => row.unlocked).length, 0);
  assert.equal(codexRows(base.story).length, CODEX_ENTRIES.length);

  const one = clearStoryChapter(base, 1).profile;
  assert.deepEqual(unlockedCodex(one.story).map((entry) => entry.id), ['the-rip']);
  assert.ok(codexRows(one.story).find((row) => row.id === 'the-rip').unlocked);
  assert.equal(codexRows(one.story).find((row) => row.id === 'the-rival').unlocked, false);
  assert.ok(getCodexEntry('the-mentor'));

  const all = clearAll(base);
  assert.equal(unlockedCodex(all.story).length, CODEX_ENTRIES.length);
  for (const chapter of STORY_CHAPTERS) {
    for (const id of chapterCodexIds(chapter)) {
      const entry = getCodexEntry(id);
      assert.ok(entry, `Codex entry ${id} exists`);
      assert.equal(entry.unlockChapter, chapter.id, `Codex ${id} unlocks at chapter ${chapter.id}`);
      assert.ok(all.story.cleared.includes(chapter.id));
    }
  }
});

test('chapters unlock in order and a first clear pays its coin reward only once', () => {
  const base = normalizeProfile({ ...defaultProfile(), coins: 5, coinsEarned: 5 });
  assert.deepEqual(normalizeStory(base.story), { cleared: [], choice: null });
  assert.equal(isStoryChapterUnlocked(base.story, 1), true);
  assert.equal(isStoryChapterUnlocked(base.story, 2), false);
  assert.equal(isStoryChapterUnlocked(base.story, 20), false);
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
  assert.equal(first.profile.story.choice, null);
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

  // Full clear: all 20 done, ending free play unlocked, total first-clear coins paid once.
  const all = clearAll(clearStoryChapter(base, 1).profile);
  assert.equal(storyClearedCount(all.story), 20);
  assert.equal(isStoryComplete(all.story), true);
  assert.equal(nextStoryChapter(all.story), null);
  assert.equal(isStoryChapterUnlocked(all.story, 20), true);
  const totalReward = STORY_CHAPTERS.reduce((sum, c) => sum + c.reward, 0);
  assert.equal(all.coins, base.coins + totalReward);
  assert.equal(all.extraRips, base.extraRips);
  // Replaying the last chapter after the ending gives nothing extra.
  const again = clearStoryChapter(all, 20);
  assert.equal(again.firstClear, false);
  assert.equal(again.profile.coins, all.coins);
});

test('the binder choice is saved, changes the ending, and merges across devices', () => {
  assert.deepEqual(STORY_CHOICES, ['keep', 'release']);
  assert.notEqual(STORY_ENDINGS.keep.title, STORY_ENDINGS.release.title);
  assert.notDeepEqual(STORY_ENDINGS.keep.lines, STORY_ENDINGS.release.lines);
  assert.equal(storyEnding(null).title, STORY_ENDINGS.keep.title);
  assert.equal(storyEnding('keep').title, STORY_ENDINGS.keep.title);
  assert.equal(storyEnding('release').title, STORY_ENDINGS.release.title);
  assert.ok(STORY_ENDINGS.keep.lines.join(' ').toLowerCase().includes('free play'));
  assert.ok(STORY_ENDINGS.release.lines.join(' ').toLowerCase().includes('free play'));
  assert.ok(STORY_ENDINGS.release.lines.join(' ').toLowerCase().includes('let'));
  assert.ok(STORY_ENDINGS.keep.lines.join(' ').toLowerCase().includes('keep'));

  let profile = normalizeProfile(defaultProfile());
  for (let id = 1; id <= STORY_TWIST_CHAPTER; id += 1) profile = clearStoryChapter(profile, id).profile;
  assert.equal(isStoryChapterUnlocked(profile.story, STORY_TWIST_CHAPTER + 1), true);
  const bad = setStoryChoice(profile, 'burn');
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'bad_choice');
  const keep = setStoryChoice(profile, 'keep');
  assert.equal(keep.ok, true);
  assert.equal(keep.profile.story.choice, 'keep');
  const release = setStoryChoice(keep.profile, 'release');
  assert.equal(release.profile.story.choice, 'release');
  assert.equal(storyEnding(release.profile.story.choice).title, STORY_ENDINGS.release.title);
  // Clearing another chapter keeps the choice.
  const next = clearStoryChapter(release.profile, 11);
  assert.equal(next.profile.story.choice, 'release');

  // Old/bad data cleans up safely.
  assert.deepEqual(normalizeStory({ cleared: [1, 1, 99, 'x', 2], choice: 'nope' }), { cleared: [1, 2], choice: null });
  assert.deepEqual(mergeStory({ cleared: [1], choice: 'keep' }, { cleared: [2], choice: null }), { cleared: [1, 2], choice: 'keep' });
  assert.deepEqual(mergeStory({ cleared: [1], choice: 'release' }, { cleared: [2], choice: 'keep' }), { cleared: [1, 2], choice: 'release' });
});

test('story progress and the binder choice are saved on the account server and follow the player across devices', async () => {
  const store = memoryStore();
  const created = await signUpAccount(store, { name: 'StoryTester', password: 'queen1977!', now: T0 });
  assert.equal(created.ok, true);
  const heroCard = 'star-whale';
  const clearedTwo = normalizeProfile({
    ...defaultProfile(),
    collection: { [heroCard]: 1 },
    story: { cleared: [1, 2], choice: null },
    coins: 27,
    coinsEarned: 27,
  });
  const saved = await saveAccountProgress(store, { token: created.token, progress: clearedTwo, now: T0 + 10 });
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.progress.story.cleared, [1, 2]);
  assert.equal(saved.progress.story.choice, null);
  assert.deepEqual(store.progress.get('storytester').profile.story.cleared, [1, 2]);

  // A fresh device reads the same story state from the account.
  const loaded = await getAccountProgress(store, { token: created.token, now: T0 + 20 });
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.progress.story.cleared, [1, 2]);

  // Another device cleared chapter 3 and made the binder choice. The merge keeps both sides.
  const deviceTwo = {
    ...defaultProfile(),
    collection: { [heroCard]: 1 },
    story: { cleared: [1, 2, 3], choice: 'release' },
    coins: 47,
    coinsEarned: 47,
  };
  const mergedSave = await saveAccountProgress(store, { token: created.token, progress: deviceTwo, now: T0 + 30 });
  assert.equal(mergedSave.ok, true);
  assert.deepEqual(mergedSave.progress.story.cleared, [1, 2, 3]);
  assert.equal(mergedSave.progress.story.choice, 'release');
  assert.equal(mergedSave.progress.coins, 47);

  // An older save from the first device cannot remove chapter 3 or the choice.
  const stale = await saveAccountProgress(store, { token: created.token, progress: clearedTwo, now: T0 + 40 });
  assert.equal(stale.ok, true);
  assert.deepEqual(stale.progress.story.cleared, [1, 2, 3]);
  assert.equal(stale.progress.story.choice, 'release');

  // Reset all progress also clears the story and the choice.
  const reset = await saveAccountProgress(store, { token: created.token, progress: defaultProfile(), reset: true, now: T0 + 50 });
  assert.equal(reset.ok, true);
  assert.deepEqual(reset.progress.story.cleared, []);
  assert.equal(reset.progress.story.choice, null);
});

test('story battles use the player hero and the fixed boss card of the chapter tier', () => {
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
  assert.equal(battle.players[AI_ID].name, chapterOne.boss);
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

  // Every chapter uses its own fixed boss card, and an upgraded/escaped hero keeps real stats.
  const upgraded = normalizeProfile({
    ...defaultProfile(),
    collection: { 'star-whale': 1 },
    levels: { 'star-whale': 3 },
    evolved: { 'star-whale': 2 },
    story: { cleared: Array.from({ length: STORY_COUNT - 1 }, (_, i) => i + 1) },
  });
  const heroUp = effectiveCard(upgraded, 'star-whale');
  const bossPlan = createStoryBattle({ chapterId: STORY_COUNT, profile: upgraded, playerCard: heroUp, now: T0, id: 's-20' });
  assert.equal(bossPlan.ok, true);
  assert.equal(bossPlan.battle.players[PLAYER_ID].card.attack, heroUp.attack);
  assert.equal(bossPlan.battle.players[PLAYER_ID].card.stage, 2);
  assert.equal(heroUp.attack, statsAt(getCard('star-whale'), 3, 2).attack);
  assert.equal(bossPlan.battle.players[AI_ID].card.rarity, 'divine');
  assert.equal(bossPlan.battle.players[AI_ID].card_id, getStoryChapter(STORY_COUNT).cardId);
  assert.equal(bossPlan.battle.players[AI_ID].name, 'Lord Vaelor');
  assert.equal(bossPlan.difficulty, 'hard');

  // Story wins use reward: false, so they do not give the quick-battle 25 coins or extra rip.
  const owned = normalizeProfile({ ...defaultProfile(), collection: { 'star-whale': 1 } });
  const won = recordBattle(owned, { won: true, reward: true });
  assert.equal(won.coins, BATTLE_REWARD.coins);
  assert.equal(won.extraRips, BATTLE_REWARD.extraRips);
  assert.equal(BATTLE_REWARD.coins, 25);
  assert.equal(BATTLE_REWARD.extraRips, 1);
  const storyWin = recordBattle(owned, { won: true, reward: false });
  assert.equal(storyWin.coins, 0);
  assert.equal(storyWin.extraRips, 0);
  assert.equal(storyWin.record.wins, 1);
});

test('every chapter is beatable with a base card of the same tier', () => {
  for (const chapter of STORY_CHAPTERS) {
    const tierCards = NORMAL_CARDS.filter((card) => card.rarity === chapter.tier);
    const hero = tierCards
      .slice()
      .sort((a, b) => (a.attack + a.health) - (b.attack + b.health) || a.attack - b.attack)[0];
    let fairWins = 0;
    let smartWins = 0;
    const games = 50;
    for (let i = 0; i < games; i += 1) {
      for (const [playerSkill, bucket] of [['normal', 'fair'], ['hard', 'smart']]) {
        const rng = seededRng(7000 + chapter.id * 101 + i * 7);
        const plan = createStoryBattle({ chapterId: chapter.id, playerCard: hero, now: T0, id: `sim-${chapter.id}-${i}` });
        assert.equal(plan.ok, true);
        const battle = plan.battle;
        let guard = 0;
        while (battle.status === 'active' && guard < 200) {
          guard += 1;
          const difficulty = battle.turn === PLAYER_ID ? playerSkill : chapter.difficulty;
          const action = chooseAiAction(battle, battle.turn, difficulty, rng);
          const result = applyAction(battle, battle.turn, action);
          const applied = result.ok ? result : applyAction(battle, battle.turn, 'attack');
          assert.equal(applied.ok, true, 'simulated action works');
        }
        assert.equal(battle.status, 'finished');
        if (battle.winner_id === PLAYER_ID) {
          if (playerSkill === 'normal') fairWins += 1;
          else smartWins += 1;
        }
      }
    }
    assert.ok(smartWins >= games * 0.6, `${chapter.title}: careful same-tier base card wins ${smartWins}/${games}`);
    assert.ok(fairWins >= games * 0.1, `${chapter.title}: careless same-tier base card wins ${fairWins}/${games}`);
  }
});

test('story UI has chapter scenes, Next/Skip, binder choice, Lore tab, flat black style and 1.33.0 hooks', () => {
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  const html = readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  for (const needle of [
    'story-open', 'story-list', 'story-back', 'story-free', 'story-fight', 'story-skip',
    'story-next', 'story-continue', 'story-retry', 'story-lose-back',
    'story-choice', 'story-choice-open', 'setStoryChoice', 'storyEnding',
    'showStoryIntro', 'renderStoryScene', 'showStoryOutcomeOverlay', 'showStoryEndingOverlay',
    'storyGoFreePlay', 'renderLore', 'codex-filter', 'codexRows', 'STORY_TWIST_CHAPTER',
    "data-kind=\"intro\"", "data-kind=\"win\"", "data-kind=\"ending\"",
    'clearStoryChapter(profile, state.chapterId)', 'recordBattle(profile, { won, reward: false })',
    'Free play is open', 'Enter free play', 'Next', 'Skip',
    'story-speaker-portrait', 'story-speaker-name', 'Act ${chapter.act}', 'story-lore',
    'Keep the binder', 'Start letting them go',
  ]) {
    assert.ok(main.includes(needle), `main.js has ${needle}`);
  }
  assert.ok(main.includes('claimAiBattleReward(state)'), 'quick battle asks the server for its reward');
  assert.ok(main.includes("state.rewardStatus = 'pending'"), 'quick battle waits for the server reward');
  assert.ok((main.match(/data-action="story-skip"/g) || []).length >= 3, 'skip button on the dialogues');
  // Lore tab in the main navigation.
  assert.ok(html.includes('data-tab="lore"'), 'Lore tab button exists');
  assert.ok(html.includes('>Lore<'), 'Lore tab is named Lore');
  // Flat black style with yellow #FFD84D buttons, Codex and 320px layout.
  assert.ok(css.includes('#FFD84D'), 'yellow #FFD84D story buttons');
  assert.ok(css.includes('.story-panel { background: #000;'), 'story panel is black');
  assert.ok(css.includes('.overlay-panel.story-modal { background: #000;'), 'story dialogue is black');
  assert.ok(css.includes('.codex-panel { background: #000;'), 'Codex panel is black');
  assert.ok(css.includes('.story-act-head'), 'act headings are styled');
  assert.ok(css.includes('.story-speaker-portrait'), 'speaker portrait is styled');
  assert.ok(css.includes('.codex-entry'), 'Codex entries are styled');
  assert.ok(css.includes('@media (max-width: 360px)'), 'small phone layout');
  assert.ok(css.includes('overflow-wrap: anywhere'), 'long words wrap on a 320px phone');
  // Offline cache and version.
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v45';"));
  assert.ok(sw.includes("'js/story.js'"), 'story module is cached offline');
  assert.ok(readFileSync(path.join(root, 'app', 'version.json'), 'utf8').includes('1.33.0'));
  assert.ok(existsSync(path.join(root, 'release-notes', '1.33.0.md')));
});
