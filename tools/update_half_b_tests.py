#!/usr/bin/env python3
"""Update tests and README for the Half B 1580-card catalog (1.26.0)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def edit(rel, pairs, allow_multiple=False):
    path = ROOT / rel
    s = path.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'{rel}: missing {old[:100]!r}')
        s = s.replace(old, new) if allow_multiple else s.replace(old, new, 1)
    path.write_text(s, encoding='utf-8')
    print('updated', rel)


# Cache version in every test that checks it.
for rel in ['test/achievements.test.js', 'test/ascend.test.js', 'test/binder.test.js',
            'test/freddie.test.js', 'test/gifts.test.js', 'test/leaderboard.test.js',
            'test/seasons.test.js']:
    edit(rel, [('daily-rip-web-v37', 'daily-rip-web-v38')], allow_multiple=True)

edit('test/cards.test.js', [
    ("const RARITY_COUNTS = { common: 430, rare: 400, epic: 110, legendary: 60, mythic: 20, ancient: 20, celestial: 20, divine: 20 };",
     "const RARITY_COUNTS = { common: 430, rare: 400, epic: 360, legendary: 210, mythic: 60, ancient: 45, celestial: 40, divine: 35 };"),
    ("const NEW_CARD_COUNT = 980;", "const NEW_CARD_COUNT = 1480;"),
    ("test('card catalog has 1080 normal cards, 4 special Untouchable cards, 1 joke card and 1 season reward card', () => {\n  assert.equal(CARDS.length, 1086);\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "test('card catalog has 1580 normal cards, 4 special Untouchable cards, 1 joke card and 1 season reward card', () => {\n  assert.equal(CARDS.length, 1586);\n  assert.equal(NORMAL_CARDS.length, 1580);"),
    ("assert.equal(Object.values(counts).reduce((sum, n) => sum + n, 0), 1080);",
     "assert.equal(Object.values(counts).reduce((sum, n) => sum + n, 0), 1580);"),
    ("assert.ok(total < 26 * 1024 * 1024, `card pictures are too heavy: ${total} bytes`);",
     "assert.ok(total < 40 * 1024 * 1024, `card pictures are too heavy: ${total} bytes`);"),
    ("test('all 1080 normal cards are valid, unique and inside their rarity ranges', () => {\n  assert.equal(NORMAL_CARDS.length, FIRST_CARD_COUNT + NEW_CARD_COUNT);\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "test('all 1580 normal cards are valid, unique and inside their rarity ranges', () => {\n  assert.equal(NORMAL_CARDS.length, FIRST_CARD_COUNT + NEW_CARD_COUNT);\n  assert.equal(NORMAL_CARDS.length, 1580);"),
    ("  assert.equal(ids.size, 1080);\n  assert.equal(names.size, 1080);", "  assert.equal(ids.size, 1580);\n  assert.equal(names.size, 1580);"),
    ("    assert.equal(NORMAL_CARDS.filter((card) => card.rarity === rarity).length, 20, `${rarity} count`);",
     "    assert.equal(NORMAL_CARDS.filter((card) => card.rarity === rarity).length, RARITY_COUNTS[rarity], `${rarity} count`);"),
])

edit('test/upgrade.test.js', [
    ("test('all 1080 normal cards have 3 stages with unique fresh names and art; band cards and Sushi cannot evolve', () => {\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "test('all 1580 normal cards have 3 stages with unique fresh names and art; band cards and Sushi cannot evolve', () => {\n  assert.equal(NORMAL_CARDS.length, 1580);"),
    ("  assert.equal(Object.keys(EVOLVED_NAMES).length, 1080);\n  assert.equal(stageNames.length, 2160);\n  assert.equal(new Set(stageNames).size, 2160, 'all 2160 evolved names are unique');",
     "  assert.equal(Object.keys(EVOLVED_NAMES).length, 1580);\n  assert.equal(stageNames.length, 3160);\n  assert.equal(new Set(stageNames).size, 3160, 'all 3160 evolved names are unique');"),
    ("  assert.equal(hashes.size, 2160, 'all 2160 evolved pictures are unique');", "  assert.equal(hashes.size, 3160, 'all 3160 evolved pictures are unique');"),
])

edit('test/ascend.test.js', [
    ("test('all 1080 normal cards have unique Ascended names and distinct ascended JPEG art', () => {",
     "test('all 1580 normal cards have unique Ascended names and distinct ascended JPEG art', () => {"),
    ("  assert.equal(names.size, 1080);\n  assert.equal(otherNames.size, 2160);\n  assert.equal(hashes.size, 1080);",
     "  assert.equal(names.size, 1580);\n  assert.equal(otherNames.size, 3160);\n  assert.equal(hashes.size, 1580);"),
    ("test('binder filters Ascended cards, searches the new name and keeps the x of 1080 count', () => {",
     "test('binder filters Ascended cards, searches the new name and keeps the x of 1580 count', () => {"),
    ("  assert.equal(all.total, 1080);\n  assert.equal(all.shown, 1080);", "  assert.equal(all.total, 1580);\n  assert.equal(all.shown, 1580);"),
    ("  assert.equal(asc.total, 1080);", "  assert.equal(asc.total, 1580);"),
    ("  // Full 1080-card collection still shows 1080 of 1080 with Ascended cards inside.",
     "  // Full 1580-card collection still shows 1580 of 1580 with Ascended cards inside."),
    ("  assert.equal(full.total, 1080);\n  assert.equal(full.ownedCount, 1080);", "  assert.equal(full.total, 1580);\n  assert.equal(full.ownedCount, 1580);"),
    ("assert.equal((sw.match(/images\\/ascended\\//g) || []).length, 1080, 'all 1080 ascended images are cached offline');",
     "assert.equal((sw.match(/images\\/ascended\\//g) || []).length, 1580, 'all 1580 ascended images are cached offline');"),
])

edit('test/binder.test.js', [
    ("test('the binder has 1080 normal cards numbered #001 to #1080 and special cards after them', () => {\n  assert.equal(BINDER_TOTAL, 1080);\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "test('the binder has 1580 normal cards numbered #001 to #1580 and special cards after them', () => {\n  assert.equal(BINDER_TOTAL, 1580);\n  assert.equal(NORMAL_CARDS.length, 1580);"),
    ("  assert.equal(new Set(numbers).size, 1080, 'every normal card has its own number');",
     "  assert.equal(new Set(numbers).size, 1580, 'every normal card has its own number');"),
    ("  assert.equal(numbers[1079], '#1080');\n  for (let i = 0; i < 1080; i += 1) {",
     "  assert.equal(numbers[1579], '#1580');\n  for (let i = 0; i < 1580; i += 1) {"),
    ("test('the default binder lists all 1080 normal cards and has zero owned', () => {\n  const summary = binderSummary(defaultProfile());\n  assert.equal(summary.total, 1080);\n  assert.equal(summary.ownedCount, 0);\n  assert.equal(summary.shown, 1080);\n  assert.equal(summary.rows.length, 1080);",
     "test('the default binder lists all 1580 normal cards and has zero owned', () => {\n  const summary = binderSummary(defaultProfile());\n  assert.equal(summary.total, 1580);\n  assert.equal(summary.ownedCount, 0);\n  assert.equal(summary.shown, 1580);\n  assert.equal(summary.rows.length, 1580);"),
    ("test('owned normal cards count out of 1080 and quantities and stages are shown per card', () => {",
     "test('owned normal cards count out of 1580 and quantities and stages are shown per card', () => {"),
    ("  assert.equal(summary.ownedCount, 3, 'unique normal cards out of 1080');\n  assert.equal(summary.shown, 1080);",
     "  assert.equal(summary.ownedCount, 3, 'unique normal cards out of 1580');\n  assert.equal(summary.shown, 1580);"),
    ("test('special cards are listed only when this player owns them and never count in the 1080', () => {",
     "test('special cards are listed only when this player owns them and never count in the 1580', () => {"),
    ("  assert.equal(noSpecials.shown, 1080);", "  assert.equal(noSpecials.shown, 1580);"),
    ("  assert.equal(ownsSome.ownedCount, 1, 'special cards do not add to the 1080 ready count');",
     "  assert.equal(ownsSome.ownedCount, 1, 'special cards do not add to the 1580 ready count');"),
    ("  assert.equal(ownsSome.shown, 1082);", "  assert.equal(ownsSome.shown, 1582);"),
    ("  assert.equal(unownedOnly.shown, 1078);", "  assert.equal(unownedOnly.shown, 1578);"),
    ("  assert.equal(notEvolved.shown, 1079);", "  assert.equal(notEvolved.shown, 1579);"),
])

edit('test/ai.test.js', [
    ("test('catalog check: all 1080 normal cards are present and AI pools are filled', () => {\n  assert.equal(CARDS.length, 1086);",
     "test('catalog check: all 1580 normal cards are present and AI pools are filled', () => {\n  assert.equal(CARDS.length, 1586);"),
    ("  assert.equal(normal.length, 1080);", "  assert.equal(normal.length, 1580);"),
])

edit('test/freddie.test.js', [
    ("  assert.equal(CARDS.length, 1086);\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "  assert.equal(CARDS.length, 1586);\n  assert.equal(NORMAL_CARDS.length, 1580);"),
    ("test('the band cards never come out of a rip or Rip all', () => {\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "test('the band cards never come out of a rip or Rip all', () => {\n  assert.equal(NORMAL_CARDS.length, 1580);"),
])

edit('test/leaderboard.test.js', [
    ("// own rank outside the top 20, W-L, 1080 normal cards, special cards excluded,",
     "// own rank outside the top 20, W-L, 1580 normal cards, special cards excluded,"),
    ("test('the leaderboard has a small set of three all-time boards and 1080 normal cards', () => {\n  assert.equal(TOTAL_CARDS, 1080);",
     "test('the leaderboard has a small set of three all-time boards and 1580 normal cards', () => {\n  assert.equal(TOTAL_CARDS, 1580);"),
    ("  assert.equal(result.totalCards, 1080);", "  assert.equal(result.totalCards, 1580);"),
    ("test('server reads saved progress: top 20, own rank, W-L, cards out of 1080 and power', async () => {",
     "test('server reads saved progress: top 20, own rank, W-L, cards out of 1580 and power', async () => {"),
], allow_multiple=True)

edit('test/profile.test.js', [
    ("test('collection rows list owned cards best rarity first; catalog lists all 1080', () => {",
     "test('collection rows list owned cards best rarity first; catalog lists all 1580', () => {"),
    ("  assert.equal(catalog.length, 1080);", "  assert.equal(catalog.length, 1580);"),
    ("  assert.equal(owner.length, 1080 + 4);", "  assert.equal(owner.length, 1580 + 4);"),
])

edit('test/seasons.test.js', [
    ("test('the Season Crown card is a special season reward that stays out of the 1080 count', () => {",
     "test('the Season Crown card is a special season reward that stays out of the 1580 count', () => {"),
    ("  assert.equal(CARDS.length, 1086);\n  assert.equal(NORMAL_CARDS.length, 1080);",
     "  assert.equal(CARDS.length, 1586);\n  assert.equal(NORMAL_CARDS.length, 1580);"),
    ("  assert.equal(BINDER_TOTAL, 1080);", "  assert.equal(BINDER_TOTAL, 1580);"),
    ("  assert.equal(binderSummary(owner).total, 1080);", "  assert.equal(binderSummary(owner).total, 1580);"),
    ("    assert.equal(binderSummary(loaded.progress).total, 1080);", "    assert.equal(binderSummary(loaded.progress).total, 1580);"),
])

edit('test/tiers.test.js', [
    ("const NEW_TIERS = ['mythic', 'ancient', 'celestial', 'divine'];",
     "const NEW_TIERS = ['mythic', 'ancient', 'celestial', 'divine'];\nconst NEW_TIER_COUNTS = { mythic: 60, ancient: 45, celestial: 40, divine: 35 };"),
    ("test('80 new normal cards: 20 per new tier, own art and valid IDs', () => {\n  assert.equal(NORMAL_CARDS.length, 1080);\n  assert.equal(CARDS.length, 1086);",
     "test('new tier cards: 60 Mythic, 45 Ancient, 40 Celestial and 35 Divine, own art and valid IDs', () => {\n  assert.equal(NORMAL_CARDS.length, 1580);\n  assert.equal(CARDS.length, 1586);"),
    ("    assert.equal(list.length, 20, `${tier} has 20 cards`);",
     "    assert.equal(list.length, NEW_TIER_COUNTS[tier], `${tier} has its full count`);"),
    ("  assert.equal(ids.size, 80);\n  assert.equal(BINDER_TOTAL, 1080);\n  assert.equal(TOTAL_CARDS, 1080);",
     "  assert.equal(ids.size, 180);\n  assert.equal(BINDER_TOTAL, 1580);\n  assert.equal(TOTAL_CARDS, 1580);"),
    ("test('binder shows x of 1080 owned and filters each new rarity', () => {",
     "test('binder shows x of 1580 owned and filters each new rarity', () => {"),
    ("  assert.equal(all.total, 1080);\n  assert.equal(all.ownedCount, 4);\n  assert.equal(all.shown, 1080);\n  assert.equal(binderNumber(NORMAL_CARDS[1079]), '#1080');",
     "  assert.equal(all.total, 1580);\n  assert.equal(all.ownedCount, 4);\n  assert.equal(all.shown, 1580);\n  assert.equal(binderNumber(NORMAL_CARDS[1579]), '#1580');"),
    ("    assert.equal(rows.total, 1080, 'total stays 1080 when filtered');\n    assert.equal(rows.rows.length, 20, `${tier} filter shows 20 cards`);",
     "    assert.equal(rows.total, 1580, 'total stays 1580 when filtered');\n    assert.equal(rows.rows.length, NEW_TIER_COUNTS[tier], `${tier} filter shows all its cards`);"),
    ("test('achievements include new tier pull badges and the 1080 binder target', () => {",
     "test('achievements include new tier pull badges and the 1580 binder target', () => {"),
    ("  assert.equal(allBinder.target, 1080);\n  assert.match(allBinder.description, /1080/);",
     "  assert.equal(allBinder.target, 1580);\n  assert.match(allBinder.description, /1580/);"),
])

# Add a focused pack pool test for the new Half B cards.
tiers = ROOT / 'test' / 'tiers.test.js'
s = tiers.read_text(encoding='utf-8')
addition = """
test('new Half B higher-tier cards come from the right tier packs', () => {
  const newIds = new Set(NORMAL_CARDS.slice(1080).map((card) => card.id));
  assert.equal(newIds.size, 500, 'cards #1081 to #1580 are the new Half B cards');
  const rng = seededRng(77);
  for (const pack of SHOP_PACKS) {
    const seenNew = new Set();
    for (let i = 0; i < 4000; i += 1) {
      const rolled = rollShopPack(pack.id, rng);
      assert.ok(rolled && rolled.card, `${pack.id} pack rolled`);
      if (newIds.has(rolled.card.id)) seenNew.add(rolled.card.id);
    }
    assert.ok(seenNew.size > 0, `${pack.id} pack gives new Half B cards from its pool`);
  }
});
"""
assert 'new Half B higher-tier cards come from the right tier packs' not in s
tiers.write_text(s + addition, encoding='utf-8')
print('updated test/tiers.test.js with Half B pack pool test')

edit('test/upgrade-ui.test.js', [
    ("  // Binder: Ascended chip, marker, art, and the x of 1080 count.", "  // Binder: Ascended chip, marker, art, and the x of 1580 count."),
    ("  assert.ok(binder.includes('1</b> of 1080 owned'), 'owned count stays x of 1080');",
     "  assert.ok(binder.includes('1</b> of 1580 owned'), 'owned count stays x of 1580');"),
    ("  assert.ok(filtered.includes('1</b> of 1080 owned'));", "  assert.ok(filtered.includes('1</b> of 1580 owned'));"),
])

edit('test/achievements.test.js', [
    ("  for (const target of [50, 150, 300, 1080]) assert.ok(has('cards', target), `cards ${target}`);",
     "  for (const target of [50, 150, 300, 1580]) assert.ok(has('cards', target), `cards ${target}`);"),
])

# ---------- README ----------
readme = (ROOT / 'README.md').read_text(encoding='utf-8')
readme_pairs = [
    ("collect all 1080 creature cards,", "collect all 1580 creature cards,"),
    ("**Cards** (unique normal cards out of 1080)", "**Cards** (unique normal cards out of 1580)"),
    ("- **Card binder** – the **Cards** tab is a binder of all 1080 normal cards. It shows a count at the top like `142 of 1080 owned`, a search box for card names, and filters for rarity, owned / not owned, stage (Base, Evolved 1, Evolved 2, Ascended) and Evolved / Not evolved. Each tile shows the card number (`#001` to `#1080`)",
     "- **Card binder** – the **Cards** tab is a binder of all 1580 normal cards. It shows a count at the top like `142 of 1580 owned`, a search box for card names, and filters for rarity, owned / not owned, stage (Base, Evolved 1, Evolved 2, Ascended) and Evolved / Not evolved. Each tile shows the card number (`#001` to `#1580`)"),
    ("never add to the 1080 ready count.", "never add to the 1580 ready count."),
    ("cards owned (50, 150, 300, all 1080)", "cards owned (50, 150, 300, all 1580)"),
    ("- **1080 normal creature cards** (430 Common, 400 Rare, 110 Epic, 60 Legendary, 20 Mythic,\n  20 Ancient, 20 Celestial, 20 Divine). Cards #581 to #1080 are the 250 strongest Common and 250 strongest Rare cards: Common power 27-28 and Rare power 31-33, still below Epic (34-35).",
     "- **1580 normal creature cards** (430 Common, 400 Rare, 360 Epic, 210 Legendary, 60 Mythic,\n  45 Ancient, 40 Celestial, 35 Divine). Cards #581 to #1080 are the 250 strongest Common and 250 strongest Rare cards: Common power 27-28 and Rare power 31-33, still below Epic (34-35). Cards #1081 to #1580 are the higher-tier cards added in 1.26.0 (250 Epic, 150 Legendary, 40 Mythic, 25 Ancient, 20 Celestial, 15 Divine), each inside its tier's power band."),
    ("picture: 1080 stage 2 pictures in `app/images/evolved/` and 1080 stage 3 pictures in", "picture: 1580 stage 2 pictures in `app/images/evolved/` and 1580 stage 3 pictures in"),
    ("- **Collection** – all 1080 normal cards, owned and locked, with a card detail screen.", "- **Collection** – all 1580 normal cards, owned and locked, with a card detail screen."),
    ("(1085 base cards, 1080 stage 2 and 1080 stage 3 pictures)", "(1586 base cards, 1580 stage 2 and 1580 stage 3 pictures)"),
    ("It returns `{ ok, totalCards: 1080, size: 20, boards: [{ id, top, me }] }`.", "It returns `{ ok, totalCards: 1580, size: 20, boards: [{ id, top, me }] }`."),
    ("cards.js          Card catalog (1080 normal cards + 4 special band cards), rarity odds, pack rolling", "cards.js          Card catalog (1580 normal cards + 4 special band cards), rarity odds, pack rolling"),
    ("images/evolved/     Stage 2 pictures for the 1080 normal cards (<id>.jpg)", "images/evolved/     Stage 2 pictures for the 1580 normal cards (<id>.jpg)"),
    ("images/evolved3/    Stage 3 pictures for the 1080 normal cards (<id>.jpg)", "images/evolved3/    Stage 3 pictures for the 1580 normal cards (<id>.jpg)"),
    ("images/ascended/    Ascended (Stage 4) pictures for the 1080 normal cards (<id>.jpg)", "images/ascended/    Ascended (Stage 4) pictures for the 1580 normal cards (<id>.jpg)"),
    ("- `test/cards.test.js` – 1080 normal cards plus the 4 special band cards and 1 joke card\n  (1085 total), all 1080 normal cards valid",
     "- `test/cards.test.js` – 1580 normal cards plus the 4 special band cards and 1 joke card\n  (1586 total), all 1580 normal cards valid"),
    ("- `test/upgrade.test.js` – all 1080 normal cards have 3 stages with 2,160 unique, fresh", "- `test/upgrade.test.js` – all 1580 normal cards have 3 stages with 3,160 unique, fresh"),
    ("card with the tier's attack/health, 1080 unique `..., Ascended` names and distinct JPEG art,\n  special cards cannot ascend, errors, binder filter/search and 1080 count",
     "card with the tier's attack/health, 1580 unique `..., Ascended` names and distinct JPEG art,\n  special cards cannot ascend, errors, binder filter/search and 1580 count"),
    ("- `test/leaderboard.test.js` – leaderboard: three all-time boards, 1080 normal cards,", "- `test/leaderboard.test.js` – leaderboard: three all-time boards, 1580 normal cards,"),
    ("Since 1.25.0 the catalog has 1080 normal cards. Cards #581 to #1080 (250 Common and 250 Rare, added in 1.25.0) mostly use derived art made locally from the existing 580 pictures (hue shift, mirror, zoom and tint) so they match the hand-drawn look; the art can be swapped for fresh paintings later. Since 1.22.0 the catalog had 580 normal cards (480 newer cards added since 1.13.3). The older new cards keep the same look: each",
     "Since 1.26.0 the catalog has 1580 normal cards. Cards #581 to #1080 (250 Common and 250 Rare, added in 1.25.0) and cards #1081 to #1580 (250 Epic, 150 Legendary, 40 Mythic, 25 Ancient, 20 Celestial and 15 Divine, added in 1.26.0) use derived art made locally from the existing 580 original pictures (hue shift, mirror, zoom and tint) so they match the hand-drawn look; the art can be swapped for fresh paintings later. Since 1.22.0 the catalog had 580 normal cards (480 newer cards added since 1.13.3). The older new cards keep the same look: each"),
]
for old, new in readme_pairs:
    if old not in readme:
        raise SystemExit(f'README missing: {old[:90]!r}')
    readme = readme.replace(old, new, 1)
(ROOT / 'README.md').write_text(readme, encoding='utf-8')
print('updated README.md')
