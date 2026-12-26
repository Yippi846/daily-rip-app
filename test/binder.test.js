// Tests for the card binder: 500 card numbers, search, filters, tile data,
// special-card rule, local-only helpers and UI hooks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARDS,
  NORMAL_CARDS,
  SPECIAL_CARD_IDS,
  SUSHI_CARD_ID,
  RARITIES,
  getCard,
  isSpecialCard,
} from '../app/js/cards.js';
import { defaultProfile, normalizeProfile } from '../app/js/profile.js';
import { evolvedName } from '../app/js/upgrade.js';
import { BINDER_TOTAL, binderNumber, binderSummary } from '../app/js/binder.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function profileWith({ collection = {}, levels = {}, evolved = {} } = {}) {
  return normalizeProfile({ ...defaultProfile(), collection, levels, evolved });
}

test('the binder has 1580 normal cards numbered #001 to #1580 and special cards after them', () => {
  assert.equal(BINDER_TOTAL, 1580);
  assert.equal(NORMAL_CARDS.length, 1580);
  const numbers = NORMAL_CARDS.map((card) => binderNumber(card));
  assert.equal(new Set(numbers).size, 1580, 'every normal card has its own number');
  assert.equal(numbers[0], '#001');
  assert.equal(numbers[1579], '#1580');
  for (let i = 0; i < 1580; i += 1) {
    assert.equal(numbers[i], `#${String(i + 1).padStart(3, '0')}`);
  }
  assert.equal(binderNumber(getCard(SPECIAL_CARD_IDS[0])), '#S1');
  assert.equal(binderNumber(getCard(SPECIAL_CARD_IDS[1])), '#S2');
  assert.equal(binderNumber(getCard(SPECIAL_CARD_IDS[2])), '#S3');
  assert.equal(binderNumber(getCard(SPECIAL_CARD_IDS[3])), '#S4');
  assert.equal(binderNumber(getCard(SUSHI_CARD_ID)), '#S5');
  assert.equal(binderNumber('not-a-card'), '#—');
});

test('the default binder lists all 1580 normal cards and has zero owned', () => {
  const summary = binderSummary(defaultProfile());
  assert.equal(summary.total, 1580);
  assert.equal(summary.ownedCount, 0);
  assert.equal(summary.shown, 1580);
  assert.equal(summary.rows.length, 1580);
  assert.ok(summary.rows.every((row) => row.quantity === 0 && row.owned === false && row.stage === 1));
  assert.deepEqual(summary.rows.map((row) => row.number), NORMAL_CARDS.map((card) => binderNumber(card)));
  assert.equal(summary.rows.some((row) => isSpecialCard(row.card)), false, 'no special cards when none are owned');
});

test('owned normal cards count out of 1580 and quantities and stages are shown per card', () => {
  const a = NORMAL_CARDS[0];
  const b = NORMAL_CARDS[1];
  const c = NORMAL_CARDS[10];
  const profile = profileWith({
    collection: { [a.id]: 3, [b.id]: 1, [c.id]: 2 },
    levels: { [a.id]: 4, [b.id]: 2, [c.id]: 1 },
    evolved: { [a.id]: 2, [b.id]: 3 },
  });
  const summary = binderSummary(profile);
  assert.equal(summary.ownedCount, 3, 'unique normal cards out of 1580');
  assert.equal(summary.shown, 1580);
  const rowA = summary.rows.find((row) => row.card.id === a.id);
  const rowB = summary.rows.find((row) => row.card.id === b.id);
  const rowC = summary.rows.find((row) => row.card.id === c.id);
  assert.equal(rowA.quantity, 3);
  assert.equal(rowA.stage, 2);
  assert.equal(rowA.evolved, true);
  assert.equal(rowB.quantity, 1);
  assert.equal(rowB.stage, 3);
  assert.equal(rowC.quantity, 2);
  assert.equal(rowC.stage, 1);
  assert.equal(rowC.evolved, false);
  assert.equal(rowA.owned, true);
});

test('special cards are listed only when this player owns them and never count in the 1580', () => {
  const normal = NORMAL_CARDS[0];
  const noSpecials = binderSummary(profileWith({ collection: { [normal.id]: 1 } }));
  assert.equal(noSpecials.ownedCount, 1);
  assert.equal(noSpecials.shown, 1580);
  for (const id of [...SPECIAL_CARD_IDS, SUSHI_CARD_ID]) {
    assert.equal(noSpecials.rows.some((row) => row.card.id === id), false, `${id} is hidden when not owned`);
  }

  const ownsSome = binderSummary(
    profileWith({
      collection: { [normal.id]: 1, [SPECIAL_CARD_IDS[0]]: 1, [SUSHI_CARD_ID]: 1 },
    }),
  );
  assert.equal(ownsSome.ownedCount, 1, 'special cards do not add to the 1580 ready count');
  assert.equal(ownsSome.shown, 1582);
  assert.ok(ownsSome.rows.some((row) => row.card.id === SPECIAL_CARD_IDS[0]));
  assert.ok(ownsSome.rows.some((row) => row.card.id === SUSHI_CARD_ID));
  assert.equal(ownsSome.rows.some((row) => row.card.id === SPECIAL_CARD_IDS[1]), false, 'other unowned band cards stay hidden');
  const specialRow = ownsSome.rows.find((row) => row.card.id === SPECIAL_CARD_IDS[0]);
  assert.equal(specialRow.stage, 1);
  assert.equal(specialRow.quantity, 1);
  assert.equal(specialRow.number, '#S1');
});

