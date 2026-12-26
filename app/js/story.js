// Story mode: a short 10-chapter campaign against the computer.
// Pure rules and story text. No DOM, no storage. Easy to test.
//
// The story follows the card tiers: first an easy Common foe, then Rare,
// Epic, Legendary, Mythic, Ancient, Celestial and a Divine boss last.
// Each chapter is one computer opponent with a fixed card of its tier.
// The four Queen band cards (Freddie_Mercury only) are never used here.

import { NORMAL_CARDS, RARITIES, getCard } from './cards.js';
import { AI_ID, PLAYER_ID } from './ai.js';
import { createBattle } from './game.js';

export const STORY_REWARD_NOTE = 'First clear gives bonus coins. You can replay any cleared chapter.';

// intro has 1 or 2 short lines. win is the line after the fight.
export const STORY_CHAPTERS = [
  {
    id: 1,
    name: 'Pip the Pouncer',
    tier: 'common',
    cardId: 'copper-fish',
    difficulty: 'easy',
    reward: 10,
    intro: [
      'Pip the Pouncer jumps out from the tall grass.',
      'Pip is new to battle. Show Pip a good fight!',
    ],
    win: '"Wow, you are fast!" Pip hops away. "Go and find the Rare fighters!"',
  },
  {
    id: 2,
    name: 'Bramble the Biter',
    tier: 'common',
    cardId: 'pearl-parrot',
    difficulty: 'easy',
    reward: 15,
    intro: [
      'Bramble the Biter guards the old garden path.',
      'Bramble has a sharp beak and a big grin.',
    ],
    win: '"Good one!" Bramble laughs. "The Rare trail is just ahead."',
  },
  {
    id: 3,
    name: 'Coral the Quick',
    tier: 'rare',
    cardId: 'crumpet-corgi',
    difficulty: 'normal',
    reward: 20,
    intro: [
      'Coral the Quick zips across the beach.',
      'Coral is fast. Watch your health!',
    ],
    win: '"You got me!" Coral waves. "Epic fighters wait on the hill."',
  },
  {
    id: 4,
    name: 'Storm the Sneaky',
    tier: 'rare',
    cardId: 'ember-fox',
    difficulty: 'normal',
    reward: 25,
    intro: [
      'Storm the Sneaky hides in the gray clouds.',
      'Storm likes to trick new heroes. Stay sharp!',
    ],
    win: '"Not bad at all!" Storm bows. "You are ready for Epic."',
  },
  {
    id: 5,
    name: 'Blaze the Bold',
    tier: 'epic',
    cardId: 'mushroom-monarch',
    difficulty: 'normal',
    reward: 30,
    intro: [
      'Blaze the Bold stands by the red gate.',
      'Blaze is strong and never backs down.',
    ],
    win: '"What a hit!" Blaze smiles. "A Legendary foe is next."',
  },
  {
    id: 6,
    name: 'Titan the Tall',
    tier: 'legendary',
    cardId: 'rainbow-axolotl',
    difficulty: 'normal',
    reward: 35,
    intro: [
      'Titan the Tall has waited a long time for you.',
      'Titan is a Legendary fighter. Bring your best card!',
    ],
    win: '"You are a true hero," says Titan. "The Mythic cave is open."',
  },
  {
    id: 7,
    name: 'Nyx the Shade',
    tier: 'mythic',
    cardId: 'ember-griffin',
    difficulty: 'normal',
    reward: 40,
    intro: [
      'Nyx the Shade steps out of the dark cave.',
      'Nyx is a Mythic foe with a fiery heart.',
    ],
    win: '"The light wins today," Nyx says. "Ancient power sleeps ahead."',
  },
  {
    id: 8,
    name: 'Golem the Old',
    tier: 'ancient',
    cardId: 'fossil-dragon',
    difficulty: 'normal',
    reward: 45,
    intro: [
      'Golem the Old wakes from a long sleep.',
      'Golem is an Ancient dragon. Do not give up!',
    ],
    win: '"You woke me for a great fight," Golem rumbles. "Climb to the sky now."',
  },
  {
    id: 9,
    name: 'Luna the Bright',
    tier: 'celestial',
    cardId: 'starfall-dragon',
    difficulty: 'normal',
    reward: 50,
    intro: [
      'Luna the Bright shines in the night sky.',
      'Luna is a Celestial dragon. One last step to go!',
    ],
    win: '"You shine too," Luna says. "The Divine gate is open. Go and meet the boss!"',
  },
  {
    id: 10,
    name: 'Sol the Sun King',
    tier: 'divine',
    cardId: 'divine-dragon',
    difficulty: 'hard',
    reward: 100,
    intro: [
      'Sol the Sun King is the boss of the story.',
      'Sol is a Divine dragon. Show the sun what you can do!',
    ],
    win: 'The sun sets in a golden glow. "You did it, hero!"',
  },
];

export const STORY_COUNT = STORY_CHAPTERS.length;
export const STORY_ENDING_TITLE = 'Story complete!';
export const STORY_ENDING_LINES = [
  'The sun sets over the land. Sol the Sun King smiles.',
  '"You beat every foe, from the tall grass to the sky."',
  'Free play is open. Fight random computer foes for 25 coins and 1 extra rip.',
];

