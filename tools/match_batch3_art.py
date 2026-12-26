#!/usr/bin/env python3
"""Match every new batch 3 card (#1581-#3080) to the right upright creature picture.

Matching rules, in order:
  1. Same animal with original 580 art: use those original pictures of that
     exact creature (round-robin, deterministic, never rotated or mirrored).
  2. Same animal with 1.29.0 fresh art (tools/fresh_art/<species>.jpg) or new
     batch 3 painted art (tools/fresh_art3/<species>.jpg): use that creature's
     painted picture. One creature never uses another creature's picture.

Usage: python3 tools/match_batch3_art.py [--check]
Writes tools/batch3_art_map.json.
"""
import hashlib
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS_JSON = os.path.join(ROOT, 'tools', 'batch3_cards.json')
OUT = os.path.join(ROOT, 'tools', 'batch3_art_map.json')
FRESH1 = os.path.join(ROOT, 'tools', 'fresh_art')
FRESH3 = os.path.join(ROOT, 'tools', 'fresh_art3')
FIRST_ORIGINAL = 580
NEW_START = 1580
NEW_END = 3080

ORIGINAL_SPECIES_ALIASES = {
    'rabbit': 'bunny',      # Nibble Rabbit
    'pup': 'puppy',         # Snow Pup
    'froglet': 'frog',      # Moss Froglet
    'goldfish': 'fish',     # Bubble Goldfish
    'hermit': 'crab',       # Sandy Hermit (hermit crab)
    'octo': 'octopus',      # Tiny Octo
}

KINDS = {
    'mammal': ['otter', 'fox', 'owl', 'bunny', 'sloth', 'joey', 'piglet', 'hedgehog', 'puppy', 'mouse',
               'koala', 'corgi', 'hamster', 'mole', 'penguin', 'possum', 'tapir', 'lynx', 'stag', 'wolf',
               'bear', 'panda', 'tiger', 'lion', 'rhino', 'hippo', 'giraffe', 'zebra', 'camel', 'llama',
               'moose', 'bison', 'walrus', 'seal', 'whale', 'dolphin', 'lobster', 'ram', 'lamb', 'calf',
               'foal', 'colt', 'pony', 'mule', 'donkey', 'boar', 'marten', 'stoat', 'vole', 'platypus',
               'kitty', 'monkey', 'gorilla', 'elephant', 'capybara', 'lemur', 'armadillo', 'pangolin',
               'quokka', 'wombat', 'manatee', 'yak', 'skunk', 'porcupine', 'anteater', 'narwhal', 'bat',
               'marmot', 'badger', 'ferret', 'meerkat', 'ocelot', 'cheetah', 'leopard', 'jaguar', 'panther'],
    'bird': ['duck', 'pigeon', 'chick', 'hen', 'toucan', 'parrot', 'swan', 'crane', 'raven', 'falcon',
             'eagle', 'heron', 'wren', 'robin', 'kiwi', 'pelican', 'flamingo', 'puffin', 'peacock', 'ostrich'],
    'sea': ['squid', 'crab', 'fish', 'shark', 'octopus', 'shrimp', 'jellyfish', 'seahorse', 'starfish'],
    'reptile': ['turtle', 'gecko', 'newt', 'tortoise', 'lizard', 'axolotl', 'snake', 'cobra', 'serpent',
                'chameleon'],
    'insect': ['snail', 'bee', 'firefly', 'moth', 'beetle', 'mantis', 'worm', 'scarab', 'scorpion',
               'ladybug', 'dragonfly'],
    'amphibian': ['frog', 'toad'],
}

HABITATS = {
    'sea': 'ocean', 'ocean': 'ocean', 'wetland': 'wetland', 'river': 'river', 'forest': 'forest',
    'meadow': 'meadow', 'mountain': 'mountain', 'savanna': 'savanna', 'plains': 'plains',
    'ice': 'ice', 'garden': 'garden', 'rainforest': 'rainforest', 'underwater': 'underwater',
}

