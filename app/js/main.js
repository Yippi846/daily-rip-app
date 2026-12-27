// Daily Rip - user interface.
// One codebase for Windows (Electron), iPhone/iPad and Android (Capacitor WebView).
// All rules live in cards.js / game.js / ai.js / profile.js.

import {
  CARDS,
  RARITIES,
  RARITY_INFO,
  SPECIAL_RARITY,
  SPECIAL_CARD_IDS,
  SUSHI_RARITY,
  SUSHI_CARD_ID,
  SUSHI_USERNAME,
  SEASON_REWARD_RARITY,
  SEASON_REWARD_CARD_IDS,
  SEASON_CROWN_CARD_ID,
  BOSS_REWARD_RARITY,
  BOSS_REWARD_CARD_IDS,
  BOSS_CROWN_CARD_ID,
  PACK_SIZE,
  NORMAL_CARD_COUNT,
  getCard,
  isCatalogReady,
  isSpecialCard,
  loadCardCatalog,
} from './cards.js';
import { BATTLE_REWARD, applyAction, canAct, createBattle, dayKey, sideCard } from './game.js';
import { AI_ID, DIFFICULTIES, PLAYER_ID, chooseAiAction, createRematchBattle } from './ai.js';
import {
  availableRips,
  catalogRows,
  collectionRows,
  defaultProfile,
  hasProgress,
  mergeProfiles,
  normalizeProfile,
  openAllRipsForProfile,
  openRipForProfile,
  ownedCardsByPower,
  profileRipStatus,
  recordBattle,
  totalCards,
} from './profile.js';
import {
  MAX_LEVEL,
  UPGRADE_COST,
  EVOLVE_COST,
  EVOLVE_STAGE3_COST,
  EVOLVE_COPIES,
  EVOLVE_STAGE_GAIN,
  EVOLVE_STAGES,
  ASCEND_COST,
  ASCEND_STATS,
  ASCEND_STAGE,
  MAX_STAGE,
  ascendCard,
  cardProgress,
  effectiveCard,
  evolveCard,
  evolvedImage,
  evolvedName,
  loadEvolvedNames,
  upgradeCard,
} from './upgrade.js';
import {
  FUSION_COST,
  NICKNAME_MAX,
  REFINED_ATTACK_BONUS,
  REFINED_HEALTH_BONUS,
  fusionFor,
  fusionPlan,
  fusionsFor,
  nicknameFor,
  setNickname,
} from './fusion.js';
import { STORAGE_KEY, detectStorage } from './storage.js';
import {
  ONLINE_MESSAGES,
  ONLINE_TEAM_SIZE,
  clearOnlineIdentity,
  clearOnlineRoom,
  createOnlineClient,
  isSpecialUsername,
  loadOnlineIdentity,
  loadOnlineRoom,
  normalizeRoomCode,
  saveOnlineIdentity,
  saveOnlineRoom,
} from './online.js';
import {
  AUTH_OFFLINE_MESSAGE,
  clearAuth,
  clearPendingProgress,
  loadAuth,
  loadPendingProgress,
  saveAuth,
  savePendingProgress,
  validatePassword,
} from './auth.js';
import { ANDROID_DOWNLOAD_URL, APP_VERSION, RELEASES_URL, UPDATE_MANIFEST_URL } from './version.js';
import { evaluateUpdate, formatBytes } from './updater.js';
import {
  STREAK_BASE_COINS,
  STREAK_DAY7_COINS,
  STREAK_DAY30_COINS,
  streakLabel,
} from './daily.js';
import {
  SHOP_BULK_SIZES,
  SHOP_EXTRA_RIP_COST,
  SHOP_PACKS,
  SHOP_VARIANTS,
  bestShopCard,
  getShopPack,
  getShopVariant,
  groupShopCards,
  normalizeVariantStyle,
  packOddsText,
  shopBulkCost,
  shopBulkDiscount,
  variantRank,
} from './shop.js';
import { LEADERBOARD_BOARDS } from './leaderboard.js';
import {
  seasonEndsText,
  seasonForTime,
  seasonLabel,
  seasonRewardPlaceLabel,
  SEASON_REWARD_CARD_NAME,
} from './seasons.js';
import {
  BOSS_EXTRA_TRY_MAX,
  BOSS_FREE_TRIES,
  BOSS_REWARD_CARD_NAME,
  BOSS_TEAM_SIZE,
} from './boss.js';
import { BINDER_TOTAL, binderLayout, binderSummary, binderWindowRange } from './binder.js';
import {
  CODEX_ENTRIES,
  STORY_ACTS,
  STORY_CHAPTERS,
  STORY_CHARACTERS,
  STORY_ENDING_TITLE,
  STORY_REWARD_NOTE,
  STORY_TWIST_CHAPTER,
  chapterCodexIds,
  clearStoryChapter,
  codexRows,
  createStoryBattle,
  getStoryAct,
  getStoryChapter,
  isStoryChapterUnlocked,
  isStoryComplete,
  nextStoryChapter,
  normalizeStory,
  setStoryChoice,
  storyClearedCount,
  storyEnding,
} from './story.js';
import { ACHIEVEMENTS, achievementRows, earnedMap, formatEarnedDate } from './achievements.js';
import {
  fxActive,
  isBigHit,
  isHighTier,
  loadEffectsEnabled,
  motionReduced,
  playBossAttackFx,
  playBossBanner,
  playBossHitFx,
  playBossHpFlash,
  playBossRoarFx,
  playCardRevealFx,
  playCoinPop,
  playFlourishFx,
  playFusionFx,
  playHitFx,
  playScreenShake,
  playUpgradeFx,
  saveEffectsEnabled,
  setEffectsEnabled,
  storyChapterTitleHtml,
} from './vfx.js';
import { playRevealSound, playSound, playTap, setSoundEnabled, unlockSound, warmCoreSounds } from './sfx.js';
import { isNavMenuActive } from './nav.js';
import { binderGlowClass } from './glow.js';
import { initMotionPause } from './motion.js';

const PVP_P2 = 'p2';

const storage = detectStorage();
let effectsOn = loadEffectsEnabled(storage);
setEffectsEnabled(effectsOn);
let lastWalletCoins = null;
function applyEffectsState() {
  setEffectsEnabled(effectsOn);
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.toggle('effects-off', !effectsOn);
  }
}
function toggleEffects(enabled) {
  effectsOn = Boolean(enabled);
  saveEffectsEnabled(storage, effectsOn);
  applyEffectsState();
  toast(effectsOn ? 'Effects on.' : 'Effects off.');
  if (tab === 'profile') renderProfile();
}
let profile = loadProfile();
let soundOn = profile.sound !== false;
setSoundEnabled(soundOn);
function syncSoundFromProfile() {
  const next = profile.sound !== false;
  if (next !== soundOn) {
    soundOn = next;
    setSoundEnabled(soundOn);
  }
}
function toggleSound(enabled) {
  soundOn = Boolean(enabled);
  setSoundEnabled(soundOn);
  profile = normalizeProfile({ ...profile, sound: soundOn });
  saveProfile();
  if (soundOn) {
    unlockSound();
    playSound('coin');
  }
  toast(soundOn ? 'Sound on.' : 'Sound off.');
  if (tab === 'profile') renderProfile();
}
let tab = 'home';

// Account gate: nobody can play until signed in. Only the username and the
// session token are kept on the device, never the password.
let auth = loadAuth(storage);
let accountLocked = null;
let ripClaimBusy = false;
let legacyName = null;
let authForm = { mode: 'signin', name: '', password: '', error: '', busy: false };
let passwordForm = { open: false, current: '', next: '', error: '', busy: false };
if (!auth) {
  const oldIdentity = loadOnlineIdentity(storage);
  if (oldIdentity) {
    legacyName = oldIdentity.username;
    authForm.name = oldIdentity.username;
  }
}
let collectionState = { query: '', rarity: 'all', owned: 'all', stage: 'all', evolved: 'all' };
// Windowed binder: only the grid rows near the screen are in the DOM (1.39.0).
// binderView caches the current filtered rows, the measured row height and the
// rows already on screen. tallRows holds rows taller than the common height
// (a nickname or a long name adds a line), keyed by row number.
let binderView = {
  summary: null,
  cols: 2,
  gap: 8,
  baseH: 209.5,
  width: -1,
  startRow: -1,
  endRow: -1,
  tallRows: new Map(),
  raf: 0,
  // 1.40.0: rows and tiles are reused while scrolling instead of rebuilt.
  rows: new Map(),
  pool: [],
  topPad: null,
  bottomPad: null,
  idleTimer: 0,
  // 1.41.0: during a scroll only cheap row swaps run. Layout reads and card
  // pictures wait for the short idle pause, so a bottom bar tap is never queued
  // behind image decodes or a forced layout.
  scrolling: false,
  forcePass: false,
  gridWidth: -1,
  gridTop: 0,
  layout: null,
  viewTop: 0,
  viewportHeight: 0,
  totalRows: 0,
};
let battleSetup = { mode: 'ai', difficulty: 'normal', p1CardId: null, p2CardId: null };
let battleState = null;
let storyView = null;
let storyScene = null;
let codexCategory = 'all';
let aiTimer = null;
let revealState = null;
let pendingConfirm = null;
let homeFreeState = null;
let updateCheck = { status: 'idle', version: null, notes: [], manifest: null, asset: null, error: null };
let updateFlow = null;
let updateOffProgress = null;

// Online play state (see online.js for the server address and messages).
const onlineClient = createOnlineClient();
let onlineIdentity = auth ? saveOnlineIdentity(storage, auth.username) : loadOnlineIdentity(storage);
let onlinePollTimer = null;
let onlinePollBusy = false;
let onlineReplayTimer = null;
const online = {
  screen: 'loading', // loading | offline | username | menu | join | waiting | picking | battle | result | closed
  checked: false,
  username: onlineIdentity ? onlineIdentity.username : null,
  draftName: onlineIdentity ? onlineIdentity.username : '',
  nameError: '',
  error: '',
  joinCode: '',
  joinError: '',
  code: null,
  token: null,
  role: null,
  state: null,
  pickKey: '',
  teamDraft: [],
  draftRoom: '',
  teamError: '',
  teamBusy: false,
  reconnecting: false,
  failCount: 0,
  replayStarted: false,
  battleStep: -1,
  current: null,
  logLines: [],
  rewardHandled: false,
  resultReward: false,
  resultOffline: false,
  closeTitle: '',
  closeMessage: '',
  isPublic: false,
  invitedName: null,
  friendDraft: '',
  friendError: '',
  social: {
    friends: [],
    invites: [],
    lobbies: [],
    trades: { incoming: [], outgoing: [] },
    gifts: { received: [], sent: [] },
    loaded: false,
    busy: false,
  },
  gift: null,
  trade: null,
};
let socialPollTimer = null;

// Daily quests and login streak (saved to the account on the online service).
const daily = {
  loaded: false,
  day: null,
  quests: [],
  streak: { count: 0, lastDay: null, today: false },
  busy: false,
  error: '',
};
let dailyAnnounceDone = false;
let dailyDayCheck = null;

// Achievements come from the server save. The device save does not hold them.
const achievements = { loaded: false, earned: [] };
function applyAchievements(rows) {
  const next = [...earnedMap(rows).entries()]
    .map(([id, earnedAt]) => ({ id, earnedAt }))
    .sort((a, b) => a.earnedAt - b.earnedAt);
  const changed = JSON.stringify(next) !== JSON.stringify(achievements.earned);
  achievements.loaded = true;
  achievements.earned = next;
  return changed;
}

// Coin shop state.
let shopBusy = false;
let shopError = '';
let shopReveal = null;
let shopSeq = 0;
// Fusion screen state: two picked cards, active slot and the last result.
let fusionBusy = false;
let fusionError = '';
let fusionPick = { first: '', second: '', slot: 'first' };
let fusionReveal = null;
function newPurchaseId(prefix) {
  shopSeq += 1;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}_${shopSeq}`;
}

// Leaderboard state. The server builds the numbers from the account saves.
const leaderboard = {
  loaded: false,
  loading: false,
  error: '',
  data: null,
  board: 'wins',
  scope: 'season', // 'season' or 'alltime'
};

// Weekly boss state. One shared boss per UTC week; the server checks every fight.
const boss = {
  loaded: false,
  loading: false,
  error: '',
  data: null,
  screen: 'view', // view | pick | replay | result
  draft: [],
  teamError: '',
  busy: false,
  battle: null,
  battleStep: -1,
  current: null,
  prevPlayers: null,
  logLines: [],
  timer: null,
  result: null,
  startBossHp: 0,
};

const view = document.getElementById('view');
const overlay = document.getElementById('overlay');
const nav = document.getElementById('nav');
const navSheet = document.getElementById('navSheet');
const toastEl = document.getElementById('toast');

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function loadProfile() {
  try {
    return normalizeProfile(JSON.parse(storage.getItem(STORAGE_KEY)));
  } catch {
    return defaultProfile();
  }
}

// Progress sync: the device save is always written first, so offline play is
// safe. A copy is sent to the signed-in account, which merges it with what the
// account already has and sends the merged save back.
let profileRev = 0;
let progressDirty = false;
let progressSyncBusy = false;
let progressSyncTimer = null;
let progressRetryTimer = null;
let syncState = 'idle';
let syncOfflineNotified = false;

function syncStatusText() {
  if (syncState === 'saving') return 'Saving progress…';
  if (syncState === 'offline') {
    return 'Offline. Progress is saved on this device and will sync to your account when you are back online.';
  }
  return 'Progress is saved to your account.';
}

function setSyncState(state) {
  syncState = state;
  const el = document.getElementById('syncStatus');
  if (el) el.textContent = syncStatusText();
}

function clearProgressTimers() {
  clearTimeout(progressSyncTimer);
  clearTimeout(progressRetryTimer);
  progressSyncTimer = null;
  progressRetryTimer = null;
}

function scheduleProgressSync(delay = 1200) {
  if (!auth) return;
  progressDirty = true;
  clearTimeout(progressSyncTimer);
  progressSyncTimer = setTimeout(() => {
    progressSyncTimer = null;
    syncProgress();
  }, delay);
}

function refreshAfterSync() {
  if (!auth) return;
  const overlayOpen = overlay && !overlay.classList.contains('hidden');
  const battleActive = battleState && battleState.battle && battleState.battle.status === 'active';
  if (!overlayOpen && !battleActive) render();
  else updateWallet();
}

async function syncProgress({ quiet = false } = {}) {
  if (!auth) return false;
  clearTimeout(progressSyncTimer);
  progressSyncTimer = null;
  if (progressSyncBusy) {
    progressDirty = true;
    return false;
  }
  clearTimeout(progressRetryTimer);
  progressRetryTimer = null;
  progressSyncBusy = true;
  const token = auth.token;
  const revAtStart = profileRev;
  const snapshot = JSON.parse(JSON.stringify(profile));
  if (!quiet) setSyncState('saving');
  let result = null;
  try {
    result = await onlineClient.saveProgress(token, snapshot);
  } catch {
    result = null;
  }
  progressSyncBusy = false;
  if (!auth || auth.token !== token) return false;
  if (result && result.ok && result.progress) {
    const merged = mergeProfiles(profile, result.progress);
    const changed = JSON.stringify(merged) !== JSON.stringify(profile);
    const achievementsChanged = Array.isArray(result.achievements)
      ? applyAchievements(result.achievements)
      : false;
    if (changed) {
      profile = merged;
      syncSoundFromProfile();
      profileRev += 1;
      storage.setItem(STORAGE_KEY, JSON.stringify(profile));
    }
    if (Array.isArray(result.newAchievements) && result.newAchievements.length > 0) {
      const first = ACHIEVEMENTS.find((item) => item.id === result.newAchievements[0]);
      if (first) toast(`🏅 Achievement earned: ${first.name}`);
    }
    if (changed || achievementsChanged) refreshAfterSync();
    const again = progressDirty || profileRev !== revAtStart;
    progressDirty = false;
    syncOfflineNotified = false;
    setSyncState('saved');
    if (again) scheduleProgressSync(300);
    return true;
  }
  if (result && result.error === 'bad_session') {
    handleBadSession(token);
    return false;
  }
  if (result && result.error === 'account_locked') {
    enterLockedState(auth.username);
    return false;
  }
  // Offline or a server problem. The local save is safe; try again later.
  setSyncState('offline');
  if (!syncOfflineNotified) {
    syncOfflineNotified = true;
    toast('Saved on this device. It will sync when you are online.');
  }
  progressDirty = true;
  progressRetryTimer = setTimeout(() => {
    progressRetryTimer = null;
    if (auth) syncProgress();
  }, 15000);
  return false;
}

async function resetProgressEverywhere() {
  if (!auth) return false;
  clearProgressTimers();
  const token = auth.token;
  const username = auth.username;
  const empty = defaultProfile();
  let result = null;
  try {
    result = await onlineClient.saveProgress(token, empty, { reset: true });
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return false;
  if (!result || !result.ok || !result.progress) {
    if (result && result.error === 'bad_session') handleBadSession(token);
    else toast('Reset needs internet. Connect and try again.');
    return false;
  }
  profile = normalizeProfile(result.progress);
  syncSoundFromProfile();
  if (Array.isArray(result.achievements)) applyAchievements(result.achievements);
  profileRev += 1;
  storage.setItem(STORAGE_KEY, JSON.stringify(profile));
  clearPendingProgress(storage, username);
  progressDirty = false;
  updateWallet();
  setSyncState('saved');
  return true;
}

function saveProfile() {
  profileRev += 1;
  storage.setItem(STORAGE_KEY, JSON.stringify(profile));
  updateWallet();
  scheduleProgressSync();
}

function updateWallet() {
  if (lastWalletCoins !== null && profile.coins !== lastWalletCoins) {
    playCoinPop(profile.coins - lastWalletCoins);
    playSound(profile.coins - lastWalletCoins > 0 ? 'coin' : 'spend');
  }
  lastWalletCoins = profile.coins;
  const coins = document.getElementById('coinValue');
  const rips = document.getElementById('ripValue');
  if (coins) coins.textContent = String(profile.coins);
  if (rips) rips.textContent = String(profile.extraRips);
}

// ---------------------------------------------------------------------------
// Daily quests and login streak
// ---------------------------------------------------------------------------

function applyDailyResult(result) {
  if (!result || !result.ok) return false;
  daily.loaded = true;
  daily.day = result.day || daily.day;
  daily.quests = Array.isArray(result.quests) ? result.quests : daily.quests;
  if (result.streak) {
    daily.streak = {
      count: Number(result.streak.count) || 0,
      lastDay: result.streak.lastDay || null,
      today: Boolean(result.streak.today),
    };
  }
  return true;
}

function applyServerProgress(serverProgress) {
  if (!serverProgress) return;
  const merged = mergeProfiles(profile, serverProgress);
  if (JSON.stringify(merged) !== JSON.stringify(profile)) {
    profile = merged;
    syncSoundFromProfile();
    profileRev += 1;
    storage.setItem(STORAGE_KEY, JSON.stringify(profile));
    updateWallet();
  }
}

async function syncDaily({ visit = false, announce = false } = {}) {
  if (!auth || !auth.token) return false;
  const token = auth.token;
  let result = null;
  try {
    result = visit ? await onlineClient.visitDaily(token) : await onlineClient.getDaily(token);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') handleBadSession(token);
    else if (result && result.error === 'account_locked') enterLockedState(auth.username);
    return false;
  }
  applyDailyResult(result);
  if (visit) {
    if (result.progress) applyServerProgress(result.progress);
    if (announce && !dailyAnnounceDone) {
      dailyAnnounceDone = true;
      if (result.bonus > 0) toast(`🔥 ${streakLabel(daily.streak.count)}! +${result.bonus} coins`);
    }
  }
  updateDailyDom();
  return true;
}

async function reportDailyEvent(event, count = 1) {
  if (!auth || !auth.token) return;
  const token = auth.token;
  let result = null;
  try {
    result = await onlineClient.dailyEvent(token, event, count);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  if (result && result.ok) {
    const wasDone = new Set(daily.quests.filter((q) => q.done).map((q) => q.id));
    applyDailyResult(result);
    const newlyDone = daily.quests.find((q) => q.done && !q.claimed && !wasDone.has(q.id));
    if (newlyDone) toast(`Quest done: ${newlyDone.title}. Claim your coins.`);
    updateDailyDom();
  } else if (result && result.error === 'bad_session') {
    handleBadSession(token);
  } else if (result && result.error === 'account_locked') {
    enterLockedState(auth.username);
  }
}

async function claimDailyQuest(questId) {
  if (!auth || !auth.token || daily.busy) return;
  daily.busy = true;
  daily.error = '';
  updateDailyDom();
  const token = auth.token;
  let result = null;
  try {
    result = await onlineClient.claimDailyQuest(token, questId);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  daily.busy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (result && result.error === 'account_locked') {
      enterLockedState(auth.username);
      return;
    }
    daily.error = (result && result.message) || ONLINE_MESSAGES.server_error;
    toast(daily.error);
    updateDailyDom();
    return;
  }
  applyDailyResult(result);
  if (result.progress) applyServerProgress(result.progress);
  daily.error = '';
  toast(`Quest done! +${result.reward} coins`);
  updateDailyDom();
  if (tab === 'quests') renderQuests();
}

function homeStreakHtml() {
  if (!daily.loaded) return '';
  const ready = daily.quests.filter((q) => q.done && !q.claimed).length;
  const done = daily.quests.filter((q) => q.claimed).length;
  const questText =
    ready > 0
      ? `${ready} quest${ready === 1 ? '' : 's'} ready to claim`
      : `${done} of ${daily.quests.length} quests done`;
  return `
    <div class="daily-home">
      <span class="streak-chip">🔥 ${esc(streakLabel(daily.streak.count))}</span>
      <button type="button" class="btn small ghost" data-action="goto" data-tab="quests">🎯 ${esc(questText)}</button>
    </div>`;
}

function questsPanelHtml() {
  if (!daily.loaded) {
    return `
      <section class="panel stack">
        <div class="section-title">🎯 Daily quests</div>
        <p class="muted social-empty">Loading today's quests…</p>
      </section>`;
  }
  const count = daily.streak.count;
  const rows = daily.quests
    .map((quest) => {
      const pct = Math.round((quest.progress / quest.target) * 100);
      let action;
      if (quest.claimed) action = `<span class="quest-claimed">Claimed ✓</span>`;
      else if (quest.done) {
        action = `<button type="button" class="btn small primary" data-action="quest-claim" data-quest="${esc(quest.id)}" ${daily.busy ? 'disabled' : ''}>Claim ${quest.reward} 🪙</button>`;
      } else action = `<span class="quest-reward">${quest.reward} 🪙</span>`;
      return `
        <div class="quest-row ${quest.done ? 'is-done' : ''}">
          <div class="quest-main">
            <div class="quest-title">${esc(quest.title)}</div>
            <div class="quest-bar"><span style="width:${pct}%"></span></div>
          </div>
          <div class="quest-progress">${quest.progress} / ${quest.target}</div>
          <div class="quest-action">${action}</div>
        </div>`;
    })
    .join('');
  return `
    <section class="panel stack">
      <div class="section-title">🔥 ${esc(streakLabel(count))}</div>
      <p class="streak-line">You get ${STREAK_BASE_COINS} coins each day. Day 7 gives ${STREAK_DAY7_COINS} coins. Day 30 gives ${STREAK_DAY30_COINS} coins. Miss a day and the streak starts again at 1.</p>
    </section>
    <section class="panel stack">
      <div class="section-title">🎯 Daily quests</div>
      <p class="muted" style="font-size:13px">Three small quests each day. They reset at 00:00 UTC, the same time as the free rip.</p>
      ${daily.error ? `<p class="online-error">${esc(daily.error)}</p>` : ''}
      <div class="quest-list">${rows}</div>
    </section>`;
}

function updateDailyDom() {
  const streakEl = document.getElementById('homeStreak');
  if (streakEl) streakEl.innerHTML = homeStreakHtml();
  const questsEl = document.getElementById('questsPanel');
  if (questsEl) questsEl.innerHTML = questsPanelHtml();
  const topEl = document.getElementById('questsStreakChip');
  if (topEl) topEl.textContent = `🔥 ${streakLabel(daily.streak.count)}`;
}

function renderQuests() {
  view.innerHTML = `
    <div class="battle-top"><div class="bt-title">🎯 Daily quests</div><div class="spacer"></div><span class="chip" id="questsStreakChip">🔥 ${esc(streakLabel(daily.streak.count))}</span></div>
    <div id="questsPanel">${questsPanelHtml()}</div>`;
  if (auth && (!daily.loaded || daily.day !== dayKey(new Date()))) {
    syncDaily({ visit: true, announce: true });
  }
}

let toastTimer = null;
function toast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

function msUntilReset(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return next - now.getTime();
}

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

const rarityLabel = (rarity) => RARITY_INFO[rarity].label;
const FREE_RARITIES = RARITIES.filter((rarity) => RARITY_INFO[rarity].weight > 0);

// Large numbers (band cards: 3939) get a smaller font class, never a rounded value.
const bigNum = (...values) => values.some((value) => Number(value) >= 1000);
const moveIcon = (move) => move.icon || (move.type === 'strike' ? '🗡️' : '💜');
const moveSummary = (move, card, boost = 0) => {
  if (move.type === 'heal-foe') return `Heals the opponent by ${move.heal} HP`;
  if (move.type === 'strike') return `Deal ${card.attack + (Number(move.bonus) || 0) + boost} damage`;
  return `Boost +${move.boost} · Heal ${move.heal}`;
};

// The Sushi loser card really has attack -99 and health 0.1, but it must LOOK
// overpowered on screen. These helpers hide the real numbers in the UI only.
const isLoserCard = (card) => Boolean(card) && card.rarity === SUSHI_RARITY;
const shownAttack = (card) => (isLoserCard(card) ? 9999 : card.attack);
const shownHealth = (card) => (isLoserCard(card) ? 9999 : card.health);
const shownName = (card) => (isLoserCard(card) ? 'Sushi the Loser 🤡 LOSER LOSER' : card.name);
const formLabel = (level = 1, stage = 1) => {
  const s = Number(stage) || 1;
  if (s === ASCEND_STAGE) return `Lv ${Number(level) || 1} ✦ Ascended`;
  return `Lv ${Number(level) || 1}${s > 1 ? ` ★ Evolved · Stage ${s}` : ''}`;
};
const hasForm = (card) =>
  Boolean(card) && ((Number(card.level) || 1) > 1 || Number(card.stage) > 1 || card.evolved === true || card.ascended === true);
const isAscendedCard = (card) => Boolean(card) && (card.ascended === true || Number(card.stage) === ASCEND_STAGE);
const tradeStageLabel = (stage) => (Number(stage) === ASCEND_STAGE ? '✦ Ascended' : `Stage ${Number(stage) || 1}`);
function displayCard(cardId) {
  const base = getCard(cardId);
  if (!base) return effectiveCard(profile, cardId) || undefined;
  if (!((profile.collection[cardId] ?? 0) > 0)) return base;
  return effectiveCard(profile, cardId) || base;
}
// Nickname shown next to a card name (screen only; the real name never changes).
function nickHtml(nickname) {
  return nickname ? ` <span class="nick-inline">“${esc(nickname)}”</span>` : '';
}
function fusionErrorText(error) {
  const map = {
    need_two_cards: 'Pick two cards to fuse.',
    cannot_fuse_fused: 'A fused card cannot be fused again.',
    cannot_fuse_special: 'Special cards cannot be fused.',
    need_two_copies: 'You need 2 copies of the same card to fuse it with itself.',
    card_not_owned: 'You do not have that card any more.',
    need_max_level: 'Both cards must be level 5 to fuse.',
    not_enough_coins: 'Not enough coins.',
    bad_fusion: 'That fusion is not valid.',
    unknown_card: 'That card is not in the card list.',
    purchase_used: 'This fusion was already done.',
  };
  return map[error] || 'That fusion did not work. Try again.';
}
function upgradeErrorText(result) {
  if (!result) return 'That did not work. Try again.';
  if (result.error === 'not_enough_coins') {
    return `Not enough coins. Need ${Math.max(0, (result.cost || 0) - profile.coins)} more.`;
  }
  if (result.error === 'not_enough_copies') {
    const need = Math.max(1, result.needed || (result.ascend ? 3 : EVOLVE_COPIES) - (result.copies || 0));
    const total = result.ascend ? 3 : EVOLVE_COPIES;
    const verb = result.ascend ? 'ascend' : 'evolve';
    return `Need ${need} more ${need === 1 ? 'copy' : 'copies'} of this card to ${verb}. You have ${result.copies || 0} of ${total}.`;
  }
  if (result.error === 'not_stage3') return 'Ascend needs a Stage 3 card. Evolve it to Stage 3 first.';
  if (result.error === 'max_level') return `This card is already at level ${MAX_LEVEL}.`;
  if (result.error === 'max_stage' || result.error === 'already_evolved') {
    return `This card is already at its final stage (Stage ${MAX_STAGE}: Ascended).`;
  }
  if (result.error === 'cannot_upgrade' || result.error === 'cannot_evolve' || result.error === 'cannot_ascend') {
    return 'This card cannot be upgraded, evolved or ascended.';
  }
  return 'That did not work. Try again.';
}

// One place for the Upgrade, Evolve and Ascend buttons, in the card detail overlay.
function runUpgradeAction(action, cardId) {
  const result =
    action === 'upgrade'
      ? upgradeCard(profile, cardId)
      : action === 'ascend'
        ? ascendCard(profile, cardId)
        : evolveCard(profile, cardId);
  if (!result.ok) {
    toast(upgradeErrorText(result));
    return;
  }
  profile = result.profile;
  saveProfile();
  if (action === 'upgrade') {
    reportDailyEvent('upgrade', 1);
    toast(`⬆️ Upgraded to level ${result.level}!`);
  } else if (action === 'ascend') {
    reportDailyEvent('upgrade', 1);
    toast(`✦ Ascended into ${result.name}!`);
  } else toast(`★ Evolved into ${result.name} (Stage ${result.stage})!`);
  render();
  openCardDetail(cardId);
  if (action === 'evolve' || action === 'ascend') {
    const changedCard = typeof overlay.querySelector === 'function' ? overlay.querySelector('.detail-card .card-face') : null;
    playUpgradeFx(changedCard, action);
    playSound(action === 'ascend' ? 'ascend' : 'evolve');
  } else {
    playSound('coin');
  }
}

// ---------------------------------------------------------------------------
// Reusable HTML
// ---------------------------------------------------------------------------

function cardFaceHtml(card, { isNew = false, variant = null, nickname = '' } = {}) {
  const ability = card.ability;
  const secondAbility = card.secondAbility;
  const loser = isLoserCard(card);
  const style = normalizeVariantStyle(variant);
  const ascended = isAscendedCard(card);
  const seasonCard = card.id === SEASON_CROWN_CARD_ID;
  const bossCard = card.id === BOSS_CROWN_CARD_ID;
  const fused = Boolean(card.fused);
  const refined = Boolean(card.refined);
  const marker = hasForm(card) ? `<span class="badge lvl cf-lvl">${formLabel(card.level, card.stage)}</span>` : '';
  const loserTag = loser ? '<span class="badge new cf-new">🤡 LOSER</span>' : '';
  const ascendedTag = ascended ? '<span class="badge ascended-badge cf-ascended">✦ ASCENDED</span>' : '';
  const seasonTag = seasonCard ? '<span class="badge season-badge cf-season">🏆 TOP 3</span>' : '';
  const bossTag = bossCard ? '<span class="badge boss-badge cf-boss">👑 BOSS WINNER</span>' : '';
  const fusedTag = refined
    ? '<span class="badge refined-badge cf-refined">✦ REFINED</span>'
    : fused
      ? '<span class="badge fused-badge cf-fused">🧬 FUSED</span>'
      : '';
  const nick = nickname ? `<div class="cf-nick">“${esc(nickname)}”</div>` : '';
  const abilityLine = secondAbility
    ? `<b>${esc(ability.name)}</b>: ${esc(ability.text)}<br><b>${esc(secondAbility.name)}</b>: ${esc(secondAbility.text)}`
    : `<b>${esc(ability.name)}</b>: ${esc(ability.text)}`;
  return `
    <div class="card-face r-${card.rarity} ${card.evolved ? 'evolved' : ''} ${ascended ? 'ascended' : ''} ${loser ? 'loser-card' : ''} ${seasonCard ? 'season-card' : ''} ${bossCard ? 'boss-card' : ''} ${fused ? 'fused-card' : ''} ${style ? `v-${style}` : ''}">
      ${isNew ? '<span class="badge new cf-new">NEW!</span>' : ''}
      ${loserTag}
      ${ascendedTag}
      ${seasonTag}
      ${bossTag}
      ${fusedTag}
      ${marker}
      <div class="cf-art"><img src="${esc(card.image)}" alt="${esc(card.name)}" loading="lazy" decoding="async"></div>
      <div class="cf-name">${esc(loser ? shownName(card) : card.name)} ${loser ? '🤡🤡🤡' : ''}</div>
      ${nick}
      <div class="cf-rarity">${rarityLabel(card.rarity)}${loser ? ' · loser' : ''}</div>
      <div class="cf-stats ${bigNum(shownAttack(card), shownHealth(card)) ? 'big-num' : ''} ${loser ? 'fake-stats' : ''}"><span>⚔️ ${shownAttack(card)}</span><span>❤️ ${shownHealth(card)}</span></div>
      <div class="cf-ability">${abilityLine}${loser ? ' loser loser loser' : ''}</div>
    </div>`;
}

function pickCardHtml(card, attrs = '', nickname = '', tag = '') {
  const loser = isLoserCard(card);
  const ascended = isAscendedCard(card);
  const seasonCard = card.id === SEASON_CROWN_CARD_ID;
  const bossCard = card.id === BOSS_CROWN_CARD_ID;
  const fused = Boolean(card.fused);
  const refined = Boolean(card.refined);
  return `
          <button type="button" class="pick-card r-${card.rarity} ${card.evolved ? 'evolved' : ''} ${ascended ? 'ascended' : ''} ${loser ? 'loser-card' : ''} ${seasonCard ? 'season-card' : ''} ${bossCard ? 'boss-card' : ''} ${fused ? 'fused-card' : ''} ${attrs.includes('selected') ? 'selected' : ''}" ${attrs}>
            ${tag ? `<span class="pc-tag">${esc(tag)}</span>` : ''}
            <img class="pc-art" src="${esc(card.image)}" alt="" loading="lazy" decoding="async">
            <span class="pc-name">${esc(loser ? shownName(card) : card.name)}</span>
            ${nickname ? `<span class="pc-nick">“${esc(nickname)}”</span>` : ''}
            ${seasonCard ? '<span class="pc-level season-pill">🏆 TOP 3</span>' : ''}
            ${bossCard ? '<span class="pc-level boss-pill">👑 TOP 1</span>' : ''}
            ${ascended ? '<span class="pc-level ascended-pill">✦ ASCENDED</span>' : ''}
            ${refined ? '<span class="pc-level fused-pill">✦ REFINED</span>' : fused ? '<span class="pc-level fused-pill">🧬 FUSED</span>' : ''}
            ${hasForm(card) ? `<span class="pc-level">${formLabel(card.level, card.stage)}</span>` : ''}
            <span class="pc-stats ${bigNum(shownAttack(card), shownHealth(card)) ? 'big-num' : ''} ${loser ? 'fake-stats' : ''}">⚔️ ${shownAttack(card)} · ❤️ ${shownHealth(card)}</span>
          </button>`;
}

function pickerHtml(title, side, selectedId) {
  const owned = ownedCardsByPower(profile).map((card) => effectiveCard(profile, card.id) || card);
  return `
    <div class="pick-col">
      <h3>${title}</h3>
      <div class="pick-grid">
        ${owned
          .map((card) => pickCardHtml(card, `data-action="pick" data-side="${side}" data-card="${card.id}" ${card.id === selectedId ? 'selected' : ''}`, nicknameFor(profile, card.id)))
          .join('')}
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Navigation + main render
// ---------------------------------------------------------------------------

async function switchTab(nextTab) {
  if (!auth) return;
  if (nextTab !== 'home' && !isCatalogReady()) {
    // The card list loads in the background after the first screen. If a tab
    // needs it before it is ready, show a short note and wait.
    view.innerHTML = `<section class="panel"><p class="muted" id="catalogLoading">Loading cards…</p></section>`;
    try {
      await loadCardCatalog();
    } catch {
      // Offline with no saved list: render anyway so Home and Profile work.
    }
    if (!auth || accountLocked) return;
  }
  tab = nextTab;
  if (tab !== 'battle' || (battleState && battleState.battle.status !== 'finished')) storyView = null;
  if (tab !== 'online') {
    stopOnlinePoll();
    stopSocialPoll();
    clearTimeout(onlineReplayTimer);
    onlineReplayTimer = null;
  }
  if (tab !== 'boss') {
    if (boss.timer) {
      clearTimeout(boss.timer);
      boss.timer = null;
    }
    if (boss.screen === 'replay') boss.screen = 'result';
    if (boss.screen === 'pick') boss.screen = 'view';
  }
  render();
  if (tab === 'battle' && battleState && battleState.resultShown && !battleState.resultOverlayShown) {
    if (battleState.mode === 'story') showStoryOutcomeOverlay();
    else showResultOverlay();
  }
  if (tab === 'leaderboard') loadLeaderboard();
  if (tab === 'boss') loadBoss();
  if (tab === 'online') {
    if (!online.checked) {
      online.checked = true;
      enterOnline();
    } else if (online.code && online.token && ['waiting', 'picking'].includes(online.screen)) {
      startOnlinePoll();
    } else if (online.screen === 'battle' && online.replayStarted && !onlineReplayTimer) {
      onlineReplayTimer = setTimeout(playOnlineBattleStep, 700);
    } else if (online.screen === 'result' && overlay.classList.contains('hidden')) {
      showOnlineResultOverlay();
    }
  }
}