/** Clean story state from a save: only real chapter numbers, sorted. */
export function normalizeStory(raw) {
  const cleared = [];
  const list = raw && Array.isArray(raw.cleared) ? raw.cleared : [];
  for (const value of list) {
    const id = Math.floor(Number(value));
    if (id >= 1 && id <= STORY_COUNT && !cleared.includes(id)) cleared.push(id);
  }
  cleared.sort((a, b) => a - b);
  return { cleared };
}

/** Merge two story states (two devices): a chapter cleared on either side stays cleared. */
export function mergeStory(a, b) {
  const left = normalizeStory(a).cleared;
  const right = normalizeStory(b).cleared;
  const cleared = [...left];
  for (const id of right) if (!cleared.includes(id)) cleared.push(id);
  cleared.sort((x, y) => x - y);
  return { cleared };
}

/** Story chapter by number (1 to 10), or null. */
export function getStoryChapter(chapterId) {
  const id = Math.floor(Number(chapterId));
  return STORY_CHAPTERS.find((chapter) => chapter.id === id) ?? null;
}

/** Chapters unlock in order. A cleared chapter can always be replayed. */
export function isStoryChapterUnlocked(story, chapterId) {
  const id = Math.floor(Number(chapterId));
  if (!Number.isFinite(id) || id < 1 || id > STORY_COUNT) return false;
  const cleared = normalizeStory(story).cleared;
  for (let n = 1; n < id; n += 1) if (!cleared.includes(n)) return false;
  return true;
}

/** How many chapters are cleared. */
export function storyClearedCount(story) {
  return normalizeStory(story).cleared.length;
}

/** True after the last chapter is cleared. */
export function isStoryComplete(story) {
  return storyClearedCount(story) >= STORY_COUNT;
}

/** The first chapter not cleared yet, or null when the story is complete. */
export function nextStoryChapter(story) {
  const cleared = normalizeStory(story).cleared;
  return STORY_CHAPTERS.find((chapter) => !cleared.includes(chapter.id)) ?? null;
}

/**
 * Mark a chapter cleared. First-time clear gives the chapter's small coin
 * reward and never more than once. Returns { ok, firstClear, reward, chapter, profile }.
 * `profile` must be a normalized profile object.
 */
export function clearStoryChapter(profile, chapterId) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return { ok: false, error: 'bad_chapter' };
  const story = normalizeStory(profile && profile.story);
  if (!isStoryChapterUnlocked(story, chapter.id)) {
    return { ok: false, error: 'locked', chapter };
  }
  if (story.cleared.includes(chapter.id)) {
    return { ok: true, firstClear: false, reward: 0, chapter, profile };
  }
  const cleared = [...story.cleared, chapter.id].sort((a, b) => a - b);
  const reward = Math.max(0, Math.floor(Number(chapter.reward) || 0));
  const coins = Math.max(0, Math.floor(Number(profile.coins) || 0)) + reward;
  const coinsEarned = Math.max(0, Math.floor(Number(profile.coinsEarned) || 0)) + reward;
  return {
    ok: true,
    firstClear: true,
    reward,
    chapter,
    profile: { ...profile, story: { cleared }, coins, coinsEarned },
  };
}

/**
 * Build a story battle. The player fights with their own hero card.
 * The opponent is the chapter's fixed card of its tier, with its own name.
 * Returns { ok, chapter, battle, difficulty } or { ok: false, error }.
 */
export function createStoryBattle({
  chapterId,
  profile = null,
  playerCard = null,
  playerName = 'You',
  now = new Date(),
  id,
}) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return { ok: false, error: 'bad_chapter' };
  if (profile && !isStoryChapterUnlocked(profile.story, chapter.id)) {
    return { ok: false, error: 'locked', chapter };
  }
  if (!playerCard) return { ok: false, error: 'no_card' };
  const opponentCard = getCard(chapter.cardId);
  if (!opponentCard) return { ok: false, error: 'no_card' };
  const battle = createBattle({
    id: id ?? `story-${chapter.id}-${new Date(now).getTime()}`,
    channelId: null,
    challenger: { userId: PLAYER_ID, name: playerName || 'You', card: playerCard },
    opponent: { userId: AI_ID, name: chapter.name, card: opponentCard },
    now,
  });
  return { ok: true, chapter, battle, difficulty: chapter.difficulty };
}

// Sanity checks in development and tests: every chapter has a real normal card
// of its tier, and no special or Queen band card can ever be an opponent.
export function storyChapterCard(chapter) {
  return getCard(chapter.cardId);
}

/** True when the chapter data is safe to use as opponents. */
export function validateStoryChapters() {
  const names = new Set();
  const ids = new Set();
  for (const chapter of STORY_CHAPTERS) {
    if (names.has(chapter.name)) return false;
    names.add(chapter.name);
    const card = getCard(chapter.cardId);
    if (!card || ids.has(card.id)) return false;
    ids.add(card.id);
    if (!NORMAL_CARDS.includes(card)) return false;
    if (!RARITIES.includes(card.rarity)) return false;
    if (card.rarity !== chapter.tier) return false;
    if (!Array.isArray(chapter.intro) || chapter.intro.length < 1 || chapter.intro.length > 2) return false;
    if (!chapter.win || typeof chapter.win !== 'string') return false;
    if (!(chapter.reward > 0)) return false;
  }
  return true;
}
