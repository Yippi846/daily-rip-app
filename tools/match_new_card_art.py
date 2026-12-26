#!/usr/bin/env python3
"""Match every new card (#581-#1580) to the right upright creature picture.

Reads every new card id and name from the live card catalog (app/js/cards.js).
Works out the creature (last word of the name, with a small synonym map) and
its traits (kind, habitat, adjective, emoji, rarity, stats, ability).

Matching rules, in order:
  1. Same animal: use the 580 original card pictures of that exact creature.
  2. Closest relative: only where the name is the same animal at a young age
     (lamb -> sheep). These share the sheep pictures, never another creature.
  3. No reasonable match in the original set: mark the card as a fresh
     picture source (painted once per creature in the same hand-drawn style).
     Each missing creature gets its own fresh source, so one source picture is
     never shared by two different creatures.

Existing source pictures are handed out round-robin per creature, so cards of
the same creature share the load and every card id gets a deterministic pick.
No source is ever rotated or mirrored.

Usage: python3 tools/match_new_card_art.py [--check]
Writes tools/new_card_art_map.json (src dir tools/fresh_art/<species>.jpg).
"""
import hashlib
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'new_card_art_map.json')
FRESH_DIR = os.path.join(ROOT, 'tools', 'fresh_art')
FIRST_ORIGINAL = 580
NEW_START = 580
NEW_END = 1580

# Original names whose last word is a nickname, not the creature. Map them to
# the creature actually drawn (see README / emoji and card id).
ORIGINAL_SPECIES_ALIASES = {
    'rabbit': 'bunny',      # Nibble Rabbit
    'pup': 'puppy',         # Snow Pup
    'froglet': 'frog',      # Moss Froglet
    'goldfish': 'fish',     # Bubble Goldfish
    'hermit': 'crab',       # Sandy Hermit (hermit crab)
}

# New names that are the same animal as an original creature, at a young age.
# These are reasonable matches and use the same creature's pictures.
CLOSEST_RELATIVE = {
    'lamb': {
        'source_species': 'sheep',
        'match': 'closest_relative',
        'reason': 'A lamb is a young sheep, so the sheep pictures match the name and creature.',
    },
}

KINDS = {
    'mammal': [
        'ferret', 'possum', 'panther', 'camel', 'puppy', 'sheep', 'llama', 'piglet',
        'hamster', 'fox', 'seal', 'panda', 'rhino', 'lion', 'stag', 'mole', 'bat',
        'sloth', 'tiger', 'corgi', 'bunny', 'hedgehog', 'badger', 'mouse', 'lynx',
        'bear', 'goat', 'koala', 'joey', 'squirrel', 'tapir', 'wolf', 'zebra',
        'boar', 'ram', 'lamb', 'calf', 'foal', 'colt', 'pony', 'mule', 'donkey',
        'moose', 'meerkat', 'marmot', 'walrus', 'bison', 'giraffe', 'stoat', 'marten',
        'vole', 'leopard', 'jaguar', 'ocelot', 'cheetah', 'platypus',
    ],
    'bird': [
        'swan', 'chick', 'hen', 'toucan', 'parrot', 'crane', 'raven', 'falcon',
        'eagle', 'heron', 'wren', 'robin', 'owl', 'penguin', 'duck', 'pigeon',
    ],
    'sea': [
        'squid', 'crab', 'octopus', 'whale', 'shark', 'dolphin', 'lobster', 'shrimp',
        'fish',
    ],
    'reptile': ['turtle', 'gecko', 'newt'],
    'insect': ['bee', 'firefly', 'snail'],
    'amphibian': ['frog'],
}

