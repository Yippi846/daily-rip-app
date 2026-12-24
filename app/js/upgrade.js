// Card upgrades and evolution rules for Daily Rip.
// Pure functions over a profile object. The caller loads and saves the profile.
//
// - Every normal card starts at level 1. Coins raise it up to level 5.
//   Each level above 1 adds +1 attack and +1 health.
// - A card can be evolved at any level when the player has 3 copies of it and
//   enough coins. Evolving takes the 3 copies and turns them into 1 evolved
//   card. The evolved form has a new name and new artwork, and +4 attack and
//   +4 health (+2 base evolve gain and +2 extra evolve bonus). It keeps its
//   level, its rarity, its ability and its moves.
// - The four Untouchable band cards never change: no levels, no evolution.
// - Upgrades are kept per card (all copies of a card share the same form).

import { NORMAL_CARDS, RARITIES, getCard } from './cards.js';

export const MAX_LEVEL = 5;
export const LEVEL_GAIN = 1; // attack and health per level above 1
export const EVOLVE_COPIES = 3; // copies needed to evolve a card
// Attack and health for the evolved form: +2 base gain plus +2 extra bonus = +4.
export const EVOLVE_GAIN = 2;
export const EVOLVE_EXTRA_GAIN = 2;
export const EVOLVE_BONUS = EVOLVE_GAIN + EVOLVE_EXTRA_GAIN;
export const EVOLVED_DIR = 'images/evolved';

// Coins to go from level L to level L + 1: cost = base * L.
export const UPGRADE_COST = { common: 15, rare: 20, epic: 30, legendary: 40 };
// Coins to evolve a card (3 copies are also needed).
export const EVOLVE_COST = { common: 80, rare: 120, epic: 200, legendary: 300 };

