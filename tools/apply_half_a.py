#!/usr/bin/env python3
"""Apply Half A (500 new cards) to cards.js, upgrade.js, sw.js, app text, README and tests."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cards_data = json.load(open(ROOT / 'tools' / 'half_a_cards.json'))


def edit(rel, pairs):
    path = ROOT / rel
    s = path.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'{rel}: missing {old[:90]!r}')
        s = s.replace(old, new, 1)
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


# ---------- cards.js ----------
path = ROOT / 'app/js/cards.js'
js = path.read_text(encoding='utf-8')
commons = [c for c in cards_data if c['rarity'] == 'common']
rares = [c for c in cards_data if c['rarity'] == 'rare']
assert len(commons) == 250 and len(rares) == 250
block = (
    "  // ---------- New cards #581-#1080: strongest Common and Rare cards ----------\n"
    "  // Half A: 250 Common at power 27-28 (attack 6-7, health 21-22) and 250 Rare at\n"
    "  // power 31-33 (attack 8-9, health 23-25), all above the old Common and Rare bands.\n"
    "  // ---------- New Common (250) ----------\n"
    + ''.join(card_js(c) for c in commons)
    + "  // ---------- New Rare (250) ----------\n"
    + ''.join(card_js(c) for c in rares)
)
marker = "  // ---------- Special (4) - only for the username Freddie_Mercury ----------"
assert marker in js
js = js.replace(marker, block + marker, 1)
pairs = [
    ("// 580 creatures with original, free-to-use pictures, plus five special cards:",
     "// 1080 creatures with original, free-to-use pictures, plus five special cards:"),
    ("// Rarity pools: 180 Common, 150 Rare, 110 Epic, 60 Legendary, 20 Mythic,\n// 20 Ancient, 20 Celestial, 20 Divine = 580 cards.",
     "// Rarity pools: 430 Common, 400 Rare, 110 Epic, 60 Legendary, 20 Mythic,\n// 20 Ancient, 20 Celestial, 20 Divine = 1080 cards."),
    ("//   Common 22-24, Rare 29-30, Epic 34-35, Legendary 40-42,",
     "//   Common 22-24 (new #581-#830: 27-28), Rare 29-30 (new #831-#1080: 31-33), Epic 34-35, Legendary 40-42,"),
    ("/** The 580 normal cards. Packs, rewards and computer picks use only these. */",
     "/** The 1080 normal cards. Packs, rewards and computer picks use only these. */"),
]
for old, new in pairs:
    assert old in js, old[:80]
    js = js.replace(old, new, 1)
path.write_text(js, encoding='utf-8')
print('updated app/js/cards.js with', len(cards_data), 'new cards')

# ---------- upgrade.js ----------
path = ROOT / 'app/js/upgrade.js'
js = path.read_text(encoding='utf-8')
lines = ['  // New cards #581-#830: strongest Common\n']
for c in commons:
    lines.append(f"  '{c['id']}': {{ 2: '{c['evolved']['2']}', 3: '{c['evolved']['3']}' }},\n")
lines.append('  // New cards #831-#1080: strongest Rare\n')
for c in rares:
    lines.append(f"  '{c['id']}': {{ 2: '{c['evolved']['2']}', 3: '{c['evolved']['3']}' }},\n")
anchor = "  'pearl-guardian': { 2: 'Verdant Sphinx', 3: 'Cosmic Sphinx' },\n};\n"
assert anchor in js
js = js.replace(anchor, anchor[:-3] + ''.join(lines) + "};\n", 1)
for old, new in [
    ("// Fresh stage 2 and stage 3 names for the 580 normal cards.", "// Fresh stage 2 and stage 3 names for the 1080 normal cards."),
    ("/** True when the card can be upgraded and evolved (the 580 normal cards). */", "/** True when the card can be upgraded and evolved (the 1080 normal cards). */"),
    (" * Clean the upgrade maps of a save. Only the 580 normal cards are kept.", " * Clean the upgrade maps of a save. Only the 1080 normal cards are kept."),
]:
    assert old in js, old
    js = js.replace(old, new, 1)
path.write_text(js, encoding='utf-8')
print('updated app/js/upgrade.js names')

# ---------- app text files ----------
edit('app/js/binder.js', [
    ("/** Catalog number for a card: #001 to #580 for normal cards, #S1 to #5 for special cards. */",
     "/** Catalog number for a card: #001 to #1080 for normal cards, #S1 to #5 for special cards. */"),
    (" * All 580 normal cards are listed.", " * All 1080 normal cards are listed."),
])
edit('app/js/achievements.js', [
    ("description: 'Own all 580 cards.'", "description: 'Own all 1080 cards.'"),
    ("target: 580,", "target: 1080,"),
])
edit('app/js/leaderboard.js', [
    ("hint: 'Unique normal cards out of 580. Special cards do not count.'",
     "hint: 'Unique normal cards out of 1080. Special cards do not count.'"),
    ("// How many normal cards are in the game (the 580 collectable cards).",
     "// How many normal cards are in the game (the 1080 collectable cards)."),
    ("Only the 580 normal cards count:", "Only the 1080 normal cards count:"),
])
edit('app/js/main.js', [
    ("const totalCards = data && data.totalCards ? data.totalCards : 580;",
     "const totalCards = data && data.totalCards ? data.totalCards : 1080;"),
    ("<li>The game has <b>580 normal cards</b>: 180 Common, 150 Rare, 110 Epic, 60 Legendary, 20 Mythic, 20 Ancient, 20 Celestial and 20 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>",
     "<li>The game has <b>1080 normal cards</b>: 430 Common, 400 Rare, 110 Epic, 60 Legendary, 20 Mythic, 20 Ancient, 20 Celestial and 20 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>"),
])

# ---------- sw.js ----------
path = ROOT / 'app/sw.js'
sw = path.read_text(encoding='utf-8')
assert "const CACHE = 'daily-rip-web-v36';" in sw
sw = sw.replace("const CACHE = 'daily-rip-web-v36';", "const CACHE = 'daily-rip-web-v37';", 1)
entries = []
for c in cards_data:
    cid = c['id']
    entries.append(f"  'images/cards/{cid}.jpg',\n  'images/evolved/{cid}.jpg',\n  'images/evolved3/{cid}.jpg',\n  'images/ascended/{cid}.jpg',\n")
anchor = "\n];\n\nself.addEventListener('install'"
assert anchor in sw, 'sw CORE end marker missing'
sw = sw.replace(anchor, "".join(entries) + anchor, 1)
path.write_text(sw, encoding='utf-8')
print('updated app/sw.js cache v37 with', len(cards_data) * 4, 'new images')

# ---------- version bump 1.25.0 ----------
edit('app/version.json', [('"version": "1.24.1"', '"version": "1.25.0"')])
edit('app/js/version.js', [("export const APP_VERSION = '1.24.1';", "export const APP_VERSION = '1.25.0';")])
edit('package.json', [('"version": "1.24.1"', '"version": "1.25.0"')])
edit('android/app/build.gradle', [('versionCode 12401', 'versionCode 12500'), ('versionName "1.24.1"', 'versionName "1.25.0"')])
p = ROOT / 'ios/App/App.xcodeproj/project.pbxproj'
s = p.read_text(encoding='utf-8')
s = re.sub(r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = 1.25.0;', s)
s = re.sub(r'CURRENT_PROJECT_VERSION = [^;]+;', 'CURRENT_PROJECT_VERSION = 12500;', s)
p.write_text(s, encoding='utf-8')
print('version bumped to 1.25.0')
