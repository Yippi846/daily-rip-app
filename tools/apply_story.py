#!/usr/bin/env python3
"""Apply the 1.27.0 story mode to main.js, styles.css, sw.js and version files."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def patch(rel, pairs):
    path = ROOT / rel
    s = path.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'{rel}: MISSING {old[:110]!r}')
        s = s.replace(old, new, 1)
    path.write_text(s, encoding='utf-8')
    print('patched', rel)


MAIN = [
    ("import { BINDER_TOTAL, binderSummary } from './binder.js';",
     """import { BINDER_TOTAL, binderSummary } from './binder.js';
import {
  STORY_CHAPTERS,
  STORY_ENDING_LINES,
  STORY_ENDING_TITLE,
  STORY_REWARD_NOTE,
  clearStoryChapter,
  createStoryBattle,
  getStoryChapter,
  isStoryChapterUnlocked,
  isStoryComplete,
  nextStoryChapter,
  normalizeStory,
  storyClearedCount,
} from './story.js';"""),
    ("let battleState = null;\nlet aiTimer = null;",
     "let battleState = null;\nlet storyView = null;\nlet aiTimer = null;"),
    ("""  if (tab === 'battle' && battleState && battleState.resultShown && !battleState.resultOverlayShown) {
    showResultOverlay();
  }""",
     """  if (tab === 'battle' && battleState && battleState.resultShown && !battleState.resultOverlayShown) {
    if (battleState.mode === 'story') showStoryOutcomeOverlay();
    else showResultOverlay();
  }"""),
    ("""function switchTab(nextTab) {
  if (!auth) return;
  tab = nextTab;""",
     """function switchTab(nextTab) {
  if (!auth) return;
  tab = nextTab;
  if (tab !== 'battle' || (battleState && battleState.battle.status !== 'finished')) storyView = null;"""),
    ("""function renderBattleTab() {
  if (battleState && battleState.battle.status === 'active') {
    renderBattleScreen();
  } else if (battleState && battleState.battle.status === 'finished' && !battleState.resultCleared) {
    renderBattleScreen();
  } else {
    renderBattleSetup();
  }
}""",
     """function renderBattleTab() {
  if (battleState && battleState.battle.status === 'active') {
    renderBattleScreen();
  } else if (battleState && battleState.battle.status === 'finished' && !battleState.resultCleared) {
    renderBattleScreen();
  } else if (storyView === 'chapters') {
    renderStoryChapters();
  } else {
    renderBattleSetup();
  }
}

// ---------------------------------------------------------------------------
// Story mode (10 chapters against the computer)
// ---------------------------------------------------------------------------

function storyPanelHtml() {
  const story = normalizeStory(profile.story);
  const cleared = storyClearedCount(story);
  const complete = isStoryComplete(story);
  const next = nextStoryChapter(story);
  if (complete) {
    return `
    <section class="panel story-panel" id="storyPanel">
      <div class="story-top">
        <span class="story-kicker">📖 Story complete</span>
        <span class="story-progress">${cleared} / ${STORY_CHAPTERS.length} cleared</span>
      </div>
      <p class="story-note">Free play is open. Fight random computer foes below for ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip every win.</p>
      <div class="story-buttons">
        <button type="button" class="btn story-btn" data-action="story-free">▶ Free play</button>
        <button type="button" class="btn story-btn ghost" data-action="story-list">Chapters</button>
      </div>
    </section>`;
  }
  return `
    <section class="panel story-panel" id="storyPanel">
      <div class="story-top">
        <span class="story-kicker">📖 Story</span>
        <span class="story-progress">${cleared} / ${STORY_CHAPTERS.length} cleared</span>
      </div>
      <div class="story-next-name">Chapter ${next.id}: ${esc(next.name)}</div>
      <p class="story-note">${esc(RARITY_INFO[next.tier].label)} foe · First clear +${next.reward} 🪙</p>
      <div class="story-buttons">
        <button type="button" class="btn story-btn" data-action="story-open" data-chapter="${next.id}">${cleared === 0 ? 'Start story' : 'Continue story'}</button>
        <button type="button" class="btn story-btn ghost" data-action="story-list">Chapters</button>
      </div>
    </section>`;
}

function renderStoryChapters() {
  const owned = ownedCardsByPower(profile);
  const hero = owned.length ? effectiveCard(profile, owned[0].id) || owned[0] : null;
  const story = normalizeStory(profile.story);
  const cleared = storyClearedCount(story);
  const complete = isStoryComplete(story);
  const rows = STORY_CHAPTERS.map((chapter) => {
    const card = getCard(chapter.cardId);
    const done = story.cleared.includes(chapter.id);
    const unlocked = isStoryChapterUnlocked(story, chapter.id);
    const isNext = !done && unlocked;
    const status = done ? 'Cleared ✓' : isNext ? 'Next fight' : 'Locked 🔒';
    const cls = done ? 'cleared' : isNext ? 'next' : 'locked';
    return `
      <div class="story-chapter ${cls}">
        <img class="story-chapter-art r-${chapter.tier}" src="${esc(card.image)}" alt="" loading="lazy" decoding="async">
        <div class="story-chapter-info">
          <div class="story-chapter-top">
            <span class="story-chapter-num">Chapter ${chapter.id}</span>
            <span class="story-chapter-status">${status}</span>
          </div>
          <div class="story-chapter-name">${esc(chapter.name)}</div>
          <div class="story-chapter-meta"><span class="rarity-text r-${chapter.tier}">${esc(RARITY_INFO[chapter.tier].label)}</span> · uses ${esc(card.name)}</div>
          <div class="story-chapter-reward">${done ? 'Replay for fun' : `First clear: +${chapter.reward} 🪙`}</div>
          ${unlocked
            ? `<button type="button" class="btn story-btn ${isNext ? '' : 'ghost'} story-chapter-btn" data-action="story-open" data-chapter="${chapter.id}">${done ? 'Replay' : 'Read intro'}</button>`
            : '<button type="button" class="btn story-btn story-chapter-btn" disabled>Locked</button>'}
        </div>
      </div>`;
  }).join('');
  view.innerHTML = `
    <div class="battle-top">
      <button type="button" class="btn small ghost" data-action="story-back">← Back</button>
      <div class="bt-title">📖 Story</div>
      <div class="spacer"></div>
      <span class="story-progress">${cleared} / ${STORY_CHAPTERS.length}</span>
    </div>
    <section class="panel story-panel">
      <div class="story-hero">
        ${hero ? `<img class="story-hero-art r-${hero.rarity}" src="${esc(hero.image)}" alt="" decoding="async">` : ''}
        <div class="story-hero-info">
          <span class="story-eyebrow">Your hero</span>
          <span class="story-hero-name">${hero ? esc(hero.name) : 'No cards yet'}</span>
          <span class="story-hero-note">${hero ? 'Your best card fights for you.' : 'Open a free rip first to get a card.'}</span>
        </div>
      </div>
      ${complete ? '<p class="story-note">All 10 chapters are cleared. Free play is open!</p>' : `<p class="story-note">${esc(STORY_REWARD_NOTE)}</p>`}
    </section>
    <section class="panel story-panel story-list">
      ${rows}
    </section>`;
}

function openStoryChapter(chapterId) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return;
  const story = normalizeStory(profile.story);
  if (!isStoryChapterUnlocked(story, chapter.id)) {
    toast('Clear the chapter before this one first.');
    return;
  }
  showStoryIntro(chapter.id);
}

function showStoryIntro(chapterId) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return;
  const story = normalizeStory(profile.story);
  if (!isStoryChapterUnlocked(story, chapter.id)) {
    toast('Clear the chapter before this one first.');
    return;
  }
  const card = getCard(chapter.cardId);
  const owned = ownedCardsByPower(profile);
  const hero = owned.length ? effectiveCard(profile, owned[0].id) || owned[0] : null;
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal">
      <div class="story-eyebrow">Chapter ${chapter.id} of ${STORY_CHAPTERS.length} · ${esc(RARITY_INFO[chapter.tier].label)}</div>
      <div class="story-foe">
        <img class="story-foe-art r-${chapter.tier}" src="${esc(card.image)}" alt="${esc(card.name)}" decoding="async">
        <div class="story-foe-info">
          <div class="story-foe-name">${esc(chapter.name)}</div>
          <div class="story-foe-card">Fights with ${esc(card.name)}</div>
          <div class="story-foe-card">⚔️ ${card.attack} · ❤️ ${card.health}</div>
        </div>
      </div>
      <div class="story-lines">
        ${chapter.intro.map((line) => `<p class="story-line">${esc(line)}</p>`).join('')}
      </div>
      <p class="story-hero-line">Your hero: <b>${hero ? esc(hero.name) : '—'}</b></p>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="story-fight" data-chapter="${chapter.id}">⚔️ Fight!</button>
        <button type="button" class="btn story-btn ghost" data-action="story-skip" data-kind="intro" data-chapter="${chapter.id}">Skip</button>
      </div>
    </div>`;
}

function startStoryBattle(chapterId) {
  clearTimeout(aiTimer);
  const owned = ownedCardsByPower(profile);
  if (owned.length === 0) {
    toast('Open a free rip first to get a card.');
    storyView = null;
    render();
    return;
  }
  const heroBase = owned[0];
  const playerCard = effectiveCard(profile, heroBase.id) || heroBase;
  const plan = createStoryBattle({
    chapterId,
    profile,
    playerCard,
    playerName: profile.name || 'You',
    now: new Date(),
    id: `story-${Number(chapterId) || 0}-${Date.now()}`,
  });
  if (!plan.ok) {
    toast(plan.error === 'locked' ? 'Clear the chapter before this one first.' : 'That did not work. Try again.');
    return;
  }
  battleState = {
    battle: plan.battle,
    mode: 'story',
    chapterId: plan.chapter.id,
    difficulty: plan.difficulty,
    aiPending: false,
    handoff: false,
    resultShown: false,
    resultOverlayShown: false,
    resultCleared: false,
    playerWon: false,
    storyResult: null,
  };
  storyView = null;
  tab = 'battle';
  render();
}

function storyGoFreePlay() {
  clearBattle();
  storyView = null;
  tab = 'battle';
  render();
}

function storyContinue(next) {
  clearBattle();
  storyView = null;
  if (next === 'ending') {
    tab = 'battle';
    render();
    showStoryEndingOverlay();
    return;
  }
  const nextId = Number(next);
  const chapter = getStoryChapter(nextId);
  tab = 'battle';
  render();
  if (chapter && isStoryChapterUnlocked(profile.story, nextId)) showStoryIntro(nextId);
}

function showStoryOutcomeOverlay() {
  const state = battleState;
  if (!state || state.mode !== 'story' || tab !== 'battle') return;
  const { battle, chapterId } = state;
  if (battle.status !== 'finished') return;
  state.resultOverlayShown = true;
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return;
  const card = getCard(chapter.cardId);
  const story = normalizeStory(profile.story);
  const cleared = story.cleared.includes(chapter.id);
  const complete = isStoryComplete(story);
  const next = nextStoryChapter(story);
  if (state.playerWon) {
    const reward = state.storyResult && state.storyResult.firstClear ? state.storyResult.reward : 0;
    const nextTarget = complete ? 'ending' : String(next.id);
    overlay.className = 'overlay story-overlay';
    overlay.innerHTML = `
      <div class="overlay-panel narrow story-modal">
        <div class="story-eyebrow">Chapter ${chapter.id} of ${STORY_CHAPTERS.length} · Cleared ✓</div>
        <div class="result-emoji" aria-hidden="true">🏆</div>
        <div class="result-title">You win!</div>
        <div class="story-foe story-foe-small">
          <img class="story-foe-art r-${chapter.tier}" src="${esc(card.image)}" alt="${esc(card.name)}" decoding="async">
          <div class="story-foe-info">
            <div class="story-foe-name">${esc(chapter.name)}</div>
            <div class="story-foe-card">Chapter ${chapter.id} · ${esc(RARITY_INFO[chapter.tier].label)}</div>
          </div>
        </div>
        <div class="story-lines"><p class="story-line">${esc(chapter.win)}</p></div>
        ${reward > 0
          ? `<div class="result-reward">🎁 First clear: +${reward} 🪙 coins!</div>`
          : '<div class="result-reward">Chapter cleared again<div class="rr-line">Replay battles give no extra coins.</div></div>'}
        <div class="story-actions">
          <button type="button" class="btn story-btn" data-action="story-continue" data-next="${nextTarget}">${complete ? '🌟 See ending' : `Next: Chapter ${next.id}`}</button>
          <button type="button" class="btn story-btn ghost" data-action="story-skip" data-kind="win" data-next="${nextTarget}">Skip</button>
        </div>
      </div>`;
    return;
  }
  const draw = !battle.winner_id;
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal">
      <div class="story-eyebrow">Chapter ${chapter.id} of ${STORY_CHAPTERS.length}</div>
      <div class="result-emoji" aria-hidden="true">${draw ? '🤝' : '💀'}</div>
      <div class="result-title">${draw ? 'Draw!' : `${esc(chapter.name)} wins!`}</div>
      <p class="result-sub">${draw ? 'The battle reached the move limit. Try again!' : `Your card reached 0 HP. ${cleared ? 'You cleared this chapter before. Try again for fun!' : 'Try again. You can beat this foe!'}`}</p>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="story-retry" data-chapter="${chapter.id}">⚔️ Try again</button>
        <button type="button" class="btn story-btn ghost" data-action="story-lose-back">Back to story</button>
      </div>
    </div>`;
}

