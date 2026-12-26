#!/usr/bin/env python3
"""Update the existing tests and README for batch 3 (3080 normal cards, 1.36.0, cache v48)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def edit(rel, pairs, allow_multiple=False):
    path = ROOT / rel
    s = path.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'{rel}: missing {old[:110]!r}')
        s = s.replace(old, new) if allow_multiple else s.replace(old, new, 1)
    path.write_text(s, encoding='utf-8')
    print('updated', rel)


def bump_version(rel, extra=()):
    edit(rel, [
        ("daily-rip-web-v47", "daily-rip-web-v48"),
        ("1.35.0", "1.36.0"),
        *extra,
    ], allow_multiple=True)


# ---------- tests ----------
# cards.test.js: every 1580 count becomes 3080 and the tier pools grow.
path = ROOT / 'test/cards.test.js'
s = path.read_text(encoding='utf-8')
s = s.replace(
    "const RARITY_COUNTS = { common: 430, rare: 400, epic: 360, legendary: 210, mythic: 60, ancient: 45, celestial: 40, divine: 35 };",
    "const RARITY_COUNTS = { common: 830, rare: 800, epic: 660, legendary: 370, mythic: 140, ancient: 105, celestial: 90, divine: 85 };",
)
s = s.replace("const NEW_CARD_COUNT = 1480;", "const NEW_CARD_COUNT = 2980;")
s = s.replace("1580", "3080").replace("1586", "3086")
path.write_text(s, encoding='utf-8')
print('updated test/cards.test.js')

# tiers.test.js
edit('test/tiers.test.js', [
    ("const NEW_TIER_COUNTS = { mythic: 60, ancient: 45, celestial: 40, divine: 35 };",
     "const NEW_TIER_COUNTS = { mythic: 140, ancient: 105, celestial: 90, divine: 85 };"),
    ("test('new tier cards: 60 Mythic, 45 Ancient, 40 Celestial and 35 Divine, own art and valid IDs', () => {",
     "test('new tier cards: 140 Mythic, 105 Ancient, 90 Celestial and 85 Divine, own art and valid IDs', () => {"),
    ("  assert.equal(ids.size, 180);", "  assert.equal(ids.size, 420);"),
    ("  const newIds = new Set(NORMAL_CARDS.slice(1080).map((card) => card.id));",
     "  const newIds = new Set(NORMAL_CARDS.slice(1080, 1580).map((card) => card.id));"),
])
path = ROOT / 'test/tiers.test.js'
s = path.read_text(encoding='utf-8').replace('1580', '3080').replace('1586', '3086')
path.write_text(s, encoding='utf-8')
print('updated test/tiers.test.js')

# ascend.test.js / upgrade.test.js
edit('test/ascend.test.js', [("otherNames.size, 3160", "otherNames.size, 6320")])
path = ROOT / 'test/ascend.test.js'
s = path.read_text(encoding='utf-8').replace('1580', '3080').replace('daily-rip-web-v47', 'daily-rip-web-v48')
path.write_text(s, encoding='utf-8')
print('updated test/ascend.test.js')

edit('test/upgrade.test.js', [("stageNames.length, 3160", "stageNames.length, 6320"),
                              ("new Set(stageNames).size, 3160", "new Set(stageNames).size, 6320"),
                              ("hashes.size, 3160", "hashes.size, 6320")])
path = ROOT / 'test/upgrade.test.js'
s = path.read_text(encoding='utf-8').replace('1580', '3080')
path.write_text(s, encoding='utf-8')
print('updated test/upgrade.test.js')

# binder.test.js
edit('test/binder.test.js', [("numbers[1579], '#1580'", "numbers[3079], '#3080'")])
path = ROOT / 'test/binder.test.js'
s = path.read_text(encoding='utf-8').replace('1580', '3080').replace('daily-rip-web-v47', 'daily-rip-web-v48')
path.write_text(s, encoding='utf-8')
print('updated test/binder.test.js')

# Simple count files
for rel in ['test/profile.test.js', 'test/leaderboard.test.js', 'test/seasons.test.js', 'test/freddie.test.js', 'test/ai.test.js']:
    path = ROOT / rel
    s = path.read_text(encoding='utf-8').replace('1580', '3080').replace('1586', '3086').replace('daily-rip-web-v47', 'daily-rip-web-v48')
    path.write_text(s, encoding='utf-8')
    print('updated', rel)

edit('test/achievements.test.js', [
    ("for (const target of [50, 150, 300, 1580])", "for (const target of [50, 150, 300, 3080])"),
    ("daily-rip-web-v47", "daily-rip-web-v48"),
])

path = ROOT / 'test/upgrade-ui.test.js'
s = path.read_text(encoding='utf-8').replace('1580', '3080')
path.write_text(s, encoding='utf-8')
print('updated test/upgrade-ui.test.js')

# artfix.test.js
edit('test/artfix.test.js', [
    ("assert.equal(readdirSync(path.join(root, 'app', 'images', 'cards')).length, 1586);",
     "assert.equal(readdirSync(path.join(root, 'app', 'images', 'cards')).length, 3086);"),
    ("assert.equal(readdirSync(path.join(root, 'app', 'images', dir)).length, 1580);",
     "assert.equal(readdirSync(path.join(root, 'app', 'images', dir)).length, 3080);"),
    ("test('1.35.0 art fix is wired into the offline cache and version', () => {",
     "test('the 1.35.0 art fix stays wired into the offline cache and version', () => {"),
    ("daily-rip-web-v47", "daily-rip-web-v48"),
    ("1.35.0", "1.36.0"),
], allow_multiple=True)

# Version/cache bumps in feature test files
for rel in ['test/bulk.test.js', 'test/gifts.test.js', 'test/team.test.js', 'test/story.test.js',
            'test/vfx.test.js', 'test/fusion.test.js', 'test/shop.test.js']:
    path = ROOT / rel
    s = path.read_text(encoding='utf-8')
    s = s.replace('daily-rip-web-v47', 'daily-rip-web-v48').replace('1.35.0', '1.36.0')
    path.write_text(s, encoding='utf-8')
    print('updated', rel)

# game.test.js: 20 defenders spread over 3080 cards.
edit('test/game.test.js', [
    ("// Every normal card fights a spread of 20 defenders from all rarities (31,600 pairs).",
     "// Every normal card fights a spread of 20 defenders from all rarities (61,600 pairs)."),
    ("const defenders = NORMAL_CARDS.filter((card, index) => index % 83 === 0);",
     "const defenders = NORMAL_CARDS.filter((card, index) => index % 154 === 0);"),
])

# ---------- README ----------
edit('README.md', [
    ("Open one free pack of 3 creature cards every day (resets at 00:00 UTC), collect all 1580 creature cards,",
     "Open one free pack of 3 creature cards every day (resets at 00:00 UTC), collect all 3080 creature cards,"),
    ("**Cards** (unique normal cards out of 1580)", "**Cards** (unique normal cards out of 3080)"),
    ("- **Card binder** – the **Cards** tab is a binder of all 1580 normal cards. It shows a count at the top like `142 of 1580 owned`, a search box for card names, and filters for rarity, owned / not owned, stage (Base, Evolved 1, Evolved 2, Ascended) and Evolved / Not evolved. Each tile shows the card number (`#001` to `#1580`), name, rarity colour, copies (`×3`) and highest stage reached. Tapping a tile opens the usual card detail window. Special cards (Sushi the Loser and the four Queen cards) appear in the binder only when this player owns them, and never add to the 1580 ready count.",
     "- **Card binder** – the **Cards** tab is a binder of all 3080 normal cards. It shows a count at the top like `142 of 3080 owned`, a search box for card names, and filters for rarity, owned / not owned, stage (Base, Evolved 1, Evolved 2, Ascended) and Evolved / Not evolved. Each tile shows the card number (`#001` to `#3080`), name, rarity colour, copies (`×3`) and highest stage reached. Tapping a tile opens the usual card detail window. Special cards (Sushi the Loser and the four Queen cards) appear in the binder only when this player owns them, and never add to the 3080 ready count."),
    ("cards owned (50, 150, 300, all 1580)", "cards owned (50, 150, 300, all 3080)"),
    ("- **1580 normal creature cards** (430 Common, 400 Rare, 360 Epic, 210 Legendary, 60 Mythic,\n  45 Ancient, 40 Celestial, 35 Divine). Cards #581 to #1080 are the 250 strongest Common and 250 strongest Rare cards: Common power 27-28 and Rare power 31-33, still below Epic (34-35). Cards #1081 to #1580 are the higher-tier cards added in 1.26.0 (250 Epic, 150 Legendary, 40 Mythic, 25 Ancient, 20 Celestial, 15 Divine), each inside its tier's power band. with picture art,",
     "- **3080 normal creature cards** (830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic,\n  105 Ancient, 90 Celestial, 85 Divine). Cards #581 to #1080 are the 250 strongest Common and 250 strongest Rare cards: Common power 27-28 and Rare power 31-33, still below Epic (34-35). Cards #1081 to #1580 are the higher-tier cards added in 1.26.0 (250 Epic, 150 Legendary, 40 Mythic, 25 Ancient, 20 Celestial, 15 Divine), each inside its tier's power band. Cards #1581 to #3080 are the 1,500 cards added in 1.36.0 (400 Common, 400 Rare, 300 Epic, 160 Legendary, 80 Mythic, 60 Ancient, 50 Celestial, 50 Divine), each inside its tier's power band, with picture art,"),
    ("pictures in `app/images/evolved/` and 1580 stage 3 pictures in",
     "pictures in `app/images/evolved/` and 3080 stage 3 pictures in"),
    ("`app/images/evolved3/` (1,160 evolved pictures in total)", "`app/images/evolved3/` (6,160 evolved pictures in total)"),
    ("- **Collection** – all 1580 normal cards, owned and locked, with a card detail screen.",
     "- **Collection** – all 3080 normal cards, owned and locked, with a card detail screen."),
    ("(1586 base cards, 1580 stage 2 and 1580 stage 3 pictures) fit under the\n    20,000-file static asset limit.",
     "(3,086 base card pictures, 3,080 Stage 2, 3,080 Stage 3 and 3,080 Ascended pictures; 12,356 files in `app/` in total) fit under the\n    20,000-file static asset limit."),
    ("It returns `{ ok, totalCards: 1580, size: 20, boards: [{ id, top, me }] }`.",
     "It returns `{ ok, totalCards: 3080, size: 20, boards: [{ id, top, me }] }`."),
    ("    cards.js          Card catalog (1580 normal cards + 4 special band cards), rarity odds, pack rolling",
     "    cards.js          Card catalog (3080 normal cards + 4 special band cards), rarity odds, pack rolling"),
    ("    upgrade.js        Levels, 3-stage evolution and Ascended rules, costs, stats, 1,160 evolved names and Ascended names",
     "    upgrade.js        Levels, 3-stage evolution and Ascended rules, costs, stats, 6,160 evolved names and Ascended names"),
    ("  images/evolved/     Stage 2 pictures for the 1580 normal cards (<id>.jpg)",
     "  images/evolved/     Stage 2 pictures for the 3080 normal cards (<id>.jpg)"),
    ("  images/evolved3/    Stage 3 pictures for the 1580 normal cards (<id>.jpg)",
     "  images/evolved3/    Stage 3 pictures for the 3080 normal cards (<id>.jpg)"),
    ("  images/ascended/    Ascended (Stage 4) pictures for the 1580 normal cards (<id>.jpg)",
     "  images/ascended/    Ascended (Stage 4) pictures for the 3080 normal cards (<id>.jpg)"),
    ("- `test/cards.test.js` – 1580 normal cards plus the 4 special band cards and 1 joke card\n  (1586 total), all 1580 normal cards valid, unique and inside their rarity attack, health and\n  ability ranges, unique art bytes, rarity counts (180/150/110/60 + 20 each new tier), higher health on every",
     "- `test/cards.test.js` – 3080 normal cards plus the 4 special band cards, 1 joke card and 1 season reward card\n  (3086 total), all 3080 normal cards valid, unique and inside their rarity attack, health and\n  ability ranges, unique art bytes, rarity counts (830/800/660/370/140/105/90/85), higher health on every"),
    ("card vs normal card battle (all 10,000 pairs) lasts at least 3 turns even in the fastest case.",
     "card vs normal card battle (all 61,600 pairs) lasts at least 3 turns even in the fastest case."),
    ("- `test/upgrade.test.js` – all 1580 normal cards have 3 stages with 3,160 unique, fresh\n  evolved names (no base name with a suffix) and 1,160 unique pictures (stage 2 and stage 3",
     "- `test/upgrade.test.js` – all 3080 normal cards have 3 stages with 6,160 unique, fresh\n  evolved names (no base name with a suffix) and 6,160 unique pictures (stage 2 and stage 3"),
    ("card with the tier's attack/health, 1580 unique `..., Ascended` names and distinct JPEG art,\n  special cards cannot ascend, errors, binder filter/search and 1580 count, leaderboard power,",
     "card with the tier's attack/health, 3080 unique `..., Ascended` names and distinct JPEG art,\n  special cards cannot ascend, errors, binder filter/search and 3080 count, leaderboard power,"),
    ("- `test/leaderboard.test.js` – leaderboard: three all-time boards, 1580 normal cards,",
     "- `test/leaderboard.test.js` – leaderboard: three all-time boards, 3080 normal cards,"),
    ("296 tests with Node's built-in test runner:", "tests with Node's built-in test runner:"),
], allow_multiple=False)

# Insert the batch 3 test bullet and art note.
path = ROOT / 'README.md'
s = path.read_text(encoding='utf-8')
anchor = "- `test/security.test.js` – Sushi 10-pull daily server limit,"
assert anchor in s
bullet = """- `test/batch3.test.js` – 1.36.0 batch 3 cards (#1581-#3080): 1,500 new cards with unique ids and names, exact tier counts (400/400/300/160/80/60/50/50), stats inside the tier bands, ability values, all four forms with unique Stage 2, Stage 3 and Ascended names, four 256x256 JPEG pictures per card (under 50 KB, unique bytes), the art map (#1581-#3080, 20 new painted creatures, upright sources, no cross-creature reuse), packs, binder numbers, fusion and nickname compatibility, cache v48 and version 1.36.0.
"""
s = s.replace(anchor, bullet + anchor, 1)
old = "Since 1.26.0 the catalog has 1580 normal cards."
new = ("Since 1.36.0 the catalog has 3080 normal cards. Cards #1581 to #3080 are batch 3: "
       "`tools/gen_batch3.mjs` builds 1,500 new cards (400 Common, 400 Rare, 300 Epic, 160 Legendary, "
       "80 Mythic, 60 Ancient, 50 Celestial and 50 Divine) with new names and stats inside each tier band. "
       "`tools/match_batch3_art.py` matches every card to a verified upright picture of its own creature and "
       "writes `tools/batch3_art_map.json`: 768 cards use the 29 creatures painted in 1.29.0 "
       "(`tools/fresh_art/<creature>.jpg`), and 732 cards use 20 new creatures painted for batch 3 in the same "
       "hand-drawn style (`tools/paint_batch3_art.py` -> `tools/fresh_art3/<creature>.jpg`: anteater, armadillo, "
       "capybara, chameleon, dragonfly, ladybug, lemur, manatee, narwhal, ostrich, pangolin, peacock, porcupine, "
       "puffin, quokka, seahorse, skunk, starfish, wombat and yak). `tools/rebuild_batch3_art.py` makes each "
       "256x256 base picture from its matched source without any flip or rotation, then builds Stage 2, Stage 3 "
       "and Ascended art from that new base. A source picture is never shared by two different creatures, and "
       "every card keeps its own JPEG bytes. `test/batch3.test.js` checks the map, matching rules, upright rebuild "
       "script and all four pictures for #1581-#3080.\n\nSince 1.26.0 the catalog had 1580 normal cards.")
assert old in s
s = s.replace(old, new, 1)
old2 = "1,160 evolved pictures exist and are unique."
new2 = "6,160 evolved pictures exist and are unique."
assert old2 in s
s = s.replace(old2, new2, 1)
old3 = "1.35.0 adds card fusion (Fusion tab next to the Shop, level 5 cards, 500 coins, server checked with a purchase-style id in D1; fused cards are bonus cards in the save) and card nicknames (1-16 plain-text characters per owned card, stored in the save and shown in the binder, detail view, battle screen, team picker and trade list). Rules live in `app/js/fusion.js`; server checks are `performFusion` in `app/js/online-core.js` (`POST /api/fusion`); tests are in `test/fusion.test.js`."
new3 = old3 + "\n\n1.36.0 adds 1,500 new normal cards (#1581 to #3080), taking the normal set to 3,080 (Common 830, Rare 800, Epic 660, Legendary 370, Mythic 140, Ancient 105, Celestial 90, Divine 85). Every new card has its own name, ability, Stage 2 and Stage 3 names, an Ascended name and four 256x256 JPEG pictures; 20 new creatures are painted and the rest reuse the painted art of the same animal. Existing cards, moves, numbers, saves, story opponents and fusion/nickname rules stay the same. Tests are in `test/batch3.test.js`."
assert old3 in s
s = s.replace(old3, new3, 1)
path.write_text(s, encoding='utf-8')
print('updated README batch 3 notes')