// Evolved names for the 500 normal cards. The four band cards are not here.
export const EVOLVED_NAMES = {
  // Common
  'nibbles-sock-goblin': 'Nibbles, Sock Overlord',
  'mochi-moth': 'Divine Mochi Moth',
  'pebble-penguin': 'Glacier Penguin',
  'burp-frog': 'Thunder Burp Frog',
  'sleepy-snail': 'Dreamshell Snail',
  'bubble-bee': 'Bubblecomb Bee',
  'puddle-duck': 'Pondstorm Duck',
  'crumb-pigeon': 'Skyfeast Pigeon',
  'mossy-turtle': 'Ancient Moss Turtle',
  'dizzy-bat': 'Sonic Dizzy Bat',
  'nibble-rabbit': 'Moonlit Carrot Rabbit',
  'sandy-hermit': 'Dune King Hermit',
  'puddle-squid': 'Tidecaller Squid',
  'woolly-sheep': 'Stormcloud Sheep',
  'acorn-squirrel': 'Oakheart Squirrel',
  'sticky-gecko': 'Gale Gecko',
  'peeping-chick': 'Dawnsong Chick',
  'grumpy-goat': 'Mountain Rampage Goat',
  'bubble-goldfish': 'Pearl Bubble Goldfish',
  'snoozy-sloth': 'Elder Dream Sloth',
  'hop-hop-joey': 'Boomer Joey',
  'muddy-piglet': 'Truffle Titan Piglet',
  'clucky-hen': 'Golden Clucky Hen',
  'bramble-hedgehog': 'Thornlord Hedgehog',
  'dust-bunny': 'Duststorm Bunny',
  'lantern-firefly': 'Beacon Firefly',
  'snow-pup': 'Blizzard Pup',
  'cocoa-mouse': 'Cocoa Baron Mouse',
  'moss-froglet': 'Swampcaller Froglet',
  'twig-stick-bug': 'Ironwood Stick Bug',
  'pocket-hamster': 'Colossal Pocket Hamster',
  'tiny-octo': 'Krakenlet Octo',
  'marshmallow-mole': 'Marshmallow Mountain Mole',
  'puddle-newt': 'Emerald Puddle Newt',
  'candy-crab': 'Candyclaw Crab',
  'sleepy-koala': 'Eucalyptus Guardian Koala',
  // Rare
  'crumpet-corgi': 'Royal Crumpet Corgi',
  'sir-waffles': 'Lord Waffles the Syrup Knight',
  'gremlin-toaster': 'Inferno Gremlin Toaster',
  'spaghetti-cat': 'Spaghetti Empress Cat',
  'blobfish-baron': 'Abyssal Blobfish Baron',
  'ember-fox': 'Blaze Ember Fox',
  'frost-ferret': 'Glacier Frost Ferret',
  'cactus-cowboy': 'Cactus Sheriff',
  'lava-llama': 'Magma Llama',
  'storm-jellyfish': 'Tempest Jellyfish',
  'mango-monkey': 'Mango King Monkey',
  'disco-worm': 'Disco Inferno Worm',
  'knight-owl': 'Paladin Owl',
  'pirate-parrot': 'Captain Plunder Parrot',
  'ninja-noodle': 'Noodle Shadow Master',
  'bamboo-panda': 'Bamboo Sage Panda',
  'cannon-shrimp': 'Cannonball Shrimp',
  'magnet-mouse': 'Magnetron Mouse',
  'boulder-badger': 'Boulderbreaker Badger',
  'salsa-snake': 'Fiesta Salsa Snake',
  'bubblegum-yeti': 'Bubblegum Avalanche Yeti',
  'trumpet-elephant': 'Orchestra Trumpet Elephant',
  'coconut-crab': 'Coconut Colossus Crab',
  'zigzag-zebra': 'Lightning Zigzag Zebra',
  'potion-possum': 'Alchemist Potion Possum',
  'rocket-raccoon': 'Cosmic Rocket Raccoon',
  'sushi-seal': 'Master Chef Sushi Seal',
  'tornado-toucan': 'Hurricane Toucan',
  'honey-badger': 'Honeycomb Badger King',
  'lantern-lizard': 'Festival Lantern Lizard',
  // Epic
  'thunder-hamster': 'Thunderstorm Hamster',
  'capsule-dragon': 'Mecha Capsule Dragon',
  'ghost-pickle': 'Phantom Ghost Pickle',
  'cuddle-kraken': 'Elder Cuddle Kraken',
  'volcano-tortoise': 'Erupting Volcano Tortoise',
  'ice-queen-owl': 'Frost Empress Owl',
  'storm-dragon': 'Tempest Storm Dragon',
  'crystal-unicorn': 'Prism Crystal Unicorn',
  'shadow-panther': 'Phantom Shadow Panther',
  'golden-griffin': 'Solar Golden Griffin',
  'mecha-gorilla': 'Titan Mecha Gorilla',
  'coral-leviathan': 'Coral Titan Leviathan',
  'sandworm-sultan': 'Dune Emperor Sandworm',
  'plasma-phoenix': 'Supernova Plasma Phoenix',
  'mushroom-monarch': 'Eternal Mushroom Monarch',
  'comet-cheetah': 'Galaxy Comet Cheetah',
  'deep-sea-angler': 'Abyss Deep Sea Angler',
  'clockwork-crab': 'Grand Clockwork Crab',
  'dream-tapir': 'Dreamweaver Tapir',
  'thunder-rhino': 'Thunderstorm Rhino',
  'frost-golem': 'Glacier Frost Golem',
  'toxic-toad': 'Venom King Toad',
  // Legendary
  'orbit-otter': 'Galactic Orbit Otter',
  'rainbow-axolotl': 'Prismatic Rainbow Axolotl',
  'king-gummy': 'Emperor Gummy',
  'star-whale': 'Cosmic Star Whale',
  'solar-lion': 'Sunfire Solar Lion',
  'lunar-wolf': 'Eclipse Lunar Wolf',
  'elder-phoenix': 'Immortal Elder Phoenix',
  'abyss-dragon': 'Void Abyss Dragon',
  'world-turtle': 'Infinity World Turtle',
  'celestial-stag': 'Astral Celestial Stag',
  'chaos-kitty': 'Omnipotent Chaos Kitty',
  'aurora-serpent': 'Polaris Aurora Serpent',
  // Common
  'copper-fish': 'Elder Copper Fish',
  'tide-snail': 'Ancient Tide Snail',
  'crystal-ram': 'Supreme Crystal Ram',
  'berry-mole': 'Celestial Berry Mole',
  'starry-crab': 'Omega Starry Crab',
  'cloud-toucan': 'Prime Cloud Toucan',
  'thorn-turtle': 'Sovereign Thorn Turtle',
  'dusk-pigeon': 'Supreme Dusk Pigeon',
  'thunder-shrimp': 'Supreme Thunder Shrimp',
  'lunar-moth': 'Royal Lunar Moth',
  'nova-parrot': 'Eternal Nova Parrot',
  'rain-shrimp': 'Ancient Rain Shrimp',
  'onyx-bunny': 'Omega Onyx Bunny',
  'clover-gorilla': 'Legendary Clover Gorilla',
  'zephyr-ram': 'Supreme Zephyr Ram',
  'silver-toad': 'Supreme Silver Toad',
  'rainbow-ferret': 'Celestial Rainbow Ferret',
  'willow-monkey': 'Radiant Willow Monkey',
  'speedy-bee': 'Prime Speedy Bee',
  'bronze-hedgehog': 'Radiant Bronze Hedgehog',
  'bramble-squirrel': 'Elder Bramble Squirrel',
  'grumpy-snake': 'Radiant Grumpy Snake',
  'chalk-sheep': 'Mystic Chalk Sheep',
  'acorn-shrimp': 'Radiant Acorn Shrimp',
  'pearl-parrot': 'Royal Pearl Parrot',
  'cocoa-goat': 'Celestial Cocoa Goat',
  'pebble-ferret': 'Ancient Pebble Ferret',
  'lucky-monkey': 'Radiant Lucky Monkey',
  'gentle-elephant': 'Radiant Gentle Elephant',
  'golden-beetle': 'Eternal Golden Beetle',
  'ink-parrot': 'Omega Ink Parrot',
  'lavender-squirrel': 'Supreme Lavender Squirrel',
  'copper-hamster': 'Sovereign Copper Hamster',
  'azure-owl': 'Eternal Azure Owl',
  'cheery-axolotl': 'Sovereign Cheery Axolotl',
  'prism-sheep': 'Prime Prism Sheep',
  'rainbow-fish': 'Ancient Rainbow Fish',
  'cedar-stag': 'Astral Cedar Stag',
  'sunbeam-parrot': 'Omega Sunbeam Parrot',
  'indigo-griffin': 'Celestial Indigo Griffin',
  'lucky-bee': 'Majestic Lucky Bee',
  'onyx-cobra': 'Prime Onyx Cobra',
  'solar-llama': 'Legendary Solar Llama',
  'frost-seal': 'Prime Frost Seal',
  'crimson-piglet': 'Sovereign Crimson Piglet',
  'azure-gecko': 'Radiant Azure Gecko',
  'magma-penguin': 'Omega Magma Penguin',
  'sugar-turtle': 'Ancient Sugar Turtle',
  'bramble-mouse': 'Astral Bramble Mouse',
  'clover-mantis': 'Majestic Clover Mantis',
  'wild-tortoise': 'Prime Wild Tortoise',
  'snow-bunny': 'Titan Snow Bunny',
  'cocoa-lizard': 'Prime Cocoa Lizard',
  'maple-bee': 'Royal Maple Bee',
  'storm-unicorn': 'Royal Storm Unicorn',
  'thorn-lion': 'Astral Thorn Lion',
  'rainbow-snail': 'Royal Rainbow Snail',
  'jade-serpent': 'Celestial Jade Serpent',
  'dreamy-snail': 'Legendary Dreamy Snail',
  'breezy-fish': 'Supreme Breezy Fish',
  'dawn-fox': 'Legendary Dawn Fox',
  'ink-kraken': 'Titan Ink Kraken',
  'sneaky-zebra': 'Mystic Sneaky Zebra',
  'wild-flamingo': 'Ancient Wild Flamingo',
  'jade-sheep': 'Eternal Jade Sheep',
  'mossy-axolotl': 'Ancient Mossy Axolotl',
  'magma-angler': 'Prime Magma Angler',
  'berry-angler': 'Mystic Berry Angler',
  'glacier-kraken': 'Grand Glacier Kraken',
  'orchard-llama': 'Ancient Orchard Llama',
  'spooky-snake': 'Mystic Spooky Snake',
  'clover-puppy': 'Majestic Clover Puppy',
  'speedy-sloth': 'Eternal Speedy Sloth',
  'dizzy-cobra': 'Ancient Dizzy Cobra',
  'spooky-puppy': 'Grand Spooky Puppy',
  'nova-whale': 'Royal Nova Whale',
  'orchard-worm': 'Majestic Orchard Worm',
  'sunbeam-tortoise': 'Sovereign Sunbeam Tortoise',
  'berry-gecko': 'Legendary Berry Gecko',
  'silly-panda': 'Legendary Silly Panda',
  'sleepy-unicorn': 'Sovereign Sleepy Unicorn',
  'shadow-axolotl': 'Astral Shadow Axolotl',
  'comet-bunny': 'Omega Comet Bunny',
  'reef-crab': 'Celestial Reef Crab',
  'bramble-phoenix': 'Grand Bramble Phoenix',
  'honey-fox': 'Prime Honey Fox',
  'zephyr-hedgehog': 'Eternal Zephyr Hedgehog',
  'prism-puppy': 'Celestial Prism Puppy',
  'moonlit-serpent': 'Mystic Moonlit Serpent',
  'sunbeam-piglet': 'Majestic Sunbeam Piglet',
  'dizzy-moth': 'Astral Dizzy Moth',
  'crimson-flamingo': 'Elder Crimson Flamingo',
  'crimson-turtle': 'Royal Crimson Turtle',
  'ember-otter': 'Legendary Ember Otter',
  'dusk-parrot': 'Eternal Dusk Parrot',
  'solar-dragon': 'Supreme Solar Dragon',
  'solar-duck': 'Supreme Solar Duck',
  'cocoa-rhino': 'Grand Cocoa Rhino',
  'ocean-puppy': 'Sovereign Ocean Puppy',
  'mango-snake': 'Ancient Mango Snake',
  'aurora-tapir': 'Eternal Aurora Tapir',
  'scarlet-toucan': 'Celestial Scarlet Toucan',
  'lantern-corgi': 'Omega Lantern Corgi',
  'bubble-corgi': 'Astral Bubble Corgi',
  'jungle-angler': 'Majestic Jungle Angler',
  'ink-kiwi': 'Sovereign Ink Kiwi',
  'thunder-wolf': 'Titan Thunder Wolf',
  'prism-gorilla': 'Supreme Prism Gorilla',
  'cocoa-frog': 'Ancient Cocoa Frog',
  'breezy-hamster': 'Titan Breezy Hamster',
  'lantern-octopus': 'Celestial Lantern Octopus',
  'frostbite-toucan': 'Ancient Frostbite Toucan',
  'moonlit-mouse': 'Radiant Moonlit Mouse',
  'crystal-badger': 'Royal Crystal Badger',
  'magma-cobra': 'Eternal Magma Cobra',
  'reef-badger': 'Mystic Reef Badger',
  'dawn-serpent': 'Grand Dawn Serpent',
  'frostbite-tapir': 'Astral Frostbite Tapir',
  'rain-hedgehog': 'Sovereign Rain Hedgehog',
  'starry-ram': 'Prime Starry Ram',
  'peach-duck': 'Eternal Peach Duck',
  'mossy-duck': 'Celestial Mossy Duck',
  'sugar-piglet': 'Supreme Sugar Piglet',
  'frost-goat': 'Celestial Frost Goat',
  'willow-bee': 'Radiant Willow Bee',
  'silly-lion': 'Ancient Silly Lion',
  'jungle-mole': 'Supreme Jungle Mole',
  'aurora-bunny': 'Prime Aurora Bunny',
  'shadow-kraken': 'Sovereign Shadow Kraken',
  'lantern-frog': 'Omega Lantern Frog',
  'giant-octopus': 'Astral Giant Octopus',
  'clover-otter': 'Legendary Clover Otter',
  'peach-axolotl': 'Sovereign Peach Axolotl',
  'pebble-snail': 'Ancient Pebble Snail',
  'jade-elephant': 'Radiant Jade Elephant',
  'onyx-penguin': 'Ancient Onyx Penguin',
  'mist-camel': 'Majestic Mist Camel',
  'azure-cobra': 'Astral Azure Cobra',
  'reef-ram': 'Sovereign Reef Ram',
  'thunder-bat': 'Omega Thunder Bat',
  'pearl-whale': 'Titan Pearl Whale',
  'snow-penguin': 'Radiant Snow Penguin',
  'azure-possum': 'Ancient Azure Possum',
  'comet-koala': 'Supreme Comet Koala',
  // Rare
  'magma-gecko': 'Sovereign Magma Gecko',
  'clover-kitty': 'Supreme Clover Kitty',
  'petal-pigeon': 'Radiant Petal Pigeon',
  'sleepy-bat': 'Legendary Sleepy Bat',
  'mossy-worm': 'Prime Mossy Worm',
  'sunbeam-whale': 'Eternal Sunbeam Whale',
  'zephyr-wolf': 'Radiant Zephyr Wolf',
  'dreamy-goat': 'Elder Dreamy Goat',
  'violet-llama': 'Legendary Violet Llama',
  'opal-chick': 'Eternal Opal Chick',
  'giant-toucan': 'Omega Giant Toucan',
  'silver-hamster': 'Prime Silver Hamster',
  'silly-flamingo': 'Sovereign Silly Flamingo',
  'moonlit-sheep': 'Astral Moonlit Sheep',
  'dawn-sheep': 'Royal Dawn Sheep',
  'cocoa-corgi': 'Titan Cocoa Corgi',
  'coral-stag': 'Royal Coral Stag',
  'frostbite-octopus': 'Mystic Frostbite Octopus',
  'grumpy-squid': 'Majestic Grumpy Squid',
  'cheery-worm': 'Grand Cheery Worm',
  'cheery-duck': 'Supreme Cheery Duck',
  'speedy-monkey': 'Majestic Speedy Monkey',
  'dune-unicorn': 'Mystic Dune Unicorn',
  'cloud-tapir': 'Ancient Cloud Tapir',
  'coral-griffin': 'Supreme Coral Griffin',
  'wild-piglet': 'Radiant Wild Piglet',
  'nova-pigeon': 'Prime Nova Pigeon',
  'prism-mantis': 'Astral Prism Mantis',
  'brave-goat': 'Legendary Brave Goat',
  'spooky-kitty': 'Royal Spooky Kitty',
  'violet-sloth': 'Legendary Violet Sloth',
  'jungle-moth': 'Eternal Jungle Moth',
  'velvet-golem': 'Royal Velvet Golem',
  'ink-joey': 'Legendary Ink Joey',
  'amber-shrimp': 'Mystic Amber Shrimp',
  'aurora-penguin': 'Prime Aurora Penguin',
  'wild-whale': 'Ancient Wild Whale',
  'dreamy-lizard': 'Eternal Dreamy Lizard',
  'starry-hedgehog': 'Supreme Starry Hedgehog',
  'indigo-stag': 'Prime Indigo Stag',
  'brave-corgi': 'Omega Brave Corgi',
  'petal-kiwi': 'Legendary Petal Kiwi',
  'mossy-joey': 'Prime Mossy Joey',
  'copper-golem': 'Majestic Copper Golem',
  'tide-seal': 'Legendary Tide Seal',
  'petal-kraken': 'Ancient Petal Kraken',
  'orchard-duck': 'Mystic Orchard Duck',
  'speedy-toad': 'Grand Speedy Toad',
  'tiny-badger': 'Prime Tiny Badger',
  'lunar-zebra': 'Astral Lunar Zebra',
  'gentle-phoenix': 'Royal Gentle Phoenix',
  'lavender-moth': 'Grand Lavender Moth',
  'berry-cobra': 'Omega Berry Cobra',
  'amber-wolf': 'Grand Amber Wolf',
  'dusk-piglet': 'Sovereign Dusk Piglet',
  'dreamy-ferret': 'Royal Dreamy Ferret',
  'honey-phoenix': 'Supreme Honey Phoenix',
  'bubble-octopus': 'Royal Bubble Octopus',
  'jade-gorilla': 'Titan Jade Gorilla',
  'dawn-elephant': 'Legendary Dawn Elephant',
  'sneaky-beetle': 'Astral Sneaky Beetle',
  'thunder-pelican': 'Legendary Thunder Pelican',
  'cloud-chick': 'Majestic Cloud Chick',
  'silly-turtle': 'Astral Silly Turtle',
  'sunbeam-pigeon': 'Prime Sunbeam Pigeon',
  'gentle-serpent': 'Radiant Gentle Serpent',
  'willow-toad': 'Ancient Willow Toad',
  'golden-serpent': 'Radiant Golden Serpent',
  'cheery-llama': 'Mystic Cheery Llama',
  'sugar-flamingo': 'Celestial Sugar Flamingo',
  'mint-panda': 'Astral Mint Panda',
  'grumpy-griffin': 'Astral Grumpy Griffin',
  'copper-ferret': 'Prime Copper Ferret',
  'spooky-otter': 'Royal Spooky Otter',
  'lunar-mole': 'Royal Lunar Mole',
  'honey-beetle': 'Royal Honey Beetle',
  'storm-lion': 'Grand Storm Lion',
  'tiny-firefly': 'Royal Tiny Firefly',
  'cedar-badger': 'Elder Cedar Badger',
  'amber-bat': 'Royal Amber Bat',
  'mint-lion': 'Supreme Mint Lion',
  'nova-kiwi': 'Grand Nova Kiwi',
  'mango-squid': 'Radiant Mango Squid',
  'dune-hen': 'Royal Dune Hen',
  'bubble-toucan': 'Royal Bubble Toucan',
  'acorn-bat': 'Legendary Acorn Bat',
  'mist-hamster': 'Omega Mist Hamster',
  'aurora-possum': 'Supreme Aurora Possum',
  'spooky-gorilla': 'Radiant Spooky Gorilla',
  'thorn-panda': 'Eternal Thorn Panda',
  'chalk-gorilla': 'Celestial Chalk Gorilla',
  'violet-dragon': 'Royal Violet Dragon',
  'glacier-worm': 'Titan Glacier Worm',
  'snow-possum': 'Omega Snow Possum',
  'dizzy-mole': 'Royal Dizzy Mole',
  'cedar-ram': 'Astral Cedar Ram',
  'golden-fox': 'Sovereign Golden Fox',
  'velvet-ferret': 'Sovereign Velvet Ferret',
  'ocean-squid': 'Ancient Ocean Squid',
  'tide-goat': 'Prime Tide Goat',
  'honey-squirrel': 'Astral Honey Squirrel',
  'acorn-unicorn': 'Prime Acorn Unicorn',
  'cedar-crab': 'Legendary Cedar Crab',
  'cloud-bunny': 'Elder Cloud Bunny',
  'comet-tapir': 'Sovereign Comet Tapir',
  'coral-firefly': 'Legendary Coral Firefly',
  'pearl-pigeon': 'Majestic Pearl Pigeon',
  'maple-camel': 'Supreme Maple Camel',
  'crystal-crab': 'Royal Crystal Crab',
  'crystal-hedgehog': 'Majestic Crystal Hedgehog',
  'peach-worm': 'Radiant Peach Worm',
  'amber-unicorn': 'Ancient Amber Unicorn',
  'golden-phoenix': 'Grand Golden Phoenix',
  'lucky-fish': 'Sovereign Lucky Fish',
  'ember-boar': 'Titan Ember Boar',
  'sugar-tortoise': 'Sovereign Sugar Tortoise',
  'scarlet-corgi': 'Grand Scarlet Corgi',
  'acorn-pelican': 'Eternal Acorn Pelican',
  'lantern-rhino': 'Radiant Lantern Rhino',
  'mist-golem': 'Ancient Mist Golem',
  // Epic
  'ember-kitty': 'Majestic Ember Kitty',
  'storm-hen': 'Royal Storm Hen',
  'honey-mouse': 'Ancient Honey Mouse',
  'sugar-panda': 'Royal Sugar Panda',
  'grumpy-boar': 'Radiant Grumpy Boar',
  'gentle-mouse': 'Legendary Gentle Mouse',
  'reef-stag': 'Grand Reef Stag',
  'mint-turtle': 'Celestial Mint Turtle',
  'ocean-kitty': 'Astral Ocean Kitty',
  'dune-lion': 'Majestic Dune Lion',
  'lavender-beetle': 'Prime Lavender Beetle',
  'glacier-axolotl': 'Prime Glacier Axolotl',
  'storm-turtle': 'Sovereign Storm Turtle',
  'thorn-flamingo': 'Prime Thorn Flamingo',
  'giant-chick': 'Celestial Giant Chick',
  'magma-possum': 'Royal Magma Possum',
  'azure-mole': 'Mystic Azure Mole',
  'bramble-beetle': 'Eternal Bramble Beetle',
  'sneaky-moth': 'Astral Sneaky Moth',
  'indigo-firefly': 'Eternal Indigo Firefly',
  'cheery-dragon': 'Celestial Cheery Dragon',
  'giant-frog': 'Eternal Giant Frog',
  'chalk-mantis': 'Omega Chalk Mantis',
  'shadow-kiwi': 'Legendary Shadow Kiwi',
  'nova-kraken': 'Legendary Nova Kraken',
  'mango-griffin': 'Astral Mango Griffin',
  'lucky-hamster': 'Omega Lucky Hamster',
  'meadow-firefly': 'Legendary Meadow Firefly',
  'rainbow-golem': 'Omega Rainbow Golem',
  'frostbite-chick': 'Eternal Frostbite Chick',
  'bronze-shrimp': 'Sovereign Bronze Shrimp',
  'mango-kitty': 'Legendary Mango Kitty',
  'scarlet-frog': 'Astral Scarlet Frog',
  'orchard-dragon': 'Supreme Orchard Dragon',
  'solar-sloth': 'Omega Solar Sloth',
  'sneaky-squirrel': 'Legendary Sneaky Squirrel',
  'glacier-joey': 'Ancient Glacier Joey',
  'meadow-squid': 'Grand Meadow Squid',
  'chalk-puppy': 'Eternal Chalk Puppy',
  'bubble-rhino': 'Legendary Bubble Rhino',
  'crystal-panther': 'Astral Crystal Panther',
  'jungle-zebra': 'Celestial Jungle Zebra',
  'chalk-otter': 'Astral Chalk Otter',
  'acorn-hen': 'Eternal Acorn Hen',
  'meadow-boar': 'Titan Meadow Boar',
  'prism-elephant': 'Mystic Prism Elephant',
  'lavender-zebra': 'Grand Lavender Zebra',
  'opal-bunny': 'Radiant Opal Bunny',
  'copper-snail': 'Sovereign Copper Snail',
  'berry-owl': 'Sovereign Berry Owl',
  'tiny-crab': 'Royal Tiny Crab',
  'zephyr-panther': 'Grand Zephyr Panther',
  'ocean-snake': 'Mystic Ocean Snake',
  'silver-bee': 'Supreme Silver Bee',
  'pebble-golem': 'Legendary Pebble Golem',
  'snow-gecko': 'Prime Snow Gecko',
  'gentle-fox': 'Royal Gentle Fox',
  'mint-hen': 'Omega Mint Hen',
  'dreamy-seal': 'Eternal Dreamy Seal',
  'cedar-panther': 'Mystic Cedar Panther',
  'orchard-sloth': 'Supreme Orchard Sloth',
  'bubble-frog': 'Legendary Bubble Frog',
  'dizzy-owl': 'Radiant Dizzy Owl',
  'opal-koala': 'Royal Opal Koala',
  'willow-sloth': 'Mystic Willow Sloth',
  'lucky-camel': 'Grand Lucky Camel',
  'comet-penguin': 'Sovereign Comet Penguin',
  'bronze-bat': 'Royal Bronze Bat',
  'ember-snake': 'Royal Ember Snake',
  'storm-panda': 'Omega Storm Panda',
  'dawn-mantis': 'Eternal Dawn Mantis',
  'ink-pigeon': 'Legendary Ink Pigeon',
  'peach-llama': 'Royal Peach Llama',
  'brave-frog': 'Royal Brave Frog',
  'velvet-snail': 'Eternal Velvet Snail',
  'cloud-koala': 'Omega Cloud Koala',
  'brave-rhino': 'Prime Brave Rhino',
  'ember-squid': 'Mystic Ember Squid',
  'bramble-zebra': 'Royal Bramble Zebra',
  'rain-wolf': 'Royal Rain Wolf',
  'dusk-whale': 'Ancient Dusk Whale',
  'petal-joey': 'Omega Petal Joey',
  'azure-angler': 'Elder Azure Angler',
  'aurora-koala': 'Legendary Aurora Koala',
  'scarlet-chick': 'Majestic Scarlet Chick',
  'bronze-wolf': 'Legendary Bronze Wolf',
  'onyx-gecko': 'Omega Onyx Gecko',
  'maple-toad': 'Legendary Maple Toad',
  // Legendary
  'ocean-otter': 'Prime Ocean Otter',
  'bramble-fox': 'Celestial Bramble Fox',
  'rain-panther': 'Astral Rain Panther',
  'dizzy-angler': 'Royal Dizzy Angler',
  'silver-monkey': 'Grand Silver Monkey',
  'amber-pelican': 'Supreme Amber Pelican',
  'sneaky-phoenix': 'Grand Sneaky Phoenix',
  'tide-lizard': 'Legendary Tide Lizard',
  'crimson-tortoise': 'Astral Crimson Tortoise',
  'grumpy-firefly': 'Eternal Grumpy Firefly',
  'violet-toad': 'Radiant Violet Toad',
  'pearl-kiwi': 'Eternal Pearl Kiwi',
  'opal-tapir': 'Legendary Opal Tapir',
  'onyx-possum': 'Grand Onyx Possum',
  'maple-monkey': 'Eternal Maple Monkey',
  'thorn-tortoise': 'Royal Thorn Tortoise',
  'silver-camel': 'Prime Silver Camel',
  'shadow-joey': 'Grand Shadow Joey',
  'indigo-badger': 'Prime Indigo Badger',
  'velvet-seal': 'Prime Velvet Seal',
  'meadow-griffin': 'Grand Meadow Griffin',
  'mango-boar': 'Eternal Mango Boar',
  'frost-lizard': 'Prime Frost Lizard',
  'scarlet-octopus': 'Royal Scarlet Octopus',
  'moonlit-elephant': 'Celestial Moonlit Elephant',
  'starry-panther': 'Royal Starry Panther',
  'sleepy-hen': 'Radiant Sleepy Hen',
  'pebble-lizard': 'Legendary Pebble Lizard',
  'jade-mantis': 'Grand Jade Mantis',
  'coral-boar': 'Supreme Coral Boar',
  'breezy-bee': 'Titan Breezy Bee',
  'lunar-squirrel': 'Royal Lunar Squirrel',
  'snow-koala': 'Majestic Snow Koala',
  'lunar-owl': 'Grand Lunar Owl',
  'glacier-duck': 'Omega Glacier Duck',
  'sleepy-pelican': 'Eternal Sleepy Pelican',
  'speedy-dragon': 'Elder Speedy Dragon',
  'breezy-camel': 'Supreme Breezy Camel',
  'tiny-stag': 'Omega Tiny Stag',
  'jungle-owl': 'Royal Jungle Owl',
  'pebble-seal': 'Royal Pebble Seal',
  'golden-mouse': 'Omega Golden Mouse',
  'moonlit-fox': 'Eternal Moonlit Fox',
  'frost-rhino': 'Eternal Frost Rhino',
  'mist-fish': 'Radiant Mist Fish',
  'lavender-owl': 'Omega Lavender Owl',
  'dune-pelican': 'Ancient Dune Pelican',
  'prism-otter': 'Royal Prism Otter',
};