function showStoryEndingOverlay() {
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal story-ending">
      <div class="story-ending-art" aria-hidden="true">🌅</div>
      <div class="story-eyebrow">Chapter ${STORY_CHAPTERS.length} of ${STORY_CHAPTERS.length} · Cleared ✓</div>
      <div class="result-title">${esc(STORY_ENDING_TITLE)}</div>
      <div class="story-lines">
        ${STORY_ENDING_LINES.map((line) => `<p class="story-line">${esc(line)}</p>`).join('')}
      </div>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="story-free">▶ Enter free play</button>
        <button type="button" class="btn story-btn ghost" data-action="story-skip" data-kind="ending">Skip</button>
      </div>
    </div>`;
}"""),
    ("""  view.innerHTML = `
    <div class="battle-top"><div class="bt-title">⚔️ Battle</div></div>
    <section class="panel stack">""",
     """  view.innerHTML = `
    <div class="battle-top"><div class="bt-title">⚔️ Battle</div></div>
    ${storyPanelHtml()}
    <section class="panel stack">"""),
    ("""  const { battle, mode, aiPending } = battleState;
  const isAi = mode === 'ai';""",
     """  const { battle, mode, aiPending } = battleState;
  const isAi = mode === 'ai' || mode === 'story';"""),
    ("""  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">⚔️ Battle</div>""",
     """  const battleTitle = mode === 'story' && battleState.chapterId ? `📖 Chapter ${battleState.chapterId} · Story` : '⚔️ Battle';
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">${battleTitle}</div>"""),
    ("  if (mode === 'ai' && actor !== PLAYER_ID) return;", "  if ((mode === 'ai' || mode === 'story') && actor !== PLAYER_ID) return;"),
    ("""  if (mode === 'ai' && battle.turn === AI_ID) {
    state.aiPending = true;""",
     """  if ((mode === 'ai' || mode === 'story') && battle.turn === AI_ID) {
    state.aiPending = true;"""),
    ("""        profile = recordBattle(profile, { won, reward: true });
        saveProfile();
        if (won) reportDailyEvent('win_battle', 1);
      }
    }
    renderBattleScreen();
    setTimeout(() => {
      if (battleState !== state) return;
      showResultOverlay();
    }, 650);""",
     """        profile = recordBattle(profile, { won, reward: true });
        saveProfile();
        if (won) reportDailyEvent('win_battle', 1);
      }
    } else if (mode === 'story') {
      const won = battle.winner_id === PLAYER_ID;
      state.playerWon = won;
      if (battle.winner_id) {
        // Story wins count as battle wins, but give only the chapter's first-clear coins (no 25 coins or extra rip).
        profile = recordBattle(profile, { won, reward: false });
        if (won) {
          const result = clearStoryChapter(profile, state.chapterId);
          if (result.ok) {
            profile = result.profile;
            state.storyResult = result;
          }
          reportDailyEvent('win_battle', 1);
        }
        saveProfile();
        updateWallet();
      }
    }
    renderBattleScreen();
    setTimeout(() => {
      if (battleState !== state) return;
      if (mode === 'story') showStoryOutcomeOverlay();
      else showResultOverlay();
    }, 650);"""),
    ("text: battleState.mode === 'ai' ? 'This counts as a loss and resets your win streak.' : 'The battle ends and no one wins.',",
     "text: (battleState.mode === 'ai' || battleState.mode === 'story') ? 'This counts as a loss and resets your win streak.' : 'The battle ends and no one wins.',"),
    ("""          if (state.mode === 'ai') {
            profile = recordBattle(profile, { won: false, reward: false });
            saveProfile();
          }""",
     """          if (state.mode === 'ai' || state.mode === 'story') {
            profile = recordBattle(profile, { won: false, reward: false });
            saveProfile();
          }"""),
    ("""    case 'mode':
      battleSetup.mode = el.dataset.mode;
      renderBattleSetup();
      break;""",
     """    case 'mode':
      battleSetup.mode = el.dataset.mode;
      renderBattleSetup();
      break;
    case 'story-open':
      openStoryChapter(el.dataset.chapter);
      break;
    case 'story-list':
      storyView = 'chapters';
      render();
      break;
    case 'story-back':
      storyView = null;
      render();
      break;
    case 'story-free':
      storyGoFreePlay();
      break;"""),
    ("""        clearBattle();
        if (await resetProgressEverywhere()) {
          toast('Progress reset.');
          render();
        }""",
     """        clearBattle();
        storyView = null;
        if (await resetProgressEverywhere()) {
          toast('Progress reset.');
          render();
        }"""),
    ("""    case 'rematch':
      hideOverlay();
      clearBattle();
      startBattle();
      break;""",
     """    case 'rematch':
      hideOverlay();
      clearBattle();
      startBattle();
      break;
    case 'story-fight':
      hideOverlay();
      startStoryBattle(el.dataset.chapter);
      break;
    case 'story-skip': {
      const kind = el.dataset.kind;
      if (kind === 'intro') {
        const chapterId = el.dataset.chapter;
        hideOverlay();
        startStoryBattle(chapterId);
      } else if (kind === 'win') {
        const next = el.dataset.next;
        hideOverlay();
        storyContinue(next);
      } else {
        hideOverlay();
        storyGoFreePlay();
      }
      break;
    }
    case 'story-continue': {
      const next = el.dataset.next;
      hideOverlay();
      storyContinue(next);
      break;
    }
    case 'story-retry': {
      const chapterId = el.dataset.chapter;
      hideOverlay();
      startStoryBattle(chapterId);
      break;
    }
    case 'story-lose-back':
      hideOverlay();
      storyView = null;
      clearBattle();
      tab = 'battle';
      render();
      break;
    case 'story-free':
      hideOverlay();
      storyGoFreePlay();
      break;"""),
]

STORY_CSS = """
/* ---- 1.27.0: story mode (flat black + yellow #FFD84D buttons) ---- */
.story-panel { background: #000; border-color: #262626; }
.story-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.story-kicker { font-weight: 900; font-size: 15px; color: #FFD84D; text-transform: uppercase; letter-spacing: 0.6px; overflow-wrap: anywhere; }
.story-progress { font-size: 12.5px; font-weight: 700; color: #bdbdbd; white-space: nowrap; }
.story-next-name { font-size: 19px; font-weight: 900; color: #fff; margin-top: 8px; overflow-wrap: anywhere; line-height: 1.25; }
.story-note { color: #bdbdbd; font-size: 13.5px; margin-top: 4px; overflow-wrap: anywhere; }
.story-buttons { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.story-buttons .btn { flex: 1 1 118px; min-width: 0; }
.btn.story-btn { background: #FFD84D; border-color: #FFD84D; color: #000; min-height: 52px; font-weight: 900; border-radius: 14px; padding: 10px 14px; }
.btn.story-btn.ghost { background: transparent; border-color: #3a3a3a; color: #FFD84D; }
.btn.story-btn:disabled { background: #1a1a1a; border-color: #2a2a2a; color: #777; opacity: 1; }
.btn.story-btn:active:not(:disabled) { transform: scale(0.98); }
.overlay.story-overlay { background: rgba(0, 0, 0, 0.92); }
.overlay-panel.story-modal { background: #000; border: 1px solid #2a2a2a; border-radius: 18px; color: #fff; overflow-wrap: anywhere; max-width: 100%; }
.story-eyebrow { font-size: 12px; font-weight: 800; color: #FFD84D; text-transform: uppercase; letter-spacing: 0.8px; text-align: center; margin-bottom: 12px; overflow-wrap: anywhere; }
.story-foe { display: flex; align-items: center; gap: 12px; min-width: 0; margin-bottom: 14px; }
.story-foe-art { width: 74px; height: 74px; flex: 0 0 74px; border-radius: 14px; object-fit: cover; border: 2px solid #FFD84D; background: #111; display: block; }
.story-foe-info { min-width: 0; flex: 1; }
.story-foe-name { font-size: 18px; font-weight: 900; line-height: 1.2; overflow-wrap: anywhere; }
.story-foe-card { font-size: 12.5px; color: #bdbdbd; margin-top: 3px; overflow-wrap: anywhere; }
.story-lines { display: grid; gap: 8px; margin: 9px 0; }
.story-line { font-size: 15px; line-height: 1.4; color: #f2f2f2; overflow-wrap: anywhere; }
.story-hero-line { font-size: 13px; color: #bdbdbd; text-align: center; margin-top: 10px; overflow-wrap: anywhere; }
.story-hero-line b { color: #FFD84D; }
.story-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
.story-actions .btn { width: 100%; }
.story-ending-art { font-size: 56px; text-align: center; line-height: 1; margin-bottom: 6px; }
.story-hero { display: flex; align-items: center; gap: 12px; min-width: 0; margin-bottom: 10px; }
.story-hero-art { width: 58px; height: 58px; flex: 0 0 58px; border-radius: 12px; object-fit: cover; border: 2px solid #FFD84D; background: #111; display: block; }
.story-hero-info { min-width: 0; flex: 1; display: grid; gap: 2px; }
.story-hero-name { font-size: 16px; font-weight: 900; color: #fff; overflow-wrap: anywhere; }
.story-hero-note { font-size: 12.5px; color: #bdbdbd; overflow-wrap: anywhere; }
.story-list { display: grid; gap: 10px; }
.story-chapter { display: flex; gap: 10px; align-items: flex-start; min-width: 0; padding: 10px; border: 1px solid #262626; border-radius: 14px; background: #0b0b0b; }
.story-chapter.next { border-color: #FFD84D; }
.story-chapter.cleared { border-color: #2f5d3a; }
.story-chapter-art { width: 54px; height: 54px; flex: 0 0 54px; border-radius: 10px; object-fit: cover; border: 2px solid #333; background: #111; display: block; }
.story-chapter-info { min-width: 0; flex: 1; display: grid; gap: 3px; }
.story-chapter-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.story-chapter-num { font-size: 11px; font-weight: 800; color: #bdbdbd; text-transform: uppercase; letter-spacing: 0.6px; }
.story-chapter-status { font-size: 11px; font-weight: 800; color: #FFD84D; }
.story-chapter.cleared .story-chapter-status { color: #7ee08f; }
.story-chapter.locked .story-chapter-status { color: #888; }
.story-chapter-name { font-size: 15px; font-weight: 900; color: #fff; overflow-wrap: anywhere; line-height: 1.2; }
.story-chapter-meta, .story-chapter-reward { font-size: 12px; color: #bdbdbd; overflow-wrap: anywhere; }
.btn.story-btn.story-chapter-btn { width: 100%; min-height: 42px; font-size: 14px; margin-top: 4px; padding: 8px 12px; }
.story-chapter.locked { opacity: 0.68; }
@media (max-width: 360px) {
  .story-foe-art { width: 60px; height: 60px; flex-basis: 60px; }
  .story-chapter-art { width: 46px; height: 46px; flex-basis: 46px; }
  .story-next-name { font-size: 17px; }
  .story-foe-name { font-size: 16px; }
  .story-actions .btn { font-size: 15px; min-height: 50px; }
  .overlay-panel.story-modal { padding: 16px 12px; }
  .story-panel { padding: 14px 12px; }
}
"""


def main():
    patch('app/js/main.js', MAIN)
    css_path = ROOT / 'app' / 'styles.css'
    css = css_path.read_text(encoding='utf-8')
    if '1.27.0: story mode' not in css:
        css += STORY_CSS
        css_path.write_text(css, encoding='utf-8')
        print('appended story CSS')

    sw_path = ROOT / 'app' / 'sw.js'
    sw = sw_path.read_text(encoding='utf-8')
    if "const CACHE = 'daily-rip-web-v38';" not in sw:
        raise SystemExit('sw: cache v38 missing')
    sw = sw.replace("const CACHE = 'daily-rip-web-v38';", "const CACHE = 'daily-rip-web-v39';", 1)
    if "  'js/ai.js',\n" in sw and "  'js/story.js',\n" not in sw:
        sw = sw.replace("  'js/ai.js',\n", "  'js/ai.js',\n  'js/story.js',\n", 1)
    sw_path.write_text(sw, encoding='utf-8')
    print('sw.js cache v39 with js/story.js')

    patch('app/version.json', [('"version": "1.26.0"', '"version": "1.27.0"')])
    patch('app/js/version.js', [("export const APP_VERSION = '1.26.0';", "export const APP_VERSION = '1.27.0';")])
    patch('package.json', [('"version": "1.26.0"', '"version": "1.27.0"')])
    patch('android/app/build.gradle', [('versionCode 12600', 'versionCode 12700'), ('versionName "1.26.0"', 'versionName "1.27.0"')])
    pbx = ROOT / 'ios' / 'App' / 'App.xcodeproj' / 'project.pbxproj'
    text = pbx.read_text(encoding='utf-8')
    text = re.sub(r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = 1.27.0;', text)
    text = re.sub(r'CURRENT_PROJECT_VERSION = [^;]+;', 'CURRENT_PROJECT_VERSION = 12700;', text)
    pbx.write_text(text, encoding='utf-8')
    print('version bumped to 1.27.0')


if __name__ == '__main__':
    main()
