#!/usr/bin/env python3
"""Apply Half B (500 new higher-tier cards) to cards.js, upgrade.js, sw.js, app text, README and version."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cards_data = json.load(open(ROOT / 'tools' / 'half_b_cards.json'))
ORDER = ['epic', 'legendary', 'mythic', 'ancient', 'celestial', 'divine']
LABEL = {r: r[0].upper() + r[1:] for r in ORDER}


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


by_rarity = {r: [c for c in cards_data if c['rarity'] == r] for r in ORDER}
assert [len(by_rarity[r]) for r in ORDER] == [250, 150, 40, 25, 20, 15]

# ---------- cards.js ----------
path = ROOT / 'app/js/cards.js'
js = path.read_text(encoding='utf-8')
block = (
    "  // ---------- New cards #1081-#1580: new higher-tier cards (Half B) ----------\n"
    "  // 250 Epic (power 34-35), 150 Legendary (40-42), 40 Mythic (46-48),\n"
    "  // 25 Ancient (52-54), 20 Celestial (58-60) and 15 Divine (64-66),\n"
    "  // all inside the existing power bands of their tiers.\n"
)
next_num = 1081
for r in ORDER:
    start = next_num
    end = next_num + len(by_rarity[r]) - 1
    block += f"  // ---------- New {LABEL[r]} ({len(by_rarity[r])}) #{start}-#{end} ----------\n"
    block += ''.join(card_js(c) for c in by_rarity[r])
    next_num = end + 1
assert next_num == 1581
marker = "  // ---------- Special (4) - only for the username Freddie_Mercury ----------"
assert marker in js
js = js.replace(marker, block + marker, 1)
pairs = [
    ("// 1080 creatures with original, free-to-use pictures, plus five special cards:",
     "// 1580 creatures with original, free-to-use pictures, plus five special cards:"),
    ("// Rarity pools: 430 Common, 400 Rare, 110 Epic, 60 Legendary, 20 Mythic,\n// 20 Ancient, 20 Celestial, 20 Divine = 1080 cards.",
     "// Rarity pools: 430 Common, 400 Rare, 360 Epic, 210 Legendary, 60 Mythic,\n// 45 Ancient, 40 Celestial, 35 Divine = 1580 cards."),
    ("//   Common 22-24 (new #581-#830: 27-28), Rare 29-30 (new #831-#1080: 31-33), Epic 34-35, Legendary 40-42,\n//   Mythic 46-48, Ancient 52-54, Celestial 58-60, Divine 64-66.",
     "//   Common 22-24 (new #581-#830: 27-28), Rare 29-30 (new #831-#1080: 31-33),\n//   Epic 34-35, Legendary 40-42, Mythic 46-48, Ancient 52-54, Celestial 58-60, Divine 64-66."),
    ("/** The 1080 normal cards. Packs, rewards and computer picks use only these. */",
     "/** The 1580 normal cards. Packs, rewards and computer picks use only these. */"),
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
next_num = 1081
for r in ORDER:
    start = next_num
    end = next_num + len(by_rarity[r]) - 1
    lines.append(f"  // New cards #{start}-#{end}: {LABEL[r]}\n")
    for c in by_rarity[r]:
        lines.append(f"  '{c['id']}': {{ 2: '{c['evolved']['2']}', 3: '{c['evolved']['3']}' }},\n")
    next_num = end + 1
anchor = "  'pearl-guardian': { 2: 'Verdant Sphinx', 3: 'Cosmic Sphinx' },\n};\n"
# The anchor is no longer at the end after Half A; insert before the closing of EVOLVED_NAMES.
anchor = "  'fern-squid': {"
idx = js.find("\n};\n", js.find("export const EVOLVED_NAMES"))
assert idx != -1
js = js[:idx] + "\n" + ''.join(lines) + js[idx + 1:]
for old, new in [
    ("// Fresh stage 2 and stage 3 names for the 1080 normal cards.", "// Fresh stage 2 and stage 3 names for the 1580 normal cards."),
    ("/** True when the card can be upgraded and evolved (the 1080 normal cards). */", "/** True when the card can be upgraded and evolved (the 1580 normal cards). */"),
    (" * Clean the upgrade maps of a save. Only the 1080 normal cards are kept.", " * Clean the upgrade maps of a save. Only the 1580 normal cards are kept."),
]:
    assert old in js, old
    js = js.replace(old, new, 1)
path.write_text(js, encoding='utf-8')
print('updated app/js/upgrade.js names')

# ---------- app text files ----------
edit('app/js/binder.js', [
    ("/** Catalog number for a card: #001 to #1080 for normal cards, #S1 to #5 for special cards. */",
     "/** Catalog number for a card: #001 to #1580 for normal cards, #S1 to #5 for special cards. */"),
    (" * All 1080 normal cards are listed.", " * All 1580 normal cards are listed."),
])
edit('app/js/achievements.js', [
    ("description: 'Own all 1080 cards.'", "description: 'Own all 1580 cards.'"),
    ("target: 1080,", "target: 1580,"),
])
edit('app/js/leaderboard.js', [
    ("hint: 'Unique normal cards out of 1080. Special cards do not count.'",
     "hint: 'Unique normal cards out of 1580. Special cards do not count.'"),
    ("// How many normal cards are in the game (the 1080 collectable cards).",
     "// How many normal cards are in the game (the 1580 collectable cards)."),
    ("Only the 1080 normal cards count:", "Only the 1580 normal cards count:"),
])
edit('app/js/main.js', [
    ("const totalCards = data && data.totalCards ? data.totalCards : 1080;",
     "const totalCards = data && data.totalCards ? data.totalCards : 1580;"),
    ("<li>The game has <b>1080 normal cards</b>: 430 Common, 400 Rare, 110 Epic, 60 Legendary, 20 Mythic, 20 Ancient, 20 Celestial and 20 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>",
     "<li>The game has <b>1580 normal cards</b>: 430 Common, 400 Rare, 360 Epic, 210 Legendary, 60 Mythic, 45 Ancient, 40 Celestial and 35 Divine. Each normal card has two moves: <b>Attack</b> and one <b>ability</b>.</li>"),
])

# ---------- sw.js ----------
path = ROOT / 'app/sw.js'
sw = path.read_text(encoding='utf-8')
assert "const CACHE = 'daily-rip-web-v37';" in sw
sw = sw.replace("const CACHE = 'daily-rip-web-v37';", "const CACHE = 'daily-rip-web-v38';", 1)
entries = []
for c in cards_data:
    cid = c['id']
    entries.append(f"  'images/cards/{cid}.jpg',\n  'images/evolved/{cid}.jpg',\n  'images/evolved3/{cid}.jpg',\n  'images/ascended/{cid}.jpg',\n")
anchor = "\n];\n\nself.addEventListener('install'"
assert anchor in sw, 'sw CORE end marker missing'
sw = sw.replace(anchor, "".join(entries) + anchor, 1)
path.write_text(sw, encoding='utf-8')
print('updated app/sw.js cache v38 with', len(cards_data) * 4, 'new images')

# ---------- version bump 1.26.0 ----------
edit('app/version.json', [('"version": "1.25.0"', '"version": "1.26.0"')])
edit('app/js/version.js', [("export const APP_VERSION = '1.25.0';", "export const APP_VERSION = '1.26.0';")])
edit('package.json', [('"version": "1.25.0"', '"version": "1.26.0"')])
edit('android/app/build.gradle', [('versionCode 12500', 'versionCode 12600'), ('versionName "1.25.0"', 'versionName "1.26.0"')])
p = ROOT / 'ios/App/App.xcodeproj/project.pbxproj'
s = p.read_text(encoding='utf-8')
s = re.sub(r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = 1.26.0;', s)
s = re.sub(r'CURRENT_PROJECT_VERSION = [^;]+;', 'CURRENT_PROJECT_VERSION = 12600;', s)
p.write_text(s, encoding='utf-8')
print('version bumped to 1.26.0')