/** True when the card can be upgraded and evolved (the 500 normal cards). */
export function canUpgrade(card) {
  return (
    Boolean(card) &&
    RARITIES.includes(card.rarity) &&
    Object.prototype.hasOwnProperty.call(EVOLVED_NAMES, card.id)
  );
}

export function evolvedName(cardId) {
  return EVOLVED_NAMES[cardId] || null;
}

export function evolvedImage(cardId) {
  return `${EVOLVED_DIR}/${cardId}.jpg`;
}

export function clampLevel(raw) {
  const level = Math.floor(Number(raw));
  if (!Number.isFinite(level) || level < 1) return 1;
  return Math.min(MAX_LEVEL, level);
}

/**
 * Clean the upgrade maps of a save. Only the 500 normal cards are kept.
 * An evolved card keeps its level. Band cards never have upgrades.
 */
export function normalizeUpgrades(rawLevels, rawEvolved) {
  const levels = {};
  const evolved = {};
  const levelsIn = rawLevels && typeof rawLevels === 'object' ? rawLevels : {};
  const evolvedIn = rawEvolved && typeof rawEvolved === 'object' ? rawEvolved : {};
  for (const card of NORMAL_CARDS) {
    const isEvolved = evolvedIn[card.id] === true;
    const level = clampLevel(levelsIn[card.id]);
    if (level > 1 || isEvolved) levels[card.id] = level;
    if (isEvolved) evolved[card.id] = true;
  }
  return { levels, evolved };
}

