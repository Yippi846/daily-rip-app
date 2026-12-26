// Card binder: search and filters over the cards already saved on this device.
// Pure helpers. No network calls and no save changes.

import {
  ALL_SPECIAL_CARD_IDS,
  BOSS_REWARD_CARD_IDS,
  CARDS,
  NORMAL_CARD_COUNT,
  NORMAL_CARDS,
  RARITIES,
  SEASON_REWARD_CARD_IDS,
} from './cards.js';
import { normalizeProfile } from './profile.js';
import { ASCEND_STAGE, evolvedName, upgradesFor } from './upgrade.js';
import { nicknameFor } from './fusion.js';

export const BINDER_TOTAL = NORMAL_CARD_COUNT;

// Number maps are built on first use, so the binder module can load before the
// full card list arrives.
let normalNumber = null;
let normalNumberCount = -1;
let specialNumber = null;
function normalNumberMap() {
  if (!normalNumber || normalNumberCount !== NORMAL_CARDS.length) {
    normalNumber = new Map(NORMAL_CARDS.map((card, index) => [card.id, index + 1]));
    normalNumberCount = NORMAL_CARDS.length;
  }
  return normalNumber;
}
function specialNumberMap() {
  if (!specialNumber) {
    specialNumber = new Map([
      ...ALL_SPECIAL_CARD_IDS.map((id, index) => [id, `S${index + 1}`]),
      ...SEASON_REWARD_CARD_IDS.map((id, index) => [id, `S${ALL_SPECIAL_CARD_IDS.length + index + 1}`]),
      ...BOSS_REWARD_CARD_IDS.map(
        (id, index) => [id, `S${ALL_SPECIAL_CARD_IDS.length + SEASON_REWARD_CARD_IDS.length + index + 1}`],
      ),
    ]);
  }
  return specialNumber;
}

/** Catalog number for a card: #001 to #3080 for normal cards, #S1 to #5 for special cards. */
export function binderNumber(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId && cardOrId.id;
  const normal = normalNumberMap();
  if (normal.has(id)) return `#${String(normal.get(id)).padStart(3, '0')}`;
  const special = specialNumberMap();
  if (special.has(id)) return `#${special.get(id)}`;
  return '#—';
}

/**
 * Build the binder rows from a saved profile and the current binder controls.
 * All 3080 normal cards are listed. A special card is listed only when this
 * player owns it, the same rule as the rest of the collection.
 */
export function binderSummary(profile, filters = {}) {
  const current = normalizeProfile(profile);
  const query = String(filters.query ?? '').trim().toLowerCase();
  const rarity = String(filters.rarity ?? 'all');
  const ownedFilter = String(filters.owned ?? 'all');
  const stageFilter = String(filters.stage ?? 'all');
  const evolvedFilter = String(filters.evolved ?? 'all');

  let ownedCount = 0;
  for (const card of NORMAL_CARDS) {
    if ((current.collection[card.id] ?? 0) > 0) ownedCount += 1;
  }

  const rows = [];
  const bonusCount = current.fusions.length;
  for (const card of CARDS) {
    const quantity = Math.max(0, Math.floor(Number(current.collection[card.id]) || 0));
    const isNormal = RARITIES.includes(card.rarity);
    if (!isNormal && quantity <= 0) continue;

    const info = upgradesFor(current, card.id);
    const stage = info.stage;
    const isOwned = quantity > 0;

    if (rarity !== 'all' && card.rarity !== rarity) continue;
    if (ownedFilter === 'owned' && !isOwned) continue;
    if (ownedFilter === 'unowned' && isOwned) continue;
    if (stageFilter !== 'all' && String(stage) !== stageFilter) continue;
    if (evolvedFilter === 'evolved' && stage <= 1) continue;
    if (evolvedFilter === 'not-evolved' && stage > 1) continue;

    const nickname = nicknameFor(current, card.id);
    if (query) {
      const names = [card.name];
      if (stage > 1) {
        const evolved = evolvedName(card.id, stage);
        if (evolved) names.push(evolved);
      }
      if (nickname) names.push(nickname);
      if (!names.some((name) => name.toLowerCase().includes(query))) continue;
    }

    rows.push({
      card,
      quantity,
      owned: isOwned,
      number: binderNumber(card.id),
      stage,
      evolved: stage > 1,
      ascended: stage === ASCEND_STAGE,
      fused: false,
      refined: false,
      nickname,
    });
  }

  // Fused cards are bonus cards in the binder. They do not add to ownedCount
  // (the 3080 normal set) and have no catalog number or stage.
  for (const fused of current.fusions) {
    if (rarity !== 'all' && fused.rarity !== rarity) continue;
    if (ownedFilter === 'unowned') continue;
    if (stageFilter !== 'all') continue;
    if (evolvedFilter === 'evolved') continue;
    const nickname = nicknameFor(current, fused.id);
    if (query) {
      const names = [fused.name];
      if (nickname) names.push(nickname);
      for (const name of fused.parentNames || []) names.push(name);
      if (!names.some((name) => String(name).toLowerCase().includes(query))) continue;
    }
    rows.push({
      card: fused,
      quantity: 1,
      owned: true,
      number: '★',
      stage: 1,
      evolved: false,
      ascended: false,
      fused: true,
      refined: Boolean(fused.refined),
      nickname,
    });
  }

  return { rows, ownedCount, bonusCount, total: BINDER_TOTAL, shown: rows.length };
}

/**
 * First and last grid row (end is exclusive) to render for a windowed binder.
 * Only the rows near the screen are rendered, so a 3,080 card binder keeps a
 * small DOM. Pure helper for tests; main.js passes the measured row height.
 */
export function binderWindowRange({ scrollTop = 0, viewportHeight = 0, rowHeight = 1, totalRows = 0, overscan = 2 } = {}) {
  const height = Math.max(1, Number(rowHeight) || 1);
  const rows = Math.max(0, Math.floor(Number(totalRows) || 0));
  if (rows === 0) return { startRow: 0, endRow: 0 };
  const over = Math.max(0, Math.floor(Number(overscan) || 0));
  const top = Math.max(0, Number(scrollTop) || 0);
  const bottom = top + Math.max(0, Number(viewportHeight) || 0);
  const startRow = Math.max(0, Math.min(rows - 1, Math.floor(top / height) - over));
  const endRow = Math.max(startRow, Math.min(rows, Math.ceil(bottom / height) + over));
  return { startRow, endRow };
}

/**
 * Columns and gap for the binder grid at a given grid width. Matches the CSS:
 * two columns with an 8px gap on a narrow phone, auto-fill 136px columns with
 * a 10px gap on wider screens.
 */
export function binderLayout(gridWidth = 0, viewportWidth = gridWidth) {
  if (Number(viewportWidth) <= 380) return { cols: 2, gap: 8 };
  const width = Math.max(0, Number(gridWidth) || 0);
  return { cols: Math.max(2, Math.floor((width + 10) / (136 + 10))), gap: 10 };
}