SPECIES_HABITAT = {
    'fish': 'water', 'squid': 'ocean', 'crab': 'rock pool', 'octopus': 'ocean', 'whale': 'ocean',
    'shark': 'ocean', 'dolphin': 'ocean', 'lobster': 'ocean', 'shrimp': 'ocean', 'seal': 'ice and sea',
    'walrus': 'ice and sea', 'narwhal': 'ice and sea', 'manatee': 'river', 'seahorse': 'ocean',
    'starfish': 'ocean', 'jellyfish': 'ocean', 'platypus': 'river', 'swan': 'lake', 'duck': 'pond',
    'penguin': 'ice', 'puffin': 'cliff', 'ostrich': 'savanna', 'peacock': 'garden',
    'owl': 'forest', 'raven': 'forest', 'toucan': 'rainforest', 'parrot': 'rainforest',
    'crane': 'wetland', 'heron': 'wetland', 'robin': 'garden', 'wren': 'garden', 'pigeon': 'town',
    'eagle': 'mountains', 'falcon': 'mountains', 'camel': 'desert', 'giraffe': 'savanna',
    'zebra': 'savanna', 'lion': 'savanna', 'leopard': 'savanna', 'cheetah': 'savanna',
    'hippo': 'river', 'meerkat': 'desert', 'moose': 'forest', 'bison': 'plains', 'panda': 'bamboo forest',
    'koala': 'eucalyptus trees', 'sloth': 'rainforest', 'tapir': 'rainforest', 'monkey': 'rainforest',
    'lemur': 'rainforest', 'chameleon': 'rainforest', 'quokka': 'island', 'wombat': 'forest',
    'capybara': 'wetland', 'anteater': 'savanna', 'armadillo': 'plains', 'pangolin': 'rainforest',
    'porcupine': 'forest', 'skunk': 'forest', 'yak': 'mountains', 'turtle': 'pond', 'tortoise': 'meadow',
    'gecko': 'rocks', 'newt': 'pond', 'frog': 'pond', 'toad': 'garden', 'snail': 'garden', 'bee': 'meadow',
    'firefly': 'meadow', 'ladybug': 'garden', 'dragonfly': 'pond', 'moth': 'garden', 'beetle': 'garden',
    'mantis': 'garden', 'worm': 'soil', 'scorpion': 'desert', 'scarab': 'desert',
}