/** Level (1 to 5) and evolved flag of one card in a profile. */
export function upgradesFor(profile, cardId) {
  const card = getCard(cardId);
  if (!canUpgrade(card)) return { level: 1, evolved: false };
  const level = clampLevel(profile && profile.levels ? profile.levels[cardId] : 1);
  const evolved = Boolean(profile && profile.evolved && profile.evolved[cardId] === true);
  return { level, evolved };
}

/** Attack and health of a card at a level, normal or evolved. */
export function statsAt(card, level = 1, evolved = false) {
  const gain = (clampLevel(level) - 1) * LEVEL_GAIN + (evolved ? EVOLVE_BONUS : 0);
  return { attack: card.attack + gain, health: card.health + gain };
}

/** Coins to go from `level` to the next level, or null when it is maxed or special. */
export function upgradeCostFor(card, level = 1) {
  if (!canUpgrade(card)) return null;
  const lv = clampLevel(level);
  if (lv >= MAX_LEVEL) return null;
  return UPGRADE_COST[card.rarity] * lv;
}

/** Coins to evolve a normal card, or null for a band card. */
export function evolveCostFor(card) {
  if (!canUpgrade(card)) return null;
  return EVOLVE_COST[card.rarity];
}

/**
 * Everything the screens need to show one card for a profile:
 * level, evolved form, real stats, next level stats and the coin costs.
 */