HABITATS = {
    'sea': 'ocean', 'squid': 'ocean', 'crab': 'rock pool', 'octopus': 'ocean',
    'whale': 'ocean', 'shark': 'ocean', 'dolphin': 'ocean', 'lobster': 'ocean',
    'shrimp': 'ocean', 'fish': 'water', 'seal': 'ice and sea', 'walrus': 'ice and sea',
    'platypus': 'river', 'swan': 'lake', 'duck': 'pond', 'penguin': 'ice',
    'owl': 'forest', 'raven': 'forest', 'toucan': 'rainforest', 'parrot': 'rainforest',
    'crane': 'wetland', 'heron': 'wetland', 'robin': 'garden', 'wren': 'garden',
    'pigeon': 'town', 'eagle': 'mountains', 'falcon': 'mountains',
    'camel': 'desert', 'giraffe': 'savanna', 'zebra': 'savanna', 'lion': 'savanna',
    'leopard': 'savanna', 'cheetah': 'savanna', 'hippo': 'river', 'meerkat': 'desert',
    'moose': 'forest', 'bison': 'plains', 'panda': 'bamboo forest', 'koala': 'eucalyptus trees',
    'sloth': 'rainforest', 'tapir': 'rainforest', 'monkey': 'rainforest',
    'squirrel': 'forest', 'marmot': 'mountains', 'hedgehog': 'garden', 'badger': 'woodland',
    'fox': 'woodland', 'wolf': 'forest', 'bear': 'forest', 'stag': 'forest',
    'llama': 'mountains', 'ram': 'mountains', 'sheep': 'meadow', 'lamb': 'meadow',
    'goat': 'mountains', 'calf': 'farm', 'foal': 'farm', 'colt': 'farm', 'pony': 'farm',
    'mule': 'farm', 'donkey': 'farm', 'piglet': 'farm', 'hen': 'farm', 'chick': 'farm',
    'corgi': 'home', 'puppy': 'home', 'bunny': 'meadow', 'hamster': 'home',
    'mouse': 'field', 'vole': 'field', 'mole': 'underground', 'bat': 'cave',
    'otter': 'river', 'ferret': 'home', 'stoat': 'field', 'marten': 'forest',
    'possum': 'forest', 'jaguar': 'rainforest', 'ocelot': 'rainforest', 'lynx': 'forest',
    'panther': 'jungle', 'tiger': 'jungle', 'rhino': 'savanna', 'boar': 'forest',
    'joey': 'outback', 'turtle': 'pond', 'gecko': 'rocks', 'newt': 'pond', 'frog': 'pond',
    'snail': 'garden', 'bee': 'meadow', 'firefly': 'meadow', 'coyote': 'desert',
}

# Why each creature missing from the original 580 needs a fresh picture.
FRESH_REASONS = {
    'moose': 'The original set has deer, but no moose with broad flat antlers and a big snout.',
    'lobster': 'The original set has crabs and shrimp, but no lobster with big claws and a long tail.',
    'meerkat': 'The original set has no meerkat; ferrets and otters do not match its upright, slender body.',
    'marmot': 'The original set has tree squirrels, but no ground marmot with a stout body.',
    'donkey': 'The original set has no donkey; the only equine is a striped zebra.',
    'eagle': 'The original set has no eagle; falcons, rocs and griffins do not match its hooked beak and broad wings.',
    'mule': 'The original set has no mule or horse; the only equine is a striped zebra.',
    'marten': 'The original set has ferrets, but no marten with its longer body and bushy tail.',
    'walrus': 'The original set has seals, but no walrus with long tusks and whiskers.',
    'colt': 'The original set has no young horse; the only equine is a striped zebra.',
    'pony': 'The original set has no pony or horse; the only equine is a striped zebra.',
    'leopard': 'The original set has one cheetah, but no leopard with its rosette spots.',
    'platypus': 'The original set has no platypus with its duck bill, beaver tail and webbed feet.',
    'hippo': 'The original set has rhinos, but no hippo with a huge round snout and barrel body.',
    'bison': 'The original set has no bison with its huge shoulder hump and shaggy mane.',
    'stoat': 'The original set has ferrets, but no stoat with its short tail and slim body.',
    'calf': 'The original set has no cow or calf; sheep and piglets do not match a young cow.',
    'dolphin': 'The original set has whales and fish, but no dolphin with its beak and curved fin.',
    'heron': 'The original set has flamingos and pelicans, but no heron with its long thin neck and pointed bill.',
    'wren': 'The original set has no tiny round songbird like a wren.',
    'robin': 'The original set has no small songbird like a robin with its red breast.',
    'jaguar': 'The original set has panthers and one cheetah, but no jaguar with its rosette coat.',
    'shark': 'The original set has whales and fish, but no shark with its dorsal fin and toothy grin.',
    'foal': 'The original set has no young horse; the only equine is a striped zebra.',
    'giraffe': 'The original set has no giraffe with its very long neck and spotted coat.',
    'vole': 'The original set has mice and hamsters, but no short-tailed field vole.',
    'falcon': 'The original set has no falcon with its pointed wings and hooked beak.',
    'ocelot': 'The original set has panthers and one cheetah, but no small spotted ocelot.',
    'crane': 'The original set has flamingos and pelicans, but no long-legged crane with its dancing pose.',
}