test('search matches card names without case and also matches an owned evolved name', () => {
  const mochi = NORMAL_CARDS.find((card) => card.id === 'mochi-moth');
  const plain = binderSummary(defaultProfile(), { query: 'mochi' });
  assert.equal(plain.shown, 1);
  assert.equal(plain.rows[0].card.id, mochi.id);
  assert.equal(binderSummary(defaultProfile(), { query: '  MOCHI  ' }).shown, 1);
  assert.equal(binderSummary(defaultProfile(), { query: 'zzzz-no-card' }).shown, 0);

  const evolved = evolvedName(mochi.id, 2);
  assert.ok(evolved);
  const owned = binderSummary(
    profileWith({ collection: { [mochi.id]: 3 }, evolved: { [mochi.id]: 2 } }),
    { query: evolved.slice(0, 8) },
  );
  assert.equal(owned.shown, 1);
  assert.equal(owned.rows[0].card.id, mochi.id);
  assert.equal(owned.rows[0].stage, 2);
});

test('rarity, owned, stage and evolved filters work alone and together', () => {
  const a = NORMAL_CARDS[0];
  const b = NORMAL_CARDS[1];
  const c = NORMAL_CARDS.find((card) => card.rarity === 'legendary');
  const profile = profileWith({
    collection: { [a.id]: 4, [b.id]: 1 },
    evolved: { [a.id]: 2 },
  });

  const common = binderSummary(profile, { rarity: 'common' });
  assert.ok(common.rows.length > 0 && common.rows.every((row) => row.card.rarity === 'common'));
  const legendary = binderSummary(profile, { rarity: 'legendary' });
  assert.ok(legendary.rows.length === NORMAL_CARDS.filter((card) => card.rarity === 'legendary').length);
  assert.ok(legendary.rows.every((row) => row.card.rarity === 'legendary'));

  const ownedOnly = binderSummary(profile, { owned: 'owned' });
  assert.deepEqual(ownedOnly.rows.map((row) => row.card.id).sort(), [a.id, b.id].sort());
  const unownedOnly = binderSummary(profile, { owned: 'unowned' });
  assert.equal(unownedOnly.shown, 1578);
  assert.equal(unownedOnly.rows.some((row) => row.card.id === a.id || row.card.id === b.id), false);

  assert.deepEqual(binderSummary(profile, { stage: '1' }).rows.some((row) => row.card.id === a.id), false);
  assert.equal(binderSummary(profile, { stage: '2' }).shown, 1);
  assert.equal(binderSummary(profile, { stage: '2' }).rows[0].card.id, a.id);
  assert.equal(binderSummary(profile, { stage: '3' }).shown, 0);
  const evolved = binderSummary(profile, { evolved: 'evolved' });
  assert.equal(evolved.shown, 1);
  assert.equal(evolved.rows[0].card.id, a.id);
  const notEvolved = binderSummary(profile, { evolved: 'not-evolved' });
  assert.equal(notEvolved.shown, 1579);
  assert.equal(notEvolved.rows.some((row) => row.card.id === a.id), false);

  const combined = binderSummary(profile, {
    rarity: 'common',
    owned: 'owned',
    stage: '2',
    evolved: 'evolved',
  });
  assert.equal(combined.shown, 1);
  assert.equal(combined.rows[0].card.id, a.id);
  assert.equal(combined.ownedCount, 2, 'the top count is the whole binder, not the filtered rows');
});

test('the binder uses saved profile data only: no network call, no server route, no save change', () => {
  const binder = readFileSync(path.join(root, 'app', 'js', 'binder.js'), 'utf8');
  const main = readFileSync(path.join(root, 'app', 'js', 'main.js'), 'utf8');
  const online = readFileSync(path.join(root, 'app', 'js', 'online.js'), 'utf8');
  const core = readFileSync(path.join(root, 'app', 'js', 'online-core.js'), 'utf8');
  const css = readFileSync(path.join(root, 'app', 'styles.css'), 'utf8');
  const sw = readFileSync(path.join(root, 'app', 'sw.js'), 'utf8');
  assert.ok(!binder.includes('fetch') && !binder.includes('/api/'), 'binder helpers do no network work');
  assert.ok(!online.includes('/api/binder') && !core.includes('/api/binder'), 'no new server route');
  assert.ok(binder.includes('binderSummary(profile') || main.includes('binderSummary(profile'));
  assert.ok(main.includes('binderSummary(profile, collectionState)'));
  assert.ok(main.includes("id=\"binderSearch\""));
  assert.ok(main.includes('data-binder-rarity') && main.includes('data-binder-owned'));
  assert.ok(main.includes('data-binder-stage') && main.includes('data-binder-evolved'));
  assert.ok(main.includes('binder-count') && main.includes('<b>${summary.ownedCount}</b> of ${BINDER_TOTAL} owned'));
  assert.ok(main.includes('binder-grid') && main.includes('binder-tile'));
  assert.ok(main.includes('ct-num') && main.includes('ct-qty') && main.includes('ct-rarity') && main.includes('ct-stage'));
  assert.ok(main.includes('data-action=\"detail\"') && main.includes('openCardDetail'));
  assert.ok(css.includes('.binder-grid') && css.includes('repeat(2, minmax(0, 1fr))'));
  assert.ok(sw.includes("'js/binder.js'"));
  assert.ok(sw.includes('daily-rip-web-v40'));
});