export function cardProgress(profile, cardId) {
  const card = getCard(cardId);
  if (!card) return null;
  const upgradable = canUpgrade(card);
  const { level, evolved } = upgradable ? upgradesFor(profile, cardId) : { level: 1, evolved: false };
  const stats = statsAt(card, level, evolved);
  const next = upgradable && level < MAX_LEVEL ? statsAt(card, level + 1, evolved) : null;
  const upgradeCost = upgradable && level < MAX_LEVEL ? upgradeCostFor(card, level) : null;
  const copies = Math.max(0, Math.floor(Number(profile && profile.collection ? profile.collection[cardId] : 0) || 0));
  const copiesNeeded = Math.max(0, EVOLVE_COPIES - copies);
  const canEvolve = upgradable && !evolved && copies >= EVOLVE_COPIES;
  const evolveCost = upgradable && !evolved ? evolveCostFor(card) : null;
  return {
    card,
    level,
    evolved,
    upgradable,
    maxLevel: MAX_LEVEL,
    copies,
    copiesNeeded,
    evolveCopies: EVOLVE_COPIES,
    attack: stats.attack,
    health: stats.health,
    baseAttack: card.attack,
    baseHealth: card.health,
    nextAttack: next ? next.attack : null,
    nextHealth: next ? next.health : null,
    upgradeCost,
    evolveCost,
    canEvolve,
    name: evolved ? EVOLVED_NAMES[card.id] : card.name,
    image: evolved ? evolvedImage(card.id) : card.image,
  };
}

