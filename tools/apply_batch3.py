#!/usr/bin/env python3
"""Apply batch 3 (1500 new normal cards, #1581-#3080) to the app, version,
docs and tests. Version 1.36.0, offline cache v48."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cards_data = json.load(open(ROOT / 'tools' / 'batch3_cards.json'))
ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine']
LABEL = {r: r[0].upper() + r[1:] for r in ORDER}
COUNTS = {r: sum(1 for c in cards_data if c['rarity'] == r) for r in ORDER}
assert [COUNTS[r] for r in ORDER] == [400, 400, 300, 160, 80, 60, 50, 50], COUNTS


def edit(rel, pairs, count=1):
    path = ROOT / rel
    s = path.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'{rel}: missing {old[:100]!r}')
        s = s.replace(old, new, count)
    path.write_text(s, encoding='utf-8')
    print('updated', rel)


def card_js(c):
    a = c['ability']
    return (
        "  {\n"
        f"    id: '{c['id']}',\n"
        f"    name: '{c['name']}',\n"
        f"    emoji: '{c['emoji']}',\n"
        f"    rarity: '{c['rarity']}',\n"
        f"    attack: {c['attack']},\n"
        f"    health: {c['health']},\n"
        f"    ability: {{ name: '{a['name']}', type: '{a['type']}', value: {a['value']}, text: '{a['text']}' }},\n"
        "  },\n"
    )


by_rarity = {r: [c for c in cards_data if c['rarity'] == r] for r in ORDER}

# ---------- cards.js ----------
path = ROOT / 'app/js/cards.js'
js = path.read_text(encoding='utf-8')
block = (
    "  // ---------- New cards #1581-#3080: batch 3, 1500 new normal cards ----------\n"
    "  // Common 400 (22-28), Rare 400 (29-33), Epic 300 (34-35), Legendary 160 (40-42),\n"
    "  // Mythic 80 (46-48), Ancient 60 (52-54), Celestial 50 (58-60) and Divine 50 (64-66),\n"
    "  // all inside the existing power bands of their tiers.\n"
)
next_num = 1581
for r in ORDER:
    start = next_num
    end = next_num + len(by_rarity[r]) - 1
    block += f"  // ---------- New {LABEL[r]} ({len(by_rarity[r])}) #{start}-#{end} ----------\n"
    block += ''.join(card_js(c) for c in by_rarity[r])
    next_num = end + 1
assert next_num == 3081
marker = "  // ---------- Special (4) - only for the username Freddie_Mercury ----------"
assert marker in js
js = js.replace(marker, block + marker, 1)
pairs = [
    ("// 1580 creatures with original, free-to-use pictures, plus five special cards:",
     "// 3080 creatures with original, free-to-use pictures, plus five special cards:"),
    ("// Rarity pools: 430 Common, 400 Rare, 360 Epic, 210 Legendary, 60 Mythic,\n// 45 Ancient, 40 Celestial, 35 Divine = 1580 cards.",
     "// Rarity pools: 830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic,\n// 105 Ancient, 90 Celestial, 85 Divine = 3080 cards."),
    ("//   Common 22-24 (new #581-#830: 27-28), Rare 29-30 (new #831-#1080: 31-33),\n//   Epic 34-35, Legendary 40-42, Mythic 46-48, Ancient 52-54, Celestial 58-60, Divine 64-66.",
     "//   Common 22-24 (new #581-#830: 27-28), Rare 29-30 (new #831-#1080: 31-33),\n//   Epic 34-35, Legendary 40-42, Mythic 46-48, Ancient 52-54, Celestial 58-60, Divine 64-66.\n//   Batch 3 (#1581-#3080) stays inside the same bands."),
    ("/** The 1580 normal cards. Packs, rewards and computer picks use only these. */",
     "/** The 3080 normal cards. Packs, rewards and computer picks use only these. */"),
]
for old, new in pairs:
    assert old in js, old[:80]
    js = js.replace(old, new, 1)
path.write_text(js, encoding='utf-8')
print('updated app/js/cards.js with', len(cards_data), 'new cards')

# ---------- upgrade.js ----------
path = ROOT / 'app/js/upgrade.js'
js = path.read_text(encoding='utf-8')
lines = []
next_num = 1581
for r in ORDER:
    start = next_num
    end = next_num + len(by_rarity[r]) - 1
    lines.append(f"  // New cards #{start}-#{end}: {LABEL[r]}\n")
    for c in by_rarity[r]:
        lines.append(f"  '{c['id']}': {{ 2: '{c['evolved']['2']}', 3: '{c['evolved']['3']}' }},\n")
    next_num = end + 1
idx = js.find("\n};\n", js.find("export const EVOLVED_NAMES"))
assert idx != -1
js = js[:idx] + "\n" + ''.join(lines) + js[idx + 1:]
for old, new in [
    ("// Fresh stage 2 and stage 3 names for the 1580 normal cards.", "// Fresh stage 2 and stage 3 names for the 3080 normal cards."),
    ("/** True when the card can be upgraded and evolved (the 1580 normal cards). */", "/** True when the card can be upgraded and evolved (the 3080 normal cards). */"),
    (" * Clean the upgrade maps of a save. Only the 1580 normal cards are kept.", " * Clean the upgrade maps of a save. Only the 3080 normal cards are kept."),
]:
    assert old in js, old
    js = js.replace(old, new, 1)
path.write_text(js, encoding='utf-8')
print('updated app/js/upgrade.js names')

# ---------- app text files ----------
edit('app/js/binder.js', [
    ("/** Catalog number for a card: #001 to #1580 for normal cards, #S1 to #5 for special cards. */",
     "/** Catalog number for a card: #001 to #3080 for normal cards, #S1 to #5 for special cards. */"),
    (" * All 1580 normal cards are listed.", " * All 3080 normal cards are listed."),
    ("  // (the 1580 normal set) and have no catalog number or stage.", "  // (the 3080 normal set) and have no catalog number or stage."),
])
edit('app/js/achievements.js', [
    ("description: 'Own all 1580 cards.'", "description: 'Own all 3080 cards.'"),
    ("target: 1580,", "target: 3080,"),
])
edit('app/js/leaderboard.js', [
    ("hint: 'Unique normal cards out of 1580. Special cards do not count.'",
     "hint: 'Unique normal cards out of 3080. Special cards do not count.'"),
    ("// How many normal cards are in the game (the 1580 collectable cards).",
     "// How many normal cards are in the game (the 3080 collectable cards)."),
    ("Only the 1580 normal cards count:", "Only the 3080 normal cards count:"),
])
edit('app/js/main.js', [
    ("do not count for the 1580 card set.</p>", "do not count for the 3080 card set.</p>"),
    ("const totalCards = data && data.totalCards ? data.totalCards : 1580;",
     "const totalCards = data && data.totalCards ? data.totalCards : 3080;"),
    ("<li>The game has <b>1580 normal cards</b>: 430 Common, 400 Rare, 360 Epic, 210 Legendary, 60 Mythic, 45 Ancient, 40 Celestial and 35 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>",
     "<li>The game has <b>3080 normal cards</b>: 830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic, 105 Ancient, 90 Celestial and 85 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>"),
    ("cannot be fused again, are not in packs and do not count for the 1580 card set.</li>",
     "cannot be fused again, are not in packs and do not count for the 3080 card set.</li>"),
])

# ---------- sw.js ----------
path = ROOT / 'app/sw.js'
sw = path.read_text(encoding='utf-8')
assert "const CACHE = 'daily-rip-web-v47';" in sw
sw = sw.replace("const CACHE = 'daily-rip-web-v47';", "const CACHE = 'daily-rip-web-v48';", 1)
entries = []
for c in cards_data:
    cid = c['id']
    entries.append(f"  'images/cards/{cid}.jpg',\n  'images/evolved/{cid}.jpg',\n  'images/evolved3/{cid}.jpg',\n  'images/ascended/{cid}.jpg',\n")
anchor = "\n];\n\nself.addEventListener('install'"
assert anchor in sw, 'sw CORE end marker missing'
idx = sw.index(anchor)
sw = sw[:idx] + "\n" + ''.join(entries) + sw[idx:]
path.write_text(sw, encoding='utf-8')
print('updated app/sw.js cache v48 with', len(cards_data) * 4, 'picture entries')

# ---------- version bumps ----------
edit('package.json', [('"version": "1.35.0"', '"version": "1.36.0"')])
edit('app/version.json', [('"version": "1.35.0"', '"version": "1.36.0"')])
edit('app/js/version.js', [("APP_VERSION = '1.35.0'", "APP_VERSION = '1.36.0'")])
edit('android/app/build.gradle', [('versionCode 13500', 'versionCode 13600'), ('versionName "1.35.0"', 'versionName "1.36.0"')])
path = ROOT / 'ios/App/App.xcodeproj/project.pbxproj'
ios = path.read_text(encoding='utf-8')
assert ios.count('CURRENT_PROJECT_VERSION = 13500;') == 2
assert ios.count('MARKETING_VERSION = 1.35.0;') == 2
ios = ios.replace('CURRENT_PROJECT_VERSION = 13500;', 'CURRENT_PROJECT_VERSION = 13600;')
ios = ios.replace('MARKETING_VERSION = 1.35.0;', 'MARKETING_VERSION = 1.36.0;')
path.write_text(ios, encoding='utf-8')
print('bumped version to 1.36.0')

# ---------- release notes ----------
notes = """# Daily Rip 1.36.0

