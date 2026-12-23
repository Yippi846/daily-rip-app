// Daily Rip - user interface.
// One codebase for Windows (Electron), iPhone/iPad and Android (Capacitor WebView).
// All rules live in cards.js / game.js / ai.js / profile.js.

import { CARDS, RARITIES, RARITY_INFO, PACK_SIZE, getCard } from './cards.js';
import { BATTLE_REWARD, applyAction, canAct, createBattle } from './game.js';
import { AI_ID, DIFFICULTIES, PLAYER_ID, chooseAiAction, pickAiCard } from './ai.js';
import {
  availableRips,
  catalogRows,
  collectionRows,
  defaultProfile,
  normalizeProfile,
  openAllRipsForProfile,
  openRipForProfile,
  ownedCardsByPower,
  profileRipStatus,
  recordBattle,
  totalCards,
} from './profile.js';
import { STORAGE_KEY, detectStorage } from './storage.js';
import { ANDROID_DOWNLOAD_URL, APP_VERSION, RELEASES_URL, UPDATE_MANIFEST_URL } from './version.js';
import { evaluateUpdate, formatBytes } from './updater.js';

const PVP_P2 = 'p2';

const storage = detectStorage();
let profile = loadProfile();
let tab = 'home';
let collectionFilter = 'all';
let battleSetup = { mode: 'ai', difficulty: 'normal', p1CardId: null, p2CardId: null };
let battleState = null;
let aiTimer = null;
let revealState = null;
let pendingConfirm = null;
let homeFreeState = null;
let updateCheck = { status: 'idle', version: null, notes: [], manifest: null, asset: null, error: null };
let updateFlow = null;
let updateOffProgress = null;

const view = document.getElementById('view');
const overlay = document.getElementById('overlay');
const nav = document.getElementById('nav');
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

function saveProfile() {
  storage.setItem(STORAGE_KEY, JSON.stringify(profile));
  updateWallet();
}