function render() {
  const appEl = document.getElementById('app');
  if (accountLocked) {
    appEl.classList.add('locked');
    renderLocked();
    return;
  }
  if (!auth) {
    appEl.classList.add('locked');
    renderAuth();
    return;
  }
  appEl.classList.remove('locked');
  if (tab !== 'collection') binderView.summary = null;
  view.dataset.tab = tab;
  for (const btn of nav.querySelectorAll('.nav-btn')) {
    const menu = btn.dataset ? btn.dataset.navMenu : '';
    btn.classList.toggle('active', btn.dataset.tab === tab || isNavMenuActive(menu, tab));
  }
  updateWallet();
  if (tab === 'home') renderHome();
  else if (tab === 'collection') renderCollection();
  else if (tab === 'battle') renderBattleTab();
  else if (tab === 'online') renderOnline();
  else if (tab === 'boss') renderBoss();
  else if (tab === 'quests') renderQuests();
  else if (tab === 'shop') renderShop();
  else if (tab === 'fusion') renderFusion();
  else if (tab === 'leaderboard') renderLeaderboard();
  else if (tab === 'lore') renderLore();
  else renderProfile();
}

// ---------------------------------------------------------------------------
// Sign in gate
// ---------------------------------------------------------------------------

function renderLocked() {
  const locked = accountLocked || {};
  view.dataset.tab = 'auth';
  view.innerHTML = `
    <section class="auth-wrap">
      <div class="panel stack auth-card">
        <div class="auth-head">
          <div class="auth-mark" aria-hidden="true">🔒</div>
          <h1>This account is locked.</h1>
          ${locked.detail ? `<p class="online-error">${esc(locked.detail)}</p>` : ''}
          <p class="muted">${locked.username ? `${esc(locked.username)} is` : 'This account is'} locked by the server. Ask Ani to unlock it.</p>
        </div>
        <button type="button" class="btn big" data-action="locked-signin">Sign in with another account</button>
      </div>
    </section>`;
}

/** The server says this account is locked. Stop syncing and show the Locked screen. */
function enterLockedState(username, detail = '') {
  const name = username || (auth && auth.username) || '';
  clearProgressTimers();
  stopOnlinePoll();
  clearTimeout(onlineReplayTimer);
  onlineReplayTimer = null;
  resetOnlineRoom();
  clearBattle();
  hideOverlay();
  // Do not save local progress after a lock: the server save stays as it is.
  auth = null;
  clearAuth(storage);
  storage.removeItem(STORAGE_KEY);
  profile = defaultProfile();
  profileRev += 1;
  progressDirty = false;
  syncState = 'idle';
  online.screen = 'loading';
  online.checked = false;
  online.username = null;
  onlineIdentity = null;
  tab = 'home';
  accountLocked = { username: name, detail: detail || '' };
  const appEl = document.getElementById('app');
  if (appEl) appEl.classList.add('locked');
  renderLocked();
  if (detail) toast(detail);
}

function renderAuth() {
  if (accountLocked) {
    renderLocked();
    return;
  }
  const signup = authForm.mode === 'signup';
  view.dataset.tab = 'auth';
  view.innerHTML = `
    <section class="auth-wrap">
      <div class="panel stack auth-card">
        <div class="auth-head">
          <div class="auth-mark" aria-hidden="true">🎴</div>
          <h1>Daily Rip</h1>
          <p class="muted">${signup ? 'Create an account to play.' : 'Sign in to play.'}</p>
        </div>
        <div class="seg">
          <button type="button" class="seg-btn ${signup ? '' : 'active'}" data-action="auth-mode" data-mode="signin">Sign in</button>
          <button type="button" class="seg-btn ${signup ? 'active' : ''}" data-action="auth-mode" data-mode="signup">Create account</button>
        </div>
        <label class="auth-field">
          <span class="section-title">Username</span>
          <input id="authNameInput" class="online-input" type="text" value="${esc(authForm.name)}" maxlength="16" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="e.g. RipFan_42">
        </label>
        <label class="auth-field">
          <span class="section-title">Password</span>
          <input id="authPasswordInput" class="online-input" type="password" maxlength="128" autocomplete="${signup ? 'new-password' : 'current-password'}" value="${esc(authForm.password || '')}" placeholder="At least 6 characters">
        </label>
        ${authForm.error ? `<p class="online-error">${esc(authForm.error)}</p>` : ''}
        <button type="button" class="btn primary big" data-action="auth-submit" ${authForm.busy ? 'disabled' : ''}>${
          authForm.busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'
        }</button>
        <p class="muted auth-note">${
          signup
            ? 'Use 3 to 16 letters, numbers or _. One username belongs to one player. Your password is kept on the online service as a safe hash, never as plain text.'
            : 'Use the same username and password on any device. You stay signed in on this device.'
        }</p>
        ${legacyName
          ? `<p class="special-note">You played as <b>${esc(legacyName)}</b> before. ${
              signup
                ? 'Create the account with that name and a new password if the name is free.'
                : 'Sign in with that name and its password.'
            }</p>`
          : ''}
      </div>
    </section>`;
}

async function submitAuth() {
  if (authForm.busy) return;
  const nameEl = document.getElementById('authNameInput');
  const passEl = document.getElementById('authPasswordInput');
  authForm.name = nameEl ? nameEl.value : authForm.name;
  const password = passEl ? passEl.value : '';
  authForm.password = password;
  const signup = authForm.mode === 'signup';
  if (!signup && password.length === 0) {
    authForm.error = 'Type your password.';
    renderAuth();
    return;
  }
  if (password.length < 6) {
    authForm.error = ONLINE_MESSAGES.password_invalid;
    renderAuth();
    return;
  }
  authForm.busy = true;
  authForm.error = '';
  renderAuth();
  let result;
  try {
    result = signup
      ? await onlineClient.signUp(authForm.name.trim(), password)
      : await onlineClient.signIn(authForm.name.trim(), password);
  } catch {
    result = null;
  }
  authForm.busy = false;
  if (!result || !result.ok) {
    if (!result || result.error === 'offline' || result.error === 'no_service') {
      authForm.error = AUTH_OFFLINE_MESSAGE;
    } else {
      authForm.error = result.message || ONLINE_MESSAGES.server_error;
    }
    renderAuth();
    return;
  }
  accountLocked = null;
  auth = saveAuth(storage, { username: result.name, token: result.token });
  onlineIdentity = saveOnlineIdentity(storage, result.name);
  online.username = result.name;
  online.draftName = result.name;
  online.screen = 'menu';
  online.error = '';
  online.checked = false;
  authForm = { mode: 'signin', name: result.name, password: '', error: '', busy: false };
  legacyName = null;
  // Keep the progress that was on this device (an old local save or changes
  // made offline). It is merged into the account save on the online service.
  const pending = loadPendingProgress(storage, result.name);
  if (pending) {
    profile = mergeProfiles(profile, pending);
    clearPendingProgress(storage, result.name);
  }
  if (Array.isArray(result.granted)) grantSpecialCards(result.granted);
  profileRev += 1;
  storage.setItem(STORAGE_KEY, JSON.stringify(profile));
  render();
  await syncProgress();
  await syncDaily({ visit: true, announce: true });
  if (auth) render();
}

async function checkSavedSession() {
  if (!auth) return;
  const token = auth.token;
  const result = await onlineClient.getAccount(token);
  if (!auth || auth.token !== token) return;
  if (result && result.ok && result.name) {
    if (auth.username !== result.name) {
      auth = saveAuth(storage, { username: result.name, token });
      onlineIdentity = saveOnlineIdentity(storage, result.name);
      online.username = result.name;
      if (auth) render();
    }
    if (Array.isArray(result.granted)) grantSpecialCards(result.granted);
    // Load the account save and upload any offline progress from this device.
    await syncProgress();
    await syncDaily({ visit: true, announce: true });
    if (auth) render();
  } else if (result && result.ok === false && result.error === 'bad_session') {
    // The session token is no longer valid. Offline or a server error keeps the session.
    handleBadSession(token);
  } else if (result && result.ok === false && result.error === 'account_locked') {
    enterLockedState(auth.username);
  }
}

/** The saved session stopped working. Keep local progress for the next sign in. */
function handleBadSession(token) {
  if (!auth || auth.token !== token) return;
  const username = auth.username;
  if (hasProgress(profile)) savePendingProgress(storage, username, profile);
  signOutNow({ notifyServer: false });
  authForm.name = username;
  authForm.error = 'Your session ended. Sign in again to get your progress back.';
  renderAuth();
}

async function signOutNow({ notifyServer = true } = {}) {
  if (!auth) {
    renderAuth();
    return;
  }
  const token = auth.token;
  const username = auth.username;
  clearProgressTimers();
  if (notifyServer) {
    // Save the newest progress first. If offline, keep a copy for the next sign in.
    const synced = await syncProgress({ quiet: true });
    if (!auth || auth.token !== token) return;
    if (!synced && hasProgress(profile)) savePendingProgress(storage, username, profile);
  }
  clearProgressTimers();
  stopOnlinePoll();
  clearTimeout(onlineReplayTimer);
  onlineReplayTimer = null;
  resetOnlineRoom();
  online.gift = null;
  online.trade = null;
  clearBattle();
  hideOverlay();
  online.screen = 'loading';
  online.checked = false;
  online.username = null;
  online.draftName = '';
  if (notifyServer && token) onlineClient.signOut(token);
  auth = null;
  clearAuth(storage);
  clearOnlineIdentity(storage);
  onlineIdentity = null;
  storage.removeItem(STORAGE_KEY);
  profile = defaultProfile();
  lastWalletCoins = null;
  profileRev += 1;
  progressDirty = false;
  syncState = 'idle';
  authForm = { mode: 'signin', name: '', password: '', error: '', busy: false };
  passwordForm = { open: false, current: '', next: '', error: '', busy: false };
  legacyName = null;
  tab = 'home';
  daily.loaded = false;
  daily.day = null;
  daily.quests = [];
  daily.streak = { count: 0, lastDay: null, today: false };
  daily.busy = false;
  daily.error = '';
  dailyAnnounceDone = false;
  dailyDayCheck = null;
  shopBusy = false;
  shopError = '';
  shopReveal = null;
  achievements.loaded = false;
  achievements.earned = [];
  leaderboard.loaded = false;
  leaderboard.loading = false;
  leaderboard.error = '';
  leaderboard.data = null;
  leaderboard.board = 'wins';
  leaderboard.scope = 'season';
  collectionState = { query: '', rarity: 'all', owned: 'all', stage: 'all', evolved: 'all' };
  render();
}

// ---------------------------------------------------------------------------
// Home / daily rip
// ---------------------------------------------------------------------------

function renderHome() {
  const now = new Date();
  const status = profileRipStatus(profile, now);
  homeFreeState = status.free;
  // Count straight from the save: no loop over all 3,087 cards on Home.
  let unique = 0;
  let total = 0;
  const collection = profile.collection || {};
  for (const value of Object.values(collection)) {
    const qty = Math.max(0, Math.floor(Number(value) || 0));
    if (qty > 0) {
      unique += 1;
      total += qty;
    }
  }
  const catalogCount =
    NORMAL_CARD_COUNT +
    [...SPECIAL_CARD_IDS, SUSHI_CARD_ID, SEASON_CROWN_CARD_ID, BOSS_CROWN_CARD_ID].filter(
      (id) => (collection[id] ?? 0) > 0,
    ).length;
  const pct = Math.round((unique / catalogCount) * 100);
  const countdown = formatDuration(msUntilReset(now));
  const ripCount = availableRips(profile, now);

  let headline;
  let statusLine;
  let button;
  if (status.free) {
    headline = 'Your free rip is ready';
    statusLine = 'Open a pack of 3 cards. One free pack every day.';
    button = `<button type="button" class="btn primary big" data-action="rip">🎁 Rip open free pack</button>`;
  } else if (status.extraRips > 0) {
    headline = 'Extra rip ready';
    statusLine = `Free rip used. Next free rip in <span class="countdown" id="countdown">${countdown}</span>`;
    button = `<button type="button" class="btn primary big" data-action="rip">🎟️ Use 1 extra rip <span class="btn-sub">(${status.extraRips} left)</span></button>`;
  } else {
    headline = 'Free rip used';
    statusLine = `Next free rip in <span class="countdown" id="countdown">${countdown}</span>`;
    button = `<button type="button" class="btn primary big" disabled>🎁 Rip open free pack</button>`;
  }

  // Rip all: only when there is more than one rip right now.
  let openAllButton = '';
  if (ripCount > 1) {
    const parts = status.free
      ? `free rip${status.extraRips > 0 ? ` + ${status.extraRips} extra rip${status.extraRips === 1 ? '' : 's'}` : ''}`
      : `${status.extraRips} extra rip${status.extraRips === 1 ? '' : 's'}`;
    openAllButton = `<button type="button" class="btn big open-all-btn" data-action="open-all">⚡ Rip all ${ripCount} rips <span class="btn-sub">(${parts})</span></button>`;
  }

  view.innerHTML = `
    <section class="panel hero">
      <div class="hero-art" aria-hidden="true">${status.free ? '🎁' : status.extraRips > 0 ? '🎟️' : '🌙'}</div>
      <div class="kicker">Daily Rip</div>
      <div id="homeStreak">${homeStreakHtml()}</div>
      <h1>${headline}</h1>
      <p class="status">${statusLine}</p>
      ${button}
      ${openAllButton}
    </section>

    <div class="home-grid" style="margin-top:14px">
      <section class="panel">
        <div class="section-title">Collection</div>
        <div class="row" style="justify-content:space-between">
          <div><b style="font-size:22px">${unique}</b><span class="muted"> / ${catalogCount} cards</span></div>
          <span class="muted" style="font-size:13px">${total} card${total === 1 ? '' : 's'} in total</span>
        </div>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="row" style="margin-top:14px">
          <button type="button" class="btn small ghost" data-action="goto" data-tab="collection">Open collection</button>
        </div>
      </section>

      <section class="panel">
        <div class="section-title">Win battles</div>
        <p class="muted" style="font-size:14px">Beat the computer in a card battle to win <b style="color:var(--text)">${BATTLE_REWARD.coins} coins</b> and <b style="color:var(--text)">${BATTLE_REWARD.extraRips} extra rip</b>.</p>
        <div class="row" style="margin-top:14px">
          <button type="button" class="btn small ghost" data-action="goto" data-tab="battle">Go to battle</button>
        </div>
      </section>

      <section class="panel">
        <div class="section-title">Pack odds</div>
        <div class="odds">
          ${FREE_RARITIES.map(
            (rarity) => `
            <div class="r-${rarity}">
              <div class="odds-label rarity-text">${RARITY_INFO[rarity].label}</div>
              <div class="odds-val">${RARITY_INFO[rarity].weight}%</div>
            </div>`,
          ).join('')}
        </div>
        <p class="muted" style="font-size:13px;margin-top:10px">Card 1 and 2 use these odds. Card 3 is never Common: Rare ${RARITY_INFO.rare.lateWeight}%, Epic ${RARITY_INFO.epic.lateWeight}%, Legendary ${RARITY_INFO.legendary.lateWeight}%.</p>
      </section>
    </div>`;
}

function tick() {
  if (!auth) return;
  const today = dayKey(new Date());
  if (daily.loaded && daily.day && daily.day !== today && dailyDayCheck !== today) {
    dailyDayCheck = today;
    syncDaily({ visit: true, announce: true });
  }
  if (tab !== 'home') return;
  const status = profileRipStatus(profile, new Date());
  if (status.free !== homeFreeState) {
    renderHome();
    return;
  }
  const el = document.getElementById('countdown');
  if (el) el.textContent = formatDuration(msUntilReset());
}

/** Ask the server to count rip pulls before a rip opens. Sushi must get a yes. */
function ensureCatalog() {
  return isCatalogReady() ? Promise.resolve() : loadCardCatalog().catch(() => {});
}

async function claimRipPullsFor(count) {
  if (!auth || !auth.token) return { ok: true };
  const username = auth.username;
  let result = null;
  try {
    result = await onlineClient.claimRipPulls(auth.token, count);
  } catch {
    result = null;
  }
  if (result && result.ok) return result;
  if (result && result.error === 'daily_pull_limit') {
    const message = result.message || ONLINE_MESSAGES.daily_pull_limit;
    toast(message);
    enterLockedState(username, message);
    return result;
  }
  if (result && result.error === 'account_locked') {
    enterLockedState(username);
    return result;
  }
  if (String(username || '').toLowerCase() === SUSHI_USERNAME.toLowerCase()) {
    toast((result && result.message) || 'Rips need internet. Connect and try again.');
    return { ok: false, error: result && result.error ? result.error : 'offline' };
  }
  // Other accounts can still open a rip while offline; the save syncs later.
  return { ok: true, offline: true };
}

async function startRip() {
  if (accountLocked || ripClaimBusy) return;
  await ensureCatalog();
  if (availableRips(profile, new Date()) <= 0) {
    toast('No rips left today. The free rip resets at 00:00 UTC.');
    render();
    return;
  }
  ripClaimBusy = true;
  try {
    const claimed = await claimRipPullsFor(1);
    if (!claimed || !claimed.ok || !auth || accountLocked) {
      if (auth && !accountLocked) renderHome();
      return;
    }
    const result = openRipForProfile(profile, new Date(), Math.random);
    if (!result.ok) {
      toast('No rips left today. The free rip resets at 00:00 UTC.');
      render();
      return;
    }
    profile = result.profile;
    saveProfile();
    reportDailyEvent('rip', result.cards.length);
    renderHome();
    showRipOverlay(result);
  } finally {
    ripClaimBusy = false;
  }
}

async function startOpenAll() {
  if (accountLocked || ripClaimBusy) return;
  await ensureCatalog();
  const count = availableRips(profile, new Date());
  if (count <= 0) {
    toast('No rips left today. The free rip resets at 00:00 UTC.');
    render();
    return;
  }
  ripClaimBusy = true;
  try {
    const claimed = await claimRipPullsFor(count);
    if (!claimed || !claimed.ok || !auth || accountLocked) {
      if (auth && !accountLocked) renderHome();
      return;
    }
    const result = openAllRipsForProfile(profile, new Date(), Math.random);
    if (!result.ok) {
      toast('No rips left today. The free rip resets at 00:00 UTC.');
      render();
      return;
    }
    profile = result.profile;
    saveProfile();
    reportDailyEvent('rip', result.totalCards);
    renderHome();
    showOpenAllOverlay(result);
  } finally {
    ripClaimBusy = false;
  }
}

function showOpenAllOverlay(result) {
  const usedParts = [];
  if (result.freeUsed === 1) usedParts.push('your free daily rip');
  if (result.extraUsed > 0) usedParts.push(`${result.extraUsed} extra rip${result.extraUsed === 1 ? '' : 's'}`);
  const usedText = `You used ${usedParts.join(' and ')}.`;
  const nextFree = formatDuration(msUntilReset(new Date()));

  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel">
      <div class="rip-head">
        <h2>Opened ${result.ripsOpened} rip${result.ripsOpened === 1 ? '' : 's'}!</h2>
        <p>${esc(usedText)}</p>
      </div>
      <div class="open-all-summary">
        <div class="oa-stat"><b>${result.totalCards}</b><span>cards pulled</span></div>
        <div class="oa-stat"><b>${result.newCount}</b><span>new</span></div>
        <div class="oa-stat"><b>${result.duplicates}</b><span>duplicate${result.duplicates === 1 ? '' : 's'}</span></div>
        <div class="oa-stat"><b>🪙 ${result.coinsBefore} → ${result.coinsAfter}</b><span>coins (+0)</span></div>
        <div class="oa-stat"><b>🎟️ ${result.extraBefore} → ${result.extraAfter}</b><span>extra rips</span></div>
      </div>
      <div class="open-all-grid">
        ${result.rows
          .map((row, i) => {
            const card = row.card;
            const delay = Math.min(i, 18) * 28;
            return `
          <div class="oa-card r-${card.rarity}" style="animation-delay:${delay}ms">
            <span class="oa-badge ${row.isNew ? 'new' : 'dup'}">${row.isNew ? 'NEW' : 'DUPLICATE'}</span>
            ${row.count > 1 ? `<span class="oa-count">×${row.count}</span>` : ''}
            <img src="${esc(card.image)}" alt="${esc(card.name)}" decoding="async">
            <div class="oa-name">${esc(card.name)}</div>
            <div class="oa-rarity rarity-text">${rarityLabel(card.rarity)}</div>
          </div>`;
          })
          .join('')}
      </div>
      <p class="rip-note" style="margin-top:12px">Next free rip in <span class="countdown">${nextFree}</span> (00:00 UTC)</p>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="open-all-done">Done</button>
      </div>
    </div>`;
}

function showRipOverlay(result) {
  const { cards, newCardIds, usedExtra } = result;
  revealState = { cards, newCardIds, usedExtra, revealing: false, done: false };

  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel">
      <div class="rip-head">
        <h2 id="ripTitle">A pack of ${PACK_SIZE} cards!</h2>
        <p id="ripSub">${usedExtra ? 'You used 1 extra rip.' : 'You used your free daily rip.'} Tap the pack to rip it open.</p>
      </div>
      <div class="rip-cards armed" id="ripCards" data-action="reveal">
        ${cards
          .map(
            (card, i) => `
          <div class="flip-card" data-i="${i}">
            <div class="flipper">
              <div class="face back" aria-hidden="true">🎴</div>
              <div class="face front">${cardFaceHtml(card, { isNew: newCardIds.includes(card.id) })}</div>
            </div>
          </div>`,
          )
          .join('')}
      </div>
      <div class="rip-actions" id="ripActions">
        <button type="button" class="btn primary big" data-action="reveal">✂️ Rip it open</button>
      </div>
    </div>`;
}

function revealPack() {
  const state = revealState;
  if (!state || state.revealing || state.done) return;
  state.revealing = true;

  const cardsEl = document.getElementById('ripCards');
  const actionsEl = document.getElementById('ripActions');
  const titleEl = document.getElementById('ripTitle');
  const subEl = document.getElementById('ripSub');
  if (!cardsEl || !actionsEl) return;

  cardsEl.classList.remove('armed');
  playSound('pack');
  if (titleEl) titleEl.textContent = 'Ripping…';
  actionsEl.innerHTML = `<p class="rip-note">Ripping the pack…</p>`;

  const flips = cardsEl.querySelectorAll('.flip-card');
  const step = 400;
  state.cards.forEach((_, i) => {
    setTimeout(() => {
      if (revealState !== state) return;
      flips[i].classList.add('revealed');
      const card = state.cards[i];
      const face = flips[i].querySelector('.face.front .card-face') || flips[i].querySelector('.face.front');
      playCardRevealFx(face, card ? card.rarity : 'common');
      playRevealSound(card ? card.rarity : 'common');
    }, 20 + i * step);
  });

  setTimeout(() => {
    if (revealState !== state) return;
    state.done = true;
    state.revealing = false;
    const status = profileRipStatus(profile, new Date());
    if (titleEl) titleEl.textContent = 'Nice rip!';
    if (subEl) {
      subEl.textContent = state.usedExtra
        ? 'You used 1 extra rip.'
        : 'You used your free daily rip.';
    }
    let html = `<button type="button" class="btn primary big" data-action="rip-done">Done</button>`;
    if (status.canRip) {
      html += `<button type="button" class="btn big" data-action="rip-again">🎟️ Rip again <span class="btn-sub">(${status.extraRips} extra rip${status.extraRips === 1 ? '' : 's'} left)</span></button>`;
    } else {
      html += `<p class="rip-note">Next free rip in <span class="countdown" id="ripCountdown">${formatDuration(msUntilReset())}</span> (00:00 UTC)</p>`;
    }
    actionsEl.innerHTML = html;
  }, 20 + state.cards.length * step + 280);
}

// ---------------------------------------------------------------------------
// Collection + card detail
// ---------------------------------------------------------------------------

function binderTileHtml({ card, quantity, owned, number, stage, evolved, ascended, fused, refined, nickname }) {
  const disp = fused ? card : owned ? displayCard(card.id) || card : card;
  const loser = isLoserCard(disp);
  const seasonCard = card.id === SEASON_CROWN_CARD_ID;
  const bossCard = card.id === BOSS_CROWN_CARD_ID;
  const variant = owned && !fused ? normalizeVariantStyle(profile.variants[card.id]) : null;
  const rarityName = card.rarity === SPECIAL_RARITY ? 'Special' : card.rarity === SUSHI_RARITY ? 'Loser' : rarityLabel(card.rarity);
  const glowClass = binderGlowClass({ rarity: card.rarity, evolved, ascended, fused, loser, seasonCard, bossCard, variant });
  return `
          <button type="button" class="card-tile binder-tile r-${card.rarity} ${owned ? '' : 'unowned'} ${evolved ? 'evolved' : ''} ${ascended ? 'ascended' : ''} ${loser ? 'loser-card' : ''} ${seasonCard ? 'season-card' : ''} ${bossCard ? 'boss-card' : ''} ${fused ? 'fused-card' : ''} ${variant ? `v-${variant}` : ''} ${glowClass}"
            data-action="detail" data-card="${card.id}">
            <span class="ct-num">${esc(number)}</span>
            <span class="ct-qty">${fused ? (refined ? '✦ Refined' : '🧬 Fused') : `×${quantity}`}</span>
            <span class="ct-art"><img src="${esc(disp.image)}" alt="" loading="lazy" decoding="async"></span>
            <span class="ct-name">${esc(loser ? shownName(disp) : disp.name)}</span>
            ${nickname ? `<span class="ct-nick">“${esc(nickname)}”</span>` : ''}
            <span class="ct-rarity rarity-text r-${card.rarity}">${esc(rarityName)}</span>
            <span class="ct-stage ${ascended ? 'is-ascended' : bossCard ? 'is-boss' : seasonCard ? 'is-season' : evolved ? 'is-evolved' : fused ? 'is-evolved' : ''}">${fused ? (refined ? '✦ Refined' : '🧬 Fused') : bossCard ? '👑 Top 1' : seasonCard ? '🏆 Top 3' : ascended ? '✦ Ascended' : `${evolved ? '★ ' : ''}Stage ${stage}`}</span>
          </button>`;
}

// Pixel text for a binder spacer height (two decimals, never a rounded stat).
function binderPx(value) {
  return `${Math.round(Math.max(0, Number(value) || 0) * 100) / 100}px`;
}

function binderRowTop(row) {
  let extra = 0;
  for (const [tallRow, height] of binderView.tallRows) {
    if (tallRow < row) extra += height - binderView.baseH;
  }
  return row * binderView.baseH + extra;
}

// Reusable binder tiles (1.40.0). The pool keeps the DOM small and scroll
// frames only update text and the picture source of the tiles that changed.
const BINDER_TILE_INNER =
  '<span class="ct-num"></span><span class="ct-qty"></span><span class="ct-art"><img alt="" loading="lazy" decoding="async"></span><span class="ct-name"></span><span class="ct-nick"></span><span class="ct-rarity rarity-text"></span><span class="ct-stage"></span>';

function createBinderTile() {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'card-tile binder-tile';
  el.innerHTML = BINDER_TILE_INNER;
  const [num, qty, art, name, nick, rarity, stage] = el.children;
  el._binder = { num, qty, img: art.firstChild, name, nick, rarity, stage };
  return el;
}

function updateBinderTile(el, { card, quantity, owned, number, stage, evolved, ascended, fused, refined, nickname }) {
  const disp = fused ? card : owned ? displayCard(card.id) || card : card;
  const loser = isLoserCard(disp);
  const seasonCard = card.id === SEASON_CROWN_CARD_ID;
  const bossCard = card.id === BOSS_CROWN_CARD_ID;
  const variant = owned && !fused ? normalizeVariantStyle(profile.variants[card.id]) : null;
  const rarityName = card.rarity === SPECIAL_RARITY ? 'Special' : card.rarity === SUSHI_RARITY ? 'Loser' : rarityLabel(card.rarity);
  const glowClass = binderGlowClass({ rarity: card.rarity, evolved, ascended, fused, loser, seasonCard, bossCard, variant });
  const refs = el._binder;
  if (el.dataset.card !== card.id) {
    el.dataset.card = card.id;
    el.dataset.action = 'detail';
  }
  el.className = `card-tile binder-tile r-${card.rarity} ${owned ? '' : 'unowned'} ${evolved ? 'evolved' : ''} ${ascended ? 'ascended' : ''} ${loser ? 'loser-card' : ''} ${seasonCard ? 'season-card' : ''} ${bossCard ? 'boss-card' : ''} ${fused ? 'fused-card' : ''} ${variant ? `v-${variant}` : ''} ${glowClass}`;
  refs.num.textContent = number;
  refs.qty.textContent = fused ? (refined ? '✦ Refined' : '🧬 Fused') : `×${quantity}`;
  const src = disp.image;
  if (binderView.scrolling && !binderView.forcePass) {
    // Fast scroll: keep the text and stats current, leave the picture for the
    // idle pause. No new image fetch or decode competes with the scroll frame.
    el._pendingImg = src;
    if (typeof refs.img.removeAttribute === 'function' && refs.img.getAttribute('src')) refs.img.removeAttribute('src');
    if (refs.img.style && refs.img.style.visibility !== 'hidden') refs.img.style.visibility = 'hidden';
  } else {
    el._pendingImg = '';
    if (refs.img.style && refs.img.style.visibility) refs.img.style.visibility = '';
    if (refs.img.getAttribute('src') !== src) refs.img.setAttribute('src', src);
  }
  refs.img.alt = '';
  refs.name.textContent = loser ? shownName(disp) : disp.name;
  if (nickname) {
    refs.nick.textContent = `“${nickname}”`;
    refs.nick.style.display = '';
  } else if (refs.nick.style.display !== 'none') {
    refs.nick.textContent = '';
    refs.nick.style.display = 'none';
  }
  refs.rarity.textContent = rarityName;
  refs.rarity.className = `ct-rarity rarity-text r-${card.rarity}`;
  refs.stage.textContent = fused ? (refined ? '✦ Refined' : '🧬 Fused') : bossCard ? '👑 Top 1' : seasonCard ? '🏆 Top 3' : ascended ? '✦ Ascended' : `${evolved ? '★ ' : ''}Stage ${stage}`;
  refs.stage.className = `ct-stage ${ascended ? 'is-ascended' : bossCard ? 'is-boss' : seasonCard ? 'is-season' : evolved ? 'is-evolved' : fused ? 'is-evolved' : ''}`;
}

// After a scroll stops, load the pictures for the rows on screen.
function loadBinderImages() {
  if (!binderView.summary) return;
  for (const el of binderView.rows.values()) {
    const tiles = el._tiles || [];
    for (const tile of tiles) {
      if (tile.style.display === 'none' || !tile._pendingImg) continue;
      const src = tile._pendingImg;
      tile._pendingImg = '';
      const refs = tile._binder;
      if (!refs || !refs.img) continue;
      if (refs.img.getAttribute('src') !== src) refs.img.setAttribute('src', src);
      if (refs.img.style && refs.img.style.visibility) refs.img.style.visibility = '';
    }
  }
}

function styleBinderRow(el, cols, gap) {
  el.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  el.style.gap = `${gap}px`;
  el.style.marginBottom = `${gap}px`;
}

function takeBinderRow(pool, cols, gap) {
  const el = pool.pop() || document.createElement('div');
  el.className = 'binder-row';
  styleBinderRow(el, cols, gap);
  if (!el._tiles || el._cols !== cols) {
    el.textContent = '';
    const tiles = [];
    for (let i = 0; i < cols; i += 1) {
      const tile = createBinderTile();
      tiles.push(tile);
      el.appendChild(tile);
    }
    el._tiles = tiles;
    el._cols = cols;
  }
  return el;
}

// Render only the binder rows near the screen. Called on open, on scroll (one
// requestAnimationFrame at most) and after a search or filter change. Rows and
// tiles are updated in place, so a scroll frame changes a few tiles only.
function binderWindow(force = false) {
  const grid = document.getElementById('binderGrid');
  const summary = binderView.summary;
  if (!grid || !summary || tab !== 'collection') return;
  const rows = summary.rows;
  const total = rows.length;
  if (total === 0) {
    grid.classList.remove('binder-virtual');
    grid.innerHTML = binderEmptyHtml;
    for (const el of binderView.rows.values()) binderView.pool.push(el);
    binderView.rows.clear();
    binderView.topPad = null;
    binderView.bottomPad = null;
    binderView.startRow = -1;
    binderView.endRow = -1;
    return;
  }
  grid.classList.add('binder-virtual');
  let layout = binderView.layout;
  if (!layout) {
    const gridWidth = grid.clientWidth || (window.innerWidth - 32);
    layout = binderLayout(gridWidth, window.innerWidth || gridWidth);
    if (gridWidth !== binderView.width) {
      binderView.width = gridWidth;
      binderView.tallRows.clear();
    }
    binderView.gridWidth = gridWidth;
    binderView.layout = layout;
  }
  binderView.cols = layout.cols;
  binderView.gap = layout.gap;
  const cols = layout.cols;
  const totalRows = Math.ceil(total / cols);
  const freshGrid = !binderView.topPad || binderView.topPad.parentNode !== grid || grid.dataset.binderCols !== String(cols);
  const gridTop = force || freshGrid ? grid.getBoundingClientRect().top + window.scrollY : binderView.gridTop;
  binderView.gridTop = gridTop;
  const viewTop = Math.max(0, window.scrollY - gridTop);
  const viewportHeight = window.innerHeight || 640;
  binderView.viewTop = viewTop;
  binderView.viewportHeight = viewportHeight;
  binderView.totalRows = totalRows;
  const range = binderWindowRange({
    scrollTop: viewTop,
    viewportHeight,
    rowHeight: binderView.baseH,
    totalRows,
    overscan: 2,
  });
  const startRow = range.startRow;
  const endRow = range.endRow;
  // Rows already on screen with the same columns and width stay untouched.
  if (!force && startRow === binderView.startRow && endRow === binderView.endRow && grid.dataset.binderCols === String(cols)) {
    binderView.forcePass = false;
    return;
  }

  // Tiny fake DOMs (Node UI tests) have no insertBefore: build the same rows as HTML.
  if (typeof grid.insertBefore !== 'function') {
    const rowHtml = [];
    for (let r = startRow; r < endRow; r += 1) {
      const slice = rows.slice(r * cols, r * cols + cols);
      rowHtml.push(
        `<div class="binder-row" style="grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${layout.gap}px;margin-bottom:${layout.gap}px">${slice
          .map((row) => binderTileHtml(row))
          .join('')}</div>`,
      );
    }
    grid.dataset.binderCols = String(cols);
    grid.innerHTML = `<div class="binder-pad" style="height:${binderPx(binderRowTop(startRow))}"></div>${rowHtml.join('')}<div class="binder-pad" id="binderPadBottom" style="height:${binderPx(binderRowTop(totalRows) - binderRowTop(endRow))}"></div>`;
    binderView.startRow = startRow;
    binderView.endRow = endRow;
    binderView.forcePass = false;
    return;
  }

  // Fresh grid (tab opened) or new column count: start with two pads and reuse
  // the old row elements from the pool.
  if (!binderView.topPad || binderView.topPad.parentNode !== grid || grid.dataset.binderCols !== String(cols)) {
    for (const el of binderView.rows.values()) {
      el.remove();
      binderView.pool.push(el);
    }
    binderView.rows.clear();
    grid.textContent = '';
    binderView.topPad = document.createElement('div');
    binderView.topPad.className = 'binder-pad';
    binderView.bottomPad = document.createElement('div');
    binderView.bottomPad.className = 'binder-pad';
    binderView.bottomPad.id = 'binderPadBottom';
    grid.appendChild(binderView.topPad);
    grid.appendChild(binderView.bottomPad);
    grid.dataset.binderCols = String(cols);
  }
  binderView.startRow = startRow;
  binderView.endRow = endRow;
  binderView.forcePass = force && !binderView.scrolling;

  // Rows that left the window go back to the pool.
  for (const [r, el] of binderView.rows) {
    if (r < startRow || r >= endRow) {
      el.remove();
      binderView.rows.delete(r);
      binderView.pool.push(el);
    }
  }

  // Fill the rows in range, in order, and update their tiles in place.
  for (let r = startRow; r < endRow; r += 1) {
    let el = binderView.rows.get(r);
    if (!el) {
      el = takeBinderRow(binderView.pool, cols, layout.gap);
      // Insert before the next row that is already in the grid, or before the bottom pad.
      let anchor = binderView.bottomPad;
      let anchorRow = Infinity;
      for (const [key, rowEl] of binderView.rows) {
        if (key > r && key < anchorRow) {
          anchor = rowEl;
          anchorRow = key;
        }
      }
      grid.insertBefore(el, anchor);
      binderView.rows.set(r, el);
    } else if (!force) {
      // This row is already on screen with the same cards: leave its tiles alone.
      continue;
    }
    const slice = rows.slice(r * cols, r * cols + cols);
    const tiles = el._tiles;
    for (let i = 0; i < tiles.length; i += 1) {
      const tile = tiles[i];
      if (i < slice.length) {
        if (tile.style.display === 'none') tile.style.display = '';
        updateBinderTile(tile, slice[i]);
      } else if (tile.style.display !== 'none') {
        tile.style.display = 'none';
      }
    }
  }

  binderView.topPad.style.height = binderPx(binderRowTop(startRow));
  binderView.bottomPad.style.height = binderPx(binderRowTop(totalRows) - binderRowTop(endRow));
  binderView.forcePass = false;
  // While the finger moves, skip layout reads; the idle pause measures once.
  if (!binderView.scrolling || force) measureBinderHeights(layout);
}

// Measure the rows that are on screen: the most common height becomes the row
// height and a taller row (a nickname or a long name adds a line) is
// remembered, so the scroll position stays steady as more rows come in.
function measureBinderHeights(layout) {
  if (!layout || !binderView.summary || !binderView.topPad || !binderView.bottomPad) return;
  const startRow = binderView.startRow;
  const endRow = binderView.endRow;
  const totalRows = binderView.totalRows;
  const viewTop = binderView.viewTop;
  const viewportHeight = binderView.viewportHeight;
  if (startRow < 0 || endRow <= startRow || totalRows <= 0) return;
  const firstVisible = Math.max(startRow, Math.floor(viewTop / binderView.baseH));
  const lastVisible = Math.min(endRow, Math.ceil((viewTop + viewportHeight) / binderView.baseH));
  const heights = [];
  for (let r = firstVisible; r < lastVisible; r += 1) {
    const el = binderView.rows.get(r);
    if (el) heights.push([r, Math.round((el.getBoundingClientRect().height + layout.gap) * 2) / 2]);
  }
  if (heights.length === 0) return;
  const counts = new Map();
  for (const [, h] of heights) counts.set(h, (counts.get(h) || 0) + 1);
  let mode = heights[0][1];
  let best = 0;
  for (const [h, count] of counts) {
    if (count > best || (count === best && h < mode)) {
      mode = h;
      best = count;
    }
  }
  const nextBase = mode > 0 ? mode : binderView.baseH;
  for (const [r, h] of heights) {
    if (h > nextBase + 1) binderView.tallRows.set(r, h);
  }
  if (Math.abs(nextBase - binderView.baseH) > 0.4) {
    binderView.baseH = nextBase;
    binderView.topPad.style.height = binderPx(binderRowTop(startRow));
    binderView.bottomPad.style.height = binderPx(binderRowTop(totalRows) - binderRowTop(endRow));
  }
}