/**
 * The card object used in a battle, for pickers and for online play:
 * the evolved name and picture, the real attack and health, and the same
 * ability (or moves) as the card.
 */
export function effectiveCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return undefined;
  return {
    ...info.card,
    name: info.name,
    image: info.image,
    attack: info.attack,
    health: info.health,
    level: info.level,
    evolved: info.evolved,
  };
}

export const battleCard = effectiveCard;

/** Spend one upgrade with coins. Returns { ok, profile, cost, ... } or { ok: false, error }. */
export function upgradeCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_upgrade' };
  if (info.level >= MAX_LEVEL) return { ok: false, error: 'max_level' };
  const cost = info.upgradeCost;
  if ((profile.coins || 0) < cost) return { ok: false, error: 'not_enough_coins', cost };
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    levels: { ...(profile.levels || {}), [cardId]: info.level + 1 },
  };
  return {
    ok: true,
    profile: next,
    cost,
    level: info.level + 1,
    attack: info.nextAttack,
    health: info.nextHealth,
  };
}

/**
 * Spend 3 copies and coins to evolve a card at any level. The 3 copies become
 * 1 evolved card, so the collection count goes down by 2. The card keeps its
 * level. Returns { ok, profile, cost, name, level, copies } or { ok: false, error }.
 */