ADJ_COLOR = {
    'amber': '#f2a516', 'ash': '#8a8580', 'aurel': '#f4d55a', 'berry': '#d94a6a', 'blaze': '#ff7038',
    'breeze': '#b7e4e8', 'breezy': '#b7e4e8', 'bubble': '#8fd8ff', 'butter': '#ffe28a', 'cedar': '#9a6b4a',
    'cherry': '#ff6b7f', 'cinder': '#8a6a5a', 'clover': '#5fae52', 'cloud': '#e5ebf5', 'cocoa': '#8a5a3b',
    'coral': '#ff7f6b', 'cozy': '#f4c9a8', 'cream': '#fff3d6', 'crest': '#d9c8a9', 'crimson': '#d9384a',
    'crystal': '#9be7ff', 'daisy': '#fff6b0', 'dawn': '#ffc59b', 'dewy': '#bfe9ff', 'drift': '#cfe1f2',
    'dune': '#d9b77a', 'dusk': '#8a7ab8', 'dusty': '#c9b8a0', 'echo': '#a8b8c8', 'elder': '#8f9779',
    'ember': '#ff6b35', 'fable': '#e9c9a0', 'feather': '#e9f1f6', 'fern': '#5f9e6e', 'flint': '#6d6a75',
    'fluffy': '#fff1e0', 'frost': '#bfe9ff', 'gale': '#a9d6e5', 'garden': '#a8d88c', 'gentle': '#f2e2d2',
    'gilded': '#f5c542', 'glimmer': '#ffe9a8', 'glacier': '#a8e1f5', 'gloam': '#6a5d8a', 'golden': '#ffcf4d',
    'hazel': '#c9a26b', 'honey': '#ffc857', 'indigo': '#6a6ad0', 'ivory': '#f2ead7', 'jade': '#57b98a',
    'jasper': '#c94f4f', 'jolly': '#ff9e5e', 'juniper': '#6f9e7a', 'kelpie': '#3f8f7a', 'leafy': '#7dbf6a',
    'lemon': '#fff07a', 'lilac': '#d9b8f0', 'lotus': '#f4a6c8', 'lucky': '#ffe37a', 'lunar': '#b8c6ff',
    'magma': '#ff5a36', 'maple': '#d9824a', 'marsh': '#9ab88a', 'meadow': '#a8d88c', 'mellow': '#f0d9a8',
    'mint': '#a8f0d8', 'mire': '#8a8a5e', 'misty': '#cfd8e3', 'mochi': '#f7e6e6', 'moon': '#d9dcff',
    'mossy': '#7aaa66', 'muddy': '#a98864', 'nectar': '#ffc857', 'noble': '#b58bd9', 'nutmeg': '#c98a4a',
    'oatmeal': '#e6d5b8', 'ochre': '#d9a13b', 'olive': '#9a9a4a', 'onyx': '#4a4852', 'opal': '#c9f0ee',
    'orange': '#ffa64d', 'peach': '#ffc2a8', 'pearl': '#f7f1e8', 'pebble': '#b8b2a8', 'pebbly': '#b8b2a8',
    'pepper': '#5a5048', 'petal': '#ffb7c5', 'pine': '#5f8f5a', 'plum': '#9a5a9a', 'polar': '#d9f4ff',
    'puddle': '#a8d8f0', 'pumpkin': '#ff9a3a', 'quartz': '#e8d9ff', 'rain': '#8ec5e8', 'raspberry': '#e0507a',
    'rime': '#d6f2ff', 'rose': '#ff8fb1', 'rust': '#c97a4a', 'saffron': '#f4c430', 'sage': '#a3bfa0',
    'sandy': '#f0dca8', 'sapphire': '#4f7cff', 'scarlet': '#e63946', 'shade': '#7a7090', 'silver': '#cfd6e0',
    'snowy': '#f2fbff', 'soft': '#f7efe6', 'solar': '#ffcf4d', 'spice': '#e08a3a', 'spruce': '#4f7d5c',
    'star': '#ffe98a', 'strawberry': '#ff7a8a', 'storm': '#7f8fb3', 'sugar': '#ffe6f2', 'sunny': '#ffe082',
    'tea': '#c9a66b', 'thistle': '#c58bd6', 'thorn': '#9a7a6a', 'tide': '#4fb3c8', 'topaz': '#ffb84d',
    'twilight': '#8a7ac8', 'umber': '#9a6a4a', 'velvet': '#b04a6a', 'verdant': '#4fa862', 'vesper': '#7a6aa8',
    'violet': '#9a6bff', 'warm': '#ffd0a0', 'wild': '#7da453', 'willow': '#a8c686', 'wisp': '#c8f4ff',
    'woolly': '#f7f0e0', 'zephyr': '#b7e4e8', 'zircon': '#8ed1e8',
    'arcane': '#9a7aff', 'astral': '#8fb8ff', 'auric': '#ffd84d', 'beryl': '#7ad6c4', 'blazing': '#ff7a45',
    'brave': '#e06a5a', 'celadon': '#a8d8b8', 'charged': '#ffe14d', 'citrine': '#f5d347', 'crowned': '#ffd24d',
    'dazzling': '#ffe9a8', 'deep': '#3f6a9a', 'fabled': '#d9b86a', 'fierce': '#ff6a4d', 'flare': '#ff8a4d',
    'frostbound': '#c9ecff', 'garnet': '#a1283b', 'gleaming': '#fff0b8', 'granite': '#9a9aa8', 'heroic': '#ffb84d',
    'highland': '#8a9a7a', 'iron': '#8a94a8', 'keen': '#ffe9a8', 'lively': '#ffd86a', 'majestic': '#d9a84d',
    'marble': '#e8e8f0', 'mighty': '#e07a4d', 'moonlit': '#b8c6ff', 'mystic': '#b58bd9', 'nimbus': '#d7d0ff',
    'obsidian': '#5a5468', 'opaline': '#c9f0ee', 'royal': '#8a5ad9', 'ruby': '#d93a5a', 'rune': '#8e7cc3',
    'sable': '#6a5a4a', 'shining': '#ffe9a0', 'sigil': '#9a7aff', 'sky': '#9ad8ff', 'sovereign': '#ffd24d',
    'spirit': '#c9b8ff', 'stalwart': '#a8a0b8', 'steel': '#a8b8c8', 'stellar': '#9ab8ff', 'tempest': '#7a8ac8',
    'thunder': '#ffe14d', 'titan': '#b8a890', 'vale': '#7fa37a', 'vigil': '#b8d8e8', 'warden': '#c9b86a',
    'winged': '#f2f7ff',
    'abyssal': '#3a4a7a', 'aether': '#c9e8ff', 'ancient': '#c9b86a', 'apex': '#ffb84d', 'ascendant': '#fff0b8',
    'aureate': '#ffd84d', 'celestial': '#9af0ff', 'chronos': '#d9c8ff', 'cosmic': '#8a8aff', 'divine': '#fff6c9',
    'eclipse': '#6a5a9a', 'empyreal': '#ffe9b8', 'eternal': '#d9c8ff', 'exalted': '#ffe98a', 'flame': '#ff7a45',
    'glory': '#ffe08a', 'godspark': '#fff3a8', 'halo': '#fff6c9', 'heavenly': '#e8f4ff', 'immortal': '#c9f0e8',
    'infinite': '#8fb8ff', 'luminous': '#fff0b8', 'mythic': '#ff8fb8', 'nebula': '#b08aff', 'nova': '#ffd0a8',
    'oracle': '#9a8aff', 'paragon': '#ffe08a', 'primal': '#d9a86a', 'radiant': '#ffe49b', 'regal': '#d9a8ff',
    'sacred': '#fff3c9', 'sanctum': '#d9f0ff', 'seraphic': '#fff6d9', 'starforged': '#ffeeb0', 'sunforged': '#ffd86a',
    'throne': '#ffd84d', 'transcendent': '#e8d9ff', 'void': '#5a4a8a', 'worldheart': '#ff9a8a', 'zodiac': '#b8d8ff',
    'frostborn': '#d9f4ff', 'glorious': '#ffe9a0', 'hallow': '#e8d8ff', 'herald': '#ffe9b8', 'moonborn': '#d9dcff',
    'night': '#5a5a8a', 'phoenix': '#ff8a4a', 'prism': '#c7b9ff', 'quantum': '#9af0e8', 'soul': '#c9d8ff',
    'stormborn': '#8a9aff', 'world': '#9ad8a8', 'dragon': '#ff7a5a',
}