COLOR_HINTS = {
    'amber': '#f2a516', 'ash': '#8a8580', 'aurel': '#f4d55a', 'bramble': '#7a4a2b',
    'cinder': '#4a3b3b', 'coral': '#ff7f6b', 'crest': '#d9c8a9', 'crystal': '#9be7ff',
    'dawn': '#ffc59b', 'dune': '#d9b77a', 'dusk': '#6b5b95', 'elder': '#8f9779',
    'ember': '#ff6b35', 'fern': '#5f9e6e', 'flint': '#6d6a75', 'frost': '#bfe9ff',
    'gale': '#a9d6e5', 'gilded': '#f5c542', 'glacier': '#a8e1f5', 'glimmer': '#ffe9a8',
    'gloam': '#5a4e7a', 'haze': '#c7c9d1', 'hollow': '#6a5d7b', 'indigo': '#4b4b9f',
    'ivory': '#f2ead7', 'jade': '#57b98a', 'jasper': '#c94f4f', 'kelpie': '#3f8f7a',
    'lotus': '#f4a6c8', 'lucent': '#d8f3ff', 'lunar': '#b8c6ff', 'magma': '#ff5a36',
    'mire': '#6f6a4e', 'moon': '#d9dcff', 'moss': '#6f9e5a', 'nectar': '#ffc857',
    'noble': '#b58bd9', 'obsidian': '#3a3346', 'ochre': '#d9a13b', 'onyx': '#2d2b33',
    'opal': '#c9f0ee', 'pearl': '#f7f1e8', 'petal': '#ffb7c5', 'prism': '#c7b9ff',
    'quartz': '#e8d9ff', 'radiant': '#ffe49b', 'rime': '#d6f2ff', 'rose': '#ff8fb1',
    'rune': '#8e7cc3', 'sable': '#4a3a2f', 'saffron': '#f4c430', 'sage': '#a3bfa0',
    'sapphire': '#4f7cff', 'scarlet': '#e63946', 'shade': '#5b5470', 'silver': '#cfd6e0',
    'solar': '#ffcf4d', 'soothe': '#bfe3d0', 'spectral': '#a7f3e8', 'spruce': '#4f7d5c',
    'star': '#ffe98a', 'storm': '#7f8fb3', 'sun': '#ffd75e', 'thistle': '#c58bd6',
    'thorn': '#7d5a50', 'tide': '#4fb3c8', 'topaz': '#ffb84d', 'twilight': '#7a6bb5',
    'umber': '#8a5a3b', 'velvet': '#9b2d5c', 'verdant': '#4fa862', 'vesper': '#6a5a8c',
    'violet': '#9a6bff', 'wild': '#7da453', 'willow': '#a8c686', 'wisp': '#c8f4ff',
    'zenith': '#ffe082', 'zephyr': '#b7e4e8', 'blaze': '#ff7038', 'beryl': '#7ad6c4',
    'citrine': '#f5d347', 'garnet': '#a1283b', 'mist': '#cfd8e3', 'nimbus': '#d7d0ff',
    'polar': '#d9f4ff', 'pyre': '#ff7a45', 'rain': '#8ec5e8', 'rust': '#b65a2f',
    'snow': '#f2fbff', 'spirit': '#c9b8ff', 'titan': '#8c94a8', 'vale': '#7fa37a',
    'wren': '#b08d6e', 'zircon': '#8ed1e8', 'aurora': '#8ff0c8', 'bloom': '#ff9ec4',
    'cloud': '#e5ebf5', 'drift': '#cfe1f2', 'echo': '#a8b8c8',
}


def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def load_catalog():
    script = (
        "import { NORMAL_CARDS } from './app/js/cards.js';"
        "console.log(JSON.stringify(NORMAL_CARDS.map(c => ({"
        "id:c.id,name:c.name,emoji:c.emoji,rarity:c.rarity,attack:c.attack,health:c.health,"
        "ability:c.ability}))));"
    )
    out = subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=ROOT
    )
    return json.loads(out)


def species_of(name, aliases=None):
    word = name.strip().split()[-1].lower()
    if aliases and word in aliases:
        return aliases[word]
    return word


def kind_of(species):
    for kind, names in KINDS.items():
        if species in names:
            return kind
    return 'creature'