export function evolveCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_evolve' };
  if (info.evolved) return { ok: false, error: 'already_evolved' };
  if (info.copies < EVOLVE_COPIES) {
    return {
      ok: false,
      error: 'not_enough_copies',
      copies: info.copies,
      needed: EVOLVE_COPIES - info.copies,
      cost: info.evolveCost,
    };
  }
  const cost = info.evolveCost;
  if ((profile.coins || 0) < cost) return { ok: false, error: 'not_enough_coins', cost };
  const copiesLeft = info.copies - EVOLVE_COPIES + 1;
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    collection: { ...(profile.collection || {}), [cardId]: copiesLeft },
    evolved: { ...(profile.evolved || {}), [cardId]: true },
  };
  return {
    ok: true,
    profile: next,
    cost,
    name: EVOLVED_NAMES[cardId],
    level: info.level,
    copies: copiesLeft,
  };
}

/** Total coins a save has spent on upgrades and evolutions. */
export function upgradeSpend(profile) {
  const levels = profile && profile.levels && typeof profile.levels === 'object' ? profile.levels : {};
  const evolved =
    profile && profile.evolved && typeof profile.evolved === 'object' ? profile.evolved : {};
  let total = 0;
  for (const card of NORMAL_CARDS) {
    const base = UPGRADE_COST[card.rarity];
    const level = clampLevel(levels[card.id]);
    if (level > 1) total += base * ((level * (level - 1)) / 2);
    if (evolved[card.id] === true) total += EVOLVE_COST[card.rarity];
  }
  return total;
}

/** Combine two saves: keep the higher level and the evolved form of each card. */
export function mergeUpgrades(left, right) {
  const a = normalizeUpgrades(left && left.levels, left && left.evolved);
  const b = normalizeUpgrades(right && right.levels, right && right.evolved);
  const levels = {};
  const evolved = {};
  for (const card of NORMAL_CARDS) {
    const isEvolved = a.evolved[card.id] === true || b.evolved[card.id] === true;
    const level = Math.max(a.levels[card.id] ?? 1, b.levels[card.id] ?? 1);
    if (level > 1 || isEvolved) levels[card.id] = level;
    if (isEvolved) evolved[card.id] = true;
  }
  return { levels, evolved };
}
