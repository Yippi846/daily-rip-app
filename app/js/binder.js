// Card binder: search and filters over the cards already saved on this device.
// Pure helpers. No network calls and no save changes.

import {
  ALL_SPECIAL_CARD_IDS,
  BOSS_REWARD_CARD_IDS,
  CARDS,
  NORMAL_CARDS,
  RARITIES,
  SEASON_REWARD_CARD_IDS,
} from './cards.js';
import { normalizeProfile } from './profile.js';
import { ASCEND_STAGE, evolvedName, upgradesFor } from './upgrade.js';
import { nicknameFor } from './fusion.js';

export const BINDER_TOTAL = NORMAL_CARDS.length;

const NORMAL_NUMBER = new Map(NORMAL_CARDS.map((card, index) => [card.id, index + 1]));
const SPECIAL_NUMBER = new Map([
  ...ALL_SPECIAL_CARD_IDS.map((id, index) => [id, `S${index + 1}`]),
  ...SEASON_REWARD_CARD_IDS.map((id, index) => [id, `S${ALL_SPECIAL_CARD_IDS.length + index + 1}`]),
  ...BOSS_REWARD_CARD_IDS.map(
    (id, index) => [id, `S${ALL_SPECIAL_CARD_IDS.length + SEASON_REWARD_CARD_IDS.length + index + 1}`],
  ),
]);

/** Catalog number for a card: #001 to #3080 for normal cards, #S1 to #5 for special cards. */
export function binderNumber(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId && cardOrId.id;
  if (NORMAL_NUMBER.has(id)) return `#${String(NORMAL_NUMBER.get(id)).padStart(3, '0')}`;
  if (SPECIAL_NUMBER.has(id)) return `#${SPECIAL_NUMBER.get(id)}`;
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