function updateBinderList() {
  const grid = document.getElementById('binderGrid');
  if (!grid) {
    renderCollection(true);
    return;
  }
  binderView.scrolling = false;
  grid.classList.remove('binder-scrolling');
  const summary = binderSummary(profile, collectionState);
  binderView.summary = summary;
  const shownEl = document.querySelector('.binder-shown');
  if (shownEl) shownEl.textContent = `${summary.shown} shown`;
  const ownedEl = document.querySelector('.binder-count');
  const count = document.querySelector('.binder-count-text');
  if (ownedEl && count) {
    count.innerHTML = `<b>${summary.ownedCount}</b> of ${BINDER_TOTAL} owned${summary.bonusCount ? ` <span class="binder-bonus">+${summary.bonusCount} bonus fused</span>` : ''}`;
  }
  binderWindow(true);
}

function onBinderScroll() {
  if (tab !== 'collection' || !binderView.summary) return;
  // While the finger moves, skip shadows, filters, transitions, layout reads
  // and picture loads. The bar stays free for a tap at any time.
  binderView.scrolling = true;
  const grid = document.getElementById('binderGrid');
  if (grid && !grid.classList.contains('binder-scrolling')) grid.classList.add('binder-scrolling');
  clearTimeout(binderView.idleTimer);
  binderView.idleTimer = setTimeout(() => {
    if (grid) grid.classList.remove('binder-scrolling');
    binderView.scrolling = false;
    binderView.forcePass = false;
    if (tab === 'collection' && binderView.summary) {
      loadBinderImages();
      measureBinderHeights(binderView.layout);
    }
  }, 140);
  if (binderView.raf) return;
  binderView.raf = requestAnimationFrame(() => {
    binderView.raf = 0;
    binderWindow();
  });
}

const binderEmptyHtml = '<div class="empty-state binder-empty"><div class="es-emoji">🔎</div><h2>No cards</h2><p>Try another name or filter.</p></div>';

function renderCollection(keepSearchFocus = false) {
  const hasSpecial = SPECIAL_CARD_IDS.some((id) => (profile.collection[id] ?? 0) > 0);
  const hasJoke = (profile.collection[SUSHI_CARD_ID] ?? 0) > 0;
  const hasReward = SEASON_REWARD_CARD_IDS.some((id) => (profile.collection[id] ?? 0) > 0);
  const hasBossReward = BOSS_REWARD_CARD_IDS.some((id) => (profile.collection[id] ?? 0) > 0);
  const rarities = [
    { id: 'all', label: 'All' },
    ...RARITIES.map((rarity) => ({ id: rarity, label: RARITY_INFO[rarity].label })),
    ...(hasReward ? [{ id: SEASON_REWARD_RARITY, label: 'Season' }] : []),
    ...(hasBossReward ? [{ id: BOSS_REWARD_RARITY, label: 'Boss' }] : []),
    ...(hasSpecial ? [{ id: SPECIAL_RARITY, label: 'Special' }] : []),
    ...(hasJoke ? [{ id: SUSHI_RARITY, label: 'Loser' }] : []),
  ];
  if (!rarities.some((item) => item.id === collectionState.rarity)) collectionState.rarity = 'all';
  const summary = binderSummary(profile, collectionState);
  binderView.summary = summary;
  binderView.startRow = -1;
  binderView.endRow = -1;
  clearTimeout(binderView.idleTimer);
  binderView.scrolling = false;
  binderView.forcePass = false;
  binderView.layout = null;
  binderView.gridWidth = -1;
  binderView.width = -1;
  const chip = (attr, id, label, current) =>
    `<button type="button" class="filter-chip binder-chip ${current === id ? 'active' : ''}" data-binder-${attr}="${id}" aria-pressed="${current === id ? 'true' : 'false'}">${esc(label)}</button>`;
  view.innerHTML = `
    <div class="binder-head">
      <div class="binder-count"><span class="binder-count-text"><b>${summary.ownedCount}</b> of ${BINDER_TOTAL} owned${summary.bonusCount ? ` <span class="binder-bonus">+${summary.bonusCount} bonus fused</span>` : ''}</span></div>
      <div class="binder-shown">${summary.shown} shown</div>
    </div>
    <div class="binder-controls">
      <input id="binderSearch" class="binder-search" type="search" maxlength="40" autocomplete="off" placeholder="Search card name" aria-label="Search card name" value="${esc(collectionState.query)}">
      <div class="binder-filter">
        <span class="binder-label">Rarity</span>
        <div class="binder-chips" role="group" aria-label="Rarity">${rarities.map((item) => chip('rarity', item.id, item.label, collectionState.rarity)).join('')}</div>
      </div>
      <div class="binder-filter">
        <span class="binder-label">Owned</span>
        <div class="binder-chips" role="group" aria-label="Owned">
          ${chip('owned', 'all', 'All', collectionState.owned)}
          ${chip('owned', 'owned', 'Owned', collectionState.owned)}
          ${chip('owned', 'unowned', 'Not owned', collectionState.owned)}
        </div>
      </div>
      <div class="binder-filter">
        <span class="binder-label">Stage</span>
        <div class="binder-chips" role="group" aria-label="Stage">
          ${chip('stage', 'all', 'All', collectionState.stage)}
          ${chip('stage', '1', 'Base', collectionState.stage)}
          ${chip('stage', '2', 'Evolved 1', collectionState.stage)}
          ${chip('stage', '3', 'Evolved 2', collectionState.stage)}
          ${chip('stage', '4', 'Ascended', collectionState.stage)}
        </div>
      </div>
      <div class="binder-filter">
        <span class="binder-label">Evolved</span>
        <div class="binder-chips" role="group" aria-label="Evolved">
          ${chip('evolved', 'all', 'All', collectionState.evolved)}
          ${chip('evolved', 'evolved', 'Evolved', collectionState.evolved)}
          ${chip('evolved', 'not-evolved', 'Not evolved', collectionState.evolved)}
        </div>
      </div>
    </div>
    <div class="binder-grid binder-virtual" id="binderGrid"></div>`;
  binderWindow(true);
  if (keepSearchFocus) {
    const search = document.getElementById('binderSearch');
    if (search) {
      search.focus();
      const end = search.value.length;
      try {
        search.setSelectionRange(end, end);
      } catch {
        // Some embedded browsers do not support selection on search inputs.
      }
    }
  }
}