## New: 1,500 more cards (#1581 to #3080)
- 1,500 new normal cards bring the normal set from 1,580 to **3,080**: Common 400, Rare 400, Epic 300, Legendary 160, Mythic 80, Ancient 60, Celestial 50 and Divine 50 new cards.
- Tier totals are now Common 830, Rare 800, Epic 660, Legendary 370, Mythic 140, Ancient 105, Celestial 90 and Divine 85.
- Every new card has a new themed name, stats inside its tier band, its own ability, a Stage 2 name, a Stage 3 name and an Ascended name.
- Every new card has four 256x256 JPEG pictures (base, Stage 2, Stage 3 and Ascended), all upright and matched to the card creature. 20 new creatures were painted for this batch; all other cards reuse the painted art of the same animal.
- New cards drop from the normal rips and shop packs, show in the binder (#1581 to #3080) and work with upgrades, evolution, Ascend, fusion, nicknames, trading, gifts, teams and the leaderboard. The four band cards, Sushi the Loser and the Season Crown card are unchanged.

## Other
- Offline cache `daily-rip-web-v48`, version 1.36.0 (Android versionCode 13600, iOS build 13600).
- Tests cover the new cards: unique ids, unique names, tier counts, stats in band, all four forms, picture files, size and cache/version hooks.
"""
(ROOT / 'release-notes' / '1.36.0.md').write_text(notes, encoding='utf-8')
print('wrote release-notes/1.36.0.md')