function updateWallet() {
  const coins = document.getElementById('coinValue');
  const rips = document.getElementById('ripValue');
  if (coins) coins.textContent = String(profile.coins);
  if (rips) rips.textContent = String(profile.extraRips);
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

// ---------------------------------------------------------------------------
// Reusable HTML
// ---------------------------------------------------------------------------

function cardFaceHtml(card, { isNew = false } = {}) {
  const ability = card.ability;
  return `
    <div class="card-face r-${card.rarity}">
      ${isNew ? '<span class="badge new cf-new">NEW!</span>' : ''}
      <div class="cf-art"><img src="${esc(card.image)}" alt="${esc(card.name)}" loading="lazy" decoding="async"></div>
      <div class="cf-name">${esc(card.name)}</div>
      <div class="cf-rarity">${rarityLabel(card.rarity)}</div>
      <div class="cf-stats"><span>⚔️ ${card.attack}</span><span>❤️ ${card.health}</span></div>
      <div class="cf-ability"><b>${esc(ability.name)}</b>: ${esc(ability.text)}</div>
    </div>`;
}

function pickerHtml(title, side, selectedId) {
  const owned = ownedCardsByPower(profile);
  return `
    <div class="pick-col">
      <h3>${title}</h3>
      <div class="pick-grid">
        ${owned
          .map(
            (card) => `
          <button type="button" class="pick-card r-${card.rarity} ${card.id === selectedId ? 'selected' : ''}"
            data-action="pick" data-side="${side}" data-card="${card.id}">
            <img class="pc-art" src="${esc(card.image)}" alt="" loading="lazy" decoding="async">
            <span class="pc-name">${esc(card.name)}</span>
            <span class="pc-stats">⚔️ ${card.attack} · ❤️ ${card.health}</span>
          </button>`,
          )
          .join('')}
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Navigation + main render
// ---------------------------------------------------------------------------

function switchTab(nextTab) {
  tab = nextTab;
  render();
  if (tab === 'battle' && battleState && battleState.resultShown && !battleState.resultOverlayShown) {
    showResultOverlay();
  }
}

function render() {
  view.dataset.tab = tab;
  for (const btn of nav.querySelectorAll('.nav-btn')) {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  }
  updateWallet();
  if (tab === 'home') renderHome();
  else if (tab === 'collection') renderCollection();
  else if (tab === 'battle') renderBattleTab();
  else renderProfile();
}

// ---------------------------------------------------------------------------
// Home / daily rip
// ---------------------------------------------------------------------------

function renderHome() {
  const now = new Date();
  const status = profileRipStatus(profile, now);
  homeFreeState = status.free;
  const owned = collectionRows(profile);
  const unique = owned.length;
  const total = totalCards(profile);
  const pct = Math.round((unique / CARDS.length) * 100);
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

  // Open all: only when there is more than one rip right now.
  let openAllButton = '';
  if (ripCount > 1) {
    const parts = status.free
      ? `free rip${status.extraRips > 0 ? ` + ${status.extraRips} extra rip${status.extraRips === 1 ? '' : 's'}` : ''}`
      : `${status.extraRips} extra rip${status.extraRips === 1 ? '' : 's'}`;
    openAllButton = `<button type="button" class="btn big open-all-btn" data-action="open-all">⚡ Open all ${ripCount} rips <span class="btn-sub">(${parts})</span></button>`;
  }

  view.innerHTML = `
    <section class="panel hero">
      <div class="hero-art" aria-hidden="true">${status.free ? '🎁' : status.extraRips > 0 ? '🎟️' : '🌙'}</div>
      <div class="kicker">Daily Rip</div>
      <h1>${headline}</h1>
      <p class="status">${statusLine}</p>
      ${button}
      ${openAllButton}
    </section>

    <div class="home-grid" style="margin-top:14px">
      <section class="panel">
        <div class="section-title">Collection</div>
        <div class="row" style="justify-content:space-between">
          <div><b style="font-size:22px">${unique}</b><span class="muted"> / ${CARDS.length} cards</span></div>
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
          ${RARITIES.map(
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
  if (tab !== 'home') return;
  const status = profileRipStatus(profile, new Date());
  if (status.free !== homeFreeState) {
    renderHome();
    return;
  }
  const el = document.getElementById('countdown');
  if (el) el.textContent = formatDuration(msUntilReset());
}

function startRip() {
  const result = openRipForProfile(profile, new Date(), Math.random);
  if (!result.ok) {
    toast('No rips left today. The free rip resets at 00:00 UTC.');
    render();
    return;
  }
  profile = result.profile;
  saveProfile();
  renderHome();
  showRipOverlay(result);
}

function startOpenAll() {
  const result = openAllRipsForProfile(profile, new Date(), Math.random);
  if (!result.ok) {
    toast('No rips left today. The free rip resets at 00:00 UTC.');
    render();
    return;
  }
  profile = result.profile;
  saveProfile();
  renderHome();
  showOpenAllOverlay(result);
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
  if (titleEl) titleEl.textContent = 'Ripping…';
  actionsEl.innerHTML = `<p class="rip-note">Ripping the pack…</p>`;

  const flips = cardsEl.querySelectorAll('.flip-card');
  const step = 520;
  state.cards.forEach((_, i) => {
    setTimeout(() => {
      if (revealState !== state) return;
      flips[i].classList.add('revealed');
    }, 180 + i * step);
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
  }, 180 + state.cards.length * step + 420);
}

// ---------------------------------------------------------------------------
// Collection + card detail
// ---------------------------------------------------------------------------

function renderCollection() {
  const rows = catalogRows(profile);
  const owned = collectionRows(profile);
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (const { card } of owned) counts[card.rarity] += 1;

  const order = { legendary: 0, epic: 1, rare: 2, common: 3 };
  const filtered = rows
    .filter(({ card }) => collectionFilter === 'all' || card.rarity === collectionFilter)
    .sort((a, b) => {
      const rarity = order[a.card.rarity] - order[b.card.rarity];
      if (rarity !== 0) return rarity;
      const ownA = a.quantity > 0 ? 0 : 1;
      const ownB = b.quantity > 0 ? 0 : 1;
      if (ownA !== ownB) return ownA - ownB;
      return a.card.name.localeCompare(b.card.name);
    });

  const filters = ['all', ...RARITIES];
  view.innerHTML = `
    <div class="collection-summary">
      <span class="chip">🃏 <b>${owned.length}</b> / ${CARDS.length} unique</span>
      <span class="chip">🎴 <b>${totalCards(profile)}</b> total</span>
      ${RARITIES.map(
        (rarity) => `<span class="chip r-${rarity}"><span class="rarity-text">${RARITY_INFO[rarity].label}</span> <b>${counts[rarity]}</b></span>`,
      ).join('')}
    </div>
    <div class="toolbar" role="tablist" aria-label="Filter cards">
      ${filters
        .map(
          (f) => `<button type="button" class="filter-chip ${collectionFilter === f ? 'active' : ''}" data-filter="${f}">${
            f === 'all' ? 'All' : RARITY_INFO[f].label
          }</button>`,
        )
        .join('')}
    </div>
    <div class="card-grid">
      ${filtered
        .map(({ card, quantity }) => {
          const isOwned = quantity > 0;
          return `
          <button type="button" class="card-tile r-${card.rarity} ${isOwned ? '' : 'unowned'}"
            data-action="detail" data-card="${card.id}">
            <span class="ct-art"><img src="${esc(card.image)}" alt="" loading="lazy" decoding="async"></span>
            <span class="ct-name">${esc(card.name)}</span>
            <span class="ct-meta"><span>⚔️ ${card.attack}</span><span>❤️ ${card.health}</span></span>
            <span class="ct-qty">${isOwned ? `×${quantity}` : 'Locked'}</span>
          </button>`;
        })
        .join('')}
    </div>`;
}

function openCardDetail(cardId) {
  const card = getCard(cardId);
  if (!card) return;
  const qty = profile.collection[card.id] ?? 0;
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="detail">
        <div class="detail-card">${cardFaceHtml(card)}</div>
        <div>
          <div class="detail-info" style="margin-bottom:10px">
            <div class="stat-box"><div class="sb-label">Attack</div><div class="sb-value">⚔️ ${card.attack}</div></div>
            <div class="stat-box"><div class="sb-label">Health</div><div class="sb-value">❤️ ${card.health}</div></div>
            <div class="stat-box"><div class="sb-label">Rarity</div><div class="sb-value rarity-text r-${card.rarity}" style="font-size:17px">${rarityLabel(card.rarity)}</div></div>
            <div class="stat-box"><div class="sb-label">You own</div><div class="sb-value">${qty > 0 ? `×${qty}` : '—'}</div></div>
          </div>
          <div class="detail-ability" style="margin-bottom:10px">
            <h3>✨ ${esc(card.ability.name)} <span class="muted" style="font-weight:600;font-size:12px">· once per battle</span></h3>
            <p>${esc(card.ability.text)}</p>
          </div>
          <p class="owned-line">${qty > 0 ? `In your collection ×${qty}` : 'Not in your collection yet. Rip packs to find it.'}</p>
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
  } else {
    renderBattleSetup();
  }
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

  view.innerHTML = `
    <div class="battle-top"><div class="bt-title">⚔️ Battle</div></div>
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

    <section class="panel" style="margin-top:14px">
      <div class="section-title">${isAi ? 'Pick your card' : 'Pick cards'}</div>
      <div class="pick-cols">
        ${isAi ? pickerHtml('Your card', 'ai', battleSetup.p1CardId) : pickerHtml("Player 1's card", 'p1', battleSetup.p1CardId) + pickerHtml("Player 2's card", 'p2', battleSetup.p2CardId)}
      </div>
    </section>

    <div style="margin-top:14px">
      <button type="button" class="btn primary big" data-action="start-battle" ${ready ? '' : 'disabled'}>Start battle</button>
    </div>`;
}

function startBattle() {
  const owned = ensureSetupCards();
  if (owned.length === 0) return;
  clearTimeout(aiTimer);

  const p1Card = getCard(battleSetup.p1CardId);
  if (!p1Card) return;

  if (battleSetup.mode === 'ai') {
    const difficulty = DIFFICULTIES.find((d) => d.id === battleSetup.difficulty) ?? DIFFICULTIES[1];
    const aiCard = pickAiCard(difficulty.id, Math.random);
    const battle = createBattle({
      id: `b-${Date.now()}`,
      channelId: null,
      challenger: { userId: PLAYER_ID, name: profile.name || 'You', card: p1Card },
      opponent: { userId: AI_ID, name: `CPU · ${difficulty.label}`, card: aiCard },
      now: new Date(),
    });
    battleState = {
      battle,
      mode: 'ai',
      difficulty: difficulty.id,
      aiPending: false,
      handoff: false,
      resultShown: false,
      resultOverlayShown: false,
      resultCleared: false,
      playerWon: false,
    };
  } else {
    const p2Card = getCard(battleSetup.p2CardId);
    if (!p2Card) return;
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
  const card = getCard(side.card_id);
  const pct = Math.max(0, Math.min(100, Math.round((side.hp / side.max_hp) * 100)));
  const hpClass = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
  const badges = [];
  if (side.shield > 0) badges.push(`<span class="badge shield">🛡️ Shield ${side.shield}</span>`);
  if (side.boost > 0) badges.push(`<span class="badge boost">💥 Boost +${side.boost}</span>`);
  if (side.skip) badges.push(`<span class="badge stun">😵 Stunned</span>`);
  badges.push(
    side.ability_used
      ? `<span class="badge used">✨ Ability used</span>`
      : `<span class="badge ready">✨ ${esc(card.ability.name)} ready</span>`,
  );
  return `
    <div class="fighter ${isFoe ? 'foe' : 'me'} ${isTurn ? 'active-turn' : ''}">
      ${isWinner ? '<div class="f-crown" aria-label="Winner">🏆</div>' : ''}
      <div class="f-art r-${card.rarity}"><img src="${esc(card.image)}" alt="${esc(card.name)}" decoding="async"></div>
      <div class="f-body">
        <div class="f-top">
          <span class="f-name">${esc(side.name)}</span>
          <span class="f-card">${esc(card.name)} · <b class="rarity-text r-${card.rarity}">${rarityLabel(card.rarity)}</b></span>
        </div>
        <div class="hp-bar ${hpClass}"><span style="width:${pct}%"></span></div>
        <div class="f-hp">❤️ ${side.hp} / ${side.max_hp} HP · ⚔️ ${card.attack}${side.boost > 0 ? ` +${side.boost}` : ''}</div>
        <div class="f-status">${badges.join('')}</div>
      </div>
    </div>`;
}

function renderBattleScreen() {
  if (tab !== 'battle' || !battleState) return;
  const { battle, mode, aiPending } = battleState;
  const isAi = mode === 'ai';
  const active = battle.status === 'active';
  const foeId = battle.order.find((id) => id !== PLAYER_ID);
  const actorId = battle.turn;
  const actorSide = battle.players[actorId] ?? battle.players[PLAYER_ID];
  const actorCard = getCard(actorSide.card_id);
  const finished = battle.status === 'finished';

  let turnText;
  if (finished) turnText = 'Battle finished';
  else if (isAi && aiPending) turnText = 'CPU is thinking…';
  else if (isAi) turnText = 'Your turn';
  else turnText = `${battle.players[actorId].name}'s turn`;

  const controlsEnabled = active && !aiPending && !battleState.handoff && (!isAi || battle.turn === PLAYER_ID);
  const abilityUsed = actorSide.ability_used;
  const canUseAbility = controlsEnabled && canAct(battle, actorId) && !abilityUsed;

  const logLines = battle.log.slice(-5);

  view.innerHTML = `
    <div class="battle-top">
      <div class="bt-title">⚔️ Battle</div>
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
      <div class="action-bar">
        <button type="button" class="action-btn attack" data-action="attack" ${controlsEnabled ? '' : 'disabled'}>
          ⚔️ Attack<small>Deal ${actorCard.attack + actorSide.boost} damage</small>
        </button>
        <button type="button" class="action-btn ability" data-action="ability" ${canUseAbility ? '' : 'disabled'}>
          ✨ Use ability<small>${abilityUsed ? 'Already used' : esc(actorCard.ability.name)}</small>
        </button>
        <button type="button" class="action-btn pass" data-action="pass" ${controlsEnabled ? '' : 'disabled'}>
          ⏭️ Pass<small>Skip your move</small>
        </button>
      </div>
    </div>`;

  const logEl = document.getElementById('battleLog');
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
}

function doAction(action) {
  const state = battleState;
  if (!state) return;
  const { battle, mode } = state;
  if (battle.status !== 'active' || state.aiPending || state.handoff) return;

  const actor = battle.turn;
  if (mode === 'ai' && actor !== PLAYER_ID) return;

  const result = applyAction(battle, actor, action);
  if (!result.ok) {
    toast(result.error);
    return;
  }

  if (battle.status === 'finished') {
    onBattleFinished();
    return;
  }

  if (mode === 'pvp' && battle.turn !== actor) {
    state.handoff = true;
    renderBattleScreen();
    showHandoffOverlay();
    return;
  }

  if (mode === 'ai' && battle.turn === AI_ID) {
    state.aiPending = true;
    renderBattleScreen();
    scheduleAi();
    return;
  }

  renderBattleScreen();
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
    let result = applyAction(battle, AI_ID, action);
    if (!result.ok) result = applyAction(battle, AI_ID, 'attack');

    if (battle.status === 'finished') {
      state.aiPending = false;
      onBattleFinished();
      return;
    }
    if (battle.turn === AI_ID) {
      renderBattleScreen();
      scheduleAi();
    } else {
      state.aiPending = false;
      renderBattleScreen();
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
      const won = battle.winner_id === PLAYER_ID;
      state.playerWon = won;
      profile = recordBattle(profile, { won, reward: true });
      saveProfile();
    }
    renderBattleScreen();
    setTimeout(() => {
      if (battleState !== state) return;
      showResultOverlay();
    }, 650);
  }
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

  const winner = battle.players[battle.winner_id];
  const winnerCard = getCard(winner.card_id);
  let emoji;
  let title;
  let sub;
  let rewardHtml;

  if (mode === 'pvp') {
    emoji = '🏆';
    title = `${esc(winner.name)} wins!`;
    sub = `${esc(winnerCard.name)} is the last one standing.`;
    rewardHtml = `<div class="result-reward">Just for fun<div class="rr-line">Pass-and-play battles do not give coins or extra rips. Battle the computer to earn rewards.</div></div>`;
  } else if (state.playerWon) {
    emoji = '🏆';
    title = 'You win!';
    sub = `${esc(winnerCard.name)} wins the battle.`;
    rewardHtml = `<div class="result-reward">🎁 You got +${BATTLE_REWARD.coins} 🪙 coins and +${BATTLE_REWARD.extraRips} 🎟️ extra rip!<div class="rr-line">Use your extra rip on the Rip tab today.</div></div>`;
  } else {
    emoji = '💀';
    title = `${esc(winner.name)} wins!`;
    sub = 'Your card reached 0 HP.';
    rewardHtml = `<div class="result-reward">No reward this time<div class="rr-line">Win a battle to get ${BATTLE_REWARD.coins} coins and ${BATTLE_REWARD.extraRips} extra rip.</div></div>`;
  }

  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-panel narrow">
      <div class="result-emoji" aria-hidden="true">${emoji}</div>
      <div class="result-title">${title}</div>
      <p class="result-sub">${sub}</p>
      ${rewardHtml}
      <div class="rip-actions">
        <button type="button" class="btn primary big" data-action="play-again">Play again</button>
        <button type="button" class="btn big" data-action="result-done">Done</button>
      </div>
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
      <p class="muted" style="font-size:13px">Your name is shown in battles. Everything is saved on this device only.</p>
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
        <div class="stat-box"><div class="sb-label">Cards owned</div><div class="sb-value">${owned.length} / ${CARDS.length}</div></div>
        <div class="stat-box"><div class="sb-label">Free rip</div><div class="sb-value" style="font-size:17px">${status.free ? 'Ready' : 'Used'}</div></div>
      </div>
    </section>

    <section class="panel rules" style="margin-top:14px">
      <div class="section-title">How to play</div>
      <div>
        <h3>🎁 Daily rip</h3>
        <ul>
          <li>One free pack of 3 cards every day. The day resets at <b>00:00 UTC</b>.</li>
          <li>Duplicates add up (×2, ×3, …). You keep every card you rip.</li>
          <li>Card 3 of every pack is never Common.</li>
          <li>Win battles to earn extra rips. Extra rips work on the same day.</li>
        </ul>
      </div>
      <div>
        <h3>⚔️ Battles</h3>
        <ul>
          <li>Each player fights with one card at full health. You move first.</li>
          <li><b>Attack</b> deals your card's attack. <b>Pass</b> skips your move.</li>
          <li><b>Use ability</b> works once per battle: heal, boost, shield, stun or drain.</li>
          <li>Shield blocks damage first. A stunned card skips its next turn.</li>
          <li>The first card to reach 0 HP loses. Win vs Computer for <b>${BATTLE_REWARD.coins} coins</b> and <b>${BATTLE_REWARD.extraRips} extra rip</b>.</li>
        </ul>
      </div>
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
      <p class="muted" style="font-size:13px;margin-bottom:12px">This deletes your cards, coins and battle record on this device. It cannot be undone.</p>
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
  const filterEl = event.target.closest('[data-filter]');
  if (filterEl) {
    collectionFilter = filterEl.dataset.filter;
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
    case 'mode':
      battleSetup.mode = el.dataset.mode;
      renderBattleSetup();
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
    case 'pass':
      doAction('pass');
      break;
    case 'forfeit':
      if (battleState && battleState.battle.status === 'active') {
        showConfirm({
          emoji: '🏳️',
          title: 'Forfeit this battle?',
          text: battleState.mode === 'ai' ? 'This counts as a loss and resets your win streak.' : 'The battle ends and no one wins.',
          confirmLabel: 'Forfeit',
          danger: true,
          key: 'forfeit',
        });
      }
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
    case 'play-again':
      hideOverlay();
      clearBattle();
      render();
      break;
    case 'result-done':
      hideOverlay();
      clearBattle();
      render();
      break;
    case 'confirm-yes': {
      const key = pendingConfirm;
      hideOverlay();
      if (key === 'reset') {
        clearBattle();
        profile = defaultProfile();
        saveProfile();
        toast('Progress reset.');
        render();
      } else if (key === 'forfeit') {
        const state = battleState;
        if (state && state.battle.status === 'active') {
          if (state.mode === 'ai') {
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

nav.addEventListener('click', (event) => {
  const btn = event.target.closest('.nav-btn');
  if (btn) switchTab(btn.dataset.tab);
});

view.addEventListener('click', handleViewClick);

view.addEventListener('change', (event) => {
  if (event.target && event.target.id === 'nameInput') {
    const name = event.target.value.trim().slice(0, 24) || 'Player';
    profile = normalizeProfile({ ...profile, name });
    saveProfile();
    event.target.value = profile.name;
    toast('Name saved.');
  }
});

overlay.addEventListener('click', handleOverlayClick);

setInterval(tick, 1000);
render();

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
};