function openCardDetail(cardId) {
  const base = getCard(cardId);
  const fusedCard = base ? null : fusionFor(profile, cardId);
  const card = base || fusedCard;
  if (!card) return;
  const isFused = Boolean(fusedCard);
  const nickname = nicknameFor(profile, card.id);
  const qty = isFused ? 1 : profile.collection[card.id] ?? 0;
  const disp = isFused ? card : displayCard(card.id) || card;
  const info = isFused ? null : cardProgress(profile, card.id);
  const loser = isLoserCard(card);
  const owned = isFused || qty > 0;
  const variant = isFused ? null : normalizeVariantStyle(profile.variants[card.id]);
  const variantInfo = getShopVariant(variant);
  const attackText = loser ? shownAttack(card) : info ? info.attack : card.attack;
  const healthText = loser ? shownHealth(card) : info ? info.health : card.health;
  const ascendRule = ASCEND_STATS[card.rarity];
  const ascendWarning =
    '⚠️ <b>Warning:</b> an Ascended card has 70+ attack and wins most battles fast, usually in 2 hits. ' +
    'A single hit cannot knock out a full-health card; it leaves 1 HP, so no battle ends on the first move.';
  let upgradeHtml = '';
  if (owned && !isFused && info && info.upgradable) {
    const canUpgradeNow = info.level < MAX_LEVEL && profile.coins >= info.upgradeCost;
    const nextStage = info.nextStage;
    const copiesOk = info.copies >= EVOLVE_COPIES;
    const coinsOk = nextStage ? profile.coins >= info.evolveCost : false;
    const canEvolveNow = Boolean(nextStage) && copiesOk && coinsOk;
    const missingCopies = Math.max(0, EVOLVE_COPIES - info.copies);
    const missingCoins = nextStage ? Math.max(0, info.evolveCost - profile.coins) : 0;
    const stageBonus = (info.stage - 1) * EVOLVE_STAGE_GAIN;
    const evolveShort = [
      missingCopies > 0 ? `need ${missingCopies} more ${missingCopies === 1 ? 'copy' : 'copies'}` : '',
      missingCoins > 0 ? 'not enough coins' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const ascendReady = info.stage === ASCEND_STAGE - 1;
    const ascendCopies = info.ascendCopies || 3;
    const missingAscendCopies = Math.max(0, ascendCopies - info.copies);
    const missingAscendCoins = info.ascendCost ? Math.max(0, info.ascendCost - profile.coins) : 0;
    const canAscendNow =
      ascendReady && info.copies >= ascendCopies && profile.coins >= info.ascendCost;
    const ascendShort = [
      missingAscendCopies > 0
        ? `need ${missingAscendCopies} more ${missingAscendCopies === 1 ? 'copy' : 'copies'}`
        : '',
      missingAscendCoins > 0 ? 'not enough coins' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const stageOf = `Stage ${info.stage} of ${MAX_STAGE}${info.ascended ? ' · ✦ Ascended' : ''}`;
    upgradeHtml = `
          <div class="detail-ability upgrade-box ${info.ascended ? 'ascended-box' : ''}" style="margin-bottom:10px">
            <h3>⬆️ ${formLabel(info.level, info.stage)} <span class="muted" style="font-weight:600;font-size:12px">· ${stageOf} · max level ${MAX_LEVEL}</span></h3>
            ${info.ascended
              ? `<p><b>✦ Ascended form:</b> <b>${esc(info.name)}</b> (Stage ${info.stage} of ${MAX_STAGE}). Base Ascended stats for ${rarityLabel(card.rarity)}: ⚔️ ${ascendRule.attack} attack and ❤️ ${ascendRule.health} health, plus +1/+1 per level above Lv 1.</p>
            <p class="ascend-warning">${ascendWarning}</p>`
              : info.evolved
                ? `<p>Evolved form: <b>${esc(info.name)}</b> (Stage ${info.stage}). +${stageBonus} attack and +${stageBonus} health over its level.</p>`
                : ''}
            ${info.level < MAX_LEVEL
              ? `<p>Next level: ⚔️ +1 attack and ❤️ +1 health.</p>
              <button type="button" class="btn ${canUpgradeNow ? 'primary' : ''} big" data-action="upgrade" data-card="${card.id}">
                Upgrade to Lv ${info.level + 1} · ${info.upgradeCost} 🪙 ${canUpgradeNow ? '' : '(not enough coins)'}
              </button>`
              : ''}
            ${nextStage
              ? `<p style="margin-top:8px">Evolve into <b>${esc(info.evolveName)}</b> (Stage ${nextStage}): takes ${EVOLVE_COPIES} copies and turns them into 1 Stage ${nextStage} card. New name, new art, +${EVOLVE_STAGE_GAIN} attack and +${EVOLVE_STAGE_GAIN} health. Keeps its moves and its level.</p>
              <p class="evolve-copies"><b>${EVOLVE_COPIES} copies needed (you have ${info.copies})</b>${
                missingCopies > 0 ? ` — need ${missingCopies} more ${missingCopies === 1 ? 'copy' : 'copies'} to evolve.` : ' — copies ready.'
              }${missingCopies === 0 && missingCoins > 0 ? ` Need ${missingCoins} more coins to evolve.` : ''}</p>
              <button type="button" class="btn ${canEvolveNow ? 'primary' : ''} big" data-action="evolve" data-card="${card.id}">
                ★ Evolve to Stage ${nextStage} · ${info.evolveCost} 🪙 ${evolveShort ? `(${evolveShort})` : ''}
              </button>`
              : ''}
            ${ascendReady
              ? `<p style="margin-top:8px"><b>✦ Ascend to Ascended:</b> combine <b>${ascendCopies} copies of this Stage 3 card</b> and coins into <b>${esc(info.ascendName)}</b>. New name, new ascended art, and base stats of ⚔️ ${ascendRule.attack} attack and ❤️ ${ascendRule.health} health (at Lv ${info.level}: ⚔️ ${info.ascendAttack} / ❤️ ${info.ascendHealth}). Keeps its moves and its level.</p>
              <p class="evolve-copies"><b>${ascendCopies} copies needed (you have ${info.copies})</b>${
                missingAscendCopies > 0 ? ` — need ${missingAscendCopies} more ${missingAscendCopies === 1 ? 'copy' : 'copies'} to ascend.` : ' — copies ready.'
              }${missingAscendCopies === 0 && missingAscendCoins > 0 ? ` Need ${missingAscendCoins} more coins to ascend.` : ''}</p>
              <p class="ascend-warning">${ascendWarning}</p>
              <button type="button" class="btn ${canAscendNow ? 'primary' : ''} big ascend-btn" data-action="ascend" data-card="${card.id}">
                ✦ Ascend · ${info.ascendCost} 🪙 ${ascendShort ? `(${ascendShort})` : ''}
              </button>`
              : info.ascended
                ? `<p class="evolve-copies"><b>✦ Ascended · final form</b> — this card is fully Ascended.</p>`
                : ''}
          </div>`;
  }
  const fusedHtml = isFused
    ? `<div class="detail-ability fused-box" style="margin-bottom:10px">
        <h3>${card.refined ? '✦ Refined card' : '🧬 Fused card'} <span class="muted" style="font-weight:600;font-size:12px">· bonus card · untradable · cannot be fused again</span></h3>
        <p>Made from <b>${esc(card.parentNames[0])}</b> and <b>${esc(card.parentNames[1])}</b>. This card is a bonus card: it is not part of the ${BINDER_TOTAL} card set.</p>
      </div>`
    : '';
  const nicknameHtml = owned
    ? `<div class="detail-ability nick-box" style="margin-bottom:10px">
        <h3>🏷️ Nickname <span class="muted" style="font-weight:600;font-size:12px">· 1 to ${NICKNAME_MAX} characters · plain text</span></h3>
        <div class="nick-row">
          <input id="nickInput" class="online-input nick-input" type="text" maxlength="${NICKNAME_MAX}" autocomplete="off" spellcheck="false" placeholder="Nickname" value="${esc(nickname)}" aria-label="Card nickname">
          <button type="button" class="btn small primary" data-action="nickname-save" data-card="${esc(card.id)}">Save</button>
          ${nickname ? `<button type="button" class="btn small" data-action="nickname-clear" data-card="${esc(card.id)}">Clear</button>` : ''}
        </div>
        <p class="muted nick-hint">${nickname ? `Shown as “${esc(nickname)}” next to the real name “${esc(card.name)}”.` : 'Leave empty to use the real card name.'}</p>
      </div>`
    : '';
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="detail">
        <div class="detail-card">${cardFaceHtml(disp, { variant, nickname })}</div>
        <div>
          <div class="detail-info" style="margin-bottom:10px">
            <div class="stat-box"><div class="sb-label">Attack</div><div class="sb-value ${bigNum(attackText) ? 'big-num' : ''} ${loser ? 'fake-stats' : ''}">⚔️ ${attackText}</div></div>
            <div class="stat-box"><div class="sb-label">Health</div><div class="sb-value ${bigNum(healthText) ? 'big-num' : ''} ${loser ? 'fake-stats' : ''}">❤️ ${healthText}</div></div>
            <div class="stat-box"><div class="sb-label">Rarity</div><div class="sb-value rarity-text r-${card.rarity}" style="font-size:17px">${rarityLabel(card.rarity)}</div></div>
            <div class="stat-box"><div class="sb-label">Stage</div><div class="sb-value">${info && info.upgradable ? `${info.stage} / ${MAX_STAGE}${info.ascended ? ' ✦' : ''}` : '—'}</div></div>
            <div class="stat-box"><div class="sb-label">You own</div><div class="sb-value">${isFused ? '✓' : qty > 0 ? `×${qty}` : '—'}</div></div>
          </div>
          ${fusedHtml}
          <div class="detail-ability" style="margin-bottom:10px">
            <h3>✨ ${esc(card.ability.name)} <span class="muted" style="font-weight:600;font-size:12px">· ${card.ability.type === 'untouchable' ? 'always on' : 'once per battle'}</span></h3>
            <p>${esc(card.ability.text)}</p>
            ${card.secondAbility ? `<h3 style="margin-top:6px">✨ ${esc(card.secondAbility.name)} <span class="muted" style="font-weight:600;font-size:12px">· second move from the other parent · once per battle</span></h3>
            <p>${esc(card.secondAbility.text)}</p>` : ''}
          </div>
          ${Array.isArray(card.moves) && card.moves.length > 0
            ? `<div class="detail-ability detail-moves" style="margin-bottom:10px">
            <h3>${esc(card.emoji)} ${card.rarity === SPECIAL_RARITY ? 'Signature moves' : 'Move'} <span class="muted" style="font-weight:600;font-size:12px">· ${card.rarity === SPECIAL_RARITY ? 'pick one each turn' : 'the only move'}</span></h3>
            ${card.moves.map((move) => `<p><b>${moveIcon(move)} ${esc(move.name)}</b>: ${esc(move.text)}</p>`).join('')}
          </div>`
            : ''}
          ${upgradeHtml}
          ${nicknameHtml}
          ${owned && variantInfo ? `<p class="variant-line">✨ ${esc(variantInfo.name)}</p>` : ''}
          <p class="owned-line">${isFused ? 'In your collection · bonus fused card · untradable · cannot be fused again' : qty > 0 ? `In your collection ×${qty}` : card.rarity === SPECIAL_RARITY ? 'Only the username Freddie_Mercury can own this card.' : card.rarity === SUSHI_RARITY ? 'Only the username Sushi can own this card.' : card.rarity === SEASON_REWARD_RARITY ? 'Only the top 3 players of a finished season earn this card. It cannot be traded or gifted.' : card.rarity === BOSS_REWARD_RARITY ? 'Only the top damage dealer of a finished boss week earns this card. It cannot be traded or gifted.' : 'Not in your collection yet. Rip packs to find it.'}</p>
        </div>
      </div>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="close">Close</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Battle setup
// ---------------------------------------------------------------------------

function ensureSetupCards() {
  const owned = ownedCardsByPower(profile);
  if (owned.length === 0) return owned;
  const ids = new Set(owned.map((card) => card.id));
  if (!battleSetup.p1CardId || !ids.has(battleSetup.p1CardId)) battleSetup.p1CardId = owned[0].id;
  if (!battleSetup.p2CardId || !ids.has(battleSetup.p2CardId)) {
    battleSetup.p2CardId = owned[1]?.id ?? owned[0].id;
  }
  return owned;
}

function renderBattleTab() {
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
// Story mode (20 chapters, four acts, Codex and binder choice)
// ---------------------------------------------------------------------------

function storyChoiceLabel(choice) {
  if (choice === 'keep') return 'Keep the binder';
  if (choice === 'release') return 'Let them go';
  return 'Not chosen yet';
}

const STORY_AMBIENT = '<div class="story-ambient" aria-hidden="true"><i></i><i></i><i></i></div>';

function storyPanelHtml() {
  const story = normalizeStory(profile.story);
  const cleared = storyClearedCount(story);
  const complete = isStoryComplete(story);
  const next = nextStoryChapter(story);
  const choiceBtn = story.cleared.includes(STORY_TWIST_CHAPTER)
    ? `<button type="button" class="btn story-btn ghost" data-action="story-choice-open">Binder choice: ${esc(storyChoiceLabel(story.choice))} · Change</button>`
    : '';
  if (complete) {
    const ending = storyEnding(story.choice);
    return `
    <section class="panel story-panel" id="storyPanel">
      ${STORY_AMBIENT}
      <div class="story-top">
        <span class="story-kicker">📖 Story complete</span>
        <span class="story-progress">${cleared} / ${STORY_CHAPTERS.length} cleared</span>
      </div>
      <div class="story-next-name">Ending: ${esc(ending.title)}</div>
      <p class="story-note">Free play is open. Fight random computer foes below for ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip every win.</p>
      <div class="story-buttons">
        <button type="button" class="btn story-btn" data-action="story-free">▶ Free play</button>
        <button type="button" class="btn story-btn ghost" data-action="story-list">Chapters</button>
        <button type="button" class="btn story-btn ghost" data-action="goto" data-tab="lore">📜 Lore</button>
      </div>
      <div class="story-buttons">${choiceBtn}</div>
    </section>`;
  }
  const act = getStoryAct(next.act);
  return `
    <section class="panel story-panel" id="storyPanel">
      ${STORY_AMBIENT}
      <div class="story-top">
        <span class="story-kicker">📖 Story</span>
        <span class="story-progress">${cleared} / ${STORY_CHAPTERS.length} cleared</span>
      </div>
      <div class="story-eyebrow story-next-act">Act ${next.act} · ${esc(act ? act.title : next.actTitle)}</div>
      <div class="story-next-name">Chapter ${next.id}: ${esc(next.name)}</div>
      <p class="story-note">Boss: ${esc(next.boss)} · ${esc(RARITY_INFO[next.tier].label)} · First clear +${next.reward} 🪙</p>
      <div class="story-buttons">
        <button type="button" class="btn story-btn" data-action="story-open" data-chapter="${next.id}">${cleared === 0 ? 'Start story' : 'Continue story'}</button>
        <button type="button" class="btn story-btn ghost" data-action="story-list">Chapters</button>
        <button type="button" class="btn story-btn ghost" data-action="goto" data-tab="lore">📜 Lore</button>
      </div>
      <div class="story-buttons">${choiceBtn}</div>
    </section>`;
}

function renderStoryChapters() {
  const owned = ownedCardsByPower(profile);
  const hero = owned.length ? effectiveCard(profile, owned[0].id) || owned[0] : null;
  const story = normalizeStory(profile.story);
  const cleared = storyClearedCount(story);
  const complete = isStoryComplete(story);
  const actBlocks = STORY_ACTS.map((act) => {
    const rows = STORY_CHAPTERS.filter((chapter) => chapter.act === act.id)
      .map((chapter) => {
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
          <div class="story-chapter-name">${esc(chapter.title)}</div>
          <div class="story-chapter-meta"><span class="rarity-text r-${chapter.tier}">${esc(RARITY_INFO[chapter.tier].label)}</span> · Boss: ${esc(chapter.boss)} · uses ${esc(card.name)}</div>
          <div class="story-chapter-reward">${done ? 'Replay for fun' : `First clear: +${chapter.reward} 🪙`}</div>
          ${unlocked
            ? `<button type="button" class="btn story-btn ${isNext ? '' : 'ghost'} story-chapter-btn" data-action="story-open" data-chapter="${chapter.id}">${done ? 'Replay' : 'Read chapter'}</button>`
            : '<button type="button" class="btn story-btn story-chapter-btn" disabled>Locked</button>'}
        </div>
      </div>`;
      })
      .join('');
    return `
      <div class="story-act-block">
        <div class="story-act-head">
          <div class="story-act-num">Act ${act.id}</div>
          <div class="story-act-title">${esc(act.title)}</div>
          <div class="story-act-sub">${esc(act.subtitle)}</div>
        </div>
        <div class="story-act-rows">${rows}</div>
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
      ${STORY_AMBIENT}
      <div class="story-hero">
        ${hero ? `<img class="story-hero-art r-${hero.rarity}" src="${esc(hero.image)}" alt="" decoding="async">` : ''}
        <div class="story-hero-info">
          <span class="story-eyebrow">Your hero</span>
          <span class="story-hero-name">${hero ? esc(hero.name) : 'No cards yet'}</span>
          <span class="story-hero-note">${hero ? 'Your best card fights for you.' : 'Open a free rip first to get a card.'}</span>
        </div>
      </div>
      ${complete ? `<p class="story-note">All ${STORY_CHAPTERS.length} chapters are cleared. Free play is open!</p>` : `<p class="story-note">${esc(STORY_REWARD_NOTE)}</p>`}
    </section>
    <section class="panel story-panel story-list">
      ${STORY_AMBIENT}
      ${actBlocks}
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
  storyScene = { chapterId: chapter.id, index: 0 };
  renderStoryScene();
}

// One scene at a time: act, chapter title, speaker, portrait, Next and Skip.
function renderStoryScene() {
  if (!storyScene) return;
  const chapter = getStoryChapter(storyScene.chapterId);
  if (!chapter) return;
  const scenes = Array.isArray(chapter.scenes) ? chapter.scenes : [];
  if (scenes.length === 0) return;
  const index = Math.max(0, Math.min(scenes.length - 1, Number(storyScene.index) || 0));
  const scene = scenes[index];
  const owned = ownedCardsByPower(profile);
  const hero = owned.length ? effectiveCard(profile, owned[0].id) || owned[0] : null;
  const portraitCard = getCard(scene.portrait) || getCard(chapter.cardId);
  const portraitImage = scene.speakerKey === 'player' && hero ? hero.image : portraitCard ? portraitCard.image : '';
  const person = STORY_CHARACTERS[scene.speakerKey];
  const role = scene.speakerKey === 'boss' ? `Chapter boss · ${RARITY_INFO[chapter.tier].label}` : person ? person.role : 'Story';
  const last = index >= scenes.length - 1;
  const act = getStoryAct(chapter.act);
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal story-scene-modal">
      ${STORY_AMBIENT}
      ${index === 0 ? storyChapterTitleHtml(chapter) : ''}
      <div class="story-eyebrow">Act ${chapter.act} · ${esc(act ? act.title : chapter.actTitle)}</div>
      <div class="story-eyebrow story-chapter-eyebrow">Chapter ${chapter.id} of ${STORY_CHAPTERS.length} · ${esc(RARITY_INFO[chapter.tier].label)}</div>
      <div class="story-scene-title">${esc(chapter.title)}</div>
      <div class="story-speaker-row">
        ${portraitImage ? `<img class="story-speaker-portrait r-${chapter.tier}" src="${esc(portraitImage)}" alt="" decoding="async">` : ''}
        <div class="story-speaker-info">
          <div class="story-speaker-name">${esc(scene.speaker)}</div>
          <div class="story-speaker-role">${esc(role)}</div>
        </div>
      </div>
      <div class="story-scene-text"><p class="story-line">${esc(scene.text)}</p></div>
      <div class="story-scene-foot">Scene ${index + 1} of ${scenes.length}${hero ? ` · Your hero: <b>${esc(hero.name)}</b>` : ''}</div>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="${last ? 'story-fight' : 'story-next'}" data-chapter="${chapter.id}" data-scene="${index}">${last ? '⚔️ Fight!' : 'Next'}</button>
        <button type="button" class="btn story-btn ghost" data-action="story-skip" data-kind="intro" data-chapter="${chapter.id}">Skip</button>
      </div>
    </div>`;
  if (index === 0) playSound('evolve');
}

function showStoryChoiceOverlay({ nextTarget = '', fromBattle = false, from = null } = {}) {
  const source = from || (fromBattle ? 'battle' : 'panel');
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal">
      ${STORY_AMBIENT}
      <div class="story-eyebrow">Chapter ${STORY_TWIST_CHAPTER} · The choice</div>
      <div class="result-title">Keep them, or let them go?</div>
      <div class="story-lines">
        <p class="story-line">Seren Vail opened the Rip to bring her sister back.</p>
        <p class="story-line">Every card you pulled was a life taken from somewhere else.</p>
        <p class="story-line">You can keep the binder close, or start letting the lives go.</p>
      </div>
      <div class="story-choice-cards">
        <div class="story-choice-card"><b>Keep the binder</b><span>Stay strong. Carry every life with care.</span></div>
        <div class="story-choice-card"><b>Start letting them go</b><span>Send them home. Echoes stay behind.</span></div>
      </div>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="story-choice" data-choice="keep" data-next="${esc(nextTarget)}" data-from="${source}">Keep the binder</button>
        <button type="button" class="btn story-btn" data-action="story-choice" data-choice="release" data-next="${esc(nextTarget)}" data-from="${source}">Start letting them go</button>
        ${source === 'battle' ? '' : '<button type="button" class="btn story-btn ghost" data-action="close">Close</button>'}
      </div>
      <p class="story-note">Your choice is saved to your account. It changes the ending and can be changed later.</p>
    </div>`;
}

// Lore tab (Codex): entries unlock as chapters are cleared.
function renderLore() {
  const story = normalizeStory(profile.story);
  const rows = codexRows(story);
  const unlocked = rows.filter((row) => row.unlocked).length;
  const categories = [...new Set(CODEX_ENTRIES.map((entry) => entry.category))];
  const active = codexCategory === 'all' || categories.includes(codexCategory) ? codexCategory : 'all';
  codexCategory = active;
  const shown = rows.filter((row) => active === 'all' || row.category === active);
  const tabs = ['all', ...categories]
    .map((category) => `<button type="button" class="codex-tab ${active === category ? 'active' : ''}" data-action="codex-filter" data-category="${esc(category === 'all' ? 'all' : category)}">${esc(category === 'all' ? 'All' : category)}</button>`)
    .join('');
  const entries = shown
    .map((entry) =>
      entry.unlocked
        ? `<article class="codex-entry unlocked" data-codex="${esc(entry.id)}">
            <div class="codex-category">${esc(entry.category)}</div>
            <div class="codex-title">${esc(entry.title)}</div>
            <p class="codex-text">${esc(entry.text)}</p>
          </article>`
        : `<article class="codex-entry locked" data-codex="${esc(entry.id)}">
            <div class="codex-category">${esc(entry.category)}</div>
            <div class="codex-title">Locked entry</div>
            <p class="codex-text">Clear Chapter ${entry.unlockChapter} to unlock this Codex entry.</p>
          </article>`,
    )
    .join('');
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">📜 Lore</div>
      <div class="spacer"></div>
      <span class="story-progress">${unlocked} / ${rows.length} entries</span>
    </div>
    <section class="panel story-panel codex-panel">
      ${STORY_AMBIENT}
      <div class="story-top">
        <span class="story-kicker">📜 Codex</span>
        <span class="story-progress">${unlocked} unlocked</span>
      </div>
      <p class="story-note">Read about the Rip, the Conclave, the eight ranks and the people in the story. Clear chapters to unlock entries.</p>
      <div class="codex-tabs">${tabs}</div>
      <div class="codex-list">${entries || '<p class="story-note">No entries in this category yet.</p>'}</div>
    </section>`;
}

async function startStoryBattle(chapterId) {
  await ensureCatalog();
  await loadEvolvedNames();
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
    // The twist chapter shows the binder choice before moving on.
    if (chapter.id === STORY_TWIST_CHAPTER && !story.choice) {
      showStoryChoiceOverlay({ nextTarget, fromBattle: true });
      return;
    }
    const codexUnlocked = chapterCodexIds(chapter);
    overlay.className = 'overlay story-overlay';
    overlay.innerHTML = `
      <div class="overlay-panel narrow story-modal">
        ${STORY_AMBIENT}
        <div class="story-eyebrow">Chapter ${chapter.id} of ${STORY_CHAPTERS.length} · Cleared ✓</div>
        <div class="result-emoji" aria-hidden="true">🏆</div>
        <div class="result-title">You win!</div>
        <div class="story-foe story-foe-small">
          <img class="story-foe-art r-${chapter.tier}" src="${esc(card.image)}" alt="${esc(card.name)}" decoding="async">
          <div class="story-foe-info">
            <div class="story-foe-name">${esc(chapter.boss)}</div>
            <div class="story-foe-card">${esc(chapter.title)} · Chapter ${chapter.id} · ${esc(RARITY_INFO[chapter.tier].label)}</div>
          </div>
        </div>
        <div class="story-lines"><p class="story-line">${esc(chapter.win)}</p></div>
        <p class="story-lore">📜 ${esc(chapter.lore)}</p>
        <p class="story-codex-note">📜 Codex: ${codexUnlocked.length} ${codexUnlocked.length === 1 ? 'entry' : 'entries'} unlocked.</p>
        ${reward > 0
          ? `<div class="result-reward">🎁 First clear: +${reward} 🪙 coins!</div>`
          : '<div class="result-reward">Chapter cleared again<div class="rr-line">Replay battles give no extra coins.</div></div>'}
        ${chapter.id === STORY_TWIST_CHAPTER ? `<div class="story-choice-line">Binder choice: <b>${esc(storyChoiceLabel(story.choice))}</b></div>` : ''}
        <div class="story-actions">
          <button type="button" class="btn story-btn" data-action="story-continue" data-next="${nextTarget}">${complete ? '🌟 See ending' : `Next: Chapter ${next.id}`}</button>
          ${chapter.id === STORY_TWIST_CHAPTER ? `<button type="button" class="btn story-btn ghost" data-action="story-choice-open" data-from="battle">Change binder choice</button>` : ''}
          <button type="button" class="btn story-btn ghost" data-action="story-skip" data-kind="win" data-next="${nextTarget}">Skip</button>
        </div>
      </div>`;
    return;
  }
  const draw = !battle.winner_id;
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal">
      ${STORY_AMBIENT}
      <div class="story-eyebrow">Chapter ${chapter.id} of ${STORY_CHAPTERS.length}</div>
      <div class="result-emoji" aria-hidden="true">${draw ? '🤝' : '💀'}</div>
      <div class="result-title">${draw ? 'Draw!' : `${esc(chapter.boss)} wins!`}</div>
      <p class="result-sub">${draw ? 'The battle reached the move limit. Try again!' : `Your card reached 0 HP. ${cleared ? 'You cleared this chapter before. Try again for fun!' : 'Try again. You can beat this foe!'}`}</p>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="story-retry" data-chapter="${chapter.id}">⚔️ Try again</button>
        <button type="button" class="btn story-btn ghost" data-action="story-lose-back">Back to story</button>
      </div>
    </div>`;
}

function showStoryEndingOverlay() {
  const story = normalizeStory(profile.story);
  const ending = storyEnding(story.choice);
  const choiceText = storyChoiceLabel(story.choice || 'keep');
  overlay.className = 'overlay story-overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow story-modal story-ending">
      ${STORY_AMBIENT}
      <div class="story-ending-art" aria-hidden="true">🌅</div>
      <div class="story-eyebrow">Chapter ${STORY_CHAPTERS.length} of ${STORY_CHAPTERS.length} · Cleared ✓</div>
      <div class="result-title">${esc(ending.title || STORY_ENDING_TITLE)}</div>
      <div class="story-choice-line">Binder choice: <b>${esc(choiceText)}</b></div>
      <div class="story-lines">
        ${ending.lines.map((line) => `<p class="story-line">${esc(line)}</p>`).join('')}
      </div>
      <div class="story-actions">
        <button type="button" class="btn story-btn" data-action="story-free">▶ Enter free play</button>
        <button type="button" class="btn story-btn ghost" data-action="story-choice-open" data-from="ending">Change binder choice</button>
        <button type="button" class="btn story-btn ghost" data-action="story-skip" data-kind="ending">Skip</button>
      </div>
    </div>`;
}

function renderBattleSetup() {
  const owned = ensureSetupCards();
  if (owned.length === 0) {
    view.innerHTML = `
      <section class="panel empty-state">
        <div class="es-emoji" aria-hidden="true">⚔️</div>
        <h2>No cards to battle with yet</h2>
        <p>Open your free daily rip first. Every card can battle.</p>
        <button type="button" class="btn primary big" data-action="goto" data-tab="home">Go to Rip</button>
      </section>`;
    return;
  }

  const isAi = battleSetup.mode === 'ai';
  const difficulty = DIFFICULTIES.find((d) => d.id === battleSetup.difficulty) ?? DIFFICULTIES[1];
  const ready = isAi ? Boolean(battleSetup.p1CardId) : Boolean(battleSetup.p1CardId && battleSetup.p2CardId);
  const picked1 = displayCard(battleSetup.p1CardId);
  const picked2 = isAi ? null : displayCard(battleSetup.p2CardId);

  const pickedHtml = isAi
    ? `<div class="start-picked">
        ${picked1 ? `<img class="sp-art r-${picked1.rarity}" src="${esc(picked1.image)}" alt="">` : ''}
        <div class="start-info">
          <span class="sp-label">Your card</span>
          <span class="sp-name">${picked1 ? `${esc(picked1.name)}${nickHtml(nicknameFor(profile, picked1.id))}` : 'Pick a card'}</span>
          ${picked1 ? `<span class="sp-stats ${bigNum(shownAttack(picked1), shownHealth(picked1)) ? 'big-num' : ''}">⚔️ ${shownAttack(picked1)} · ❤️ ${shownHealth(picked1)}</span>` : ''}
        </div>
      </div>`
    : `<div class="start-info">
        <span class="sp-label">Picked cards</span>
        <span class="sp-name">P1: ${picked1 ? `${esc(picked1.name)}${nickHtml(nicknameFor(profile, picked1.id))}` : '—'}</span>
        <span class="sp-stats">P2: ${picked2 ? `${esc(picked2.name)}${nickHtml(nicknameFor(profile, picked2.id))}` : '—'}</span>
      </div>`;

  view.innerHTML = `
    <div class="battle-top"><div class="bt-title">⚔️ Battle</div></div>
    <div class="start-bar" id="startBar">
      ${pickedHtml}
      <button type="button" class="btn primary start-btn" data-action="start-battle" ${ready ? '' : 'disabled'}>Start battle</button>
    </div>
    ${storyPanelHtml()}
    <section class="panel stack">
      <div>
        <div class="section-title">Mode</div>
        <div class="seg">
          <button type="button" class="seg-btn ${isAi ? 'active' : ''}" data-action="mode" data-mode="ai">🤖 Vs Computer</button>
          <button type="button" class="seg-btn ${!isAi ? 'active' : ''}" data-action="mode" data-mode="pvp">👥 Pass &amp; Play<small>2 players, 1 device</small></button>
        </div>
      </div>
      ${
        isAi
          ? `<div>
              <div class="section-title">Difficulty</div>
              <div class="seg three">
                ${DIFFICULTIES.map(
                  (d) => `<button type="button" class="seg-btn ${battleSetup.difficulty === d.id ? 'active' : ''}" data-action="difficulty" data-difficulty="${d.id}">${d.label}</button>`,
                ).join('')}
              </div>
              <p class="muted" style="font-size:13px;margin-top:8px">${difficulty.blurb} Winner gets ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip.</p>
            </div>`
          : `<p class="muted" style="font-size:14px">Each player picks a card. Take turns on one device, and pass it to the other player after every move. Pass-and-play battles are for fun and give no rewards.</p>`
      }
    </section>

    <section class="panel" style="margin-top:4px">
      <div class="section-title">${isAi ? 'Pick your card' : 'Pick cards'}</div>
      <div class="pick-cols">
        ${isAi ? pickerHtml('Your card', 'ai', battleSetup.p1CardId) : pickerHtml("Player 1's card", 'p1', battleSetup.p1CardId) + pickerHtml("Player 2's card", 'p2', battleSetup.p2CardId)}
      </div>
    </section>`;
}

async function startBattle() {
  await ensureCatalog();
  await loadEvolvedNames();
  const owned = ensureSetupCards();
  if (owned.length === 0) return;
  clearTimeout(aiTimer);

  const p1Card = effectiveCard(profile, battleSetup.p1CardId) || getCard(battleSetup.p1CardId);
  if (!p1Card) return;
  // A nickname is for the battle screen only. The battle log keeps the real card name.
  p1Card.nickname = nicknameFor(profile, p1Card.id);

  if (battleSetup.mode === 'ai') {
    const plan = createRematchBattle({
      setup: battleSetup,
      ownedCardIds: owned.map((card) => card.id),
      playerName: profile.name || 'You',
      playerCard: p1Card,
      now: new Date(),
      rng: Math.random,
    });
    if (!plan.ok) return;
    battleSetup = plan.setup;
    battleState = {
      battle: plan.battle,
      mode: 'ai',
      difficulty: plan.setup.difficulty,
      aiPending: false,
      handoff: false,
      resultShown: false,
      resultOverlayShown: false,
      resultCleared: false,
      playerWon: false,
    };
  } else {
    const p2Card = effectiveCard(profile, battleSetup.p2CardId) || getCard(battleSetup.p2CardId);
    if (!p2Card) return;
    p2Card.nickname = nicknameFor(profile, p2Card.id);
    const battle = createBattle({
      id: `b-${Date.now()}`,
      channelId: null,
      challenger: { userId: PLAYER_ID, name: 'Player 1', card: p1Card },
      opponent: { userId: PVP_P2, name: 'Player 2', card: p2Card },
      now: new Date(),
    });
    battleState = {
      battle,
      mode: 'pvp',
      aiPending: false,
      handoff: false,
      resultShown: false,
      resultOverlayShown: false,
      resultCleared: false,
      playerWon: false,
    };
  }
  tab = 'battle';
  render();
}

// ---------------------------------------------------------------------------
// Battle screen
// ---------------------------------------------------------------------------

function fighterHtml(side, { isFoe, isTurn, isWinner }) {
  const card = sideCard(side) || getCard(side.card_id);
  const loser = isLoserCard(card);
  const isCpu = side.user_id === AI_ID || side.user_id === 'cpu';
  const nick = typeof card.nickname === 'string' ? card.nickname : isCpu ? '' : nicknameFor(profile, card.id);
  const alive = side.hp > 0;
  const pct = loser ? (alive ? 100 : 0) : Math.max(0, Math.min(100, Math.round((side.hp / side.max_hp) * 100)));
  const hpClass = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
  const badges = [];
  if (loser) badges.push('<span class="badge joke">🤡 LOSER</span>');
  if (hasForm(card)) badges.push(`<span class="badge lvl">${formLabel(card.level, card.stage)}</span>`);
  if (side.shield > 0) badges.push(`<span class="badge shield">🛡️ Shield ${side.shield}</span>`);
  if (side.boost > 0) badges.push(`<span class="badge boost">💥 Boost +${side.boost}</span>`);
  if (side.skip) badges.push(`<span class="badge stun">😵 Stunned</span>`);
  if (card.ability.type === 'untouchable') {
    badges.push(`<span class="badge ready">✨ ${esc(card.ability.name)} · always on</span>`);
  } else {
    badges.push(
      side.ability_used
        ? `<span class="badge used">✨ Ability used</span>`
        : `<span class="badge ready">✨ ${esc(card.ability.name)} ready</span>`,
    );
  }
  if (card.secondAbility) {
    badges.push(
      side.ability2_used
        ? `<span class="badge used">✨ ${esc(card.secondAbility.name)} used</span>`
        : `<span class="badge ready">✨ ${esc(card.secondAbility.name)} ready</span>`,
    );
  }
  return `
    <div class="fighter ${isFoe ? 'foe' : 'me'} ${isTurn ? 'active-turn' : ''}" data-fighter="${esc(side.user_id ?? (isFoe ? 'foe' : 'me'))}">
      ${isWinner ? '<div class="f-crown" aria-label="Winner">🏆</div>' : ''}
      <div class="f-art r-${card.rarity} ${card.evolved ? 'evolved' : ''} ${loser ? 'loser-card' : ''}"><img src="${esc(card.image)}" alt="${esc(card.name)}" decoding="async"></div>
      <div class="f-body">
        <div class="f-top">
          <span class="f-name">${esc(side.name)}</span>
          <span class="f-card">${esc(loser ? shownName(card) : card.name)}${nick ? ` <span class="f-nick">“${esc(nick)}”</span>` : ''}${card.fused ? ` · <span class="fused-mark">${card.refined ? '✦ Refined' : '🧬 Fused'}</span>` : ''}${loser ? ' 🤡 loser loser loser' : ''} · <b class="rarity-text r-${card.rarity}">${rarityLabel(card.rarity)}</b></span>
        </div>
        <div class="hp-bar ${hpClass}"><span style="width:${pct}%"></span></div>
        <div class="f-hp ${bigNum(side.max_hp, card.attack) || loser ? 'big-num' : ''} ${loser ? 'fake-stats' : ''}">${loser ? `❤️ ${alive ? '???' : '0'} / ??? HP · ⚔️ 9999` : `❤️ ${side.hp} / ${side.max_hp} HP · ⚔️ ${card.attack}${side.boost > 0 ? ` +${side.boost}` : ''}`}</div>
        <div class="f-status">${badges.join('')}</div>
      </div>
    </div>`;
}

function renderBattleScreen() {
  if (tab !== 'battle' || !battleState) return;
  const { battle, mode, aiPending } = battleState;
  const isAi = mode === 'ai' || mode === 'story';
  const active = battle.status === 'active';
  const foeId = battle.order.find((id) => id !== PLAYER_ID);
  const actorId = battle.turn;
  const actorSide = battle.players[actorId] ?? battle.players[PLAYER_ID];
  const actorCard = sideCard(actorSide) || getCard(actorSide.card_id);
  const finished = battle.status === 'finished';

  let turnText;
  if (finished) turnText = 'Battle finished';
  else if (isAi && aiPending) turnText = 'CPU is thinking…';
  else if (isAi) turnText = 'Your turn';
  else turnText = `${battle.players[actorId].name}'s turn`;

  const controlsEnabled = active && !aiPending && !battleState.handoff && (!isAi || battle.turn === PLAYER_ID);
  const abilityUsed = actorSide.ability_used;
  const canUseAbility = controlsEnabled && canAct(battle, actorId) && !abilityUsed;
  const secondAbility = actorCard.secondAbility || null;
  const ability2Used = actorSide.ability2_used;
  const canUseAbility2 = controlsEnabled && canAct(battle, actorId) && Boolean(secondAbility) && !ability2Used;
  const actorMoves = Array.isArray(actorCard.moves) && actorCard.moves.length > 0 ? actorCard.moves : null;

  const actionButtons = actorMoves
    ? `<div class="action-bar moves">
        ${actorMoves
          .map(
            (move) => `<button type="button" class="action-btn move ${move.type}" data-action="move" data-move="${esc(move.id)}" ${controlsEnabled ? '' : 'disabled'}>
          ${moveIcon(move)} ${esc(move.name)}<small>${esc(moveSummary(move, actorCard, actorSide.boost))}</small>
        </button>`,
          )
          .join('')}
        <button type="button" class="action-btn pass" data-action="pass" ${controlsEnabled ? '' : 'disabled'}>
          ⏭️ Pass<small>Skip your move</small>
        </button>
      </div>`
    : `<div class="action-bar">
        <button type="button" class="action-btn attack" data-action="attack" ${controlsEnabled ? '' : 'disabled'}>
          ⚔️ Attack<small>Deal ${actorCard.attack + actorSide.boost} damage</small>
        </button>
        <button type="button" class="action-btn ability" data-action="ability" ${canUseAbility ? '' : 'disabled'}>
          ✨ Use ability<small>${abilityUsed ? 'Already used' : esc(actorCard.ability.name)}</small>
        </button>
        ${secondAbility
          ? `<button type="button" class="action-btn ability" data-action="ability2" ${canUseAbility2 ? '' : 'disabled'}>
          ✨ Use ability 2<small>${ability2Used ? 'Already used' : esc(secondAbility.name)}</small>
        </button>`
          : ''}
        <button type="button" class="action-btn pass" data-action="pass" ${controlsEnabled ? '' : 'disabled'}>
          ⏭️ Pass<small>Skip your move</small>
        </button>
      </div>`;

  const logLines = battle.log.slice(-5);

  const battleTitle = mode === 'story' && battleState.chapterId ? `📖 Chapter ${battleState.chapterId} · Story` : '⚔️ Battle';
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">${battleTitle}</div>
      <div class="spacer"></div>
      ${active ? '<button type="button" class="btn small ghost" data-action="forfeit">Forfeit</button>' : ''}
    </div>
    <div class="battle">
      ${fighterHtml(battle.players[foeId], { isFoe: true, isTurn: active && battle.turn === foeId, isWinner: finished && battle.winner_id === foeId })}
      <div class="log" id="battleLog" aria-live="polite">
        <div class="log-turn">${esc(turnText)}</div>
        ${logLines.length === 0 ? '<p>No moves yet. Pick an action below.</p>' : logLines.map((line) => `<p>${esc(line)}</p>`).join('')}
      </div>
      ${fighterHtml(battle.players[PLAYER_ID], { isFoe: false, isTurn: active && battle.turn === PLAYER_ID, isWinner: finished && battle.winner_id === PLAYER_ID })}
      ${actionButtons}
    </div>`;

  const logEl = document.getElementById('battleLog');
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
}

function snapshotBattleHp(battle) {
  const hp = {};
  for (const id of Object.keys(battle.players || {})) hp[id] = battle.players[id].hp;
  return hp;
}

// Show the hit effect on the card that lost HP. Big hits get a stronger burst,
// and a card at 0 HP fades and drops away.
function showBattleActionFx(battle, actorId, before) {
  if (!battle) return;
  const foeId = battle.order.find((id) => id !== String(actorId));
  const foe = foeId ? battle.players[foeId] : null;
  if (!foe) return;
  const dealt = Math.max(0, (Number(before[foeId]) || 0) - (Number(foe.hp) || 0));
  if (dealt <= 0) return;
  const card = sideCard(foe) || getCard(foe.card_id);
  const rarity = card ? card.rarity : 'common';
  const big = isBigHit(dealt, foe.max_hp);
  const ko = Number(foe.hp) <= 0;
  // Sounds play even when visual effects are switched off.
  if (ko) playSound('ko');
  else if (isHighTier(rarity) || big) playSound('crit');
  else playSound('hit');
  if (!fxActive()) return;
  const el = view.querySelector(`.fighter[data-fighter="${String(foeId).replace(/"/g, '')}"]`);
  if (!el) return;
  playHitFx(el, { rarity, big, ko });
  if (big) playScreenShake('normal');
}

function doAction(action) {
  const state = battleState;
  if (!state) return;
  const { battle, mode } = state;
  if (battle.status !== 'active' || state.aiPending || state.handoff) return;

  const actor = battle.turn;
  if ((mode === 'ai' || mode === 'story') && actor !== PLAYER_ID) return;

  const before = snapshotBattleHp(battle);
  const result = applyAction(battle, actor, action);
  if (!result.ok) {
    toast(result.error);
    return;
  }

  if (battle.status === 'finished') {
    onBattleFinished();
    showBattleActionFx(battle, actor, before);
    return;
  }

  if (mode === 'pvp' && battle.turn !== actor) {
    state.handoff = true;
    renderBattleScreen();
    showHandoffOverlay();
    showBattleActionFx(battle, actor, before);
    return;
  }

  if ((mode === 'ai' || mode === 'story') && battle.turn === AI_ID) {
    state.aiPending = true;
    renderBattleScreen();
    showBattleActionFx(battle, actor, before);
    scheduleAi();
    return;
  }

  renderBattleScreen();
  showBattleActionFx(battle, actor, before);
}

function scheduleAi() {
  clearTimeout(aiTimer);
  const state = battleState;
  aiTimer = setTimeout(() => {
    if (battleState !== state) return;
    const { battle, difficulty } = state;
    if (battle.status !== 'active' || battle.turn !== AI_ID || state.handoff) {
      state.aiPending = false;
      renderBattleScreen();
      return;
    }

    const action = chooseAiAction(battle, AI_ID, difficulty, Math.random);
    const before = snapshotBattleHp(battle);
    let result = applyAction(battle, AI_ID, action);
    if (!result.ok) result = applyAction(battle, AI_ID, 'attack');

    if (battle.status === 'finished') {
      state.aiPending = false;
      onBattleFinished();
      showBattleActionFx(battle, AI_ID, before);
      return;
    }
    if (battle.turn === AI_ID) {
      renderBattleScreen();
      showBattleActionFx(battle, AI_ID, before);
      scheduleAi();
    } else {
      state.aiPending = false;
      renderBattleScreen();
      showBattleActionFx(battle, AI_ID, before);
    }
  }, 950);
}

function onBattleFinished() {
  const state = battleState;
  if (!state) return;
  const { battle, mode } = state;
  state.aiPending = false;

  if (!state.resultShown) {
    state.resultShown = true;
    if (mode === 'ai') {
      const draw = battle.status === 'finished' && !battle.winner_id;
      if (draw) {
        // Two Untouchable cards: the move limit ended the battle. No win, no loss, no reward.
        state.playerWon = false;
      } else {
        const won = battle.winner_id === PLAYER_ID;
        state.playerWon = won;
        // Computer battle rewards are paid by the server (25 coins + 1 rip,
        // once per win, with autoclicker checks). The local record only counts
        // the win or loss here; the server adds the reward to the wallet.
        profile = recordBattle(profile, { won, reward: false });
        if (won) {
          state.rewardStatus = 'pending';
          state.winId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          claimAiBattleReward(state);
          reportDailyEvent('win_battle', 1);
        } else {
          state.rewardStatus = 'none';
        }
        saveProfile();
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
    if (mode === 'ai' || mode === 'story') {
      if (state.playerWon) playSound('win');
      else if (battle.winner_id) playSound('lose');
    }
    renderBattleScreen();
    setTimeout(() => {
      if (battleState !== state) return;
      if (mode === 'story') showStoryOutcomeOverlay();
      else showResultOverlay();
    }, 650);
  }
}

async function claimAiBattleReward(state) {
  if (!state || !state.winId || !auth || !auth.token) {
    if (state) {
      state.rewardStatus = 'refused';
      state.rewardMessage = 'Connect to the internet to get your battle reward.';
    }
    return;
  }
  const token = auth.token;
  const winId = state.winId;
  let result = null;
  try {
    result = await onlineClient.claimBattleReward(token, winId);
  } catch {
    result = null;
  }
  if (battleState !== state) return;
  if (result && result.ok) {
    if (result.progress) {
      profile = mergeProfiles(profile, result.progress);
      syncSoundFromProfile();
      profileRev += 1;
      storage.setItem(STORAGE_KEY, JSON.stringify(profile));
      updateWallet();
      scheduleProgressSync(300);
    }
    state.rewardStatus = 'paid';
    state.reward = {
      coins: Number(result.coins) || BATTLE_REWARD.coins,
      extraRips: Number(result.extraRips) || BATTLE_REWARD.extraRips,
    };
    state.rewardMessage = '';
  } else if (result && result.error === 'account_locked') {
    if (auth) enterLockedState(auth.username);
    return;
  } else {
    state.rewardStatus = 'refused';
    state.rewardMessage =
      (result && result.message) ||
      'Reward could not be checked online. Connect to the internet and win again.';
    toast(state.rewardMessage);
  }
  if (battleState === state && state.resultOverlayShown) showResultOverlay();
}

function showHandoffOverlay() {
  const state = battleState;
  if (!state || !state.handoff) return;
  const next = state.battle.players[state.battle.turn];
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="result-emoji" aria-hidden="true">🤝</div>
      <div class="result-title">${esc(next.name)}'s turn</div>
      <p class="result-sub">Pass the device to ${esc(next.name)}. Tap below when ready.</p>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="handoff-ok">I am ${esc(next.name)} — ready!</button>
      </div>
    </div>`;
}

function showResultOverlay() {
  const state = battleState;
  if (!state) return;
  if (tab !== 'battle') return;
  const { battle, mode } = state;
  if (battle.status !== 'finished') return;
  state.resultOverlayShown = true;

  const winner = battle.winner_id ? battle.players[battle.winner_id] : null;
  const winnerCard = winner ? sideCard(winner) || getCard(winner.card_id) : null;
  let emoji;
  let title;
  let sub;
  let rewardHtml;

  if (!winner) {
    // Draw: both cards are Untouchable and the battle reached the move limit.
    emoji = '🤝';
    title = 'Draw!';
    sub = 'Both cards are Untouchable, so nobody takes damage. The battle reached the move limit.';
    rewardHtml =
      mode === 'pvp'
        ? `<div class="result-reward">Just for fun<div class="rr-line">Pass-and-play battles do not give coins or extra rips.</div></div>`
        : `<div class="result-reward">No reward this time<div class="rr-line">Win a battle to get ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip.</div></div>`;
  } else if (mode === 'pvp') {
    emoji = '🏆';
    title = `${esc(winner.name)} wins!`;
    sub = `${esc(winnerCard ? winnerCard.name : '')} is the last one standing.`;
    rewardHtml = `<div class="result-reward">Just for fun<div class="rr-line">Pass-and-play battles do not give coins or extra rips. Battle the computer to earn rewards.</div></div>`;
  } else if (state.playerWon) {
    emoji = '🏆';
    title = 'You win!';
    sub = `${esc(winnerCard ? winnerCard.name : '')} wins the battle.`;
    if (mode === 'ai' && state.rewardStatus === 'pending') {
      rewardHtml = `<div class="result-reward">Checking battle reward…<div class="rr-line">The server checks the win before paying.</div></div>`;
    } else if (mode === 'ai' && state.rewardStatus === 'refused') {
      rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">${esc(state.rewardMessage || 'The server did not pay this win.')}</div></div>`;
    } else if (mode === 'ai' && state.rewardStatus === 'paid') {
      const reward = state.reward || BATTLE_REWARD;
      rewardHtml = `<div class="result-reward">🎁 You got +${reward.coins} 🪙 coins and +${reward.extraRips} 🎟️ extra rip!<div class="rr-line">Use your extra rip on the Rip tab today.</div></div>`;
    } else {
      rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">Win a battle to get ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip.</div></div>`;
    }
  } else {
    emoji = '💀';
    title = `${esc(winner.name)} wins!`;
    sub = 'Your card reached 0 HP.';
    rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">Win a battle to get ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip.</div></div>`;
  }

  const diff = DIFFICULTIES.find((d) => d.id === state.difficulty) ?? DIFFICULTIES[1];
  const actionsHtml =
    mode === 'ai'
      ? `<div class="rip-actions">
          <button type="button" class="btn primary big" data-action="rematch">⚔️ Battle again<small class="btn-sub">Same card · CPU ${diff.label}</small></button>
          <div class="result-alt">
            <button type="button" class="btn small ghost" data-action="play-again">Back to battle screen</button>
            <button type="button" class="btn small ghost" data-action="result-done">Back home</button>
          </div>
        </div>`
      : `<div class="rip-actions">
          <button type="button" class="btn primary big" data-action="play-again">Play again</button>
          <button type="button" class="btn small ghost" data-action="result-done">Back home</button>
        </div>`;

  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="result-emoji" aria-hidden="true">${emoji}</div>
      <div class="result-title">${title}</div>
      <p class="result-sub">${sub}</p>
      ${rewardHtml}
      ${actionsHtml}
    </div>`;
}

function clearBattle() {
  clearTimeout(aiTimer);
  const state = battleState;
  if (state) {
    state.resultCleared = true;
  }
  battleState = null;
}

// ---------------------------------------------------------------------------
// Online play (friends, usernames, create or join a room)
// ---------------------------------------------------------------------------

function stopOnlinePoll() {
  if (onlinePollTimer) clearInterval(onlinePollTimer);
  onlinePollTimer = null;
  onlinePollBusy = false;
}

function startOnlinePoll() {
  stopOnlinePoll();
  onlinePollTimer = setInterval(pollOnline, 1200);
  pollOnline();
}

function resetOnlineRoom() {
  stopOnlinePoll();
  stopSocialPoll();
  clearTimeout(onlineReplayTimer);
  onlineReplayTimer = null;
  clearOnlineRoom(storage);
  online.code = null;
  online.token = null;
  online.role = null;
  online.state = null;
  online.pickKey = '';
  online.teamDraft = [];
  online.draftRoom = '';
  online.teamError = '';
  online.teamBusy = false;
  online.reconnecting = false;
  online.failCount = 0;
  online.replayStarted = false;
  online.battleStep = -1;
  online.current = null;
  online.logLines = [];
  online.rewardHandled = false;
  online.resultReward = false;
  online.resultOffline = false;
  online.closeTitle = '';
  online.closeMessage = '';
  online.isPublic = false;
  online.invitedName = null;
}

// ---------------------------------------------------------------------------
// Friends list and open public lobbies
// ---------------------------------------------------------------------------

function stopSocialPoll() {
  if (socialPollTimer) clearInterval(socialPollTimer);
  socialPollTimer = null;
}

function startSocialPoll() {
  stopSocialPoll();
  refreshSocial();
  socialPollTimer = setInterval(() => {
    if (tab === 'online' && online.screen === 'menu') refreshSocial();
    else stopSocialPoll();
  }, 4000);
}

async function refreshSocial() {
  if (!auth || !auth.token || online.social.busy) return;
  online.social.busy = true;
  let friendsResult;
  let lobbiesResult;
  let tradesResult;
  let giftsResult;
  try {
    [friendsResult, lobbiesResult, tradesResult, giftsResult] = await Promise.all([
      onlineClient.getFriends(auth.token),
      onlineClient.listLobbies(),
      onlineClient.getTrades(auth.token),
      onlineClient.getGifts(auth.token),
    ]);
  } finally {
    online.social.busy = false;
  }
  if (tab !== 'online') return;
  if (friendsResult && friendsResult.ok) {
    online.social.friends = Array.isArray(friendsResult.friends) ? friendsResult.friends : [];
    online.social.invites = Array.isArray(friendsResult.invites) ? friendsResult.invites : [];
  }
  if (lobbiesResult && lobbiesResult.ok) {
    online.social.lobbies = Array.isArray(lobbiesResult.lobbies) ? lobbiesResult.lobbies : [];
  }
  if (tradesResult && tradesResult.ok) {
    online.social.trades = {
      incoming: Array.isArray(tradesResult.incoming) ? tradesResult.incoming : [],
      outgoing: Array.isArray(tradesResult.outgoing) ? tradesResult.outgoing : [],
    };
  }
  if (giftsResult && giftsResult.ok) {
    online.social.gifts = {
      received: Array.isArray(giftsResult.received) ? giftsResult.received : [],
      sent: Array.isArray(giftsResult.sent) ? giftsResult.sent : [],
    };
  }
  online.social.loaded = true;
  updateSocialDom();
}

// Card trading with a friend: names and pictures of the two cards in an offer.
function tradeCardName(cardId, stage = 1) {
  const card = getCard(cardId);
  if (!card) return 'Card';
  if ((Number(stage) || 1) > 1) {
    const name = evolvedName(cardId, stage);
    if (name) return name;
  }
  return card.name;
}

function tradeCardImage(cardId, stage = 1) {
  const card = getCard(cardId);
  if (!card) return '';
  if ((Number(stage) || 1) > 1) return evolvedImage(cardId, stage);
  return card.image;
}

function tradeCardLabel(cardId, stage, nickname = '') {
  return `${esc(tradeCardName(cardId, stage))}${nickHtml(nickname)}`;
}

function incomingTradeRow(offer) {
  const giveNick = offer.giveNickname || '';
  const wantNick = offer.wantNickname || nicknameFor(profile, offer.wantCard);
  return `
          <div class="social-row trade-row">
            <span>🔁 <b>${esc(offer.from)}</b> gives <b>${tradeCardLabel(offer.giveCard, offer.giveStage, giveNick)}</b> for your <b>${tradeCardLabel(offer.wantCard, offer.wantStage, wantNick)}</b></span>
            <span class="social-actions">
              <button type="button" class="btn small primary" data-action="trade-accept" data-id="${esc(offer.id)}">Accept</button>
              <button type="button" class="btn small" data-action="trade-decline" data-id="${esc(offer.id)}">Decline</button>
            </span>
          </div>`;
}

function outgoingTradeRow(offer) {
  const giveNick = offer.giveNickname || nicknameFor(profile, offer.giveCard);
  const wantNick = offer.wantNickname || '';
  return `
          <div class="social-row trade-row">
            <span>📤 To <b>${esc(offer.to)}</b>: you give <b>${tradeCardLabel(offer.giveCard, offer.giveStage, giveNick)}</b> for <b>${tradeCardLabel(offer.wantCard, offer.wantStage, wantNick)}</b></span>
            <span class="social-actions">
              <button type="button" class="btn small" data-action="trade-cancel" data-id="${esc(offer.id)}">Cancel</button>
            </span>
          </div>`;
}

function giftCardName(gift) {
  const item = gift || {};
  return item.cardName || tradeCardName(item.cardId, item.stage || 1);
}

function giftHistoryRow(gift, received) {
  const when = formatEarnedDate(gift.createdAt);
  const who = received ? `From <b>${esc(gift.from)}</b>` : `To <b>${esc(gift.to)}</b>`;
  return `
          <div class="social-row gift-row">
            <span>${received ? '🎁' : '📤'} ${who}: <b>${esc(giftCardName(gift))}</b>${when ? ` <small class="muted">${esc(when)}</small>` : ''}</span>
          </div>`;
}

function giftsHistoryHtml() {
  const gifts = online.social.gifts || {};
  const received = Array.isArray(gifts.received) ? gifts.received : [];
  const sent = Array.isArray(gifts.sent) ? gifts.sent : [];
  const total = received.length + sent.length;
  if (total === 0) return '';
  const rows = [
    ...received.slice(0, 8).map((gift) => giftHistoryRow(gift, true)),
    ...sent.slice(0, 4).map((gift) => giftHistoryRow(gift, false)),
  ];
  return `
    <div class="section-title gift-title">🎁 Gifts <span class="trade-count">${total}</span></div>
    <div class="gift-list">${rows.join('')}</div>`;
}

function friendsPanelHtml() {
  const { friends, invites, trades } = online.social;
  const incoming = trades && Array.isArray(trades.incoming) ? trades.incoming : [];
  const outgoing = trades && Array.isArray(trades.outgoing) ? trades.outgoing : [];
  const tradeCount = incoming.length + outgoing.length;
  return `
    <div class="section-title">👥 Friends${tradeCount > 0 ? ` <span class="trade-count">${tradeCount} trade${tradeCount === 1 ? '' : 's'}</span>` : ''}</div>
    <div class="social-add">
      <input id="friendNameInput" class="online-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Friend's username" value="${esc(online.friendDraft)}">
      <button type="button" class="btn primary" data-action="friend-add">Add friend</button>
    </div>
    ${invites.length > 0
      ? `<div class="invite-list">${invites
          .map(
            (inv) => `
          <div class="social-row invite-row">
            <span>⚔️ <b>${esc(inv.from)}</b> invited you to a battle.</span>
            <button type="button" class="btn small primary" data-action="invite-accept" data-code="${esc(inv.code)}">Join battle</button>
          </div>`,
          )
          .join('')}</div>`
      : ''}
    ${tradeCount > 0
      ? `<div class="trade-list">${incoming.map(incomingTradeRow).join('')}${outgoing.map(outgoingTradeRow).join('')}</div>`
      : ''}
    ${friends.length === 0
      ? `<p class="muted social-empty">No friends yet. Type a username above to add one.</p>`
      : `<div class="friend-list">${friends
          .map(
            (friend) => `
          <div class="social-row friend-row">
            <span class="friend-name"><span class="online-dot ${friend.online ? 'is-online' : 'is-offline'}"></span>${esc(friend.name)} <small class="muted">${friend.online ? 'Online' : 'Offline'}</small></span>
            <span class="social-actions">
              <button type="button" class="btn small" data-action="gift-open" data-name="${esc(friend.name)}">Gift</button>
              <button type="button" class="btn small" data-action="trade-open" data-name="${esc(friend.name)}">Trade</button>
              ${friend.online ? `<button type="button" class="btn small primary" data-action="friend-invite" data-name="${esc(friend.name)}">Invite</button>` : ''}
              <button type="button" class="btn small" data-action="friend-remove" data-name="${esc(friend.name)}">Remove</button>
            </span>
          </div>`,
          )
          .join('')}</div>`}
    ${giftsHistoryHtml()}`;
}

async function onlineOpenGift(name) {
  if (!auth || !auth.token) return;
  online.gift = {
    friend: name,
    card: '',
    giftId: newPurchaseId('gift'),
    error: '',
    note: '',
    busy: false,
  };
  online.screen = 'gift';
  renderOnline();
  // Make sure the account has this device's newest cards before picking one.
  await syncProgress({ quiet: true });
  if (tab !== 'online' || !online.gift || online.gift.friend !== name) return;
  renderOnline();
}

function onlineGiftPick(cardId) {
  const gift = online.gift;
  if (!gift || gift.busy) return;
  const card = getCard(cardId);
  if (!card) return;
  if (isSpecialCard(card)) {
    gift.note = ONLINE_MESSAGES.card_not_giftable;
    renderOnline();
    return;
  }
  gift.note = '';
  gift.card = cardId;
  renderOnline();
}

async function onlineSendGift() {
  const gift = online.gift;
  if (!gift || gift.busy || !auth || !auth.token) return;
  if (!gift.card) {
    gift.error = 'Pick one of your cards to give.';
    renderOnline();
    return;
  }
  gift.busy = true;
  gift.error = '';
  renderOnline();
  const result = await onlineClient.sendGift(auth.token, gift.friend, gift.card, gift.giftId);
  if (tab !== 'online') return;
  gift.busy = false;
  if (!result || !result.ok) {
    const message = (result && result.message) || ONLINE_MESSAGES.server_error;
    if (result && (result.error === 'card_not_giftable' || result.error === 'card_not_tradable')) gift.note = message;
    else gift.error = message;
    renderOnline();
    return;
  }
  const friendName = gift.friend;
  const sent = result.gift || {};
  online.gift = null;
  online.screen = 'menu';
  renderOnline();
  toast(`Gift sent to ${friendName}: ${giftCardName(sent)}.`);
  await syncProgress({ quiet: true });
  await refreshSocial();
}

async function onlineOpenTrade(name) {
  if (!auth || !auth.token) return;
  online.trade = {
    friend: name,
    friendCards: [],
    friendLoaded: false,
    giveCard: '',
    wantCard: '',
    error: '',
    note: '',
    busy: false,
  };
  online.screen = 'trade';
  renderOnline();
  // Make sure the account has this device's newest cards, then load the friend's cards.
  await syncProgress({ quiet: true });
  const result = await onlineClient.getFriendCards(auth.token, name);
  if (tab !== 'online' || !online.trade || online.trade.friend !== name) return;
  online.trade.friendLoaded = true;
  if (result && result.ok && Array.isArray(result.cards)) {
    online.trade.friendCards = result.cards;
  } else {
    online.trade.error = (result && result.message) || ONLINE_MESSAGES.server_error;
  }
  renderOnline();
}

function onlineTradePick(kind, cardId) {
  const trade = online.trade;
  if (!trade || trade.busy) return;
  const card = getCard(cardId);
  if (!card) return;
  if (isSpecialCard(card)) {
    trade.note = ONLINE_MESSAGES.card_not_tradable;
    renderOnline();
    return;
  }
  trade.note = '';
  if (kind === 'give') trade.giveCard = cardId;
  else if (kind === 'want') trade.wantCard = cardId;
  renderOnline();
}

async function onlineSendTrade() {
  const trade = online.trade;
  if (!trade || trade.busy || !auth || !auth.token) return;
  if (!trade.giveCard || !trade.wantCard) {
    trade.error = "Pick one of your cards and one of your friend's cards.";
    renderOnline();
    return;
  }
  trade.busy = true;
  trade.error = '';
  const result = await onlineClient.createTrade(auth.token, trade.friend, trade.giveCard, trade.wantCard);
  if (tab !== 'online') return;
  trade.busy = false;
  if (!result || !result.ok) {
    const message = (result && result.message) || ONLINE_MESSAGES.server_error;
    if (result && result.error === 'card_not_tradable') trade.note = message;
    else trade.error = message;
    renderOnline();
    return;
  }
  const friendName = trade.friend;
  online.trade = null;
  online.screen = 'menu';
  renderOnline();
  toast(`Trade offer sent to ${friendName}.`);
  await refreshSocial();
}

async function onlineTradeAccept(id) {
  if (!auth || !auth.token) return;
  const result = await onlineClient.acceptTrade(auth.token, id);
  if (tab !== 'online') return;
  if (!result || !result.ok) {
    toast((result && result.message) || ONLINE_MESSAGES.server_error);
    await refreshSocial();
    return;
  }
  const offer = result.offer || {};
  toast(`Trade done! You got ${tradeCardName(offer.giveCard, offer.giveStage)} and gave ${tradeCardName(offer.wantCard, offer.wantStage)}.`);
  await syncProgress();
  await syncDaily();
  await refreshSocial();
}

async function onlineTradeDecline(id) {
  if (!auth || !auth.token) return;
  const result = await onlineClient.declineTrade(auth.token, id);
  if (tab !== 'online') return;
  toast(result && result.ok ? 'Trade declined.' : (result && result.message) || ONLINE_MESSAGES.server_error);
  await refreshSocial();
}

async function onlineTradeCancel(id) {
  if (!auth || !auth.token) return;
  const result = await onlineClient.cancelTrade(auth.token, id);
  if (tab !== 'online') return;
  toast(result && result.ok ? 'Trade offer cancelled.' : (result && result.message) || ONLINE_MESSAGES.server_error);
  await refreshSocial();
}

function lobbiesPanelHtml() {
  const { lobbies } = online.social;
  return `
    <div class="section-title">🏟️ Open lobbies</div>
    <div class="social-add">
      <button type="button" class="btn primary" data-action="lobby-create">Create open lobby</button>
      <button type="button" class="btn" data-action="social-refresh">Refresh</button>
    </div>
    ${lobbies.length === 0
      ? `<p class="muted social-empty">No open lobbies right now. Create one and wait for a player to join.</p>`
      : `<div class="lobby-list">${lobbies
          .map(
            (lobby) => `
          <div class="social-row">
            <span>🏟️ <b>${esc(lobby.host)}</b>'s lobby <small class="muted">· ${esc(lobby.code)}</small></span>
            <button type="button" class="btn small primary" data-action="lobby-join" data-code="${esc(lobby.code)}">Join</button>
          </div>`,
          )
          .join('')}</div>`}`;
}

function updateSocialDom() {
  const friendsEl = document.getElementById('friendsPanel');
  if (friendsEl) friendsEl.innerHTML = friendsPanelHtml();
  const lobbiesEl = document.getElementById('lobbiesPanel');
  if (lobbiesEl) lobbiesEl.innerHTML = lobbiesPanelHtml();
}

async function onlineAddFriend() {
  const input = document.getElementById('friendNameInput');
  const name = (input ? input.value : online.friendDraft).trim();
  online.friendDraft = name;
  if (!name) {
    toast('Type a username first.');
    return;
  }
  const result = await onlineClient.addFriend(auth.token, name);
  if (tab !== 'online') return;
  if (!result.ok) {
    toast(result.message || ONLINE_MESSAGES.server_error);
    return;
  }
  online.friendDraft = '';
  toast(`Added ${result.friend.name} as a friend.`);
  await refreshSocial();
}

async function onlineRemoveFriend(name) {
  const result = await onlineClient.removeFriend(auth.token, name);
  if (tab !== 'online') return;
  if (!result.ok) {
    toast(result.message || ONLINE_MESSAGES.server_error);
    return;
  }
  toast(`Removed ${name}.`);
  await refreshSocial();
}

async function onlineInviteFriend(name) {
  if (!onlineTeamReady('invite')) return;
  const result = await onlineClient.inviteFriend(auth.token, name);
  if (tab !== 'online') return;
  if (!result.ok) {
    toast(result.message || ONLINE_MESSAGES.server_error);
    await refreshSocial();
    return;
  }
  online.isPublic = false;
  online.invitedName = result.invited || name;
  onlineSetRoom(result, 'waiting');
  online.error = '';
  renderOnline();
  startOnlinePoll();
  toast(`Invite sent to ${name}.`);
}

async function onlineCreateLobby() {
  if (!onlineTeamReady()) return;
  online.error = '';
  const result = await onlineClient.createRoom(online.username, true);
  if (tab !== 'online') return;
  if (!result.ok) {
    if (result.error === 'offline') {
      onlineGoOffline(result.message);
      return;
    }
    online.error = result.message || ONLINE_MESSAGES.server_error;
    renderOnline();
    return;
  }
  online.isPublic = true;
  online.invitedName = null;
  onlineSetRoom(result, 'waiting');
  renderOnline();
  startOnlinePoll();
}

async function onlineJoinCode(rawCode, fromInvite = false) {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    toast(ONLINE_MESSAGES.bad_code);
    return;
  }
  if (!onlineTeamReady(fromInvite ? 'invite' : 'menu')) return;
  const result = await onlineClient.joinRoom(code, online.username);
  if (tab !== 'online') return;
  if (!result.ok) {
    if (result.error === 'offline') {
      onlineGoOffline(result.message);
      return;
    }
    toast(result.message || ONLINE_MESSAGES.server_error);
    refreshSocial();
    return;
  }
  online.isPublic = false;
  online.invitedName = null;
  onlineSetRoom(result, 'picking');
  online.state = { ok: true, status: 'picking', role: result.role, you: { name: result.name, picked: false, confirmed: false, team: null }, opponent: null, picks: null };
  renderOnline();
  startOnlinePoll();
  if (fromInvite) toast('Joined the battle.');
}

/** Rejoin the room saved on this device after a reload or a dropped connection. */
async function resumeOnlineRoom(savedRoom) {
  const result = await onlineClient.getState(savedRoom.code, savedRoom.token);
  if (tab !== 'online' || !auth) return false;
  if (!result || !result.ok) {
    if (result && result.error === 'offline') {
      // Keep the saved room for the next try.
      online.screen = 'offline';
      online.error = ONLINE_MESSAGES.offline;
      renderOnline();
      return true;
    }
    clearOnlineRoom(storage);
    online.screen = 'menu';
    online.error = '';
    renderOnline();
    toast((result && result.message) || ONLINE_MESSAGES.room_closed);
    return true;
  }
  online.code = savedRoom.code;
  online.token = savedRoom.token;
  online.role = result.role || savedRoom.role;
  online.state = result;
  online.error = '';
  online.joinError = '';
  online.failCount = 0;
  online.reconnecting = false;
  online.replayStarted = false;
  online.battleStep = -1;
  online.current = null;
  online.logLines = [];
  online.rewardHandled = false;
  online.resultReward = false;
  online.resultOffline = false;
  online.teamDraft = [];
  online.draftRoom = '';
  online.teamError = '';
  online.teamBusy = false;
  if (result.status === 'waiting') {
    online.screen = 'waiting';
    renderOnline();
    startOnlinePoll();
    return true;
  }
  if (result.status === 'picking') {
    online.screen = 'picking';
    renderOnline();
    startOnlinePoll();
    return true;
  }
  if (result.status === 'finished' && result.battle) {
    beginOnlineReplay(result.battle);
    return true;
  }
  if (result.status === 'closed') {
    clearOnlineRoom(storage);
    stopOnlinePoll();
    online.screen = 'closed';
    online.closeTitle = 'Room closed';
    online.closeMessage = ONLINE_MESSAGES.room_closed;
    renderOnline();
    return true;
  }
  return false;
}

async function enterOnline() {
  online.screen = 'loading';
  online.error = '';
  renderOnline();
  const health = await onlineClient.health();
  if (tab !== 'online') return;
  if (!health.ok) {
    online.screen = 'offline';
    online.error = ONLINE_MESSAGES.offline;
    renderOnline();
    return;
  }
  const name = auth ? auth.username : onlineIdentity ? onlineIdentity.username : null;
  if (name) {
    online.username = name;
    online.draftName = name;
    const savedRoom = loadOnlineRoom(storage, name);
    if (savedRoom) {
      const resumed = await resumeOnlineRoom(savedRoom);
      if (tab !== 'online') return;
      if (resumed) return;
    }
    online.screen = 'menu';
    renderOnline();
    // A Freddie_Mercury account gets the special cards (asked again once).
    if (tab === 'online') syncSpecialGrant(name);
    return;
  }
  onlineGoOffline(ONLINE_MESSAGES.bad_session);
}

/** Give the Untouchable band cards to this device once. Only the service can say who gets them. */
function grantSpecialCards(cardIds) {
  if (!Array.isArray(cardIds) || cardIds.length === 0) return false;
  let changed = false;
  let band = false;
  let joke = false;
  for (const id of cardIds) {
    const card = getCard(id);
    if (!card || (card.rarity !== SPECIAL_RARITY && card.rarity !== SUSHI_RARITY)) continue;
    if ((profile.collection[card.id] ?? 0) > 0) continue;
    profile.collection = { ...profile.collection, [card.id]: 1 };
    changed = true;
    if (card.rarity === SUSHI_RARITY) joke = true;
    else band = true;
  }
  if (changed) {
    saveProfile();
    if (joke) toast('🤡 You got the Sushi loser card!');
    else if (band) toast('👑 You got the four Untouchable band cards!');
  }
  return changed;
}

/** Put a Season Crown into this device's collection after the server awarded it. */
function grantSeasonRewardCards(rewards) {
  if (!Array.isArray(rewards) || rewards.length === 0) return false;
  let changed = false;
  let message = '';
  for (const reward of rewards) {
    if (!reward || !SEASON_REWARD_CARD_IDS.includes(reward.cardId)) continue;
    const card = getCard(reward.cardId);
    if (!card || (profile.collection[card.id] ?? 0) > 0) continue;
    profile.collection = { ...profile.collection, [card.id]: 1 };
    changed = true;
    if (!message) message = `🏆 Top 3 in Season ${reward.seasonNumber}: you earned the ${card.name}!`;
  }
  if (changed) {
    saveProfile();
    if (message) toast(message);
  }
  return changed;
}

/** Put the Boss Crown into this device's collection after the server awarded it. */
function grantBossRewardCards(data) {
  const reward = data && data.me && data.me.reward;
  if (!reward || !reward.cardId || !BOSS_REWARD_CARD_IDS.includes(reward.cardId)) return false;
  const card = getCard(reward.cardId);
  if (!card || (profile.collection[card.id] ?? 0) > 0) return false;
  profile.collection = { ...profile.collection, [card.id]: 1 };
  saveProfile();
  toast(`👑 Top damage in the boss week: you earned the ${card.name}!`);
  playFlourishFx('crown');
  playSound('win');
  return true;
}

/** Ask the online service for the special cards for this username. Only Freddie_Mercury gets them. */
async function syncSpecialGrant(username) {
  if (!isSpecialUsername(username)) return;
  const needed = String(username).trim().toLowerCase() === SUSHI_USERNAME.toLowerCase() ? [SUSHI_CARD_ID] : SPECIAL_CARD_IDS;
  if (needed.every((id) => (profile.collection[id] ?? 0) > 0)) return;
  const result = await onlineClient.getGrant(username);
  if (tab !== 'online') return;
  if (result && result.ok && Array.isArray(result.cards)) {
    if (grantSpecialCards(result.cards)) renderOnline();
  }
}

function onlineGoOffline(message) {
  resetOnlineRoom();
  online.screen = 'offline';
  online.error = message || ONLINE_MESSAGES.offline;
  renderOnline();
}

function onlineSetRoom(result, screen) {
  online.code = result.code;
  online.token = result.token;
  online.role = result.role;
  online.state = null;
  online.pickKey = '';
  online.teamDraft = [];
  online.draftRoom = '';
  online.teamError = '';
  online.teamBusy = false;
  online.reconnecting = false;
  saveOnlineRoom(storage, { code: result.code, token: result.token, role: result.role, name: online.username });
  online.failCount = 0;
  online.replayStarted = false;
  online.battleStep = -1;
  online.current = null;
  online.logLines = [];
  online.rewardHandled = false;
  online.resultReward = false;
  online.resultOffline = false;
  online.screen = screen;
}

async function onlineCreateRoom() {
  if (!onlineTeamReady()) return;
  online.error = '';
  const result = await onlineClient.createRoom(online.username);
  if (tab !== 'online') return;
  if (!result.ok) {
    if (result.error === 'offline') {
      onlineGoOffline(result.message);
      return;
    }
    online.error = result.message || ONLINE_MESSAGES.server_error;
    renderOnline();
    return;
  }
  onlineSetRoom(result, 'waiting');
  renderOnline();
  startOnlinePoll();
}

async function onlineJoinRoom() {
  const input = document.getElementById('onlineCodeInput');
  const code = normalizeRoomCode(input ? input.value : online.joinCode);
  online.joinCode = code;
  if (code.length !== 6) {
    online.joinError = ONLINE_MESSAGES.bad_code;
    renderOnline();
    return;
  }
  if (!onlineTeamReady('join')) return;
  online.joinError = '';
  const result = await onlineClient.joinRoom(code, online.username);
  if (tab !== 'online') return;
  if (!result.ok) {
    if (result.error === 'offline') {
      onlineGoOffline(result.message);
      return;
    }
    online.joinError = result.message || ONLINE_MESSAGES.server_error;
    renderOnline();
    return;
  }
  online.isPublic = false;
  online.invitedName = null;
  onlineSetRoom(result, 'picking');
  online.state = { ok: true, status: 'picking', role: result.role, you: { name: result.name, picked: false }, opponent: null, picks: null };
  renderOnline();
  startOnlinePoll();
}

/** Cards this player can put on an online team (best first, with real level and stage). */
function onlineTeamCards() {
  return ownedCardsByPower(profile).map((card) => effectiveCard(profile, card.id) || card);
}

/** The last team saved on the account, keeping only cards this player still owns. */
function onlineSavedTeam() {
  const owned = new Set(onlineTeamCards().map((card) => card.id));
  const saved = Array.isArray(profile.onlineTeam) ? profile.onlineTeam : [];
  const ids = [];
  for (const id of saved) {
    if (owned.has(id) && !ids.includes(id)) ids.push(id);
    if (ids.length === ONLINE_TEAM_SIZE) break;
  }
  return ids;
}

/** True when the player has at least 3 cards. Shows a clear message when not. */
function onlineTeamReady(where = 'menu') {
  const count = onlineTeamCards().length;
  if (count >= ONLINE_TEAM_SIZE) return true;
  const msg = `${ONLINE_MESSAGES.need_three_cards} You have ${count} of ${ONLINE_TEAM_SIZE} cards.`;
  if (where === 'join') {
    online.joinError = msg;
    if (tab === 'online') renderOnline();
  } else if (where === 'invite') {
    toast(msg);
  } else {
    online.error = msg;
    if (tab === 'online' && online.screen === 'menu') renderOnline();
  }
  return false;
}

/** Start the pick screen with the saved team ready (or the locked team after a reconnect). */
function ensureOnlineDraft() {
  const code = online.code || '';
  if (online.draftRoom === code) return;
  const you = online.state && online.state.you;
  if (you && you.confirmed && Array.isArray(you.team)) {
    online.teamDraft = [...you.team];
  } else {
    online.teamDraft = onlineSavedTeam();
  }
  online.draftRoom = code;
  online.teamError = '';
}

function onlineTeamToggle(cardId) {
  ensureOnlineDraft();
  if (online.state && online.state.you && online.state.you.confirmed) return;
  const draft = online.teamDraft;
  const at = draft.indexOf(cardId);
  if (at >= 0) {
    draft.splice(at, 1);
  } else if (draft.length >= ONLINE_TEAM_SIZE) {
    toast(`Your team is full. Remove a card first.`);
    return;
  } else {
    draft.push(cardId);
  }
  online.teamError = '';
  renderOnline();
}

function onlineTeamMove(index, delta) {
  ensureOnlineDraft();
  const draft = online.teamDraft;
  const to = index + delta;
  if (index < 0 || index >= draft.length || to < 0 || to >= draft.length) return;
  const [cardId] = draft.splice(index, 1);
  draft.splice(to, 0, cardId);
  online.teamError = '';
  renderOnline();
}

function onlineTeamRemove(index) {
  ensureOnlineDraft();
  if (index < 0 || index >= online.teamDraft.length) return;
  online.teamDraft.splice(index, 1);
  online.teamError = '';
  renderOnline();
}

async function onlineConfirmTeam() {
  if (!online.code || !online.token || online.teamBusy) return;
  ensureOnlineDraft();
  if (online.teamDraft.length !== ONLINE_TEAM_SIZE) {
    online.teamError = ONLINE_MESSAGES.bad_team;
    renderOnline();
    return;
  }
  const team = [...online.teamDraft];
  online.teamBusy = true;
  online.teamError = '';
  renderOnline();
  const result = await onlineClient.pickCard(online.code, online.token, team);
  online.teamBusy = false;
  if (tab !== 'online') return;
  if (!result.ok) {
    if (result.error === 'offline') {
      online.teamError = result.message || ONLINE_MESSAGES.offline;
      renderOnline();
      return;
    }
    if (['expired', 'not_in_room', 'room_closed'].includes(result.error)) {
      stopOnlinePoll();
      clearOnlineRoom(storage);
      online.screen = 'closed';
      online.closeTitle = result.error === 'expired' ? 'Code expired' : 'Room closed';
      online.closeMessage = result.message || ONLINE_MESSAGES.room_closed;
      renderOnline();
      return;
    }
    online.teamError = result.message || ONLINE_MESSAGES.server_error;
    renderOnline();
    return;
  }
  online.state = result;
  online.teamDraft = [...team];
  online.draftRoom = online.code;
  online.teamError = '';
  // Save the last team choice on this device too; the account save is already done on the server.
  profile.onlineTeam = team;
  saveProfile();
  renderOnline();
  if (result.status === 'finished' && result.battle) beginOnlineReplay(result.battle);
  else if (!onlinePollTimer) startOnlinePoll();
}

async function onlineLeave() {
  const code = online.code;
  const token = online.token;
  resetOnlineRoom();
  if (code && token) {
    await onlineClient.leaveRoom(code, token);
  }
  online.screen = 'menu';
  online.error = '';
  renderOnline();
}

async function pollOnline() {
  if (onlinePollBusy || !online.code || !online.token || tab !== 'online') return;
  if (!['waiting', 'picking'].includes(online.screen)) return;
  onlinePollBusy = true;
  let result;
  try {
    result = await onlineClient.getState(online.code, online.token);
  } finally {
    onlinePollBusy = false;
  }
  if (tab !== 'online' || !online.code) return;
  if (!result || !result.ok) {
    const error = result || { error: 'offline', message: ONLINE_MESSAGES.offline };
    if (error.error === 'offline') {
      online.failCount += 1;
      // Keep the room and the saved token. Keep polling and reconnect when the internet is back.
      if (online.failCount >= 3 && !online.reconnecting) {
        online.reconnecting = true;
        if (tab === 'online' && ['waiting', 'picking'].includes(online.screen)) renderOnline();
      }
      return;
    }
    stopOnlinePoll();
    clearOnlineRoom(storage);
    online.screen = 'closed';
    online.closeTitle = error.error === 'expired' ? 'Code expired' : 'Room closed';
    online.closeMessage = error.message || ONLINE_MESSAGES.room_closed;
    renderOnline();
    return;
  }
  const wasReconnecting = online.reconnecting;
  online.failCount = 0;
  online.reconnecting = false;
  online.state = result;

  if (result.status === 'waiting') {
    if (online.screen !== 'waiting' || wasReconnecting) {
      online.screen = 'waiting';
      renderOnline();
    }
    return;
  }
  if (result.status === 'closed') {
    stopOnlinePoll();
    clearOnlineRoom(storage);
    online.screen = 'closed';
    if (result.closedBy === online.role) {
      online.closeTitle = 'You left the room';
      online.closeMessage = 'You left the room.';
    } else {
      online.closeTitle = 'Friend left';
      online.closeMessage = `${(result.opponent && result.opponent.name) || 'Your friend'} left the room.`;
    }
    renderOnline();
    return;
  }
  if (result.status === 'picking') {
    const you = result.you || {};
    const opp = result.opponent || null;
    const key = `${you.confirmed ? '1' : '0'}:${opp ? (opp.confirmed ? '1' : '0') + (opp.away ? 'a' : '') : 'none'}:${wasReconnecting ? 'r' : ''}`;
    if (online.screen !== 'picking' || key !== online.pickKey) {
      online.screen = 'picking';
      online.pickKey = key;
      renderOnline();
    }
    return;
  }
  if (result.status === 'finished' && result.battle && !online.replayStarted) {
    beginOnlineReplay(result.battle);
  }
}

function beginOnlineReplay(battle) {
  stopOnlinePoll();
  online.replayStarted = true;
  online.screen = 'battle';
  online.battle = battle;
  online.battleStep = -1;
  online.logLines = [];
  online.current = battle.steps[0] ? battle.steps[0].players : null;
  if (tab === 'online') renderOnline();
  onlineReplayTimer = setTimeout(playOnlineBattleStep, 700);
}

function playOnlineBattleStep() {
  onlineReplayTimer = null;
  const battle = online.battle;
  if (!battle) return;
  online.battleStep += 1;
  if (online.battleStep >= battle.steps.length) {
    finishOnlineReplay();
    return;
  }
  const step = battle.steps[online.battleStep];
  online.current = step;
  online.logLines.push(...step.events);
  if (online.logLines.length > 8) online.logLines = online.logLines.slice(-8);
  if (tab === 'online' && online.screen === 'battle') renderOnlineBattleScreen();
  onlineReplayTimer = setTimeout(playOnlineBattleStep, 850);
}

async function finishOnlineReplay() {
  const battle = online.battle;
  if (!battle) return;
  online.current = battle.steps[battle.steps.length - 1] || null;
  const draw = battle.winnerRole === null;
  const won = !draw && battle.winnerRole === online.role;
  if (!online.rewardHandled) {
    online.rewardHandled = true;
    online.resultReward = false;
    online.resultOffline = false;
    if (draw) {
      // Both cards were Untouchable. No reward and no loss is recorded.
    } else if (won) {
      const result = await onlineClient.claimReward(online.code, online.token);
      if (result && result.ok && result.won && result.granted) {
        profile = recordBattle(profile, { won: true, reward: true, online: true });
        saveProfile();
        online.resultReward = true;
      } else if (!result || !result.ok) {
        online.resultOffline = true;
      }
    } else {
      profile = recordBattle(profile, { won: false, reward: false });
      saveProfile();
    }
    reportDailyEvent('online_battle', 1);
  }
  online.screen = 'result';
  if (tab === 'online') {
    renderOnline();
  }
}

function onlineOpponentName() {
  if (online.state && online.state.opponent) return online.state.opponent.name;
  if (online.battle) {
    const foeRole = online.role === 'host' ? 'guest' : 'host';
    const last = online.battle.steps[online.battle.steps.length - 1];
    return last && last.players[foeRole] ? last.players[foeRole].name : 'Friend';
  }
  return 'Friend';
}

function onlineTeamSlotHtml(cardId, index, locked) {
  const base = getCard(cardId);
  const card = base ? ((profile.collection[cardId] ?? 0) > 0 ? effectiveCard(profile, cardId) || base : base) : effectiveCard(profile, cardId);
  if (!card) return '';
  const loser = isLoserCard(card);
  const nick = nicknameFor(profile, card.id);
  return `
    <div class="online-team-slot">
      <span class="ots-num">${index + 1}</span>
      <img class="ots-art" src="${esc(card.image)}" alt="" decoding="async">
      <div class="ots-info">
        <span class="ots-name">${esc(loser ? shownName(card) : card.name)}</span>
        ${nick ? `<span class="ots-nick">“${esc(nick)}”</span>` : card.fused ? `<span class="ots-nick">${card.refined ? '✦ Refined' : '🧬 Fused'}</span>` : ''}
        <span class="ots-stats ${bigNum(shownAttack(card), shownHealth(card)) ? 'big-num' : ''} ${loser ? 'fake-stats' : ''}">⚔️ ${shownAttack(card)} · ❤️ ${shownHealth(card)}</span>
      </div>
      ${locked
        ? ''
        : `<span class="ots-actions">
            <button type="button" class="ots-btn" data-action="online-team-up" data-index="${index}" aria-label="Move card ${index + 1} up" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ots-btn" data-action="online-team-down" data-index="${index}" aria-label="Move card ${index + 1} down" ${index === online.teamDraft.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="ots-btn remove" data-action="online-team-remove" data-index="${index}" aria-label="Remove card ${index + 1}">✕</button>
          </span>`}
    </div>`;
}

function onlinePickingHtml() {
  const state = online.state || {};
  const opponent = state.opponent;
  const myName = (state.you && state.you.name) || online.username;
  const confirmed = Boolean(state.you && state.you.confirmed);
  const owned = onlineTeamCards();
  ensureOnlineDraft();
  const draft = online.teamDraft.slice(0, ONLINE_TEAM_SIZE);
  const reconnecting = online.reconnecting
    ? '<p class="online-note">Connection lost. Reconnecting…</p>'
    : '';
  const away = opponent && opponent.away
    ? `<p class="online-error">${esc(opponent.name)} looks disconnected. You can leave the room.</p>`
    : '';
  const top = `
    <div class="battle-top"><div class="bt-title">🌐 Online team battle</div><div class="spacer"></div><span class="chip">vs ${esc(opponent ? opponent.name : 'Friend')}</span></div>`;

  if (owned.length < ONLINE_TEAM_SIZE) {
    return `${top}
      <section class="panel empty-state">
        <div class="es-emoji" aria-hidden="true">🎴</div>
        <h2>You need 3 cards to fight online</h2>
        <p>You have ${owned.length} of ${ONLINE_TEAM_SIZE} cards. Open rips to get more cards, then come back to battle.</p>
        ${online.teamError ? `<p class="online-error">${esc(online.teamError)}</p>` : ''}
        <button type="button" class="btn big" data-action="online-leave">Back to Online</button>
      </section>`;
  }

  if (confirmed) {
    const team = Array.isArray(state.you.team) && state.you.team.length ? state.you.team : draft;
    const oppName = opponent ? opponent.name : 'your friend';
    const oppReady = Boolean(opponent && opponent.confirmed);
    return `${top}
      <section class="panel stack">
        <div class="section-title">Your team is locked in</div>
        <div class="online-team-list">
          ${team.map((id, index) => onlineTeamSlotHtml(id, index, true)).join('')}
        </div>
        <p class="muted" style="font-size:13px">Card 1 fights first. A card that wins keeps its remaining health for the next fight.</p>
        ${reconnecting}
        ${away}
        <div class="online-wait"><span class="online-dot"></span>${
          oppReady
            ? `${esc(oppName)} confirmed their team. The fight starts…`
            : `Waiting for ${esc(oppName)} to confirm their team…`
        }</div>
        <div class="rip-actions" style="margin-top:12px">
          <button type="button" class="btn big" data-action="online-leave">Leave room</button>
        </div>
      </section>`;
  }

  const full = draft.length === ONLINE_TEAM_SIZE;
  const slots = [];
  for (let i = 0; i < ONLINE_TEAM_SIZE; i += 1) {
    if (draft[i]) slots.push(onlineTeamSlotHtml(draft[i], i, false));
    else slots.push(`
      <div class="online-team-slot empty">
        <span class="ots-num">${i + 1}</span>
        <span class="ots-empty">Empty</span>
      </div>`);
  }
  const remaining = ONLINE_TEAM_SIZE - draft.length;
  const oppText = opponent && opponent.confirmed ? ` ${esc(opponent.name)} already confirmed their team.` : '';
  const confirmLabel = online.teamBusy
    ? 'Confirming…'
    : full
      ? 'Confirm team'
      : `Pick ${remaining} more card${remaining === 1 ? '' : 's'}`;
  return `${top}
    <section class="panel stack">
      <div>
        <div class="section-title">Pick your team of 3 cards</div>
        <p class="muted" style="font-size:14px">You are ${esc(myName)}, battling ${esc(opponent ? opponent.name : 'your friend')}. Pick 3 cards in order. Card 1 fights first. Reorder them with ↑ and ↓, then confirm.${oppText}</p>
      </div>
      ${reconnecting}
      ${away}
      <div class="online-team-list">${slots.join('')}</div>
      ${online.teamError ? `<p class="online-error">${esc(online.teamError)}</p>` : ''}
      <button type="button" class="btn primary big" data-action="online-team-confirm" ${full && !online.teamBusy ? '' : 'disabled'}>${confirmLabel}</button>
      ${draft.length > 0 ? '<button type="button" class="btn small ghost" data-action="online-team-clear">Clear team</button>' : ''}
      <div class="rip-actions">
        <button type="button" class="btn big" data-action="online-leave">Leave room</button>
      </div>
    </section>
    <section class="panel stack">
      <div class="section-title">Your cards</div>
      <p class="muted" style="font-size:13px">Tap a card to add it to your team. Tap a chosen card to take it out.</p>
      <div class="pick-grid">
        ${owned
          .map((card) => pickCardHtml(card, `data-action="online-team-toggle" data-card="${card.id}" ${draft.includes(card.id) ? 'selected' : ''}`, nicknameFor(profile, card.id)))
          .join('')}
      </div>
    </section>`;
}

function onlineRosterHtml(battle, players, winnerRole) {
  if (!battle || !battle.teams || !players) return '';
  const myRole = online.role;
  const foeRole = myRole === 'host' ? 'guest' : 'host';
  const row = (role, label) => {
    const ids = Array.isArray(battle.teams[role]) ? battle.teams[role] : [];
    const activeId = players[role] ? players[role].card_id : null;
    const activeIndex = ids.indexOf(activeId);
    const loserSide = winnerRole && role !== winnerRole;
    const chips = ids
      .map((id, index) => {
        const card = getCard(id) || fusionFor(profile, id);
        const name = card ? card.name : 'Fused card';
        const nick = role === myRole ? nicknameFor(profile, id) : '';
        const state = loserSide ? 'out' : index < activeIndex ? 'out' : index === activeIndex ? 'active' : 'waiting';
        return `<span class="online-team-chip ${state}">${esc(name)}${nick ? ` <span class="nick-inline">“${esc(nick)}”</span>` : ''}</span>`;
      })
      .join('');
    return `<div class="online-roster"><span class="online-roster-label">${esc(label)}</span><span class="online-roster-cards">${chips}</span></div>`;
  };
  const foeName = (players[foeRole] && players[foeRole].name) || 'Friend';
  return `<div class="online-rosters">${row(myRole, 'You')}${row(foeRole, foeName)}</div>`;
}

function renderOnlineBattleScreen() {
  if (tab !== 'online' || !online.battle) return;
  const battle = online.battle;
  const myRole = online.role;
  const foeRole = myRole === 'host' ? 'guest' : 'host';
  const step = online.current && online.current.players ? online.current : null;
  const firstStep = battle.steps && battle.steps[0];
  const players = step ? step.players : firstStep ? firstStep.players : null;
  if (!players) return;
  const finished = Boolean(step && step.status === 'finished');
  const active = Boolean(step && step.status === 'active');
  const turnRole = step && step.turn ? step.turn : 'host';
  const winnerRole = finished && step ? step.winner : null;
  let turnText;
  if (!step) turnText = 'Get ready…';
  else if (finished) turnText = 'Team battle finished';
  else if (turnRole === myRole) turnText = 'Your turn';
  else turnText = `${players[turnRole].name}'s turn`;
  const lines = online.logLines.slice(-8);

  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">🌐 Online team battle</div>
      <div class="spacer"></div>
      <span class="chip">3 vs 3</span>
    </div>
    ${onlineRosterHtml(battle, players, winnerRole)}
    <div class="battle">
      ${fighterHtml(players[foeRole], { isFoe: true, isTurn: active && turnRole === foeRole, isWinner: winnerRole === foeRole })}
      <div class="log" id="battleLog" aria-live="polite">
        <div class="log-turn">${esc(turnText)}</div>
        ${lines.length === 0 ? '<p>The teams are ready…</p>' : lines.map((line) => `<p>${esc(line)}</p>`).join('')}
      </div>
      ${fighterHtml(players[myRole], { isFoe: false, isTurn: active && turnRole === myRole, isWinner: winnerRole === myRole })}
    </div>
    <p class="muted" style="text-align:center;font-size:13px;margin-top:12px">3 vs 3 team battle. Card 1 of each side starts. A card that wins keeps its remaining HP for the next fight.</p>`;
  const logEl = document.getElementById('battleLog');
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
}

function onlineDuelLogHtml(battle) {
  const duels = Array.isArray(battle && battle.duels) ? battle.duels : [];
  if (duels.length === 0) return '';
  const rows = duels
    .map((duel) => {
      const winner = esc(duel.winnerCardName || 'Card');
      const loser = esc(duel.loserCardName || 'Card');
      const winnerWho = duel.winnerName ? ` <small class="muted">(${esc(duel.winnerName)})</small>` : '';
      const loserWho = duel.loserName ? ` <small class="muted">(${esc(duel.loserName)})</small>` : '';
      return `<li><span class="duel-win">${winner}</span>${winnerWho} beat <span class="duel-lose">${loser}</span>${loserWho}</li>`;
    })
    .join('');
  return `<div class="online-duel-log"><div class="section-title">Team fight log</div><ol>${rows}</ol></div>`;
}

function showOnlineResultOverlay() {
  const battle = online.battle;
  if (!battle || tab !== 'online') return;
  const draw = battle.winnerRole === null;
  const won = !draw && battle.winnerRole === online.role;
  const oppName = onlineOpponentName();
  const duels = Array.isArray(battle.duels) ? battle.duels : [];
  const myRole = online.role;
  const foeRole = myRole === 'host' ? 'guest' : 'host';
  const score = { host: 0, guest: 0 };
  for (const duel of duels) {
    if (duel.winnerRole === 'host' || duel.winnerRole === 'guest') score[duel.winnerRole] += 1;
  }
  const title = draw ? 'Draw!' : won ? 'You win!' : `${esc(battle.winnerName)} wins!`;
  const sub = draw
    ? 'Both active cards are Untouchable, so nobody takes damage. The team battle reached the move limit.'
    : `${esc(battle.winnerName)}'s team wins the team battle, <span class="online-score">${score[myRole]}–${score[foeRole]}</span>.`;
  const duelLog = onlineDuelLogHtml(battle);
  let rewardHtml;
  if (draw) {
    rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">🌐 Online team battle vs ${esc(oppName)}. Two Untouchable cards cannot hurt each other.</div></div>`;
  } else if (won && online.resultReward) {
    rewardHtml = `<div class="result-reward">🎁 You got +${BATTLE_REWARD.coins} 🪙 coins and +${BATTLE_REWARD.extraRips} 🎟️ extra rip!<div class="rr-line">🌐 Online team battle vs ${esc(oppName)}</div></div>`;
  } else if (won && online.resultOffline) {
    rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">🌐 Online team battle vs ${esc(oppName)}. The online service was not reachable, so the reward could not be claimed.</div></div>`;
  } else if (won) {
    rewardHtml = `<div class="result-reward">Reward already claimed<div class="rr-line">🌐 Online team battle vs ${esc(oppName)}. Each win gives the reward once.</div></div>`;
  } else {
    rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">🌐 Online team battle vs ${esc(oppName)}. Win a battle to get ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip.</div></div>`;
  }
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="result-emoji" aria-hidden="true">${draw ? '🤝' : won ? '🏆' : '💀'}</div>
      <div class="result-title">${title}</div>
      <p class="result-sub">${sub}</p>
      ${duelLog}
      ${rewardHtml}
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="online-play-again">Play again</button>
        <button type="button" class="btn big" data-action="online-back">Back to Online</button>
      </div>
    </div>`;
}

function renderOnline() {
  if (tab !== 'online') return;

  if (online.screen === 'loading') {
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🌐 Play online</div></div>
      <section class="panel empty-state"><div class="es-emoji" aria-hidden="true">🌐</div><h2>Connecting…</h2><p>Checking online play.</p></section>`;
    return;
  }

  if (online.screen === 'offline') {
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🌐 Play online</div></div>
      <section class="panel empty-state">
        <div class="es-emoji" aria-hidden="true">📡</div>
        <h2>Online play needs internet.</h2>
        <p>Connect to the internet and try again. The rest of the game still works offline.</p>
        <button type="button" class="btn primary big" data-action="online-retry">Try again</button>
      </section>`;
    return;
  }

  if (online.screen === 'menu') {
    const you = online.username || 'Player';
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🌐 Play online</div></div>
      <section class="panel stack">
        <div class="online-you">
          <span class="chip">👤 You: <b>${esc(you)}</b></span>
          <span class="chip">🌐 3 vs 3 team battle</span>
        </div>
        ${String(you).trim().toLowerCase() === SUSHI_USERNAME.toLowerCase()
          ? `<p class="special-note">🤡 The <b class="rarity-text r-joke">Loser</b> card is in your collection: Sushi the Loser. It looks strong, but it really has attack -99 and health 0.1. Its move <b>registered no d</b> heals the opponent by 99.</p>`
          : String(you).trim().toLowerCase() === 'freddie_mercury'
            ? `<p class="special-note">👑 <b class="rarity-text r-untouchable">Queen</b> is in your collection: Freddie Mercury, Brian May, Roger Taylor and John Deacon. They are Untouchable.</p>`
            : ''}
        <p class="muted" style="font-size:14px">Battle a friend in a 3 vs 3 team fight. Each of you picks 3 cards from your own collection, in order. The team with cards left wins. The winner gets ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip, the same as a computer win.</p>
        ${onlineTeamCards().length < ONLINE_TEAM_SIZE ? `<p class="online-error">${esc(ONLINE_MESSAGES.need_three_cards)} You have ${onlineTeamCards().length} of ${ONLINE_TEAM_SIZE} cards.</p>` : ''}
        ${online.error ? `<p class="online-error">${esc(online.error)}</p>` : ''}
        <button type="button" class="btn primary big" data-action="online-create">Create a code</button>
        <button type="button" class="btn big" data-action="online-join-open">Join with a code</button>
      </section>
      <section class="panel stack">
        <div id="friendsPanel">${friendsPanelHtml()}</div>
      </section>
      <section class="panel stack">
        <div id="lobbiesPanel">${lobbiesPanelHtml()}</div>
      </section>
      <section class="panel">
        <div class="section-title">How it works</div>
        <p class="muted" style="font-size:14px">1. One player taps <b>Create a code</b> and sends the 6-character code to a friend.<br>2. The friend taps <b>Join with a code</b> and types the code.<br>3. Both pick 3 cards in order and confirm. Then the 3 vs 3 fight starts.<br><b>Team fight:</b> card 1 of each side starts. When a card is knocked out, the next card on that side comes in. A card that survives keeps its remaining health. The side with cards left wins.<br><br><b>Friends:</b> add a player by username. See who is online, invite an online friend to a battle, trade cards, gift cards, or remove them. The list is saved to your account.<br><b>Trading:</b> tap <b>Trade</b> on a friend to offer one of your cards for one of their cards. They can accept or decline. Only one card goes each way, and special cards cannot be traded.<br><b>Gifts:</b> tap <b>Gift</b> on a friend to send one of your cards right away. Only one gift per player each day, and a friend can only get the same card once per day. Special cards cannot be gifted.<br><b>Open lobbies:</b> create a public lobby or join one from the list. The list refreshes by itself. A lobby that has already closed will tell you when you try to join.</p>
      </section>`;
    if (!socialPollTimer) startSocialPoll();
    return;
  }
  stopSocialPoll();

  if (online.screen === 'gift') {
    const gift = online.gift;
    if (!gift) {
      online.screen = 'menu';
      renderOnline();
      return;
    }
    const owned = [...collectionRows(profile), ...fusionsFor(profile).map((card) => ({ card, quantity: 1 }))];
    const cards = owned
      .map(({ card, quantity }) => {
        const disp = card.fused ? card : effectiveCard(profile, card.id) || card;
        const special = isSpecialCard(card) || Boolean(card.fused || card.untradable);
        const selected = gift.card === card.id;
        const nick = nicknameFor(profile, card.id);
        return `
          <button type="button" class="card-tile r-${card.rarity} ${selected ? 'selected' : ''} ${disp.ascended ? 'ascended' : disp.evolved ? 'evolved' : ''} ${card.fused ? 'fused-card' : ''} ${special ? 'trade-special' : ''}"
            data-action="gift-pick" data-card="${card.id}">
            <span class="ct-art"><img src="${esc(disp.image)}" alt="" loading="lazy" decoding="async"></span>
            <span class="ct-name">${esc(isLoserCard(card) ? shownName(card) : disp.name)}</span>
            ${nick ? `<span class="ct-nick">“${esc(nick)}”</span>` : ''}
            ${hasForm(disp) ? `<span class="ct-level">${formLabel(disp.level, disp.stage)}</span>` : card.fused ? `<span class="ct-level">${card.refined ? '✦ Refined' : '🧬 Fused'}</span>` : ''}
            <span class="ct-qty">${card.fused ? 'Not giftable' : special ? 'Not giftable' : `×${quantity}`}</span>
          </button>`;
      })
      .join('');
    const picked = gift.card ? effectiveCard(profile, gift.card) : null;
    const pickedNick = gift.card ? nicknameFor(profile, gift.card) : '';
    const pickedLabel = gift.card ? `${tradeCardName(gift.card, picked ? picked.stage : 1)}${pickedNick ? ` “${pickedNick}”` : ''}` : 'Pick a card';
    const ready = Boolean(gift.card) && !gift.busy;
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🎁 Gift to ${esc(gift.friend)}</div></div>
      <section class="panel stack">
        <p class="muted" style="font-size:14px">Pick one card from your collection. ${esc(gift.friend)} gets it right away. No trade needed.</p>
        ${gift.note ? `<p class="trade-note">${esc(gift.note)}</p>` : ''}
        ${gift.error ? `<p class="online-error">${esc(gift.error)}</p>` : ''}
        <div class="trade-summary">
          <div><small class="muted">You give</small><br><b>${esc(pickedLabel)}</b></div>
        </div>
      </section>
      <section class="panel stack">
        <div class="section-title">Your cards</div>
        ${cards ? `<div class="card-grid trade-grid">${cards}</div>` : '<p class="muted">You have no cards to give.</p>'}
      </section>
      <section class="panel stack">
        <p class="muted" style="font-size:13px">One gift per player each day. A friend can only get each card once per day. Special cards cannot be gifted: Sushi the Loser and the Freddie, Brian, Roger and John band cards.</p>
        <button type="button" class="btn primary big" data-action="gift-send" ${ready ? '' : 'disabled'}>${gift.busy ? 'Sending…' : 'Send gift'}</button>
        <button type="button" class="btn big" data-action="gift-back">Back</button>
      </section>`;
    return;
  }

  if (online.screen === 'trade') {
    const trade = online.trade;
    if (!trade) {
      online.screen = 'menu';
      renderOnline();
      return;
    }
    const owned = [...collectionRows(profile), ...fusionsFor(profile).map((card) => ({ card, quantity: 1 }))];
    const mine = owned
      .map(({ card, quantity }) => {
        const disp = card.fused ? card : effectiveCard(profile, card.id) || card;
        const special = isSpecialCard(card) || Boolean(card.fused || card.untradable);
        const selected = trade.giveCard === card.id;
        const nick = nicknameFor(profile, card.id);
        return `
          <button type="button" class="card-tile r-${card.rarity} ${selected ? 'selected' : ''} ${disp.ascended ? 'ascended' : disp.evolved ? 'evolved' : ''} ${card.fused ? 'fused-card' : ''} ${special ? 'trade-special' : ''}"
            data-action="trade-pick-give" data-card="${card.id}">
            <span class="ct-art"><img src="${esc(disp.image)}" alt="" loading="lazy" decoding="async"></span>
            <span class="ct-name">${esc(isLoserCard(card) ? shownName(card) : disp.name)}</span>
            ${nick ? `<span class="ct-nick">“${esc(nick)}”</span>` : ''}
            ${hasForm(disp) ? `<span class="ct-level">${formLabel(disp.level, disp.stage)}</span>` : card.fused ? `<span class="ct-level">${card.refined ? '✦ Refined' : '🧬 Fused'}</span>` : ''}
            <span class="ct-qty">${card.fused ? 'Not tradable' : special ? 'Not tradable' : `×${quantity}`}</span>
          </button>`;
      })
      .join('');
    const theirs = trade.friendCards
      .map((item) => {
        const card = getCard(item.id);
        if (!card) return '';
        const selected = trade.wantCard === item.id;
        const special = item.tradable === false || isSpecialCard(card);
        const stage = Number(item.stage) || 1;
        const friendNick = item.nickname || '';
        return `
          <button type="button" class="card-tile r-${card.rarity} ${selected ? 'selected' : ''} ${stage === ASCEND_STAGE ? 'ascended' : stage > 1 ? 'evolved' : ''} ${special ? 'trade-special' : ''}"
            data-action="trade-pick-want" data-card="${card.id}">
            <span class="ct-art"><img src="${esc(tradeCardImage(item.id, stage))}" alt="" loading="lazy" decoding="async"></span>
            <span class="ct-name">${esc(isLoserCard(card) ? shownName(card) : tradeCardName(item.id, stage))}</span>
            ${friendNick ? `<span class="ct-nick">“${esc(friendNick)}”</span>` : ''}
            ${stage > 1 ? `<span class="ct-level">${tradeStageLabel(stage)}</span>` : ''}
            <span class="ct-qty">${special ? 'Not tradable' : `×${item.quantity}`}</span>
          </button>`;
      })
      .join('');
    const myPick = trade.giveCard ? effectiveCard(profile, trade.giveCard) : null;
    const giveNick = trade.giveCard ? nicknameFor(profile, trade.giveCard) : '';
    const giveLabel = trade.giveCard ? `${tradeCardName(trade.giveCard, myPick ? myPick.stage : 1)}${giveNick ? ` “${giveNick}”` : ''}` : 'Pick a card';
    const theirPick = trade.friendCards.find((item) => item.id === trade.wantCard);
    const wantNick = (theirPick && theirPick.nickname) || '';
    const wantLabel = trade.wantCard ? `${tradeCardName(trade.wantCard, theirPick ? theirPick.stage : 1)}${wantNick ? ` “${wantNick}”` : ''}` : 'Pick a card';
    const ready = Boolean(trade.giveCard && trade.wantCard) && !trade.busy;
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🔁 Trade with ${esc(trade.friend)}</div></div>
      <section class="panel stack">
        <p class="muted" style="font-size:14px">One card for one card. Pick one of your cards to give, and one of ${esc(trade.friend)}'s cards to ask for.</p>
        ${trade.note ? `<p class="trade-note">${esc(trade.note)}</p>` : ''}
        ${trade.error ? `<p class="online-error">${esc(trade.error)}</p>` : ''}
        <div class="trade-summary">
          <div><small class="muted">You give</small><br><b>${esc(giveLabel)}</b></div>
          <div class="trade-arrow">⇄</div>
          <div><small class="muted">You get</small><br><b>${esc(wantLabel)}</b></div>
        </div>
      </section>
      <section class="panel stack">
        <div class="section-title">1. Pick one of your cards to give</div>
        ${owned.length === 0
          ? `<p class="muted social-empty">You have no cards to trade. Rip a pack first.</p>`
          : `<div class="card-grid trade-grid">${mine}</div>`}
      </section>
      <section class="panel stack">
        <div class="section-title">2. Pick a card to ask from ${esc(trade.friend)}</div>
        ${!trade.friendLoaded
          ? `<p class="muted social-empty">Loading ${esc(trade.friend)}'s cards…</p>`
          : trade.friendCards.length === 0
            ? `<p class="muted social-empty">${esc(trade.friend)} has no cards to trade right now.</p>`
            : `<div class="card-grid trade-grid">${theirs}</div>`}
      </section>
      <section class="panel stack">
        <p class="muted" style="font-size:13px">Special cards cannot be traded: Sushi the Loser and the Freddie, Brian, Roger and John band cards. An offer expires after 24 hours.</p>
        <button type="button" class="btn primary big" data-action="trade-send" ${ready ? '' : 'disabled'}>${trade.busy ? 'Sending…' : 'Send offer'}</button>
        <button type="button" class="btn big" data-action="trade-back">Back</button>
      </section>`;
    return;
  }

  if (online.screen === 'join') {
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🌐 Join a friend</div></div>
      <section class="panel stack">
        <div>
          <div class="section-title">Enter the code from your friend</div>
          <p class="muted" style="font-size:14px">The code has 6 characters, for example K7M2QX.</p>
        </div>
        <input id="onlineCodeInput" class="online-input online-code-input" type="text" value="${esc(online.joinCode)}" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE">
        ${online.joinError ? `<p class="online-error">${esc(online.joinError)}</p>` : ''}
        <button type="button" class="btn primary big" data-action="online-join-submit">Join</button>
        <button type="button" class="btn big" data-action="online-cancel">Back</button>
      </section>`;
    return;
  }

  if (online.screen === 'waiting') {
    const opp = online.state && online.state.opponent;
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🌐 Create a code</div><div class="spacer"></div><span class="chip">👤 ${esc(online.username || 'You')}</span></div>
      <section class="panel stack">
        <div style="text-align:center">
          <div class="section-title">Send this code to your friend</div>
          <div class="online-code">${esc(online.code || '')}</div>
        </div>
        <button type="button" class="btn big" data-action="online-copy-code">Copy code</button>
        <p class="muted" style="font-size:14px;text-align:center">Your friend opens <b>Online</b> and taps <b>Join with a code</b>. Then both of you pick 3 cards and confirm.</p>
        ${online.isPublic ? '<p class="muted" style="font-size:14px;text-align:center">🏟️ Open lobby: anyone on the Online screen can see it in the list and join.</p>' : ''}
        ${online.invitedName ? `<p class="muted" style="font-size:14px;text-align:center">⚔️ Invite sent to <b>${esc(online.invitedName)}</b>. It shows in their Friends list.</p>` : ''}
        <div class="online-wait"><span class="online-dot"></span>${
          opp && opp.away ? `${esc(opp.name)} looks disconnected…` : 'Waiting for your friend to join…'
        }</div>
        <p class="muted" style="font-size:12.5px;text-align:center">This code expires after 10 minutes.</p>
        <button type="button" class="btn big" data-action="online-leave">Cancel</button>
      </section>`;
    return;
  }

  if (online.screen === 'picking') {
    view.innerHTML = onlinePickingHtml();
    return;
  }

  if (online.screen === 'battle') {
    renderOnlineBattleScreen();
    return;
  }

  if (online.screen === 'result') {
    renderOnlineBattleScreen();
    if (overlay.classList.contains('hidden')) showOnlineResultOverlay();
    return;
  }

  if (online.screen === 'closed') {
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">🌐 Online battle</div></div>
      <section class="panel empty-state">
        <div class="es-emoji" aria-hidden="true">🚪</div>
        <h2>${esc(online.closeTitle || 'Room closed')}</h2>
        <p>${esc(online.closeMessage || 'This room is closed.')} You can make a new code or join another room.</p>
        <button type="button" class="btn primary big" data-action="online-back">Back to Online</button>
      </section>`;
    return;
  }
}

function showConfirm({ emoji, title, text, confirmLabel, danger = false, key }) {
  pendingConfirm = key;
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="result-emoji" aria-hidden="true">${emoji}</div>
      <div class="result-title">${title}</div>
      <p class="result-sub">${text}</p>
      <div class="rip-actions">
        <button type="button" class="btn ${danger ? 'danger' : 'primary'} big" data-action="confirm-yes">${confirmLabel}</button>
        <button type="button" class="btn big" data-action="confirm-no">Cancel</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Updates (check only; nothing is downloaded or installed without a yes)
// ---------------------------------------------------------------------------

function updatePlatform() {
  if (window.dailyRipUpdater) return 'windows';
  const cap = window.Capacitor;
  const name = cap && typeof cap.getPlatform === 'function' ? cap.getPlatform() : null;
  if (name === 'android') return 'android';
  if (name === 'ios') return 'ios';
  return 'web';
}

function updateStatusText() {
  if (updatePlatform() === 'web') {
    return 'The web version updates by itself. Reload or reopen the page to get the newest version.';
  }
  switch (updateCheck.status) {
    case 'checking':
      return 'Checking for updates…';
    case 'current':
      return `You have the newest version (${updateCheck.version}).`;
    case 'available':
      return `Version ${updateCheck.version} is available.`;
    case 'error':
      return updateCheck.error || 'Could not check for updates.';
    default:
      return 'Not checked yet.';
  }
}

function refreshUpdateStatus() {
  const el = document.getElementById('updateStatus');
  if (el) el.textContent = updateStatusText();
  const btn = document.getElementById('updateCheckBtn');
  if (btn) {
    btn.disabled = updateCheck.status === 'checking';
    btn.textContent = updateCheck.status === 'checking' ? 'Checking…' : 'Check for updates';
  }
  const again = document.getElementById('updateShowBtn');
  if (again) again.hidden = !(updateCheck.status === 'available' && updateCheck.manifest);
}

function canOpenUpdateOverlay() {
  if (battleState && battleState.battle && battleState.battle.status === 'active') return false;
  return overlay.classList.contains('hidden');
}

function defaultPageUrl(platform) {
  return platform === 'android' ? ANDROID_DOWNLOAD_URL : RELEASES_URL;
}

async function fetchManifestText(platform) {
  if (platform === 'windows') {
    const res = await window.dailyRipUpdater.fetchManifest(UPDATE_MANIFEST_URL);
    if (!res || !res.ok) throw new Error((res && res.error) || 'Could not check for updates.');
    return res.text;
  }
  let response;
  try {
    response = await fetch(UPDATE_MANIFEST_URL, { cache: 'no-store' });
  } catch {
    throw new Error('Could not reach the update server. Check your internet connection.');
  }
  if (!response.ok) throw new Error(`The version file could not be loaded (HTTP ${response.status}).`);
  return response.text();
}

async function checkForUpdates({ manual = false } = {}) {
  if (updateCheck.status === 'checking') return;
  const platform = updatePlatform();
  // The web app always loads the newest files from the site, so there is
  // nothing to check or install here.
  if (platform === 'web') return;
  updateCheck = { ...updateCheck, status: 'checking', error: null };
  refreshUpdateStatus();
  try {
    const text = await fetchManifestText(platform);
    const result = evaluateUpdate(text, APP_VERSION, platform);
    if (result.state === 'invalid') throw new Error(result.error || 'The version file is not valid.');
    updateCheck = {
      status: result.state,
      version: result.version,
      notes: result.notes,
      manifest: result.manifest,
      asset: result.asset,
      error: null,
    };
    if (result.state === 'available') {
      if (manual || canOpenUpdateOverlay()) {
        updateFlow = { phase: 'available' };
        showUpdateOverlay();
      }
    } else if (manual) {
      toast(`You have the newest version (${APP_VERSION}).`);
    }
  } catch (error) {
    updateCheck = {
      ...updateCheck,
      status: 'error',
      error: error && error.message ? error.message : 'Could not check for updates.',
    };
    if (manual) toast(updateCheck.error);
  }
  refreshUpdateStatus();
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Try the older way below.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function openWebLink(url) {
  if (!url) return;
  const cap = window.Capacitor;
  if (cap && typeof cap.getPlatform === 'function' && cap.getPlatform() !== 'web') {
    window.open(url, '_system');
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function updateNotesHtml(notes) {
  if (!notes || !notes.length) return '';
  return `<ul class="update-notes">${notes.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`;
}

function updateLinkHtml(url, label) {
  return `
    <div class="update-link">
      <code>${esc(url)}</code>
      <div class="rip-actions" style="margin-top:10px">
        <button type="button" class="btn primary big" data-action="update-open" data-url="${esc(url)}">${esc(label)}</button>
        <button type="button" class="btn big" data-action="update-copy" data-url="${esc(url)}">Copy link</button>
      </div>
    </div>`;
}

function showUpdateOverlay() {
  const manifest = updateCheck.manifest;
  if (!manifest) return;
  const platform = updatePlatform();
  const phase = updateFlow ? updateFlow.phase : 'available';
  const asset = updateCheck.asset;
  const sub = `<p class="result-sub">You have Daily Rip ${esc(APP_VERSION)}.</p>`;
  const notes = updateNotesHtml(manifest.notes);
  let body = '';

  if (phase === 'available') {
    const heading = `<div class="result-title">Version ${esc(manifest.version)} is available</div>`;
    if (platform === 'windows') {
      body = `
        ${heading}${sub}${notes}
        <p class="update-plain">Daily Rip downloads the new build, checks it, then replaces the app and restarts. Your cards, coins and save are not touched.</p>
        <div class="rip-actions">
          <button type="button" class="btn primary big" data-action="update-install">Download and install</button>
          <button type="button" class="btn big" data-action="close">Later</button>
        </div>`;
    } else if (platform === 'android') {
      if (asset && asset.url && asset.sha256) {
        body = `
          ${heading}${sub}${notes}
          <p class="update-plain">Daily Rip downloads the new APK and opens the Android installer. Tap Install to finish. Your save is not touched.</p>
          <div class="rip-actions">
            <button type="button" class="btn primary big" data-action="update-install">Download and install</button>
            <button type="button" class="btn big" data-action="close">Later</button>
          </div>`;
      } else {
        body = `
          ${heading}${sub}${notes}
          <p class="update-plain">Download the new APK and open it to install. Your save is not touched.</p>
          ${updateLinkHtml((asset && asset.url) || ANDROID_DOWNLOAD_URL, 'Open download link')}
          <div class="rip-actions"><button type="button" class="btn big" data-action="close">Later</button></div>`;
      }
    } else {
      const label = platform === 'ios' ? 'A new version is available' : `Version ${manifest.version} is available`;
      const url = (asset && asset.url) || RELEASES_URL;
      const plain = platform === 'ios'
        ? 'On iPhone and iPad, updates come from the App Store or TestFlight. Daily Rip cannot install an update by itself.'
        : 'Download the new version from the releases page.';
      body = `
        <div class="result-title">${esc(label)}</div>${sub}${notes}
        <p class="update-plain">${plain}</p>
        ${updateLinkHtml(url, platform === 'ios' ? 'Open update page' : 'Open download page')}
        <div class="rip-actions"><button type="button" class="btn big" data-action="close">Later</button></div>`;
    }
  } else if (phase === 'downloading') {
    const percent = updateFlow.percent;
    const sizeText = updateFlow.total
      ? `${formatBytes(updateFlow.received)} of ${formatBytes(updateFlow.total)}`
      : formatBytes(updateFlow.received);
    body = `
      <div class="result-title">Downloading version ${esc(manifest.version)}…</div>
      <div class="update-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent ?? 0}">
        <div class="update-bar ${percent == null ? 'indeterminate' : ''}" id="updateBar" style="width:${percent == null ? 30 : percent}%"></div>
      </div>
      <p class="result-sub" id="updateProgressText">${esc(sizeText || 'Starting download…')}</p>`;
  } else if (phase === 'restarting') {
    body = `
      <div class="result-emoji" aria-hidden="true">🔄</div>
      <div class="result-title">Restarting…</div>
      <p class="result-sub">Daily Rip closes now and starts again with version ${esc(manifest.version)}.</p>`;
  } else if (phase === 'ready') {
    body = `
      <div class="result-emoji" aria-hidden="true">✅</div>
      <div class="result-title">Update ready</div>
      <p class="result-sub">Daily Rip ${esc(manifest.version)} is ready. Restart the app to finish.</p>
      <p class="update-plain">The old app file is renamed to DailyRip.exe.old and the new files are copied into place. Your save is not touched.</p>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="update-restart">Restart now</button>
        <button type="button" class="btn big" data-action="close">Later</button>
      </div>`;
  } else if (phase === 'installing') {
    const status = updateFlow.status;
    let title = 'Preparing the update…';
    let text = 'Daily Rip is downloading the new APK. The Android installer opens when the download is done.';
    if (status === 'installer') {
      title = 'Installer open';
      text = 'Follow the prompts on your phone to finish the update. Your save is not touched.';
    } else if (status === 'permission') {
      title = 'Allow installs first';
      text = 'In Settings, turn on "Allow from this source" for Daily Rip. Then come back and tap "Install again".';
    }
    body = `
      <div class="result-emoji" aria-hidden="true">📲</div>
      <div class="result-title">${esc(title)}</div>
      <p class="result-sub">${esc(text)}</p>
      <div class="rip-actions">
        ${status === 'permission' ? '<button type="button" class="btn primary big" data-action="update-install">Install again</button>' : ''}
        <button type="button" class="btn big" data-action="close">Done</button>
      </div>
      ${updateLinkHtml((asset && asset.url) || ANDROID_DOWNLOAD_URL, 'Open download link in browser')}`;
  } else if (phase === 'error') {
    body = `
      <div class="result-emoji" aria-hidden="true">⚠️</div>
      <div class="result-title">Update failed</div>
      <p class="result-sub">${esc(updateFlow.error || 'Something went wrong.')}</p>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="update-install">Try again</button>
        <button type="button" class="btn big" data-action="close">Close</button>
      </div>
      ${updateLinkHtml((asset && asset.url) || defaultPageUrl(platform), 'Open download page')}`;
  }

  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="overlay-panel narrow update-panel">${body}</div>`;
}

function updateProgressUi() {
  if (!updateFlow || updateFlow.phase !== 'downloading') return;
  const bar = document.getElementById('updateBar');
  const text = document.getElementById('updateProgressText');
  const percent = updateFlow.percent;
  if (bar) {
    bar.classList.toggle('indeterminate', percent == null);
    bar.style.width = `${percent == null ? 30 : percent}%`;
  }
  if (text) {
    const sizeText = updateFlow.total
      ? `${formatBytes(updateFlow.received)} of ${formatBytes(updateFlow.total)}`
      : formatBytes(updateFlow.received);
    text.textContent = sizeText || 'Starting download…';
  }
}

async function startUpdateInstall() {
  const manifest = updateCheck.manifest;
  if (!manifest) return;
  const platform = updatePlatform();
  const asset = updateCheck.asset;

  if (platform === 'windows') {
    if (!asset || !asset.url || !asset.sha256) {
      updateFlow = { phase: 'error', error: 'The version file has no Windows download for this release.' };
      showUpdateOverlay();
      return;
    }
    updateFlow = { phase: 'downloading', percent: 0, received: 0, total: asset.size || 0 };
    showUpdateOverlay();
    if (updateOffProgress) {
      updateOffProgress();
      updateOffProgress = null;
    }
    updateOffProgress = window.dailyRipUpdater.onProgress((progress) => {
      if (updateFlow && updateFlow.phase === 'downloading') {
        updateFlow = { ...updateFlow, ...progress };
        updateProgressUi();
      }
    });
    let result;
    try {
      result = await window.dailyRipUpdater.download(asset, manifest.version);
    } catch {
      result = { ok: false, error: 'The update could not be downloaded.' };
    }
    if (updateOffProgress) {
      updateOffProgress();
      updateOffProgress = null;
    }
    updateFlow = result && result.ok
      ? { phase: 'ready' }
      : { phase: 'error', error: (result && result.error) || 'The update could not be downloaded.' };
    showUpdateOverlay();
    return;
  }

  if (platform === 'android') {
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Updater;
    if (!asset || !asset.url || !asset.sha256 || !plugin || typeof plugin.installApk !== 'function') {
      openWebLink((asset && asset.url) || ANDROID_DOWNLOAD_URL);
      return;
    }
    updateFlow = { phase: 'installing', status: 'downloading' };
    showUpdateOverlay();
    let result;
    try {
      result = await plugin.installApk({ url: asset.url, sha256: asset.sha256 });
    } catch {
      result = { status: 'error', message: 'The updater could not start.' };
    }
    if (result && result.status === 'installer') updateFlow = { phase: 'installing', status: 'installer' };
    else if (result && result.status === 'permission') updateFlow = { phase: 'installing', status: 'permission' };
    else updateFlow = { phase: 'error', error: (result && result.message) || 'The update could not be downloaded.' };
    showUpdateOverlay();
    return;
  }

  openWebLink((asset && asset.url) || defaultPageUrl(platform));
}

async function restartForUpdate() {
  updateFlow = { phase: 'restarting' };
  showUpdateOverlay();
  try {
    const result = await window.dailyRipUpdater.install();
    if (!result || !result.ok) {
      updateFlow = { phase: 'error', error: (result && result.error) || 'The app could not restart.' };
      showUpdateOverlay();
    }
  } catch {
    updateFlow = { phase: 'error', error: 'The app could not restart.' };
    showUpdateOverlay();
  }
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Coin shop
// ---------------------------------------------------------------------------

function packSubtitle(pack) {
  const keys = Object.keys(pack.odds);
  const label = RARITY_INFO[keys[0]].label;
  return keys.length === 1 ? `1 card · ${label}` : `1 card · ${label} or better`;
}

function renderShop() {
  const coins = profile.coins;
  const ownedNormal = collectionRows(profile).filter(({ card }) => RARITIES.includes(card.rarity));
  const packsHtml = SHOP_PACKS.map((pack) => {
    const bulkButtons = SHOP_BULK_SIZES.map((count) => {
      const total = shopBulkCost(pack.cost, count);
      const off = shopBulkDiscount(count);
      const canBuy = !shopBusy && coins >= total;
      const label = `${count} pack${count === 1 ? '' : 's'} · ${total} coins${off ? ` · ${off}% off` : ''}`;
      return `<button type="button" class="btn primary shop-bulk-btn" data-action="shop-pack" data-pack="${pack.id}" data-count="${count}" aria-label="${esc(label)}" ${canBuy ? '' : 'disabled'}>\n        <span class="shop-bulk-n">${count}</span>\n        <span class="shop-bulk-cost">${total} 🪙</span>\n        <span class="shop-bulk-off">${off ? `${off}% off` : 'single'}</span>\n      </button>`;
    }).join('');
    return `
      <div class="shop-pack">
        <div class="shop-pack-title">${esc(pack.name)}</div>
        <div class="shop-pack-sub">${esc(packSubtitle(pack))}</div>
        <div class="shop-bulk-row">${bulkButtons}</div>
        <div class="shop-odds">${esc(packOddsText(pack))}</div>
      </div>`;
  }).join('');
  const variantRows = ownedNormal
    .map(({ card }) => {
      const current = normalizeVariantStyle(profile.variants[card.id]);
      const currentInfo = getShopVariant(current);
      const buttons = SHOP_VARIANTS.map((variant) => {
        const have = variantRank(current) >= variantRank(variant.id);
        const short = coins < variant.cost;
        const label = have
          ? current === variant.id
            ? `${variant.name} ✓`
            : `${variant.name} (owned)`
          : `${variant.name} · ${variant.cost} 🪙`;
        return `<button type="button" class="btn small ${have ? '' : 'primary'}" data-action="shop-variant" data-card="${card.id}" data-style="${variant.id}" ${shopBusy || have || short ? 'disabled' : ''}>${esc(label)}</button>`;
      }).join('');
      return `
        <div class="shop-row">
          <div class="shop-row-main">
            <b>${esc(card.name)}</b>
            <span class="shop-row-meta">${esc(rarityLabel(card.rarity))}${currentInfo ? ` · ${esc(currentInfo.name)}` : ''}</span>
          </div>
          <div class="shop-actions">${buttons}</div>
        </div>`;
    })
    .join('');
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">🛒 Coin shop</div>
      <div class="spacer"></div>
      <span class="chip">🪙 <b>${coins}</b></span>
    </div>
    ${shopError ? `<p class="online-error">${esc(shopError)}</p>` : ''}
    <section class="panel stack">
      <div class="section-title">🎴 Card packs</div>
      <p class="shop-help">Each pack gives one card. Duplicates add a copy, like a rip. Buy 5 packs at once for 5% off, or 10 packs at once for 10% off. The price on each button is the total coin cost.</p>
      <div class="shop-packs">${packsHtml}</div>
    </section>
    <section class="panel stack">
      <div class="section-title">🎟️ Extra rips</div>
      <p class="shop-help">One extra rip costs ${SHOP_EXTRA_RIP_COST} coins and opens one pack of ${PACK_SIZE} cards. You have ${profile.extraRips} extra rips.</p>
      <button type="button" class="btn primary big" data-action="shop-rip" ${!shopBusy && coins >= SHOP_EXTRA_RIP_COST ? '' : 'disabled'}>Buy 1 rip · ${SHOP_EXTRA_RIP_COST} 🪙</button>
      ${coins < SHOP_EXTRA_RIP_COST ? '<span class="shop-note">Not enough coins</span>' : ''}
    </section>
    <section class="panel stack">
      <div class="section-title">✨ Card variants</div>
      <p class="shop-help">A border for a card you own. It does not change attack or health, and it cannot be traded.</p>
      <div class="shop-variants">
        ${variantRows || '<p class="muted">Own a card to buy its variant.</p>'}
      </div>
    </section>`;
}

function showShopRevealOverlay() {
  if (!shopReveal) return;
  if (shopReveal.count > 1 || Array.isArray(shopReveal.cards)) {
    showShopBulkRevealOverlay();
    return;
  }
  const { pack, card, isNew } = shopReveal;
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow shop-reveal">
      <div class="rip-title">${esc(pack ? pack.name : 'Card pack')}</div>
      <div class="shop-pop">${cardFaceHtml(card, { isNew })}</div>
      <p class="muted">${isNew ? 'New card! It is in your collection.' : 'Duplicate. One more copy is in your collection.'}</p>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="shop-done">OK</button>
      </div>
    </div>`;
  const revealCard = typeof overlay.querySelector === 'function' ? overlay.querySelector('.shop-pop .card-face') : null;
  playCardRevealFx(revealCard, card.rarity);
  playSound('pack');
  playRevealSound(card.rarity);
}

function showShopBulkRevealOverlay() {
  const reveal = shopReveal;
  if (!reveal) return;
  const cards = Array.isArray(reveal.cards) ? reveal.cards : [];
  const bestEntry = bestShopCard(cards);
  const best = reveal.bestCard || (bestEntry && bestEntry.card) || null;
  const bestIndex = best ? cards.findIndex((entry) => entry.card && entry.card.id === best.id) : -1;
  const rest = cards.filter((_, index) => index !== bestIndex);
  const groups = groupShopCards(rest);
  const cardsAdded = Number(reveal.cardsAdded) || cards.length;
  const cost = Number(reveal.cost) || 0;
  const off = Number(reveal.discountPercent) || shopBulkDiscount(reveal.count);
  const groupsHtml = groups
    .map((group) => {
      const count = group.cards.reduce((sum, row) => sum + row.count, 0);
      const rows = group.cards
        .map((row) => `
          <div class="shop-got-card r-${row.card.rarity}">
            ${row.isNew ? '<span class="badge new shop-got-new">NEW</span>' : ''}
            ${row.count > 1 ? `<span class="shop-got-count">×${row.count}</span>` : ''}
            <img src="${esc(row.card.image)}" alt="${esc(row.card.name)}" loading="lazy" decoding="async">
            <div class="shop-got-name">${esc(row.card.name)}</div>
            <div class="shop-got-rarity rarity-text">${esc(rarityLabel(group.rarity))}</div>
          </div>`)
        .join('');
      return `
        <div class="shop-got-group">
          <div class="shop-got-head">
            <span class="rarity-text r-${group.rarity}">${esc(rarityLabel(group.rarity))}</span>
            <span class="shop-got-total">${count} card${count === 1 ? '' : 's'}</span>
          </div>
          <div class="shop-got-grid">${rows}</div>
        </div>`;
    })
    .join('');
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel shop-bulk-panel">
      <div class="rip-head">
        <h2>Opened ${esc(String(reveal.count || cards.length))} ${esc(reveal.pack ? reveal.pack.name : 'card pack')}${reveal.count === 1 ? '' : 's'}!</h2>
        <p>${off > 0 ? `${off}% bulk saving` : 'Card pack purchase'}</p>
      </div>
      <div class="shop-bulk-summary">
        <div class="oa-stat"><b>${cost} 🪙</b><span>coins spent</span></div>
        <div class="oa-stat"><b>${cardsAdded}</b><span>cards added</span></div>
        ${off > 0 ? `<div class="oa-stat"><b>${off}%</b><span>saved</span></div>` : ''}
      </div>
      ${best ? `<div class="shop-best">
        <div class="shop-best-label">✨ Best pull</div>
        <div class="shop-pop shop-best-card">${cardFaceHtml(best, { isNew: Boolean(bestEntry && bestEntry.isNew) })}</div>
      </div>` : ''}
      ${groupsHtml ? `<div class="shop-got"><div class="shop-got-title">More cards from this buy</div>${groupsHtml}</div>` : ''}
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="shop-done">OK</button>
      </div>
    </div>`;
  playSound('pack');
  if (best && typeof overlay.querySelector === 'function') {
    playCardRevealFx(overlay.querySelector('.shop-best-card .card-face') || overlay.querySelector('.shop-best-card'), best.rarity);
    playRevealSound(best.rarity);
  }
  // Other cards in a bulk open get a small shine only. Only the best pull gets the big effect.
  if (typeof overlay.querySelectorAll === 'function') {
    overlay.querySelectorAll('.shop-got-card').forEach((el) => {
      const rarityClass = Array.from(el.classList || []).find((name) => name.startsWith('r-'));
      playCardRevealFx(el, rarityClass ? rarityClass.slice(2) : 'common', { big: false });
    });
  }
}

async function shopBuyPack(packId, count = 1) {
  if (!auth || !auth.token || shopBusy) return;
  const pack = getShopPack(packId);
  if (!pack) return;
  const qty = Number(count);
  if (!SHOP_BULK_SIZES.includes(qty)) return;
  const totalCost = shopBulkCost(pack.cost, qty);
  if (profile.coins < totalCost) {
    shopError = ONLINE_MESSAGES.not_enough_coins;
    toast(shopError);
    renderShop();
    return;
  }
  shopBusy = true;
  shopError = '';
  renderShop();
  const token = auth.token;
  // One purchase id for the whole bulk buy: a double tap cannot charge or open twice.
  const purchaseId = newPurchaseId('pack');
  let result = null;
  try {
    result = await onlineClient.buyPack(token, pack.id, purchaseId, qty);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  shopBusy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (result && result.error === 'daily_pull_limit') {
      const message = result.message || ONLINE_MESSAGES.daily_pull_limit;
      toast(message);
      if (auth) enterLockedState(auth.username, message);
      return;
    }
    if (result && result.error === 'account_locked') {
      if (auth) enterLockedState(auth.username);
      return;
    }
    shopError = (result && result.message) || ONLINE_MESSAGES.server_error;
    toast(shopError);
    renderShop();
    return;
  }
  if (result.progress) applyServerProgress(result.progress);
  if (qty === 1 || !Array.isArray(result.cards) || result.cards.length === 1) {
    shopReveal = { pack, card: result.card, isNew: Boolean(result.isNew) };
  } else {
    const cards = result.cards;
    const best = result.bestCard || (bestShopCard(cards) || {}).card || null;
    shopReveal = {
      pack,
      count: qty,
      cards,
      bestCard: best,
      cost: Number(result.cost) || totalCost,
      cardsAdded: Number(result.cardsAdded) || cards.length,
      discountPercent: Number(result.discountPercent) || shopBulkDiscount(qty),
    };
  }
  renderShop();
  showShopRevealOverlay();
}

async function shopBuyVariant(cardId, style) {
  if (!auth || !auth.token || shopBusy) return;
  shopBusy = true;
  shopError = '';
  renderShop();
  const token = auth.token;
  let result = null;
  try {
    result = await onlineClient.buyVariant(token, cardId, style, newPurchaseId('variant'));
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  shopBusy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    shopError = (result && result.message) || ONLINE_MESSAGES.server_error;
    toast(shopError);
    renderShop();
    return;
  }
  if (result.progress) applyServerProgress(result.progress);
  toast(`✨ ${result.variant || 'Variant'} added`);
  renderShop();
}

async function shopBuyExtraRips() {
  if (!auth || !auth.token || shopBusy) return;
  shopBusy = true;
  shopError = '';
  renderShop();
  const token = auth.token;
  let result = null;
  try {
    result = await onlineClient.buyExtraRips(token, newPurchaseId('rip'));
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  shopBusy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    shopError = (result && result.message) || ONLINE_MESSAGES.server_error;
    toast(shopError);
    renderShop();
    return;
  }
  if (result.progress) applyServerProgress(result.progress);
  toast('🎟️ +1 extra rip');
  renderShop();
}

// ---------------------------------------------------------------------------
// Card fusion screen
// ---------------------------------------------------------------------------

function fusionEligible() {
  return collectionRows(profile)
    .map(({ card, quantity }) => ({ card, quantity, disp: effectiveCard(profile, card.id) || card }))
    .filter(({ card }) => (profile.levels[card.id] ?? 1) >= MAX_LEVEL);
}

function fusionSlotHtml(slot, cardId) {
  const label = slot === 'first' ? 'Card 1' : 'Card 2';
  const base = cardId ? getCard(cardId) : null;
  const card = base ? effectiveCard(profile, base.id) || base : null;
  const active = fusionPick.slot === slot;
  if (!card) {
    return `<button type="button" class="fusion-slot ${active ? 'active' : ''}" data-action="fusion-slot" data-slot="${slot}">
      <small>${label}</small><b>Empty</b><span class="fusion-slot-sub">Tap, then pick a card</span>
    </button>`;
  }
  const nick = nicknameFor(profile, card.id);
  return `<button type="button" class="fusion-slot ${active ? 'active' : ''}" data-action="fusion-slot" data-slot="${slot}">
    <small>${label}</small>
    <b>${esc(card.name)}</b>
    ${nick ? `<span class="fusion-slot-nick">“${esc(nick)}”</span>` : ''}
    <span class="fusion-slot-sub">Lv ${MAX_LEVEL} · ${esc(rarityLabel(card.rarity))}</span>
  </button>`;
}

function renderFusion() {
  const eligible = fusionEligible();
  if (fusionPick.first && !profile.collection[fusionPick.first]) fusionPick.first = '';
  if (fusionPick.second && !profile.collection[fusionPick.second]) fusionPick.second = '';
  const first = fusionPick.first;
  const second = fusionPick.second;
  const coins = profile.coins;
  const plan = first && second ? fusionPlan(profile, first, second) : null;
  let previewHtml = '<p class="muted fusion-wait">Pick two level 5 cards to see the result.</p>';
  if (plan && !plan.ok) {
    previewHtml = `<p class="online-error">${esc(fusionErrorText(plan.error))}</p>`;
  } else if (plan && plan.ok) {
    const short = Math.max(0, FUSION_COST - coins);
    previewHtml = `
      <div class="fusion-preview">${cardFaceHtml(plan.card)}</div>
      <p class="fusion-cost"><b>Cost:</b> ${FUSION_COST} 🪙 ${short > 0 ? `<span class="fusion-short">· need ${short} more coins</span>` : `· you have ${coins} 🪙`}</p>
      <p class="shop-help">${plan.refined
        ? 'Same card: the result keeps this card as a Refined card, with one tier up (Divine stays Divine) and a stat boost.'
        : 'Two different cards: the new card combines both cards attack and health, and gets one move from each parent.'} Both cards are used up. New tier: <b>${esc(rarityLabel(plan.card.rarity))}</b>.</p>
      <button type="button" class="btn primary big" data-action="fusion-confirm" ${fusionBusy || short > 0 ? 'disabled' : ''}>${fusionBusy ? 'Fusing…' : `Fuse · ${FUSION_COST} 🪙`}</button>`;
  }
  const tiles = eligible
    .map(({ card, disp }) => {
      const inFirst = fusionPick.first === card.id;
      const inSecond = fusionPick.second === card.id;
      const tag = inFirst && inSecond ? 'A+B' : inFirst ? 'A' : inSecond ? 'B' : '';
      return pickCardHtml(
        disp,
        `data-action="fusion-pick" data-card="${card.id}" ${tag ? 'selected' : ''}`,
        nicknameFor(profile, card.id),
        tag,
      );
    })
    .join('');
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">🧬 Card fusion</div>
      <div class="spacer"></div>
      <span class="chip">🪙 <b>${coins}</b></span>
    </div>
    ${fusionError ? `<p class="online-error">${esc(fusionError)}</p>` : ''}
    <section class="panel stack">
      <div class="section-title">1. Pick two level ${MAX_LEVEL} cards</div>
      <p class="shop-help">Fuse two level ${MAX_LEVEL} cards you own into one stronger card. Both cards are used up. Same card needs 2 copies and becomes a <b>Refined</b> card. Two different cards make a new <b>Fused</b> card with both moves. Fused cards are untradable, cannot be fused again, are not in packs and do not count for the 3080 card set.</p>
      <div class="fusion-slots">${fusionSlotHtml('first', first)}${fusionSlotHtml('second', second)}</div>
      ${first || second ? '<button type="button" class="btn small ghost fusion-reset" data-action="fusion-reset">Reset picks</button>' : ''}
    </section>
    <section class="panel stack">
      <div class="section-title">2. Result · ${FUSION_COST} 🪙</div>
      ${previewHtml}
    </section>
    <section class="panel stack">
      <div class="section-title">Your level ${MAX_LEVEL} cards</div>
      ${eligible.length === 0
        ? '<p class="muted">No level 5 cards yet. Upgrade cards to level 5 in Cards first.</p>'
        : `<p class="muted" style="font-size:13px">Tap a card to put it in the active slot. Tap Card 1 or Card 2 to switch slots.${fusionPick.slot === 'second' ? ' Next pick goes to Card 2.' : ' Next pick goes to Card 1.'}</p>
           <div class="pick-grid">${tiles}</div>`}
    </section>`;
}

function fusionPickCard(cardId) {
  const card = getCard(cardId);
  if (!card) return;
  if ((profile.levels[cardId] ?? 1) < MAX_LEVEL) {
    toast(`Both cards must be level ${MAX_LEVEL}.`);
    return;
  }
  const active = fusionPick.slot === 'second' ? 'second' : 'first';
  const other = active === 'first' ? 'second' : 'first';
  if (fusionPick[other] === cardId && fusionPick[active] !== cardId) {
    if ((profile.collection[cardId] ?? 0) < 2) {
      toast('You need 2 copies of that card to fuse it with itself.');
      return;
    }
  }
  fusionPick[active] = cardId;
  if (!fusionPick[other]) fusionPick.slot = other;
  fusionError = '';
  renderFusion();
}

async function fusionConfirm() {
  await ensureCatalog();
  await loadEvolvedNames();
  if (fusionBusy) return;
  const { first, second } = fusionPick;
  if (!first || !second) {
    toast('Pick two cards to fuse.');
    return;
  }
  const plan = fusionPlan(profile, first, second);
  if (!plan.ok) {
    toast(fusionErrorText(plan.error));
    return;
  }
  if (profile.coins < FUSION_COST) {
    toast('Not enough coins.');
    return;
  }
  if (!auth || !auth.token) {
    fusionError = 'Fusion needs internet. Connect and try again.';
    toast(fusionError);
    renderFusion();
    return;
  }
  fusionBusy = true;
  fusionError = '';
  renderFusion();
  const token = auth.token;
  let result = null;
  try {
    result = await onlineClient.fuseCards(token, first, second, newPurchaseId('fuse'));
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  fusionBusy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (result && result.error === 'account_locked') {
      if (auth) enterLockedState(auth.username);
      return;
    }
    fusionError =
      result && result.error === 'offline'
        ? 'Fusion needs internet. Connect and try again.'
        : (result && result.message) || ONLINE_MESSAGES.server_error;
    toast(fusionError);
    renderFusion();
    return;
  }
  if (result.progress) applyServerProgress(result.progress);
  const card = result.fusion || result.result || result.card;
  fusionPick = { first: '', second: '', slot: 'first' };
  fusionError = '';
  fusionReveal = { card, refined: Boolean(result.refined || (card && card.refined)) };
  renderFusion();
  showFusionRevealOverlay();
}

function showFusionRevealOverlay() {
  if (!fusionReveal || !fusionReveal.card) return;
  const { card, refined } = fusionReveal;
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow fusion-reveal">
      <div class="rip-title">${refined ? '✦ Refined!' : '🧬 Fusion!'}</div>
      <div class="fusion-pop">${cardFaceHtml(card)}</div>
      <p class="muted">${refined ? 'Your card was refined into a stronger form.' : 'A new fused card joined your collection.'} It is untradable and cannot be fused again.</p>
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="fusion-done">OK</button>
      </div>
    </div>`;
  const el =
    typeof overlay.querySelector === 'function'
      ? overlay.querySelector('.fusion-pop .card-face') || overlay.querySelector('.fusion-pop')
      : null;
  playFusionFx(el, card.rarity);
  playSound('fusion');
  if (isHighTier(card.rarity)) playSound('crit');
}

function saveNickname(cardId, raw) {
  const result = setNickname(profile, cardId, raw);
  if (!result.ok) {
    toast(result.error === 'card_not_owned' ? 'You do not own that card.' : 'That card is not here.');
    return;
  }
  profile = normalizeProfile(result.profile);
  saveProfile();
  toast(result.nickname ? `Nickname saved: “${result.nickname}”` : 'Nickname cleared.');
  playSound('tap');
  if (tab === 'collection') renderCollection();
  if (overlay && !overlay.classList.contains('hidden')) openCardDetail(cardId);
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

function formatCount(value) {
  const n = Math.max(0, Math.floor(Number(value) || 0));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function leaderboardValueHtml(boardId, row, totalCards) {
  if (boardId === 'wins') {
    return `<span class="lb-value">${row.wins}<small>W-L ${row.wins}-${row.losses}</small></span>`;
  }
  if (boardId === 'cards') {
    return `<span class="lb-value">${row.cards} / ${totalCards}</span>`;
  }
  return `<span class="lb-value">${formatCount(row.power)}</span>`;
}

function leaderboardRowHtml(boardId, row, totalCards) {
  const rank = row.rank == null ? '–' : String(row.rank);
  return `
    <div class="lb-row ${row.me ? 'is-me' : ''}">
      <span class="lb-rank">${rank}</span>
      <span class="lb-name">${esc(row.name)}</span>
      ${leaderboardValueHtml(boardId, row, totalCards)}
    </div>`;
}

function renderLeaderboard() {
  const active = LEADERBOARD_BOARDS.find((b) => b.id === leaderboard.board) || LEADERBOARD_BOARDS[0];
  const data = leaderboard.data;
  const scope = leaderboard.scope === 'alltime' ? 'alltime' : 'season';
  const season = (data && data.season) || seasonForTime(Date.now());
  const boards = data ? (scope === 'season' ? data.seasonalBoards : data.boards) : null;
  const board = boards && Array.isArray(boards) ? boards.find((b) => b.id === active.id) : null;
  const totalCards = data && data.totalCards ? data.totalCards : 3080;
  const pastSeasons = data && Array.isArray(data.pastSeasons) ? data.pastSeasons : [];
  const tabs = `
    <div class="seg three lb-tabs" role="tablist" aria-label="Leaderboards">
      ${LEADERBOARD_BOARDS.map(
        (b) => `<button type="button" class="seg-btn ${b.id === active.id ? 'active' : ''}" data-action="leaderboard-board" data-board="${b.id}" role="tab" aria-selected="${b.id === active.id ? 'true' : 'false'}">${esc(b.label)}</button>`,
      ).join('')}
    </div>`;
  const scopeTabs = `
    <div class="seg two lb-scope" role="tablist" aria-label="Season or all time">
      <button type="button" class="seg-btn ${scope === 'season' ? 'active' : ''}" data-action="leaderboard-scope" data-scope="season" role="tab" aria-selected="${scope === 'season' ? 'true' : 'false'}">This season</button>
      <button type="button" class="seg-btn ${scope === 'alltime' ? 'active' : ''}" data-action="leaderboard-scope" data-scope="alltime" role="tab" aria-selected="${scope === 'alltime' ? 'true' : 'false'}">All time</button>
    </div>`;
  const seasonBanner = `
    <section class="panel season-banner">
      <div class="season-banner-top">
        <span class="season-kicker">🏆 ${esc(seasonLabel(season))}</span>
        <span class="season-left">${esc(seasonEndsText(season))}</span>
      </div>
      <p class="season-prize">Top 3 players at the end of the season win the <b>${esc(SEASON_REWARD_CARD_NAME)}</b> card. Untradable and ungiftable.</p>
    </section>`;
  const hint = scope === 'season' ? active.seasonHint : active.hint;

  let content;
  if (!board) {
    content = leaderboard.error
      ? `<section class="panel stack lb-empty">
          <p class="online-error">${esc(leaderboard.error)}</p>
          <button type="button" class="btn small" data-action="leaderboard-refresh" ${leaderboard.loading ? 'disabled' : ''}>Try again</button>
        </section>`
      : `<section class="panel stack lb-empty">
          <p class="muted">Loading leaderboard…</p>
        </section>`;
  } else {
    const top = Array.isArray(board.top) ? board.top : [];
    const me = board.me;
    const meInTop = Boolean(me && me.rank && top.some((row) => row.me));
    const ownRow = me && !meInTop
      ? `<div class="lb-sep">Your rank</div>${leaderboardRowHtml(active.id, me, totalCards)}`
      : '';
    const rankText = me ? (me.rank ? `#${me.rank}` : 'Not ranked yet') : '–';
    let meNumbers = '';
    if (me) {
      if (active.id === 'wins') meNumbers = `${me.wins} wins · W-L ${me.wins}-${me.losses}`;
      else if (active.id === 'cards') meNumbers = `${me.cards} / ${totalCards} cards`;
      else meNumbers = `${formatCount(me.power)} power`;
    }
    const emptyText = scope === 'season' ? 'No one has won a battle this season yet.' : 'No players yet.';
    content = `
      <section class="panel stack">
        <div>
          <div class="section-title lb-title">${esc(scope === 'season' ? `${seasonLabel(season)} · ${active.title}` : active.title)}</div>
          <p class="lb-hint">${esc(hint)}</p>
        </div>
        ${me ? `<div class="lb-me-line"><span>Your rank <b>${esc(rankText)}</b></span><span class="muted">${esc(meNumbers)}</span></div>` : ''}
        <div class="lb-list">
          <div class="lb-row is-head">
            <span class="lb-rank">#</span>
            <span class="lb-name">Player</span>
            <span class="lb-value">${active.id === 'wins' ? 'Wins' : active.id === 'cards' ? 'Cards' : 'Power'}</span>
          </div>
          ${top.length > 0 ? top.map((row) => leaderboardRowHtml(active.id, row, totalCards)).join('') : `<p class="muted lb-empty">${emptyText}</p>`}
          ${ownRow}
        </div>
        <p class="lb-foot">${scope === 'season' ? 'This season only. ' : 'All time. '}Top ${data.size || 20} players.</p>
      </section>`;
  }

  const pastHtml = `
    <section class="panel stack season-past">
      <div class="section-title">Past seasons</div>
      ${
        pastSeasons.length === 0
          ? `<p class="muted season-none">No finished seasons yet. ${esc(seasonLabel(season))} is the first.</p>`
          : pastSeasons
              .map((past) => {
                const winners = Array.isArray(past.winners) ? past.winners : [];
                const lines = winners.length
                  ? winners
                      .map(
                        (w) => `<div class="season-winner"><span class="season-place">${esc(seasonRewardPlaceLabel(w.place))}</span><span class="season-winner-name">${esc(w.name)}</span><span class="muted">${esc(`${w.wins} wins`)}</span></div>`,
                      )
                      .join('')
                  : '<p class="muted season-none">No one played.</p>';
                return `<div class="season-past-row">
                  <div class="season-past-title">Season ${esc(past.number)} · ${esc(past.name)}</div>
                  ${lines}
                </div>`;
              })
              .join('')
      }
    </section>`;

  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">🏆 Leaderboard</div>
      <div class="spacer"></div>
      <button type="button" class="btn small ghost" data-action="leaderboard-refresh" ${leaderboard.loading ? 'disabled' : ''}>${leaderboard.loading ? 'Loading…' : 'Refresh'}</button>
    </div>
    ${seasonBanner}
    ${scopeTabs}
    ${tabs}
    ${leaderboard.error && board ? `<p class="online-error lb-error">${esc(leaderboard.error)}</p>` : ''}
    ${content}
    ${pastHtml}`;
}

async function loadLeaderboard() {
  if (!auth || !auth.token || leaderboard.loading) return;
  const token = auth.token;
  leaderboard.loading = true;
  leaderboard.error = '';
  if (tab === 'leaderboard') renderLeaderboard();
  let result = null;
  try {
    result = await onlineClient.getLeaderboard(token);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  leaderboard.loading = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    leaderboard.error = (result && result.message) || ONLINE_MESSAGES.server_error;
    if (tab === 'leaderboard') renderLeaderboard();
    return;
  }
  leaderboard.loaded = true;
  leaderboard.data = result;
  leaderboard.error = '';
  grantSeasonRewardCards(result.mySeasonRewards);
  if (tab === 'leaderboard') renderLeaderboard();
}

// ---------------------------------------------------------------------------
// Weekly boss battle (one shared boss per UTC week, server checked)
// ---------------------------------------------------------------------------

async function loadBoss() {
  if (!auth || !auth.token || boss.loading) return;
  const token = auth.token;
  boss.loading = true;
  boss.error = '';
  if (tab === 'boss' && (boss.screen === 'view' || boss.screen === 'result')) renderBoss();
  let result = null;
  try {
    result = await onlineClient.getBoss(token);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  boss.loading = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (result && result.error === 'account_locked') {
      if (auth) enterLockedState(auth.username);
      return;
    }
    boss.error = (result && result.message) || ONLINE_MESSAGES.server_error;
    if (tab === 'boss' && (boss.screen === 'view' || boss.screen === 'result')) renderBoss();
    return;
  }
  boss.loaded = true;
  boss.data = result;
  boss.error = '';
  grantBossRewardCards(result);
  if (tab === 'boss' && (boss.screen === 'view' || boss.screen === 'result')) renderBoss();
}

/** Cards this player can put on a boss team (best first, with real level and stage). */
function bossTeamCards() {
  return ownedCardsByPower(profile).map((card) => effectiveCard(profile, card.id) || card);
}

function startBossPick() {
  if (boss.busy || !boss.data) return;
  if (boss.data.state !== 'open') {
    toast(ONLINE_MESSAGES.boss_closed);
    return;
  }
  if (boss.data.me.triesLeft <= 0) {
    toast(ONLINE_MESSAGES.boss_no_tries);
    return;
  }
  if (bossTeamCards().length < BOSS_TEAM_SIZE) {
    toast(`${ONLINE_MESSAGES.need_three_cards} You have ${bossTeamCards().length} of ${BOSS_TEAM_SIZE} cards.`);
    return;
  }
  boss.draft = onlineSavedTeam();
  boss.teamError = '';
  boss.screen = 'pick';
  renderBoss();
}

function bossTeamToggle(cardId) {
  if (boss.busy) return;
  const draft = boss.draft;
  const at = draft.indexOf(cardId);
  if (at >= 0) draft.splice(at, 1);
  else if (draft.length >= BOSS_TEAM_SIZE) {
    toast('Your team is full. Remove a card first.');
    return;
  } else draft.push(cardId);
  boss.teamError = '';
  renderBoss();
}

function bossTeamMove(index, delta) {
  if (boss.busy) return;
  const to = index + delta;
  if (index < 0 || index >= boss.draft.length || to < 0 || to >= boss.draft.length) return;
  const [cardId] = boss.draft.splice(index, 1);
  boss.draft.splice(to, 0, cardId);
  boss.teamError = '';
  renderBoss();
}

function bossTeamRemove(index) {
  if (boss.busy) return;
  if (index < 0 || index >= boss.draft.length) return;
  boss.draft.splice(index, 1);
  boss.teamError = '';
  renderBoss();
}

async function bossConfirmFight() {
  if (!auth || !auth.token || boss.busy) return;
  if (boss.draft.length !== BOSS_TEAM_SIZE) {
    boss.teamError = ONLINE_MESSAGES.bad_team;
    renderBoss();
    return;
  }
  const token = auth.token;
  const team = [...boss.draft];
  boss.busy = true;
  boss.teamError = '';
  renderBoss();
  let result = null;
  try {
    result = await onlineClient.fightBoss(token, team, newPurchaseId('boss'));
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  boss.busy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (result && result.error === 'account_locked') {
      if (auth) enterLockedState(auth.username);
      return;
    }
    const message = (result && result.message) || ONLINE_MESSAGES.server_error;
    if (result && ['boss_closed', 'boss_no_tries'].includes(result.error)) {
      toast(message);
      boss.screen = 'view';
      loadBoss();
      return;
    }
    boss.teamError = message;
    renderBoss();
    return;
  }
  if (result.status) {
    boss.data = result.status;
    grantBossRewardCards(result.status);
  }
  // The team stays ready for the next fight.
  profile.onlineTeam = team;
  saveProfile();
  beginBossReplay(result, team);
}

function beginBossReplay(result, team) {
  if (boss.timer) {
    clearTimeout(boss.timer);
    boss.timer = null;
  }
  boss.screen = 'replay';
  boss.result = {
    fightId: result.fightId,
    damage: Number(result.damage) || 0,
    bossHp: Number(result.bossHp) || 0,
    bossMaxHp: Number(result.bossMaxHp) || 0,
    state: result.state,
    winner: result.winner,
    defeated: result.state === 'defeated',
    reward: result.reward || null,
    team,
  };
  boss.startBossHp = Math.min(
    Number(result.bossMaxHp) || 0,
    (Number(result.bossHp) || 0) + (Number(result.damage) || 0),
  );
  boss.battle = {
    steps: Array.isArray(result.steps) ? result.steps : [],
    log: Array.isArray(result.log) ? result.log : [],
  };
  boss.battleStep = -1;
  boss.current = null;
  boss.prevPlayers = null;
  boss.logLines = [];
  renderBoss();
  boss.timer = setTimeout(playBossStep, 650);
}

function playBossStep() {
  boss.timer = null;
  const battle = boss.battle;
  if (!battle) return;
  const steps = battle.steps;
  if (!steps || steps.length === 0) {
    finishBossReplay();
    return;
  }
  boss.battleStep += 1;
  if (boss.battleStep >= steps.length) {
    finishBossReplay();
    return;
  }
  const step = steps[boss.battleStep];
  if (boss.battleStep === 0) {
    const p = step.players || {};
    boss.prevPlayers = {
      player: p.player ? { ...p.player, hp: p.player.max_hp } : null,
      boss: p.boss ? { ...p.boss, hp: boss.startBossHp } : null,
    };
  } else {
    boss.prevPlayers = boss.current && boss.current.players ? boss.current.players : null;
  }
  boss.current = step;
  if (Array.isArray(step.events) && step.events.length > 0) {
    boss.logLines.push(...step.events);
    if (boss.logLines.length > 8) boss.logLines = boss.logLines.slice(-8);
  }
  if (tab === 'boss' && boss.screen === 'replay') {
    renderBossFight();
    showBossStepFx(step);
  }
  boss.timer = setTimeout(playBossStep, 700);
}

/**
 * Boss step effects and sounds. A hit on the boss gets a tier burst, screen
 * shake on heavy hits, a HP-bar flash when the shared boss HP drops a lot and
 * the boss hit sound. A boss attack charges up, then hits the player card. A
 * boss roar shakes the card and plays the roar.
 */
function showBossStepFx(step) {
  if (!step || !step.players || !boss.prevPlayers) return;
  const bossEl = view.querySelector('.fighter[data-fighter="boss"]');
  const playerEl = view.querySelector('.fighter[data-fighter="player"]');
  const eventsText = Array.isArray(step.events) ? step.events.join(' ') : '';
  const bossSide = step.players.boss;
  const bossBefore = boss.prevPlayers.boss;
  const playerSide = step.players.player;
  const playerBefore = boss.prevPlayers.player;
  const bossLost = bossSide && bossBefore ? Math.max(0, (Number(bossBefore.hp) || 0) - (Number(bossSide.hp) || 0)) : 0;
  const playerLost = playerSide && playerBefore ? Math.max(0, (Number(playerBefore.hp) || 0) - (Number(playerSide.hp) || 0)) : 0;

  if (bossLost > 0 && bossSide) {
    const bossCard = sideCard(bossSide) || getCard(bossSide.card_id);
    const rarity = bossCard ? bossCard.rarity : 'divine';
    const heavy = isBigHit(bossLost, bossSide.max_hp) || bossLost >= 40;
    const ko = Number(bossSide.hp) <= 0;
    const crit = isHighTier(rarity);
    playBossHitFx(bossEl, { rarity, heavy, ko, crit });
    playSound('boss_hit');
    if (crit) playSound('crit', { volume: 0.55 });
    if (ko) playSound('ko');
    const barEl = view.querySelector('.boss-shared .boss-hp-bar');
    playBossHpFlash(barEl, bossLost, bossSide.max_hp);
  }

  if (playerLost > 0 && playerSide) {
    const heavy = isBigHit(playerLost, playerSide.max_hp) || playerLost >= 40;
    playBossAttackFx(bossEl, playerEl, { heavy });
    playSound('hit_big');
    if (Number(playerSide.hp) <= 0) playSound('ko');
  } else if (step.actor === 'boss' && /roar|colossal/i.test(eventsText)) {
    playBossRoarFx(bossEl);
    playSound('boss_roar');
  }
}

function finishBossReplay() {
  if (boss.timer) {
    clearTimeout(boss.timer);
    boss.timer = null;
  }
  boss.screen = 'result';
  if (boss.data) grantBossRewardCards(boss.data);
  const r = boss.result || {};
  const reward = r.reward || null;
  // Short end banner plus the matching sting. Bigger flourishes for a closed
  // week, a Boss Crown win and a top-3 finish.
  if (r.defeated) {
    playBossBanner('💥 BOSS DEFEATED!', 'win');
    playSound('win');
    playFlourishFx('week');
  } else if (r.winner === 'player') {
    playBossBanner('VICTORY!', 'win');
    playSound('win');
  } else if (r.winner === 'boss') {
    playBossBanner('DEFEATED', 'lose');
    playSound('lose');
  }
  if (reward) {
    if (reward.cardId) {
      playFlourishFx('crown');
      playSound('crit');
    } else if (Number(reward.place) >= 1 && Number(reward.place) <= 3) {
      playFlourishFx('top3');
      playSound('coin');
    }
  }
  if (boss.result && boss.result.reward) syncProgress({ quiet: true });
  if (tab === 'boss') renderBoss();
}

async function bossBuyTry() {
  if (!auth || !auth.token || boss.busy) return;
  const token = auth.token;
  boss.busy = true;
  renderBoss();
  let result = null;
  try {
    result = await onlineClient.buyBossTry(token, newPurchaseId('boss'));
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  boss.busy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (result && result.error === 'account_locked') {
      if (auth) enterLockedState(auth.username);
      return;
    }
    toast((result && result.message) || ONLINE_MESSAGES.server_error);
    renderBoss();
    return;
  }
  if (result.progress) applyServerProgress(result.progress);
  if (result.status) boss.data = result.status;
  toast(`+1 boss try for ${Number(result.cost) || 50} coins.`);
  playSound('spend');
  renderBoss();
}

function bossSlotHtml(cardId, index) {
  const base = getCard(cardId);
  const card = base ? effectiveCard(profile, cardId) || base : effectiveCard(profile, cardId);
  if (!card) return '';
  const nick = nicknameFor(profile, card.id);
  return `
    <div class="online-team-slot">
      <span class="ots-num">${index + 1}</span>
      <img class="ots-art" src="${esc(card.image)}" alt="" decoding="async">
      <div class="ots-info">
        <span class="ots-name">${esc(card.name)}</span>
        ${nick ? `<span class="ots-nick">“${esc(nick)}”</span>` : card.fused ? `<span class="ots-nick">${card.refined ? '✦ Refined' : '🧬 Fused'}</span>` : ''}
        <span class="ots-stats">⚔️ ${shownAttack(card)} · ❤️ ${shownHealth(card)}</span>
      </div>
      <span class="ots-actions">
        <button type="button" class="ots-btn" data-action="boss-team-up" data-index="${index}" aria-label="Move card ${index + 1} up" ${index === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="ots-btn" data-action="boss-team-down" data-index="${index}" aria-label="Move card ${index + 1} down" ${index === boss.draft.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="ots-btn remove" data-action="boss-team-remove" data-index="${index}" aria-label="Remove card ${index + 1}">✕</button>
      </span>
    </div>`;
}

function bossTopHtml(data) {
  const me = data.me;
  const top = Array.isArray(data.top) ? data.top : [];
  if (top.length === 0) return '<p class="muted">No one has fought the boss this week yet. Be the first!</p>';
  const rows = top
    .map(
      (row) => `<div class="lb-row ${row.me ? 'boss-me' : ''}"><span class="lb-rank">${row.place}</span><span class="lb-name">${esc(row.name)}${row.me ? ' <span class="muted">(you)</span>' : ''}</span><span class="lb-value">${row.damage}</span></div>`,
    )
    .join('');
  const own =
    me.rank && me.rank > 10
      ? `<div class="lb-sep">Your rank</div><div class="lb-row boss-me"><span class="lb-rank">${me.rank}</span><span class="lb-name">${esc(me.name)} <span class="muted">(you)</span></span><span class="lb-value">${me.damage}</span></div>`
      : '';
  return `<div class="lb-list">
    <div class="lb-row is-head"><span class="lb-rank">#</span><span class="lb-name">Player</span><span class="lb-value">Damage</span></div>
    ${rows}
    ${own}
  </div>`;
}

function bossPastHtml(data) {
  const past = Array.isArray(data.pastWeeks) ? data.pastWeeks : [];
  if (past.length === 0) return '';
  return `
    <section class="panel stack boss-past">
      <div class="section-title">Past boss weeks</div>
      ${past
        .map((w) => {
          const top3 = Array.isArray(w.top3) ? w.top3 : [];
          const lines = top3.length
            ? top3
                .map(
                  (r) => `<div class="season-winner"><span class="season-place">${esc(seasonRewardPlaceLabel(r.place))}</span><span class="season-winner-name">${esc(r.name)}</span><span class="muted">${r.damage} damage</span></div>`,
                )
                .join('')
            : '<p class="muted season-none">No one joined.</p>';
          const mine = w.myReward
            ? `<div class="muted boss-my-reward">You: ${esc(seasonRewardPlaceLabel(w.myReward.place))} · +${w.myReward.coins} coins${w.myReward.cardId ? ' · 👑 Boss Crown' : ''}</div>`
            : '';
          return `<div class="season-past-row">
            <div class="season-past-title">${esc(w.weekKey)} · ${esc(w.bossName)} ${w.state === 'defeated' ? '💥 defeated' : '⌛ ended'}</div>
            ${lines}
            ${mine}
          </div>`;
        })
        .join('')}
    </section>`;
}

function renderBoss() {
  if (tab !== 'boss') return;
  if (!boss.data) {
    if (boss.loading || !boss.loaded) {
      view.innerHTML = `
        <div class="battle-top"><div class="bt-title">👹 Weekly boss</div></div>
        <section class="panel empty-state"><div class="es-emoji" aria-hidden="true">👹</div><h2>Calling the boss…</h2><p>Checking this week's shared boss.</p></section>`;
      return;
    }
    view.innerHTML = `
      <div class="battle-top"><div class="bt-title">👹 Weekly boss</div></div>
      <section class="panel empty-state">
        <div class="es-emoji" aria-hidden="true">📡</div>
        <h2>The boss needs internet.</h2>
        <p>${esc(boss.error || ONLINE_MESSAGES.offline)}</p>
        <button type="button" class="btn primary big" data-action="boss-refresh">Try again</button>
      </section>`;
    return;
  }
  if (boss.screen === 'pick') {
    renderBossPick();
    return;
  }
  if (boss.screen === 'replay' || boss.screen === 'result') {
    renderBossFight();
    return;
  }
  renderBossView();
}

function renderBossView() {
  const d = boss.data;
  const b = d.boss;
  const me = d.me;
  const closed = Boolean(d.week.closed) || d.state !== 'open';
  const pct = d.bossMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((d.bossHp / d.bossMaxHp) * 100))) : 0;
  const hpClass = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
  const fightLabel = closed
    ? 'Week closed'
    : me.triesLeft > 0
      ? `⚔️ Fight the boss (${me.triesLeft} ${me.triesLeft === 1 ? 'try' : 'tries'} left)`
      : 'No tries left today';
  const canFight = !closed && me.triesLeft > 0 && !boss.busy;
  const canBuy = !closed && me.extraTries < me.extraTriesMax && profile.coins >= me.extraTryCost && !boss.busy;
  const crown = d.rewards.crownCard;
  const stateLine =
    d.state === 'defeated'
      ? '💥 Boss defeated! This week is closed and rewards are paid.'
      : d.state === 'ended'
        ? '⌛ This week is closed and rewards are paid.'
        : `⏳ ${esc(d.week.endsInText)}`;
  const places = Array.isArray(d.rewards.places) ? d.rewards.places : [];
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">👹 Weekly boss</div>
      <div class="spacer"></div>
      <button type="button" class="btn small ghost" data-action="boss-refresh" ${boss.loading ? 'disabled' : ''}>${boss.loading ? 'Loading…' : 'Refresh'}</button>
    </div>
    ${boss.error ? `<p class="online-error">${esc(boss.error)}</p>` : ''}
    <section class="panel stack boss-hero">
      <div class="boss-art-wrap">
        <img class="boss-art r-${esc(b.rarity)}" src="${esc(b.image)}" alt="${esc(b.name)}" decoding="async">
        <span class="boss-week-chip">Week ${esc(d.week.key)}</span>
      </div>
      <div class="boss-name">${esc(b.name)}</div>
      <div class="boss-sub"><span class="rarity-text r-${esc(b.rarity)}">${esc(rarityLabel(b.rarity))}</span> · ⚔️ ${esc(String(b.attack))} attack · ❤️ ${esc(String(d.bossMaxHp))} max HP</div>
      <div class="boss-moves">${(b.moves || []).map((m) => `<span class="boss-move">${moveIcon(m)} ${esc(m.name)}</span>`).join(' ')}</div>
      <div class="hp-bar boss-hp-bar ${hpClass}"><span style="width:${pct}%"></span></div>
      <div class="boss-hp-line"><b>${esc(String(d.bossHp))}</b> / ${esc(String(d.bossMaxHp))} HP <span class="muted">· ${pct}% left</span></div>
      <div class="boss-state ${closed ? 'closed' : ''}">${d.state === 'open' ? stateLine : esc(stateLine.replace(/^[^ ]+ /, ''))}</div>
      ${closed && d.winner ? `<div class="boss-winner">👑 Top damage: <b>${esc(d.winner)}</b></div>` : ''}
    </section>
    <section class="panel stack boss-stats">
      <div class="stats-grid">
        <div class="stat-box"><div class="sb-label">Your tries left</div><div class="sb-value">${me.triesLeft} / ${me.triesMax}</div></div>
        <div class="stat-box"><div class="sb-label">Your best damage</div><div class="sb-value">${me.best}</div></div>
        <div class="stat-box"><div class="sb-label">Your total damage</div><div class="sb-value">${me.damage}${me.rank ? ` <span class="muted" style="font-size:12px">#${me.rank}</span>` : ''}</div></div>
        <div class="stat-box"><div class="sb-label">Players joined</div><div class="sb-value">${d.joined}</div></div>
      </div>
      <button type="button" class="btn primary big boss-fight-btn" data-action="boss-fight-start" ${canFight ? '' : 'disabled'}>${esc(fightLabel)}</button>
      ${!closed && me.triesLeft === 0 ? `<button type="button" class="btn big" data-action="boss-buy-try" ${canBuy ? '' : 'disabled'}>🎟️ Buy 1 more try · ${me.extraTryCost} 🪙 (${me.extraTries}/${me.extraTriesMax} bought today)</button>` : ''}
      ${me.reward ? `<div class="boss-reward-box">${me.reward.cardId ? '👑 You won the Boss Crown card' : 'Your boss reward'} · +${me.reward.coins} coins</div>` : ''}
      <p class="muted boss-note">Free tries: ${me.freeTries} per day. Your team of 3 cards fights the boss with the normal battle rules. Every point of damage comes off the one shared HP pool for all players. A lost fight still counts the damage your team did.</p>
    </section>
    <section class="panel stack">
      <div class="section-title">Top 10 damage</div>
      ${bossTopHtml(d)}
    </section>
    <section class="panel stack boss-rewards">
      <div class="section-title">Rewards when the week closes</div>
      <div class="boss-reward-card">
        ${crown ? `<img class="boss-crown-art" src="${esc(crown.image)}" alt="${esc(crown.name)}" loading="lazy" decoding="async">` : ''}
        <div>
          <b>${esc(BOSS_REWARD_CARD_NAME)}</b> <span class="rarity-text r-${esc(crown ? crown.rarity : BOSS_REWARD_RARITY)}">${esc(crown ? rarityLabel(crown.rarity) : 'Boss')}</span>
          <p class="muted">Top damage dealer each week wins this card. It is untradable, cannot be gifted, cannot be upgraded, stays out of the 3080 card count and is hidden until won.</p>
        </div>
      </div>
      <div class="boss-reward-list">
        ${places.map((p) => `<div><span class="boss-place">${esc(seasonRewardPlaceLabel(p.place))}</span> <b>${p.coins} 🪙</b>${p.place === 1 ? ' + Boss Crown card' : ''}</div>`).join('')}
        <div><span class="boss-place">All who joined</span> <b>${d.rewards.joinCoins} 🪙</b> coins</div>
      </div>
    </section>
    ${bossPastHtml(d)}`;
  // Once per closed week: a flourish for the Boss Crown win or a top-3 finish.
  const weekKey = d.week && d.week.key;
  if (closed && me && me.reward && weekKey && boss.flourishKey !== weekKey) {
    boss.flourishKey = weekKey;
    setTimeout(() => {
      if (tab !== 'boss' || boss.screen !== 'view' || !boss.data || !boss.data.week || boss.data.week.key !== weekKey) return;
      if (me.reward.cardId) {
        playFlourishFx('crown');
        playSound('win');
      } else if (Number(me.reward.place) >= 1 && Number(me.reward.place) <= 3) {
        playFlourishFx('top3');
        playSound('coin');
      }
    }, 180);
  }
}

function renderBossPick() {
  const d = boss.data;
  const owned = bossTeamCards();
  const draft = boss.draft.slice(0, BOSS_TEAM_SIZE);
  const full = draft.length === BOSS_TEAM_SIZE;
  const slots = [];
  for (let i = 0; i < BOSS_TEAM_SIZE; i += 1) {
    if (draft[i]) slots.push(bossSlotHtml(draft[i], i));
    else slots.push(`<div class="online-team-slot empty"><span class="ots-num">${i + 1}</span><span class="ots-empty">Empty</span></div>`);
  }
  const remaining = BOSS_TEAM_SIZE - draft.length;
  const label = boss.busy ? 'Fighting…' : full ? '⚔️ Fight the boss' : `Pick ${remaining} more card${remaining === 1 ? '' : 's'}`;
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">👹 Fight the boss</div>
      <div class="spacer"></div>
      <span class="chip">${esc(d.boss.name)}</span>
    </div>
    <section class="panel stack">
      <div class="section-title">Pick your team of 3 cards</div>
      <p class="muted" style="font-size:14px">Card 1 fights first. When a card is out, the next card comes in at full health. The boss keeps its damage. Every point of damage comes off the shared boss HP pool. You have ${d.me.triesLeft} ${d.me.triesLeft === 1 ? 'try' : 'tries'} left today.</p>
      <div class="online-team-list">${slots.join('')}</div>
      ${boss.teamError ? `<p class="online-error">${esc(boss.teamError)}</p>` : ''}
      <button type="button" class="btn primary big" data-action="boss-fight-confirm" ${full && !boss.busy ? '' : 'disabled'}>${label}</button>
      <button type="button" class="btn small ghost" data-action="boss-fight-cancel" ${boss.busy ? 'disabled' : ''}>Back to boss</button>
    </section>
    <section class="panel stack">
      <div class="section-title">Your cards</div>
      <p class="muted" style="font-size:13px">Tap a card to add it to your team. Tap a chosen card to take it out.</p>
      <div class="pick-grid">
        ${owned
          .map((card) => pickCardHtml(card, `data-action="boss-team-toggle" data-card="${card.id}" ${draft.includes(card.id) ? 'selected' : ''}`, nicknameFor(profile, card.id)))
          .join('')}
      </div>
    </section>`;
}

function renderBossFight() {
  const d = boss.data;
  if (!d) return;
  const steps = boss.battle && Array.isArray(boss.battle.steps) ? boss.battle.steps : [];
  const step = boss.current || (steps[0] || null);
  const players = step && step.players ? step.players : null;
  if (!players) return;
  const finished = boss.screen === 'result';
  const active = !finished && Boolean(boss.current && boss.current.status === 'active');
  const turn = boss.current ? boss.current.turn : 'player';
  const lines = boss.logLines.slice(-6);
  const result = boss.result || {};
  const bossSide = players.boss;
  const hpNow = bossSide ? bossSide.hp : d.bossHp;
  const hpMax = bossSide ? bossSide.max_hp : d.bossMaxHp;
  const pct = hpMax > 0 ? Math.max(0, Math.min(100, Math.round((hpNow / hpMax) * 100))) : 0;
  const hpClass = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
  let resultHtml = '';
  if (finished) {
    const reward = result.reward;
    const title =
      result.winner === 'player' ? '🎉 Boss defeated!' : result.winner === 'boss' ? '💀 Your team is out' : '⚖️ Fight over';
    resultHtml = `
      <section class="panel stack boss-result">
        <div class="result-title">${title}</div>
        <p class="muted">You dealt <b style="color:#fff">${result.damage}</b> damage to the boss. Boss HP left: <b style="color:#fff">${result.bossHp} / ${result.bossMaxHp}</b>.</p>
        ${result.defeated ? '<p class="boss-winner">💥 The shared boss is down! This week is closed and rewards are paid.</p>' : ''}
        ${reward ? `<p class="boss-reward-box">${reward.cardId ? '👑 You won the Boss Crown card and ' : ''}+${reward.coins} coins!</p>` : ''}
        ${d.me.triesLeft > 0 && d.state === 'open' ? `<button type="button" class="btn primary big" data-action="boss-fight-start">⚔️ Fight again (${d.me.triesLeft} left)</button>` : ''}
        <button type="button" class="btn big" data-action="boss-back">Back to boss</button>
      </section>`;
  }
  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">👹 Weekly boss</div>
      <div class="spacer"></div>
      <span class="chip">3 vs 1</span>
    </div>
    <section class="panel boss-shared">
      <div class="boss-shared-line"><span>Shared boss HP</span><b>${esc(String(hpNow))} / ${esc(String(hpMax))}</b></div>
      <div class="hp-bar boss-hp-bar ${hpClass}"><span style="width:${pct}%"></span></div>
    </section>
    <div class="battle">
      ${fighterHtml(bossSide, { isFoe: true, isTurn: active && turn === 'boss', isWinner: finished && result.winner === 'boss' })}
      <div class="log" id="battleLog" aria-live="polite">
        <div class="log-turn">${finished ? 'Fight finished' : active && turn === 'player' ? 'Your team is fighting…' : 'Boss turn'}</div>
        ${lines.length === 0 ? '<p>The fight starts…</p>' : lines.map((line) => `<p>${esc(line)}</p>`).join('')}
      </div>
      ${fighterHtml(players.player, { isFoe: false, isTurn: active && turn === 'player', isWinner: finished && result.winner === 'player' })}
    </div>
    ${resultHtml}`;
  const logEl = document.getElementById('battleLog');
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
}

function achievementsHtml() {
  if (!achievements.loaded) {
    return '<p class="muted ach-note">Achievements load from your account when you are online.</p>';
  }
  const facts = {
    streak: daily.streak.count,
    dailyClaimed: daily.quests.filter((quest) => quest.claimed).length,
  };
  const rows = achievementRows(profile, facts, achievements.earned);
  return rows
    .map((item) => {
      const pct = Math.round((item.value / item.target) * 100);
      const date = item.earned ? formatEarnedDate(item.earnedAt) : '';
      return `
        <div class="ach-card ${item.earned ? 'earned' : 'locked'}" data-achievement="${esc(item.id)}">
          <div class="ach-icon" aria-hidden="true">${item.icon}</div>
          <div class="ach-body">
            <div class="ach-top">
              <span class="ach-name">${esc(item.name)}</span>
              <span class="ach-state">${item.earned ? 'Earned' : 'Locked'}</span>
            </div>
            <p class="ach-desc">${esc(item.description)}</p>
            <div class="ach-progress">
              <div class="ach-bar"><span style="width:${pct}%"></span></div>
              <span class="ach-progress-text">${esc(item.progressText)}</span>
            </div>
            ${item.earned ? `<div class="ach-date">Earned ${esc(date)}</div>` : ''}
          </div>
        </div>`;
    })
    .join('');
}

async function submitPasswordChange() {
  if (passwordForm.busy || !auth) return;
  const currentEl = document.getElementById('passwordCurrentInput');
  const nextEl = document.getElementById('passwordNewInput');
  passwordForm.current = currentEl ? currentEl.value : passwordForm.current;
  passwordForm.next = nextEl ? nextEl.value : passwordForm.next;
  if (passwordForm.current.length === 0) {
    passwordForm.error = 'Type your current password.';
    renderProfile();
    return;
  }
  const checked = validatePassword(passwordForm.next);
  if (!checked.ok) {
    passwordForm.error = checked.message;
    renderProfile();
    return;
  }
  passwordForm.busy = true;
  passwordForm.error = '';
  renderProfile();
  const token = auth.token;
  let result;
  try {
    result = await onlineClient.changePassword(token, passwordForm.current, checked.password);
  } catch {
    result = null;
  }
  if (!auth || auth.token !== token) return;
  passwordForm.busy = false;
  if (!result || !result.ok) {
    if (result && result.error === 'bad_session') {
      handleBadSession(token);
      return;
    }
    if (!result || result.error === 'offline' || result.error === 'no_service') {
      passwordForm.error = AUTH_OFFLINE_MESSAGE;
    } else {
      passwordForm.error = result.message || ONLINE_MESSAGES.server_error;
    }
    renderProfile();
    return;
  }
  passwordForm = { open: false, current: '', next: '', error: '', busy: false };
  toast('Password changed.');
  renderProfile();
}

function renderProfile() {
  const record = profile.record;
  const battles = record.wins + record.losses;
  const winRate = battles > 0 ? Math.round((record.wins / battles) * 100) : 0;
  const owned = collectionRows(profile);
  const status = profileRipStatus(profile, new Date());
  const webUpdates = updatePlatform() === 'web';

  view.innerHTML = `
    <div class="battle-top"><div class="bt-title">📊 Profile</div></div>

    <section class="panel stack">
      <div>
        <div class="section-title">Your name</div>
        <input id="nameInput" class="name-input" type="text" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(profile.name)}" aria-label="Your name">
      </div>
      <p class="muted" style="font-size:13px">Your name is shown in battles.</p>
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">Account</div>
      <p class="muted" style="font-size:14px">Signed in as <b style="color:var(--text)">${esc(auth ? auth.username : '')}</b>. Your cards, coins, rips and battle record are saved to this account. Sign in with the same username and password on any device to get them back.</p>
      <p class="muted" style="font-size:13px;margin-top:8px" id="syncStatus">${esc(syncStatusText())}</p>
      <div class="row" style="margin-top:12px">
        ${passwordForm.open ? '' : '<button type="button" class="btn small ghost" data-action="password-open">Change password</button>'}
        <button type="button" class="btn small ghost" data-action="sign-out">Sign out</button>
      </div>
      ${passwordForm.open
        ? `<div class="password-form stack">
        <label class="auth-field">
          <span class="section-title">Current password</span>
          <input id="passwordCurrentInput" class="online-input" type="password" maxlength="128" autocomplete="current-password" value="${esc(passwordForm.current)}" placeholder="Your current password">
        </label>
        <label class="auth-field">
          <span class="section-title">New password</span>
          <input id="passwordNewInput" class="online-input" type="password" maxlength="128" autocomplete="new-password" value="${esc(passwordForm.next)}" placeholder="6 to 128 characters">
        </label>
        ${passwordForm.error ? `<p class="online-error">${esc(passwordForm.error)}</p>` : ''}
        <div class="row">
          <button type="button" class="btn small primary" data-action="password-submit" ${passwordForm.busy ? 'disabled' : ''}>${passwordForm.busy ? 'Please wait…' : 'Save new password'}</button>
          <button type="button" class="btn small ghost" data-action="password-cancel" ${passwordForm.busy ? 'disabled' : ''}>Cancel</button>
        </div>
      </div>`
        : ''}
    </section>

    <section class="panel" id="settingsPanel" style="margin-top:14px">
      <div class="section-title">⚙️ Settings</div>
      <label class="settings-row" for="effectsToggle">
        <span class="settings-copy"><b>Effects</b><small class="muted">Flashes, shakes, card and Lore animations, and particles in battles, rips, packs, coins and upgrades.</small></span>
        <input type="checkbox" id="effectsToggle" class="settings-switch" role="switch" aria-label="Effects" ${effectsOn ? 'checked' : ''}>
      </label>
      <p class="muted settings-note">${motionReduced() ? 'Your phone asks for less motion, so effects, card and Lore animations stay off.' : 'Turn off to remove all visual effects, card and Lore animations.'}</p>
      <label class="settings-row" for="soundToggle">
        <span class="settings-copy"><b>Sound</b><small class="muted">Short sound effects for taps, rips, packs, hits, coins, upgrades, fusion and the boss.</small></span>
        <input type="checkbox" id="soundToggle" class="settings-switch" role="switch" aria-label="Sound" ${profile.sound !== false ? 'checked' : ''}>
      </label>
      <p class="muted settings-note">Sound starts after your first tap. The phone mute button always wins. No music.</p>
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">🏅 Achievements <span class="ach-total">${achievements.earned.length} / ${ACHIEVEMENTS.length} earned</span></div>
      <div class="ach-list" id="achievementsList">${achievementsHtml()}</div>
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">Battle record</div>
      <div class="stats-grid">
        <div class="stat-box"><div class="sb-label">Coins</div><div class="sb-value">🪙 ${profile.coins}</div></div>
        <div class="stat-box"><div class="sb-label">Extra rips</div><div class="sb-value">🎟️ ${profile.extraRips}</div></div>
        <div class="stat-box"><div class="sb-label">Wins</div><div class="sb-value">${record.wins}</div></div>
        <div class="stat-box"><div class="sb-label">Losses</div><div class="sb-value">${record.losses}</div></div>
        <div class="stat-box"><div class="sb-label">Win rate</div><div class="sb-value">${winRate}%</div></div>
        <div class="stat-box"><div class="sb-label">Best win streak</div><div class="sb-value">${record.bestStreak}</div></div>
        <div class="stat-box"><div class="sb-label">Cards owned</div><div class="sb-value">${owned.length} / ${catalogRows(profile).length}</div></div>
        <div class="stat-box"><div class="sb-label">Free rip</div><div class="sb-value" style="font-size:17px">${status.free ? 'Ready' : 'Used'}</div></div>
      </div>
    </section>

    <section class="panel rules" style="margin-top:14px">
      <div class="section-title">How to play</div>
      <div>
        <h3>🎁 Daily rip</h3>
        <ul>
          <li>One free pack of 3 cards every day. The day resets at <b>00:00 UTC</b>.</li>
          <li>The game has <b>3080 normal cards</b>: 830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic, 105 Ancient, 90 Celestial and 85 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>
          <li>The four tiers above Legendary (Mythic, Ancient, Celestial and Divine) come only from their own Coin shop packs. The free daily rips and the Common, Rare and Epic packs stay as they are.</li>
          <li>Duplicates add up (×2, ×3, …). You keep every card you rip.</li>
          <li>Card 3 of every pack is never Common.</li>
          <li>Win battles to earn extra rips. Extra rips work on the same day.</li>
        </ul>
      </div>
      <div>
        <h3>⚔️ Battles</h3>
        <ul>
          <li>Each player fights with one card at full health. You move first.</li>
          <li>Normal cards have more health now. Most battles between normal and evolved cards last 3 to 9 moves. <b>Ascended cards have 70+ attack and win most battles fast, usually in 2 hits.</b> A single hit cannot knock out a full-health card: it leaves 1 HP, so no battle ends on the first move.</li>
          <li><b>Attack</b> deals your card's attack. <b>Pass</b> skips your move.</li>
          <li><b>Use ability</b> works once per battle: heal, boost, shield, stun or drain.</li>
          <li>Shield blocks damage first. A stunned card skips its next turn.</li>
          <li>The first card to reach 0 HP loses. Win vs Computer for <b>${BATTLE_REWARD.coins} coins</b> and <b>${BATTLE_REWARD.extraRips} extra rip</b>.</li>
        </ul>
      </div>
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">Upgrades and Evolution</div>
      <ul class="help-list">
        <li>Use coins to level up any normal card from <b>level 1 to level ${MAX_LEVEL}</b>. Each level adds <b>+1 attack</b> and <b>+1 health</b>.</li>
        <li>The card keeps its level, its new stats and its new name in your collection and in battle. Online friend battles show your real level.</li>
        <li>Upgrade cost: base cost × the card's current level. Base cost: Common ${UPGRADE_COST.common}, Rare ${UPGRADE_COST.rare}, Epic ${UPGRADE_COST.epic}, Legendary ${UPGRADE_COST.legendary}, Mythic ${UPGRADE_COST.mythic}, Ancient ${UPGRADE_COST.ancient}, Celestial ${UPGRADE_COST.celestial}, Divine ${UPGRADE_COST.divine} coins. Total to level ${MAX_LEVEL}: Common ${UPGRADE_COST.common * 10}, Rare ${UPGRADE_COST.rare * 10}, Epic ${UPGRADE_COST.epic * 10}, Legendary ${UPGRADE_COST.legendary * 10}, Mythic ${UPGRADE_COST.mythic * 10}, Ancient ${UPGRADE_COST.ancient * 10}, Celestial ${UPGRADE_COST.celestial * 10}, Divine ${UPGRADE_COST.divine * 10} coins.</li>
        <li>Every normal card has <b>3 evolution stages plus Ascended (Stage 4)</b>: stage 1 is the base card, then stage 2 and stage 3, then Ascended. To evolve a card to the next evolution stage you need <b>${EVOLVE_COPIES} copies</b> of it and coins. Copies stack in your collection, and any mix of levels works. A card can evolve at any level, not only level ${MAX_LEVEL}.</li>
        <li>Stage 1 → Stage 2 cost: <b>Common ${EVOLVE_COST.common}, Rare ${EVOLVE_COST.rare}, Epic ${EVOLVE_COST.epic}, Legendary ${EVOLVE_COST.legendary}, Mythic ${EVOLVE_COST.mythic}, Ancient ${EVOLVE_COST.ancient}, Celestial ${EVOLVE_COST.celestial}, Divine ${EVOLVE_COST.divine} coins</b>. Stage 2 → Stage 3 cost: <b>Common ${EVOLVE_STAGE3_COST.common}, Rare ${EVOLVE_STAGE3_COST.rare}, Epic ${EVOLVE_STAGE3_COST.epic}, Legendary ${EVOLVE_STAGE3_COST.legendary}, Mythic ${EVOLVE_STAGE3_COST.mythic}, Ancient ${EVOLVE_STAGE3_COST.ancient}, Celestial ${EVOLVE_STAGE3_COST.celestial}, Divine ${EVOLVE_STAGE3_COST.divine} coins</b>. Each step takes the ${EVOLVE_COPIES} copies and the coins and turns them into <b>1 card of the next stage</b>. It keeps its highest level and its moves.</li>
        <li>Each evolution stage adds <b>+${EVOLVE_STAGE_GAIN} attack</b> and <b>+${EVOLVE_STAGE_GAIN} health</b>. Stage 2 is +${EVOLVE_STAGE_GAIN}/+${EVOLVE_STAGE_GAIN} over the base card; stage 3 is +${EVOLVE_STAGE_GAIN * 2}/+${EVOLVE_STAGE_GAIN * 2} over the base card. Each stage has a new creature name, new art, the ★ Evolved marker and its stage number (Stage 2 or Stage 3). It keeps its ability and its moves.</li>
        <li><b>✦ Ascend (Stage 4):</b> combine <b>3 copies of the same Stage 3 card</b> and coins into <b>1 Ascended card</b>. The 3 copies are used up. Ascend cost: Common ${ASCEND_COST.common}, Rare ${ASCEND_COST.rare}, Epic ${ASCEND_COST.epic}, Legendary ${ASCEND_COST.legendary}, Mythic ${ASCEND_COST.mythic}, Ancient ${ASCEND_COST.ancient}, Celestial ${ASCEND_COST.celestial}, Divine ${ASCEND_COST.divine} coins. Each Ascended card has its own name ("..., Ascended"), ascended art with a gold aura and a ✦ ASCENDED marker. Base Ascended stats (before level bonus): Common ${ASCEND_STATS.common.attack}/${ASCEND_STATS.common.health}, Rare ${ASCEND_STATS.rare.attack}/${ASCEND_STATS.rare.health}, Epic ${ASCEND_STATS.epic.attack}/${ASCEND_STATS.epic.health}, Legendary ${ASCEND_STATS.legendary.attack}/${ASCEND_STATS.legendary.health}, Mythic ${ASCEND_STATS.mythic.attack}/${ASCEND_STATS.mythic.health}, Ancient ${ASCEND_STATS.ancient.attack}/${ASCEND_STATS.ancient.health}, Celestial ${ASCEND_STATS.celestial.attack}/${ASCEND_STATS.celestial.health}, Divine ${ASCEND_STATS.divine.attack}/${ASCEND_STATS.divine.health} attack/health. Levels still add +1 attack and +1 health each. It keeps its ability and its moves.</li>
        <li><b>⚠️ Ascended warning:</b> an Ascended card with 70+ attack will win most battles fast, usually in 2 hits. A single hit cannot knock out a full-health card; it leaves 1 HP instead, so no battle ends on the first move. Ascended cards can be traded and gifted like other normal cards.</li>
        <li>Band cards (Freddie, Brian, Roger, John) and the Sushi card are special. They cannot be upgraded, evolved or ascended.</li>
      </ul>
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">Fusion and nicknames</div>
      <ul class="help-list">
        <li><b>Card fusion:</b> both cards must be owned and at <b>level ${MAX_LEVEL}</b>. The two cards are used up. Fusion costs <b>${FUSION_COST} coins</b>. Fusion is on the Fusion tab next to the Shop.</li>
        <li><b>Same card:</b> needs <b>2 copies</b>. The result keeps that card as a <b>Refined</b> card with a tier up one step (Common up to Divine; Divine stays Divine) and a stat boost (+${REFINED_ATTACK_BONUS} attack, +${REFINED_HEALTH_BONUS} health).</li>
        <li><b>Two different cards:</b> a new <b>Fused</b> card with combined attack and health, a tier up one step, and one move (ability) from each parent. Each move can be used once per battle.</li>
        <li><b>Fused cards are bonus cards:</b> they show in the binder, work in battles, story and online teams, are untradable and cannot be gifted, cannot be fused again, are not in packs and do not count for the 3080 card set.</li>
        <li><b>Nicknames:</b> in a card's detail view, give any card you own a nickname of <b>1 to ${NICKNAME_MAX} characters</b> (plain text, trimmed). It shows next to the card name in the binder, detail view, battle screen, team picker and trade list. An empty nickname resets to the real card name. Nicknames never change trades or story text.</li>
      </ul>
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">Updates</div>
      ${webUpdates
        ? `<div class="update-row">
        <div>
          <b>Daily Rip ${esc(APP_VERSION)}</b>
          <div class="muted" style="font-size:13px" id="updateStatus">Web version</div>
        </div>
      </div>
      <p class="muted" style="font-size:13px;margin-top:10px">The web version updates by itself. Reload or reopen the page to get the newest version.</p>`
        : `<div class="update-row">
        <div>
          <b>Daily Rip ${esc(APP_VERSION)}</b>
          <div class="muted" style="font-size:13px" id="updateStatus">${esc(updateStatusText())}</div>
        </div>
        <button type="button" class="btn small" id="updateCheckBtn" data-action="check-updates" ${updateCheck.status === 'checking' ? 'disabled' : ''}>${updateCheck.status === 'checking' ? 'Checking…' : 'Check for updates'}</button>
      </div>
      <button type="button" class="btn small ghost" id="updateShowBtn" data-action="show-update" style="margin-top:10px" ${updateCheck.status === 'available' && updateCheck.manifest ? '' : 'hidden'}>Show update</button>
      <p class="muted" style="font-size:12.5px;margin-top:10px">Daily Rip checks for a new version at startup. It only downloads or installs an update after you say yes.</p>`}
    </section>

    <section class="panel" style="margin-top:14px">
      <div class="section-title">Reset</div>
      <p class="muted" style="font-size:13px;margin-bottom:12px">This deletes your cards, coins and battle record on your account and on this device. It cannot be undone.</p>
      <button type="button" class="btn danger small" data-action="reset-progress">Reset all progress</button>
    </section>`;
}

// ---------------------------------------------------------------------------
// Event handling
// ---------------------------------------------------------------------------

function hideOverlay() {
  overlay.className = 'overlay hidden';
  overlay.innerHTML = '';
  revealState = null;
  pendingConfirm = null;
}

function handleViewClick(event) {
  const binderEl = event.target.closest('[data-binder-rarity],[data-binder-owned],[data-binder-stage],[data-binder-evolved]');
  if (binderEl) {
    if (binderEl.dataset.binderRarity !== undefined) collectionState.rarity = binderEl.dataset.binderRarity;
    if (binderEl.dataset.binderOwned !== undefined) collectionState.owned = binderEl.dataset.binderOwned;
    if (binderEl.dataset.binderStage !== undefined) collectionState.stage = binderEl.dataset.binderStage;
    if (binderEl.dataset.binderEvolved !== undefined) collectionState.evolved = binderEl.dataset.binderEvolved;
    renderCollection();
    return;
  }

  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const action = el.dataset.action;

  switch (action) {
    case 'rip':
      startRip();
      break;
    case 'open-all':
      startOpenAll();
      break;
    case 'goto':
      switchTab(el.dataset.tab);
      break;
    case 'detail':
      openCardDetail(el.dataset.card);
      break;
    case 'upgrade':
    case 'evolve':
    case 'ascend':
      runUpgradeAction(action, el.dataset.card);
      break;
    case 'mode':
      battleSetup.mode = el.dataset.mode;
      renderBattleSetup();
      break;
    case 'story-open':
      openStoryChapter(el.dataset.chapter);
      break;
    case 'story-choice-open':
      showStoryChoiceOverlay({ fromBattle: false });
      break;
    case 'codex-filter':
      codexCategory = el.dataset.category || 'all';
      if (tab === 'lore') renderLore();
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
      break;
    case 'difficulty':
      battleSetup.difficulty = el.dataset.difficulty;
      renderBattleSetup();
      break;
    case 'pick': {
      const side = el.dataset.side;
      const key = side === 'p1' ? 'p1CardId' : side === 'p2' ? 'p2CardId' : 'p1CardId';
      battleSetup[key] = el.dataset.card;
      renderBattleSetup();
      break;
    }
    case 'start-battle':
      startBattle();
      break;
    case 'attack':
      doAction('attack');
      break;
    case 'ability':
      doAction('ability');
      break;
    case 'move':
      doAction(`move:${el.dataset.move}`);
      break;
    case 'pass':
      doAction('pass');
      break;
    case 'forfeit':
      if (battleState && battleState.battle.status === 'active') {
        showConfirm({
          emoji: '🏳️',
          title: 'Forfeit this battle?',
          text: (battleState.mode === 'ai' || battleState.mode === 'story') ? 'This counts as a loss and resets your win streak.' : 'The battle ends and no one wins.',
          confirmLabel: 'Forfeit',
          danger: true,
          key: 'forfeit',
        });
      }
      break;
    case 'locked-signin':
      accountLocked = null;
      authForm = { mode: 'signin', name: '', password: '', error: '', busy: false };
      renderAuth();
      break;
    case 'auth-mode':
      authForm.mode = el.dataset.mode === 'signup' ? 'signup' : 'signin';
      authForm.error = '';
      renderAuth();
      break;
    case 'auth-submit':
      submitAuth();
      break;
    case 'sign-out':
      signOutNow();
      break;
    case 'password-open':
      passwordForm = { open: true, current: '', next: '', error: '', busy: false };
      renderProfile();
      break;
    case 'password-cancel':
      passwordForm = { open: false, current: '', next: '', error: '', busy: false };
      renderProfile();
      break;
    case 'password-submit':
      submitPasswordChange();
      break;
    case 'online-retry':
      enterOnline();
      break;
    case 'online-create':
      online.isPublic = false;
      online.invitedName = null;
      onlineCreateRoom();
      break;
    case 'friend-add':
      onlineAddFriend();
      break;
    case 'friend-remove':
      onlineRemoveFriend(el.dataset.name);
      break;
    case 'friend-invite':
      onlineInviteFriend(el.dataset.name);
      break;
    case 'invite-accept':
      onlineJoinCode(el.dataset.code, true);
      break;
    case 'gift-open':
      onlineOpenGift(el.dataset.name);
      break;
    case 'gift-pick':
      onlineGiftPick(el.dataset.card);
      break;
    case 'gift-send':
      onlineSendGift();
      break;
    case 'gift-back':
      online.gift = null;
      online.screen = 'menu';
      renderOnline();
      break;
    case 'trade-open':
      onlineOpenTrade(el.dataset.name);
      break;
    case 'trade-pick-give':
      onlineTradePick('give', el.dataset.card);
      break;
    case 'trade-pick-want':
      onlineTradePick('want', el.dataset.card);
      break;
    case 'trade-send':
      onlineSendTrade();
      break;
    case 'trade-accept':
      onlineTradeAccept(el.dataset.id);
      break;
    case 'trade-decline':
      onlineTradeDecline(el.dataset.id);
      break;
    case 'trade-cancel':
      onlineTradeCancel(el.dataset.id);
      break;
    case 'trade-back':
      online.trade = null;
      online.screen = 'menu';
      renderOnline();
      break;
    case 'quest-claim':
      claimDailyQuest(el.dataset.quest);
      break;
    case 'shop-pack':
      shopBuyPack(el.dataset.pack, Number(el.dataset.count) || 1);
      break;
    case 'shop-variant':
      shopBuyVariant(el.dataset.card, el.dataset.style);
      break;
    case 'shop-rip':
      shopBuyExtraRips();
      break;
    case 'fusion-pick':
      fusionPickCard(el.dataset.card);
      break;
    case 'fusion-slot':
      fusionPick.slot = el.dataset.slot === 'second' ? 'second' : 'first';
      renderFusion();
      break;
    case 'fusion-reset':
      fusionPick = { first: '', second: '', slot: 'first' };
      fusionError = '';
      renderFusion();
      break;
    case 'fusion-confirm':
      fusionConfirm();
      break;
    case 'leaderboard-board':
      leaderboard.board = LEADERBOARD_BOARDS.some((b) => b.id === el.dataset.board) ? el.dataset.board : 'wins';
      renderLeaderboard();
      break;
    case 'leaderboard-scope':
      leaderboard.scope = el.dataset.scope === 'alltime' ? 'alltime' : 'season';
      renderLeaderboard();
      break;
    case 'leaderboard-refresh':
      loadLeaderboard();
      break;
    case 'boss-refresh':
      loadBoss();
      break;
    case 'boss-fight-start':
      startBossPick();
      break;
    case 'boss-fight-confirm':
      bossConfirmFight();
      break;
    case 'boss-fight-cancel':
      boss.screen = 'view';
      boss.teamError = '';
      renderBoss();
      break;
    case 'boss-back':
      if (boss.timer) {
        clearTimeout(boss.timer);
        boss.timer = null;
      }
      boss.screen = 'view';
      boss.teamError = '';
      renderBoss();
      loadBoss();
      break;
    case 'boss-team-toggle':
      bossTeamToggle(el.dataset.card);
      break;
    case 'boss-team-up':
      bossTeamMove(Number(el.dataset.index), -1);
      break;
    case 'boss-team-down':
      bossTeamMove(Number(el.dataset.index), 1);
      break;
    case 'boss-team-remove':
      bossTeamRemove(Number(el.dataset.index));
      break;
    case 'boss-buy-try':
      bossBuyTry();
      break;
    case 'lobby-create':
      onlineCreateLobby();
      break;
    case 'lobby-join':
      onlineJoinCode(el.dataset.code);
      break;
    case 'social-refresh':
      refreshSocial();
      break;
    case 'online-join-open':
      online.joinCode = '';
      online.joinError = '';
      online.screen = 'join';
      renderOnline();
      break;
    case 'online-join-submit':
      onlineJoinRoom();
      break;
    case 'online-cancel':
      online.joinError = '';
      online.screen = 'menu';
      renderOnline();
      break;
    case 'online-copy-code':
      copyText(online.code || '').then((ok) => {
        toast(ok ? 'Code copied.' : `Code: ${online.code || ''}`);
      });
      break;
    case 'online-leave':
      onlineLeave();
      break;
    case 'online-team-toggle':
      onlineTeamToggle(el.dataset.card);
      break;
    case 'online-team-up':
      onlineTeamMove(Number(el.dataset.index), -1);
      break;
    case 'online-team-down':
      onlineTeamMove(Number(el.dataset.index), 1);
      break;
    case 'online-team-remove':
      onlineTeamRemove(Number(el.dataset.index));
      break;
    case 'online-team-clear':
      online.teamDraft = [];
      online.teamError = '';
      renderOnline();
      break;
    case 'online-team-confirm':
      onlineConfirmTeam();
      break;
    case 'online-back':
    case 'online-play-again':
      resetOnlineRoom();
      online.screen = 'menu';
      online.error = '';
      if (!overlay.classList.contains('hidden')) hideOverlay();
      renderOnline();
      break;
    case 'check-updates':
      checkForUpdates({ manual: true });
      break;
    case 'show-update':
      if (updateCheck.manifest) {
        updateFlow = { phase: 'available' };
        showUpdateOverlay();
      }
      break;
    case 'reset-progress':
      showConfirm({
        emoji: '⚠️',
        title: 'Reset all progress?',
        text: 'Your cards, coins, extra rips and battle record on this device will be deleted.',
        confirmLabel: 'Reset everything',
        danger: true,
        key: 'reset',
      });
      break;
    default:
      break;
  }
}

async function handleOverlayClick(event) {
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const action = el.dataset.action;

  switch (action) {
    case 'reveal':
      revealPack();
      break;
    case 'rip-done':
      hideOverlay();
      render();
      break;
    case 'shop-done':
      hideOverlay();
      shopReveal = null;
      render();
      break;
    case 'fusion-done':
      hideOverlay();
      fusionReveal = null;
      render();
      break;
    case 'nickname-save': {
      const input = typeof document !== 'undefined' ? document.getElementById('nickInput') : null;
      saveNickname(el.dataset.card, input ? input.value : '');
      break;
    }
    case 'nickname-clear':
      saveNickname(el.dataset.card, '');
      break;
    case 'rip-again':
      hideOverlay();
      startRip();
      break;
    case 'open-all-done':
      hideOverlay();
      render();
      break;
    case 'close':
      hideOverlay();
      break;
    case 'upgrade':
    case 'evolve':
    case 'ascend':
      runUpgradeAction(action, el.dataset.card);
      break;
    case 'update-install':
      startUpdateInstall();
      break;
    case 'update-restart':
      restartForUpdate();
      break;
    case 'update-open':
      openWebLink(el.dataset.url || RELEASES_URL);
      break;
    case 'update-copy': {
      const ok = await copyText(el.dataset.url || RELEASES_URL);
      toast(ok ? 'Link copied.' : 'Could not copy the link.');
      break;
    }
    case 'handoff-ok': {
      const state = battleState;
      hideOverlay();
      if (state) {
        state.handoff = false;
        renderBattleScreen();
      }
      break;
    }
    case 'rematch':
      hideOverlay();
      clearBattle();
      startBattle();
      break;
    case 'story-choice-open':
      showStoryChoiceOverlay({ from: el.dataset.from || 'panel' });
      break;
    case 'story-fight':
      hideOverlay();
      startStoryBattle(el.dataset.chapter);
      break;
    case 'story-next': {
      if (storyScene) {
        storyScene.index = Number(el.dataset.scene || 0) + 1;
        renderStoryScene();
      }
      break;
    }
    case 'story-choice': {
      const result = setStoryChoice(profile, el.dataset.choice);
      if (!result.ok) {
        toast('Choose keep or release.');
        break;
      }
      profile = result.profile;
      saveProfile();
      const from = el.dataset.from || 'panel';
      const next = el.dataset.next || '';
      hideOverlay();
      if (from === 'battle' && battleState && battleState.mode === 'story' && battleState.battle.status === 'finished') {
        showStoryOutcomeOverlay();
      } else if (from === 'ending') {
        tab = 'battle';
        render();
        showStoryEndingOverlay();
      } else {
        render();
        toast(`Choice saved: ${storyChoiceLabel(result.choice)}.`);
      }
      if (next === 'ending' && from !== 'battle') {
        tab = 'battle';
        render();
        showStoryEndingOverlay();
      }
      break;
    }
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
      break;
    case 'play-again':
      hideOverlay();
      clearBattle();
      render();
      break;
    case 'result-done':
      hideOverlay();
      clearBattle();
      switchTab('home');
      break;
    case 'online-back':
    case 'online-play-again':
      resetOnlineRoom();
      online.screen = 'menu';
      online.error = '';
      hideOverlay();
      renderOnline();
      break;
    case 'confirm-yes': {
      const key = pendingConfirm;
      hideOverlay();
      if (key === 'reset') {
        clearBattle();
        storyView = null;
        if (await resetProgressEverywhere()) {
          toast('Progress reset.');
          render();
        }
      } else if (key === 'forfeit') {
        const state = battleState;
        if (state && state.battle.status === 'active') {
          if (state.mode === 'ai' || state.mode === 'story') {
            profile = recordBattle(profile, { won: false, reward: false });
            saveProfile();
          }
          clearBattle();
          toast('Battle forfeited.');
          render();
        }
      }
      break;
    }
    case 'confirm-no':
      hideOverlay();
      if (battleState && battleState.handoff) showHandoffOverlay();
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

// Bottom bar taps (1.41.0): handle the press on pointerdown so the bar answers
// at once, even while the binder is scrolling or a fight is animating. The
// click listener stays for keyboard and synthetic clicks.
let navPointerHandledAt = 0;

function stopBinderScrollWork() {
  if (binderView.raf) {
    cancelAnimationFrame(binderView.raf);
    binderView.raf = 0;
  }
  binderView.scrolling = false;
  binderView.forcePass = false;
}

function openNavSheet(which) {
  if (!navSheet) return;
  const kind = which === 'more' ? 'more' : 'fight';
  const title = navSheet.querySelector('#navSheetTitle');
  if (title) title.textContent = kind === 'fight' ? 'Fight' : 'More';
  for (const list of navSheet.querySelectorAll('.nav-sheet-list')) list.hidden = list.dataset.sheet !== kind;
  navSheet.classList.remove('hidden');
}

function closeNavSheet() {
  if (navSheet) navSheet.classList.add('hidden');
}

function handleNavTap(btn) {
  if (!btn) return;
  stopBinderScrollWork();
  closeNavSheet();
  if (btn.dataset.navMenu) {
    openNavSheet(btn.dataset.navMenu);
    return;
  }
  if (!btn.dataset.tab) return;
  hideOverlay();
  switchTab(btn.dataset.tab);
}

nav.addEventListener('pointerdown', (event) => {
  const btn = event.target && typeof event.target.closest === 'function' ? event.target.closest('.nav-btn') : null;
  if (!btn) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  btn.classList.add('pressed');
  setTimeout(() => btn.classList.remove('pressed'), 160);
  navPointerHandledAt = Date.now();
  handleNavTap(btn);
});

nav.addEventListener('click', (event) => {
  const btn = event.target.closest('.nav-btn');
  if (!btn) return;
  if (event.detail !== 0 && Date.now() - navPointerHandledAt < 800) return;
  handleNavTap(btn);
});

if (navSheet) {
  navSheet.addEventListener('click', (event) => {
    if (event.target === navSheet) {
      closeNavSheet();
      return;
    }
    const el = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-action]') : null;
    if (!el) return;
    if (el.dataset.action === 'nav-sheet-close') {
      closeNavSheet();
      return;
    }
    if (el.dataset.action === 'nav-go' && el.dataset.tab) {
      stopBinderScrollWork();
      closeNavSheet();
      hideOverlay();
      switchTab(el.dataset.tab);
    }
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && navSheet && !navSheet.classList.contains('hidden')) closeNavSheet();
});

view.addEventListener('click', handleViewClick);

view.addEventListener('input', (event) => {
  if (event.target && event.target.id === 'binderSearch') {
    collectionState.query = event.target.value;
    // Only the rows and the count change: the search box keeps focus and the
    // filter buttons are not rebuilt on every letter.
    updateBinderList();
  }
  if (event.target && event.target.id === 'authNameInput') {
    authForm.name = event.target.value;
  }
  if (event.target && event.target.id === 'authPasswordInput') {
    authForm.password = event.target.value;
  }
  if (event.target && event.target.id === 'passwordCurrentInput') {
    passwordForm.current = event.target.value;
  }
  if (event.target && event.target.id === 'passwordNewInput') {
    passwordForm.next = event.target.value;
  }
});

view.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  if (!auth && event.target && (event.target.id === 'authNameInput' || event.target.id === 'authPasswordInput')) {
    event.preventDefault();
    submitAuth();
  }
  if (auth && event.target && (event.target.id === 'passwordCurrentInput' || event.target.id === 'passwordNewInput')) {
    event.preventDefault();
    submitPasswordChange();
  }
});

view.addEventListener('change', (event) => {
  if (event.target && event.target.id === 'effectsToggle') {
    toggleEffects(event.target.checked);
    return;
  }
  if (event.target && event.target.id === 'soundToggle') {
    toggleSound(event.target.checked);
    return;
  }
  if (event.target && event.target.id === 'nameInput') {
    const name = event.target.value.trim().slice(0, 24) || 'Player';
    profile = normalizeProfile({ ...profile, name });
    saveProfile();
    event.target.value = profile.name;
    toast('Name saved.');
  }
});

overlay.addEventListener('click', handleOverlayClick);

// Sync when the device gets internet back or the app comes back to the screen.
window.addEventListener('online', () => {
  if (!auth) return;
  syncProgress();
  syncDaily({ visit: true, announce: true });
  if (tab === 'online' && online.code && online.token && ['waiting', 'picking'].includes(online.screen)) {
    startOnlinePoll();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !auth) return;
  syncProgress();
  syncDaily({ visit: true, announce: true });
});

// Sound starts only after a real player tap or key press (browser autoplay rules).
const wakeSound = () => {
  unlockSound();
};
document.addEventListener('pointerdown', wakeSound, { capture: true, passive: true });
document.addEventListener('touchstart', wakeSound, { capture: true, passive: true });
document.addEventListener('keydown', wakeSound, { capture: true });
document.addEventListener(
  'click',
  (event) => {
    const target = event.target && typeof event.target.closest === 'function' ? event.target.closest('button, .nav-btn, .settings-switch') : null;
    if (target) playTap();
  },
  true,
);
window.addEventListener('scroll', onBinderScroll, { passive: true });
window.addEventListener('resize', () => {
  if (tab === 'collection' && binderView.summary) binderView.width = -1;
});
setInterval(tick, 1000);
function warmOfflineCache() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready
    .then((reg) => {
      if (reg && reg.active) reg.active.postMessage({ type: 'warm', urls: ['js/cards-data.js', 'js/evolved-names.js'] });
    })
    .catch(() => {});
}

applyEffectsState();
render();
initMotionPause();
// The full card list (about 333 KB, 53 KB compressed) is not needed for the
// first screen. Load it right after the first paint, then refresh the screen.
loadCardCatalog()
  .then(() => {
    profile = normalizeProfile(profile);
    if (!auth || accountLocked) render();
    else if (tab === 'home') renderHome();
    else if (tab === 'collection') renderCollection();
    else if (tab !== 'home' && !battleState) render();
  })
  .catch(() => {});
// The evolved names table (about 188 KB) is not needed for the first screen.
// Load it right after the first paint, then refresh a tab that shows names.
loadEvolvedNames().then(() => {
  if (tab === 'collection') renderCollection();
  else if (tab !== 'home' && !battleState) render();
});
// Warm the 4 core sound clips after the first screen, so the first tap plays
// at once. Nothing plays until the player taps.
setTimeout(() => {
  warmCoreSounds();
}, 30);
warmOfflineCache();
checkSavedSession();

// Check for a new version shortly after startup. The result is only a note or
// a question; nothing is downloaded or installed until the user taps yes.
setTimeout(() => {
  if (updatePlatform() !== 'web' && updateCheck.status === 'idle') checkForUpdates({ manual: false });
}, 2000);

// Small read-only hook for automated checks and debugging.
window.__dailyRip = {
  getProfile: () => JSON.parse(JSON.stringify(profile)),
  getTab: () => tab,
  getBattle: () => (battleState ? JSON.parse(JSON.stringify(battleState.battle)) : null),
  getLocked: () => (accountLocked ? { ...accountLocked } : null),
  getCardsReady: () => isCatalogReady(),
};