def build_map():
    catalog = load_catalog()
    if len(catalog) < NEW_END:
        raise SystemExit(f'expected at least {NEW_END} normal cards, found {len(catalog)}')
    original = catalog[:FIRST_ORIGINAL]
    new_cards = catalog[NEW_START:NEW_END]

    orig_by_species = {}
    for card in original:
        sp = species_of(card['name'], ORIGINAL_SPECIES_ALIASES)
        orig_by_species.setdefault(sp, []).append(card['id'])

    entries = []
    fresh = {}
    sources_used = {}
    for card in new_cards:
        species = species_of(card['name'])
        name_words = card['name'].split()
        adjective = ' '.join(name_words[:-1])
        trait_color = COLOR_HINTS.get(name_words[0].lower(), '#d9c8a9')
        traits = {
            'kind': kind_of(species),
            'habitat': HABITATS.get(species, 'wild'),
            'adjective': adjective,
            'color_hint': trait_color,
            'emoji': card['emoji'],
            'rarity': card['rarity'],
            'attack': card['attack'],
            'health': card['health'],
            'ability': card['ability']['name'],
        }
        if species in orig_by_species:
            source_species = species
            match = 'same_animal'
            source_kind = 'original'
            reason = f'Same animal: original {species} pictures in the 580 set.'
        elif species in CLOSEST_RELATIVE:
            rel = CLOSEST_RELATIVE[species]
            source_species = rel['source_species']
            match = rel['match']
            source_kind = 'original'
            reason = rel['reason']
        else:
            source_species = species
            match = 'new_picture'
            source_kind = 'fresh'
            reason = FRESH_REASONS.get(species, 'No original picture shows this creature.')
            fresh.setdefault(species, {
                'species': species,
                'kind': traits['kind'],
                'habitat': traits['habitat'],
                'reason': reason,
                'cards': 0,
                'file': f'tools/fresh_art/{species}.jpg',
                'creature': species,
            })
            fresh[species]['cards'] += 1
        entries.append({
            'id': card['id'],
            'name': card['name'],
            'species': species,
            'source_species': source_species,
            'source_kind': source_kind,
            'source': None,
            'match': match,
            'reason': reason,
            'traits': traits,
            'orientation': 'upright',
        })

    # Hand out original pictures round-robin inside each source creature.
    # The order is deterministic (hash of card id), and a source picture is
    # only ever used for its own creature (lamb counts as sheep).
    for source_species, pool in sorted(orig_by_species.items()):
        group = [e for e in entries if e['source_kind'] == 'original' and e['source_species'] == source_species]
        if not group:
            continue
        pool_sorted = sorted(pool, key=lambda cid: sha('source:' + cid))
        group_sorted = sorted(group, key=lambda e: sha('card:' + e['id']))
        for i, entry in enumerate(group_sorted):
            entry['source'] = pool_sorted[i % len(pool_sorted)]
            entry['source_file'] = f'app/images/cards/{entry["source"]}.jpg'
            sources_used.setdefault(source_species, set()).add(entry['source'])
        # Any remaining entries (should be none) get a fallback.
        for entry in group:
            if entry['source'] is None:
                entry['source'] = pool_sorted[0]
                entry['source_file'] = f'app/images/cards/{entry["source"]}.jpg'

    for entry in entries:
        if entry['source_kind'] == 'fresh':
            sp = entry['species']
            entry['source'] = f'fresh:{sp}'
            entry['source_file'] = f'tools/fresh_art/{sp}.jpg'
            fresh[sp].setdefault('id', f'fresh-{sp}')

    # Check the rules before writing.
    source_creatures = {}
    for entry in entries:
        key = entry['source']
        creature = entry['source_species']
        if key in source_creatures and source_creatures[key] != creature:
            raise SystemExit(f'source {key} used for two creatures: {source_creatures[key]} and {creature}')
        source_creatures[key] = creature
        if entry['source_kind'] == 'original':
            if entry['source'] not in {c['id'] for c in original}:
                raise SystemExit(f'{entry["id"]} uses non-original source {entry["source"]}')
    for sp in fresh:
        if sp not in FRESH_REASONS:
            raise SystemExit(f'missing fresh reason for {sp}')
    ids = [e['id'] for e in entries]
    if len(ids) != 1000 or len(set(ids)) != 1000:
        raise SystemExit('expected exactly 1000 unique new card ids')

    return {
        'version': 1,
        'newRange': [NEW_START + 1, NEW_END],
        'originalRange': [1, FIRST_ORIGINAL],
        'rules': {
            'orientation': 'Every base picture is upright. New art never rotates or mirrors.',
            'existingFirst': 'Cards use the original 580 picture of the same animal when one exists.',
            'freshOnlyWhenNeeded': 'Fresh pictures are painted only for creatures with no reasonable original match.',
            'noCrossCreatureReuse': 'An original source picture is used for one creature only. Fresh pictures are one per creature.',
        },
        'stats': {
            'newCards': len(entries),
            'sameAnimal': sum(1 for e in entries if e['match'] == 'same_animal'),
            'closestRelative': sum(1 for e in entries if e['match'] == 'closest_relative'),
            'freshCards': sum(1 for e in entries if e['match'] == 'new_picture'),
            'creatureSpecies': len({e['species'] for e in entries}),
            'freshCreatures': len(fresh),
            'originalSourcesUsed': len({e['source'] for e in entries if e['source_kind'] == 'original'}),
        },
        'fresh': fresh,
        'cards': entries,
    }


def main():
    data = build_map()
    if '--check' not in sys.argv:
        with open(OUT, 'w') as f:
            json.dump(data, f, indent=1)
            f.write('\n')
    print('cards', data['stats'])
    print('fresh creatures:', ', '.join(sorted(data['fresh'])))
    missing = [sp for sp in data['fresh'] if not os.path.exists(os.path.join(ROOT, 'tools', 'fresh_art', sp + '.jpg'))]
    if missing:
        print('fresh art still to paint:', len(missing), ' '.join(missing))
    else:
        print('all fresh art files present')


if __name__ == '__main__':
    main()