def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def load_original():
    script = (
        "import { NORMAL_CARDS } from './app/js/cards.js';"
        "console.log(JSON.stringify(NORMAL_CARDS.slice(0, 580).map(c => ({id:c.id,name:c.name}))));"
    )
    out = subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=ROOT)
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


def color_for(species, adj):
    first = adj.lower()
    if first in ADJ_COLOR:
        return ADJ_COLOR[first]
    h = sha('color:' + species + ':' + first)
    return '#' + h[:6]


def build_map():
    cards = json.load(open(CARDS_JSON))
    if len(cards) != 1500:
        raise SystemExit('expected 1500 batch 3 cards, found %d' % len(cards))
    original = load_original()
    orig_by_species = {}
    for card in original:
        sp = species_of(card['name'], ORIGINAL_SPECIES_ALIASES)
        orig_by_species.setdefault(sp, []).append(card['id'])
    fresh1 = {f[:-4] for f in os.listdir(FRESH1) if f.endswith('.jpg')}
    fresh3 = {f[:-4] for f in os.listdir(FRESH3) if f.endswith('.jpg')}

    entries = []
    fresh = {}
    for card in cards:
        species = species_of(card['name'])
        words = card['name'].split()
        adj = ' '.join(words[:-1])
        traits = {
            'kind': kind_of(species),
            'habitat': SPECIES_HABITAT.get(species, 'wild'),
            'adjective': adj,
            'color_hint': color_for(species, adj),
            'emoji': card['emoji'],
            'rarity': card['rarity'],
            'attack': card['attack'],
            'health': card['health'],
            'ability': card['ability']['name'],
        }
        if species in orig_by_species:
            kind = 'original'
            source_species = species
            match = 'same_animal'
            reason = f'Same animal: original {species} pictures in the 580 set.'
        elif species == 'lamb':
            # A lamb is a young sheep, so the sheep pictures match the name and creature.
            kind = 'original'
            source_species = 'sheep'
            match = 'closest_relative'
            reason = 'A lamb is a young sheep, so the sheep pictures match the name and creature.'
        elif species in fresh1:
            kind = 'fresh'
            source_species = species
            match = 'new_picture'
            reason = f'Painted in 1.29.0 for the creature {species}; same animal, same picture.'
        elif species in fresh3:
            kind = 'fresh3'
            source_species = species
            match = 'new_picture'
            reason = f'New creature painted for batch 3: {species} has its own fresh picture.'
            fresh.setdefault(species, {
                'species': species, 'kind': traits['kind'], 'habitat': traits['habitat'],
                'reason': reason, 'cards': 0, 'file': f'tools/fresh_art3/{species}.jpg',
                'creature': species, 'batch': 'batch3',
            })
            fresh[species]['cards'] += 1
        else:
            raise SystemExit(f'no art source for species {species} ({card["id"]})')
        entries.append({
            'id': card['id'],
            'name': card['name'],
            'species': species,
            'source_species': source_species,
            'source_kind': kind,
            'source': None,
            'source_file': None,
            'match': match,
            'reason': reason,
            'traits': traits,
            'orientation': 'upright',
        })

    # Round-robin original pictures inside each source creature.
    for source_species, pool in sorted(orig_by_species.items()):
        group = [e for e in entries if e['source_kind'] == 'original' and e['source_species'] == source_species]
        if not group:
            continue
        pool_sorted = sorted(pool, key=lambda cid: sha('source3:' + cid))
        group_sorted = sorted(group, key=lambda e: sha('card3:' + e['id']))
        for i, entry in enumerate(group_sorted):
            entry['source'] = pool_sorted[i % len(pool_sorted)]
            entry['source_file'] = f'app/images/cards/{entry["source"]}.jpg'

    for entry in entries:
        if entry['source_kind'] == 'fresh':
            sp = entry['species']
            entry['source'] = f'fresh:{sp}'
            entry['source_file'] = f'tools/fresh_art/{sp}.jpg'
        elif entry['source_kind'] == 'fresh3':
            sp = entry['species']
            entry['source'] = f'fresh3:{sp}'
            entry['source_file'] = f'tools/fresh_art3/{sp}.jpg'

    # Rules check: one source never serves two different creatures.
    source_creatures = {}
    for entry in entries:
        key = entry['source']
        creature = entry['source_species']
        if key in source_creatures and source_creatures[key] != creature:
            raise SystemExit(f'source {key} used for two creatures')
        source_creatures[key] = creature
        if not entry['source']:
            raise SystemExit(f'{entry["id"]} has no source')
        if not os.path.exists(os.path.join(ROOT, entry['source_file'])):
            raise SystemExit(f'missing source file {entry["source_file"]}')
    ids = [e['id'] for e in entries]
    if len(ids) != 1500 or len(set(ids)) != 1500:
        raise SystemExit('expected 1500 unique card ids')

    return {
        'version': 1,
        'newRange': [NEW_START + 1, NEW_END],
        'originalRange': [1, FIRST_ORIGINAL],
        'rules': {
            'orientation': 'Every base picture is upright. New art never rotates or mirrors.',
            'existingFirst': 'Cards use the existing picture of the same animal when one exists.',
            'freshOnlyWhenNeeded': 'Fresh pictures are painted only for creatures with no existing picture.',
            'noCrossCreatureReuse': 'A source picture is used for one creature only.',
        },
        'stats': {
            'newCards': len(entries),
            'sameAnimalOriginal': sum(1 for e in entries if e['source_kind'] == 'original'),
            'sameAnimalFresh129': sum(1 for e in entries if e['source_kind'] == 'fresh'),
            'freshBatch3Cards': sum(1 for e in entries if e['source_kind'] == 'fresh3'),
            'creatureSpecies': len({e['species'] for e in entries}),
            'freshCreaturesBatch3': len(fresh),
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
    print('stats', json.dumps(data['stats']))
    print('fresh batch 3 creatures:', ', '.join(sorted(data['fresh'])))


if __name__ == '__main__':
    main()
