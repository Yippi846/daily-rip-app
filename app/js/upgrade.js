// Card upgrades and evolution rules for Daily Rip.
// Pure functions over a profile object. The caller loads and saves the profile.
//
// - Every normal card starts at stage 1 and level 1. Coins raise its level up
//   to level 5. Each level above 1 adds +1 attack and +1 health.
// - Every normal card has 3 evolution stages: stage 1 (the base card), stage 2
//   and stage 3. Each evolution step needs 3 copies of the card and coins. It
//   turns the 3 copies into 1 card of the next stage and takes the coins.
// - Above stage 3 is the Ascended step (stage 4). It needs 3 copies of the same
//   stage 3 card and coins. It turns those 3 copies into 1 Ascended card with
//   its own name, ascended art and a much higher, tier-based attack and health.
// - Evolution stages 2 and 3 add +4 attack and +4 health each. The Ascended
//   card uses the ASCEND_STATS table for its tier instead (Common 70/90 up to
//   Divine 130/205); levels still add +1 attack and +1 health each.
// - Every form has its own name and picture (stage 2: images/evolved, stage 3:
//   images/evolved3, Ascended: images/ascended). The four Untouchable band cards
//   and the Sushi card never change: no levels, no evolution, no Ascend.
// - Upgrades are kept per card (all copies of a card share the same stage).

import { NORMAL_CARDS, RARITIES, getCard } from './cards.js';

export const MAX_LEVEL = 5;
export const LEVEL_GAIN = 1; // attack and health per level above 1
export const EVOLVE_COPIES = 3; // copies needed for each evolution step
export const EVOLVE_STAGES = 3; // stage 1, stage 2, stage 3 (the three evolution forms)
export const ASCEND_STAGE = 4; // Ascended sits above stage 3
export const MAX_STAGE = ASCEND_STAGE;
// Each evolution stage adds +4 attack and +4 health over the stage before it.
export const EVOLVE_STAGE_GAIN = 4;
export const STAGE_GAINS = {
  2: { attack: EVOLVE_STAGE_GAIN, health: EVOLVE_STAGE_GAIN },
  3: { attack: EVOLVE_STAGE_GAIN * 2, health: EVOLVE_STAGE_GAIN * 2 },
};
export const STAGE_GAIN = (stage) => {
  const s = Math.max(1, Math.min(EVOLVE_STAGES, Math.floor(Number(stage)) || 1));
  return { attack: (s - 1) * EVOLVE_STAGE_GAIN, health: (s - 1) * EVOLVE_STAGE_GAIN };
};
export const EVOLVED_DIR = 'images/evolved';
export const EVOLVED3_DIR = 'images/evolved3';
export const ASCENDED_DIR = 'images/ascended';

// Ascend: 3 copies of the same Stage 3 card and coins turn into 1 Ascended card.
export const ASCEND_COPIES = 3;
// Coins for the Ascend step, by rarity. Chosen from Ani's list; the economy
// check keeps every number (3 Stage 3 cards already cost 9 base copies and the
// earlier evolve coins, so these prices fit the curve).
export const ASCEND_COST = {
  common: 200,
  rare: 300,
  epic: 400,
  legendary: 600,
  mythic: 1500,
  ancient: 2200,
  celestial: 3000,
  divine: 4500,
};
// Base Ascended stats by rarity, before the +1 per level above level 1.
// Common starts at the requested 70 attack. Every tier rises, with Divine the
// strongest card in the game. Health is well above the same card at stage 3,
// so an Ascended card outlasts stage 3 in battle.
export const ASCEND_ATTACK = {
  common: 70,
  rare: 76,
  epic: 82,
  legendary: 90,
  mythic: 99,
  ancient: 108,
  celestial: 118,
  divine: 130,
};
export const ASCEND_HEALTH = {
  common: 90,
  rare: 100,
  epic: 112,
  legendary: 126,
  mythic: 142,
  ancient: 160,
  celestial: 180,
  divine: 205,
};
export const ASCEND_STATS = Object.fromEntries(
  Object.keys(ASCEND_ATTACK).map((rarity) => [
    rarity,
    { attack: ASCEND_ATTACK[rarity], health: ASCEND_HEALTH[rarity] },
  ]),
);

// Coins to go from level L to level L + 1: cost = base * L.
export const UPGRADE_COST = { common: 15, rare: 20, epic: 30, legendary: 40, mythic: 60, ancient: 90, celestial: 130, divine: 180 };
// Coins for an evolution step (3 copies are also needed).
// Stage 1 -> stage 2:
export const EVOLVE_COST = { common: 80, rare: 120, epic: 200, legendary: 300, mythic: 450, ancient: 700, celestial: 1000, divine: 1500 };
// Stage 2 -> stage 3:
export const EVOLVE_STAGE3_COST = { common: 160, rare: 240, epic: 400, legendary: 600, mythic: 900, ancient: 1400, celestial: 2000, divine: 3000 };
// Coins per target stage.
export const EVOLVE_COSTS = { 2: EVOLVE_COST, 3: EVOLVE_STAGE3_COST };

// Fresh stage 2 and stage 3 names for the 580 normal cards. The four band cards
// and the Sushi card are not here.
export const EVOLVED_NAMES = {
  // Common
  'nibbles-sock-goblin': { 2: 'Wild Colossus', 3: 'Shade Empress' },
  'mochi-moth': { 2: 'Storm Empress', 3: 'Gilded Raptor' },
  'pebble-penguin': { 2: 'Saffron Dryad', 3: 'Aurel Tiger' },
  'burp-frog': { 2: 'Blaze Wolf', 3: 'Glimmer Sylph' },
  'sleepy-snail': { 2: 'Sage Champion', 3: 'Spruce Champion' },
  'bubble-bee': { 2: 'Solar Revenant', 3: 'Twilight Owl' },
  'puddle-duck': { 2: 'Opal Hare', 3: 'Bramble Rhino' },
  'crumb-pigeon': { 2: 'Onyx Fox', 3: 'Sable Rex' },
  'mossy-turtle': { 2: 'Soothe Squid', 3: 'Magma Shark' },
  'dizzy-bat': { 2: 'Spectral Emperor', 3: 'Aurel Snail' },
  'nibble-rabbit': { 2: 'Frost Monarch', 3: 'Thorn Rex' },
  'sandy-hermit': { 2: 'Storm Imp', 3: 'Kelpie Phoenix' },
  'puddle-squid': { 2: 'Tide Pegasus', 3: 'Lucent Raptor' },
  'woolly-sheep': { 2: 'Glacier Pegasus', 3: 'Moon Phantom' },
  'acorn-squirrel': { 2: 'Sage Unicorn', 3: 'Haze Sentinel' },
  'sticky-gecko': { 2: 'Silver Fox', 3: 'Nectar Raven' },
  'peeping-chick': { 2: 'Quartz Tiger', 3: 'Scarlet Spirit' },
  'grumpy-goat': { 2: 'Jasper Emperor', 3: 'Petal Rex' },
  'bubble-goldfish': { 2: 'Crest Lynx', 3: 'Shade Robin' },
  'snoozy-sloth': { 2: 'Ivory Empress', 3: 'Kelpie Pixie' },
  'hop-hop-joey': { 2: 'Thunder Capricorn', 3: 'Glacier Chimera' },
  'muddy-piglet': { 2: 'Willow Empress', 3: 'Moon Colossus' },
  'clucky-hen': { 2: 'Ivory Golem', 3: 'Rune Hare' },
  'bramble-hedgehog': { 2: 'Jade Rex', 3: 'Ember Wyrm' },
  'dust-bunny': { 2: 'Thorn Wyrm', 3: 'Thistle Stag' },
  'lantern-firefly': { 2: 'Sapphire Duchess', 3: 'Lotus Rex' },
  'snow-pup': { 2: 'Crest Sylph', 3: 'Crystal Pixie' },
  'cocoa-mouse': { 2: 'Thistle Ray', 3: 'Twilight Tiger' },
  'moss-froglet': { 2: 'Radiant Pixie', 3: 'Wisp Spirit' },
  'twig-stick-bug': { 2: 'Petal Robin', 3: 'Crystal Eel' },
  'pocket-hamster': { 2: 'Twilight Chimera', 3: 'Obsidian Pixie' },
  'tiny-octo': { 2: 'Lunar Raptor', 3: 'Spectral Champion' },
  'marshmallow-mole': { 2: 'Glimmer Behemoth', 3: 'Dawn Revenant' },
  'puddle-newt': { 2: 'Velvet Owl', 3: 'Willow Wisp' },
  'candy-crab': { 2: 'Lucent Sylph', 3: 'Prism Ray' },
  'sleepy-koala': { 2: 'Gilded Wyvern', 3: 'Spruce Toad' },
  'copper-fish': { 2: 'Flint Owl', 3: 'Rime Bison' },
  'tide-snail': { 2: 'Silver Salamander', 3: 'Lotus Whale' },
  'crystal-ram': { 2: 'Indigo Chimera', 3: 'Jade Drake' },
  'berry-mole': { 2: 'Ash Wren', 3: 'Dune Warden' },
  'starry-crab': { 2: 'Solar Banshee', 3: 'Radiant Gecko' },
  'cloud-toucan': { 2: 'Ivory Titan', 3: 'Thorn Revenant' },
  'thorn-turtle': { 2: 'Zephyr Chimera', 3: 'Hollow Oracle' },
  'dusk-pigeon': { 2: 'Pearl Griffin', 3: 'Verdant Tiger' },
  'thunder-shrimp': { 2: 'Willow Squid', 3: 'Lucent Pegasus' },
  'lunar-moth': { 2: 'Quartz Dino', 3: 'Ember Wolf' },
  'nova-parrot': { 2: 'Rime Revenant', 3: 'Ivory Sovereign' },
  'rain-shrimp': { 2: 'Spruce Sovereign', 3: 'Gale Bison' },
  'onyx-bunny': { 2: 'Wisp Revenant', 3: 'Lucent Leviathan' },
  'clover-gorilla': { 2: 'Mire Crab', 3: 'Spruce Snail' },
  'zephyr-ram': { 2: 'Gloam Robin', 3: 'Nectar Squid' },
  'silver-toad': { 2: 'Ochre Robin', 3: 'Zephyr Lindworm' },
  'rainbow-ferret': { 2: 'Sable Imp', 3: 'Haze Stag' },
  'willow-monkey': { 2: 'Spectral Phantom', 3: 'Prism Heron' },
  'speedy-bee': { 2: 'Violet Robin', 3: 'Rune Newt' },
  'bronze-hedgehog': { 2: 'Thorn Behemoth', 3: 'Haze Lynx' },
  'bramble-squirrel': { 2: 'Haze Behemoth', 3: 'Vesper Robin' },
  'grumpy-snake': { 2: 'Haze Kirin', 3: 'Silver Basilisk' },
  'chalk-sheep': { 2: 'Jasper Dino', 3: 'Crystal Chimera' },
  'acorn-shrimp': { 2: 'Wisp Snail', 3: 'Crystal Warden' },
  'pearl-parrot': { 2: 'Willow Imp', 3: 'Saffron Wyvern' },
  'cocoa-goat': { 2: 'Obsidian Kirin', 3: 'Cinder Wyrm' },
  'pebble-ferret': { 2: 'Scarlet Banshee', 3: 'Amber Heron' },
  'lucky-monkey': { 2: 'Haze Monarch', 3: 'Glimmer Ray' },
  'gentle-elephant': { 2: 'Sun Sovereign', 3: 'Ash Behemoth' },
  'golden-beetle': { 2: 'Cinder Warden', 3: 'Wisp Wyrm' },
  'ink-parrot': { 2: 'Lunar Crane', 3: 'Thistle Herald' },
  'lavender-squirrel': { 2: 'Nectar Falcon', 3: 'Gilded Nymph' },
  'copper-hamster': { 2: 'Sun Crane', 3: 'Storm Baron' },
  'azure-owl': { 2: 'Topaz Guardian', 3: 'Thorn Banshee' },
  'cheery-axolotl': { 2: 'Moss Robin', 3: 'Lunar Crab' },
  'prism-sheep': { 2: 'Verdant Titan', 3: 'Elder Unicorn' },
  'rainbow-fish': { 2: 'Thorn Phantom', 3: 'Dune Golem' },
  'cedar-stag': { 2: 'Dune Kirin', 3: 'Jade Nymph' },
  'sunbeam-parrot': { 2: 'Sapphire Newt', 3: 'Star Newt' },
  'indigo-griffin': { 2: 'Kelpie Squid', 3: 'Rime Sentinel' },
  'lucky-bee': { 2: 'Lotus Wyvern', 3: 'Mire Lynx' },
  'onyx-cobra': { 2: 'Crest Stalker', 3: 'Dawn Crane' },
  'solar-llama': { 2: 'Ochre Phoenix', 3: 'Storm Tiger' },
  'frost-seal': { 2: 'Crest Oracle', 3: 'Radiant Wren' },
  'crimson-piglet': { 2: 'Indigo Fox', 3: 'Zephyr Swan' },
  'azure-gecko': { 2: 'Silver Rhino', 3: 'Nectar Dino' },
  'magma-penguin': { 2: 'Obsidian Griffin', 3: 'Nectar Wolf' },
  'sugar-turtle': { 2: 'Vesper Sylph', 3: 'Topaz Serpent' },
  'bramble-mouse': { 2: 'Aurel Drake', 3: 'Moon Raptor' },
  'clover-mantis': { 2: 'Aurel Nymph', 3: 'Thistle Phoenix' },
  'wild-tortoise': { 2: 'Gilded Empress', 3: 'Amber Chimera' },
  'snow-bunny': { 2: 'Mire Herald', 3: 'Storm Beetle' },
  'cocoa-lizard': { 2: 'Crest Chimera', 3: 'Moon Stag' },
  'maple-bee': { 2: 'Haze Bison', 3: 'Elder Emperor' },
  'storm-unicorn': { 2: 'Prism Squid', 3: 'Vesper Snail' },
  'thorn-lion': { 2: 'Scarlet Owl', 3: 'Zenith Eel' },
  'rainbow-snail': { 2: 'Elder Sprite', 3: 'Soothe Imp' },
  'jade-serpent': { 2: 'Velvet Rhino', 3: 'Lotus Sovereign' },
  'dreamy-snail': { 2: 'Zephyr Fox', 3: 'Pearl Otter' },
  'breezy-fish': { 2: 'Twilight Wisp', 3: 'Dusk Phoenix' },
  'dawn-fox': { 2: 'Solar Wyrm', 3: 'Indigo Empress' },
  'ink-kraken': { 2: 'Gilded Ray', 3: 'Jade Rhino' },
  'sneaky-zebra': { 2: 'Noble Beetle', 3: 'Ochre Pixie' },
  'wild-flamingo': { 2: 'Gale Snail', 3: 'Prism Colossus' },
  'jade-sheep': { 2: 'Lotus Hydra', 3: 'Moon Wisp' },
  'mossy-axolotl': { 2: 'Noble Wyrm', 3: 'Spruce Lizard' },
  'magma-angler': { 2: 'Solar Pixie', 3: 'Scarlet Revenant' },
  'berry-angler': { 2: 'Kelpie Herald', 3: 'Twilight Crab' },
  'glacier-kraken': { 2: 'Quartz Keeper', 3: 'Magma Eel' },
  'orchard-llama': { 2: 'Twilight Lindworm', 3: 'Lucent Shark' },
  'spooky-snake': { 2: 'Elder Fiend', 3: 'Tide Wren' },
  'clover-puppy': { 2: 'Ember Kraken', 3: 'Prism Dryad' },
  'speedy-sloth': { 2: 'Opal Duchess', 3: 'Cinder Lindworm' },
  'dizzy-cobra': { 2: 'Rime Kirin', 3: 'Umber Otter' },
  'spooky-puppy': { 2: 'Frost Basilisk', 3: 'Lunar Sylph' },
  'nova-whale': { 2: 'Lucent Tiger', 3: 'Crystal Lynx' },
  'orchard-worm': { 2: 'Lotus Ray', 3: 'Glacier Eel' },
  'sunbeam-tortoise': { 2: 'Star Chimera', 3: 'Velvet Leviathan' },
  'berry-gecko': { 2: 'Twilight Emperor', 3: 'Violet Heron' },
  'silly-panda': { 2: 'Blaze Lindworm', 3: 'Hollow Pixie' },
  'sleepy-unicorn': { 2: 'Ochre Hydra', 3: 'Verdant Owl' },
  'shadow-axolotl': { 2: 'Topaz Empress', 3: 'Umber Colossus' },
  'comet-bunny': { 2: 'Nectar Salamander', 3: 'Sapphire Baron' },
  'reef-crab': { 2: 'Lucent Wren', 3: 'Ember Phoenix' },
  'bramble-phoenix': { 2: 'Storm Hare', 3: 'Umber Pegasus' },
  'honey-fox': { 2: 'Jade Owl', 3: 'Saffron Heron' },
  'zephyr-hedgehog': { 2: 'Quartz Rhino', 3: 'Aurel Bison' },
  'prism-puppy': { 2: 'Twilight Raven', 3: 'Sun Wyvern' },
  'moonlit-serpent': { 2: 'Elder Kraken', 3: 'Nectar Whale' },
  'sunbeam-piglet': { 2: 'Dusk Basilisk', 3: 'Moss Lynx' },
  'dizzy-moth': { 2: 'Willow Dino', 3: 'Zenith Kirin' },
  'crimson-flamingo': { 2: 'Obsidian Sprite', 3: 'Kelpie Champion' },
  'crimson-turtle': { 2: 'Saffron Toad', 3: 'Jasper Spirit' },
  'ember-otter': { 2: 'Topaz Lindworm', 3: 'Moss Wolf' },
  'dusk-parrot': { 2: 'Hollow Snail', 3: 'Soothe Pegasus' },
  'solar-dragon': { 2: 'Zenith Sprite', 3: 'Moss Warden' },
  'solar-duck': { 2: 'Dusk Nymph', 3: 'Spruce Phoenix' },
  'cocoa-rhino': { 2: 'Velvet Stalker', 3: 'Cinder Dino' },
  'ocean-puppy': { 2: 'Lotus Baron', 3: 'Haze Otter' },
  'mango-snake': { 2: 'Indigo Owl', 3: 'Crystal Guardian' },
  'aurora-tapir': { 2: 'Glimmer Hare', 3: 'Elder Raptor' },
  'scarlet-toucan': { 2: 'Silver Whale', 3: 'Dusk Eel' },
  'lantern-corgi': { 2: 'Indigo Guardian', 3: 'Magma Drake' },
  'bubble-corgi': { 2: 'Bramble Wyrm', 3: 'Willow Fiend' },
  'jungle-angler': { 2: 'Bramble Dino', 3: 'Nectar Gecko' },
  'ink-kiwi': { 2: 'Onyx Golem', 3: 'Rune Rex' },
  'thunder-wolf': { 2: 'Ivory Stag', 3: 'Twilight Titan' },
  'prism-gorilla': { 2: 'Ember Ray', 3: 'Spruce Tiger' },
  'cocoa-frog': { 2: 'Fern Mammoth', 3: 'Lotus Unicorn' },
  'breezy-hamster': { 2: 'Lucent Squid', 3: 'Fern Sprite' },
  'lantern-octopus': { 2: 'Violet Beetle', 3: 'Lunar Wisp' },
  'frostbite-toucan': { 2: 'Lotus Snail', 3: 'Hollow Raptor' },
  'moonlit-mouse': { 2: 'Glimmer Crab', 3: 'Ember Bison' },
  'crystal-badger': { 2: 'Willow Baron', 3: 'Obsidian Heron' },
  'magma-cobra': { 2: 'Thistle Drake', 3: 'Dune Griffin' },
  'reef-badger': { 2: 'Thistle Rex', 3: 'Quartz Snail' },
  'dawn-serpent': { 2: 'Tide Moose', 3: 'Obsidian Gecko' },
  'frostbite-tapir': { 2: 'Gale Newt', 3: 'Ochre Moose' },
  'rain-hedgehog': { 2: 'Tide Spirit', 3: 'Amber Dryad' },
  'starry-ram': { 2: 'Spectral Bison', 3: 'Onyx Titan' },
  'peach-duck': { 2: 'Radiant Stag', 3: 'Ochre Colossus' },
  'mossy-duck': { 2: 'Noble Spirit', 3: 'Lucent Fiend' },
  'sugar-piglet': { 2: 'Crest Guardian', 3: 'Topaz Wren' },
  'frost-goat': { 2: 'Zephyr Mammoth', 3: 'Glimmer Dryad' },
  'willow-bee': { 2: 'Moon Chimera', 3: 'Onyx Toad' },
  'silly-lion': { 2: 'Sage Mammoth', 3: 'Moss Wyvern' },
  'jungle-mole': { 2: 'Crystal Lizard', 3: 'Sable Fiend' },
  'aurora-bunny': { 2: 'Soothe Beetle', 3: 'Zephyr Oracle' },
  'shadow-kraken': { 2: 'Rose Nymph', 3: 'Radiant Herald' },
  'lantern-frog': { 2: 'Soothe Salamander', 3: 'Sapphire Stag' },
  'giant-octopus': { 2: 'Sable Falcon', 3: 'Moon Revenant' },
  'clover-otter': { 2: 'Storm Drake', 3: 'Velvet Crab' },
  'peach-axolotl': { 2: 'Violet Fiend', 3: 'Soothe Falcon' },
  'pebble-snail': { 2: 'Nectar Ray', 3: 'Willow Griffin' },
  'jade-elephant': { 2: 'Ember Drake', 3: 'Twilight Wren' },
  'onyx-penguin': { 2: 'Rune Wren', 3: 'Zephyr Champion' },
  'mist-camel': { 2: 'Velvet Chimera', 3: 'Frost Baron' },
  'azure-cobra': { 2: 'Twilight Kraken', 3: 'Kelpie Keeper' },
  'reef-ram': { 2: 'Dawn Stalker', 3: 'Zephyr Moose' },
  'thunder-bat': { 2: 'Zenith Fiend', 3: 'Moon Bison' },
  'pearl-whale': { 2: 'Tide Moth', 3: 'Solar Imp' },
  'snow-penguin': { 2: 'Sable Moose', 3: 'Elder Falcon' },
  'azure-possum': { 2: 'Moss Wyrm', 3: 'Cinder Titan' },
  'comet-koala': { 2: 'Storm Squid', 3: 'Prism Stag' },
  // Rare
  'crumpet-corgi': { 2: 'Shade Lynx', 3: 'Radiant Mammoth' },
  'sir-waffles': { 2: 'Thistle Bison', 3: 'Frost Nymph' },
  'gremlin-toaster': { 2: 'Dune Sylph', 3: 'Lotus Tiger' },
  'spaghetti-cat': { 2: 'Opal Dino', 3: 'Umber Shark' },
  'blobfish-baron': { 2: 'Lotus Robin', 3: 'Flint Leviathan' },
  'ember-fox': { 2: 'Nectar Imp', 3: 'Scarlet Falcon' },
  'frost-ferret': { 2: 'Jasper Sentinel', 3: 'Kelpie Revenant' },
  'cactus-cowboy': { 2: 'Moon Sentinel', 3: 'Rose Whale' },
  'lava-llama': { 2: 'Onyx Unicorn', 3: 'Lucent Golem' },
  'storm-jellyfish': { 2: 'Sun Keeper', 3: 'Vesper Wren' },
  'mango-monkey': { 2: 'Lotus Shark', 3: 'Nectar Snail' },
  'disco-worm': { 2: 'Velvet Serpent', 3: 'Willow Kraken' },
  'knight-owl': { 2: 'Petal Baron', 3: 'Indigo Whale' },
  'pirate-parrot': { 2: 'Zephyr Warden', 3: 'Gale Sprite' },
  'ninja-noodle': { 2: 'Noble Moth', 3: 'Amber Dragon' },
  'bamboo-panda': { 2: 'Violet Sprite', 3: 'Crystal Ray' },
  'cannon-shrimp': { 2: 'Storm Bison', 3: 'Noble Oracle' },
  'magnet-mouse': { 2: 'Mire Dino', 3: 'Coral Lizard' },
  'boulder-badger': { 2: 'Jasper Dragon', 3: 'Bramble Basilisk' },
  'salsa-snake': { 2: 'Prism Griffin', 3: 'Gilded Hare' },
  'bubblegum-yeti': { 2: 'Twilight Hydra', 3: 'Storm Phoenix' },
  'trumpet-elephant': { 2: 'Ivory Rhino', 3: 'Topaz Falcon' },
  'coconut-crab': { 2: 'Moss Chimera', 3: 'Solar Eel' },
  'zigzag-zebra': { 2: 'Ember Sylph', 3: 'Hollow Banshee' },
  'potion-possum': { 2: 'Shade Moose', 3: 'Nectar Kraken' },
  'rocket-raccoon': { 2: 'Spectral Eel', 3: 'Onyx Revenant' },
  'sushi-seal': { 2: 'Quartz Basilisk', 3: 'Cinder Sylph' },
  'tornado-toucan': { 2: 'Nectar Golem', 3: 'Ochre Herald' },
  'honey-badger': { 2: 'Velvet Whale', 3: 'Silver Squid' },
  'lantern-lizard': { 2: 'Rime Herald', 3: 'Magma Empress' },
  'magma-gecko': { 2: 'Indigo Titan', 3: 'Gale Toad' },
  'clover-kitty': { 2: 'Dawn Emperor', 3: 'Fern Revenant' },
  'petal-pigeon': { 2: 'Rose Beetle', 3: 'Glacier Wisp' },
  'sleepy-bat': { 2: 'Mire Monarch', 3: 'Spectral Salamander' },
  'mossy-worm': { 2: 'Jade Lindworm', 3: 'Onyx Whale' },
  'sunbeam-whale': { 2: 'Gilded Emperor', 3: 'Zephyr Ray' },
  'zephyr-wolf': { 2: 'Onyx Duchess', 3: 'Petal Drake' },
  'dreamy-goat': { 2: 'Storm Oracle', 3: 'Zephyr Hydra' },
  'violet-llama': { 2: 'Zephyr Otter', 3: 'Willow Herald' },
  'opal-chick': { 2: 'Fern Hare', 3: 'Dawn Pixie' },
  'giant-toucan': { 2: 'Lunar Drake', 3: 'Opal Golem' },
  'silver-hamster': { 2: 'Prism Dino', 3: 'Saffron Sovereign' },
  'silly-flamingo': { 2: 'Coral Duchess', 3: 'Sun Champion' },
  'moonlit-sheep': { 2: 'Sage Kraken', 3: 'Spectral Herald' },
  'dawn-sheep': { 2: 'Glimmer Nymph', 3: 'Aurel Sprite' },
  'cocoa-corgi': { 2: 'Glimmer Duchess', 3: 'Blaze Eel' },
  'coral-stag': { 2: 'Storm Wolf', 3: 'Umber Eel' },
  'frostbite-octopus': { 2: 'Glimmer Sprite', 3: 'Soothe Moth' },
  'grumpy-squid': { 2: 'Glacier Heron', 3: 'Amber Mammoth' },
  'cheery-worm': { 2: 'Dawn Colossus', 3: 'Kelpie Newt' },
  'cheery-duck': { 2: 'Prism Behemoth', 3: 'Coral Keeper' },
  'speedy-monkey': { 2: 'Cinder Keeper', 3: 'Willow Oracle' },
  'dune-unicorn': { 2: 'Kelpie Wren', 3: 'Thistle Lindworm' },
  'cloud-tapir': { 2: 'Lunar Sprite', 3: 'Twilight Wolf' },
  'coral-griffin': { 2: 'Prism Beetle', 3: 'Prism Wisp' },
  'wild-piglet': { 2: 'Glimmer Spirit', 3: 'Dune Colossus' },
  'nova-pigeon': { 2: 'Spectral Robin', 3: 'Glacier Salamander' },
  'prism-mantis': { 2: 'Noble Imp', 3: 'Flint Snail' },
  'brave-goat': { 2: 'Verdant Rhino', 3: 'Haze Falcon' },
  'spooky-kitty': { 2: 'Spectral Unicorn', 3: 'Indigo Pegasus' },
  'violet-sloth': { 2: 'Glimmer Moose', 3: 'Sun Monarch' },
  'jungle-moth': { 2: 'Zenith Rhino', 3: 'Aurel Guardian' },
  'velvet-golem': { 2: 'Quartz Empress', 3: 'Storm Crab' },
  'ink-joey': { 2: 'Ochre Spirit', 3: 'Opal Warden' },
  'amber-shrimp': { 2: 'Willow Gecko', 3: 'Ivory Dryad' },
  'aurora-penguin': { 2: 'Saffron Crab', 3: 'Amber Fox' },
  'wild-whale': { 2: 'Crest Pegasus', 3: 'Zephyr Sentinel' },
  'dreamy-lizard': { 2: 'Storm Sprite', 3: 'Topaz Basilisk' },
  'starry-hedgehog': { 2: 'Coral Spirit', 3: 'Moon Owl' },
  'indigo-stag': { 2: 'Radiant Whale', 3: 'Verdant Chimera' },
  'brave-corgi': { 2: 'Rose Sprite', 3: 'Scarlet Crab' },
  'petal-kiwi': { 2: 'Bramble Sprite', 3: 'Sage Sprite' },
  'mossy-joey': { 2: 'Fern Lynx', 3: 'Aurel Oracle' },
  'copper-golem': { 2: 'Haze Kraken', 3: 'Mire Newt' },
  'tide-seal': { 2: 'Jasper Herald', 3: 'Magma Pixie' },
  'petal-kraken': { 2: 'Violet Lizard', 3: 'Frost Chimera' },
  'orchard-duck': { 2: 'Wisp Emperor', 3: 'Crystal Imp' },
  'speedy-toad': { 2: 'Elder Kirin', 3: 'Cinder Moose' },
  'tiny-badger': { 2: 'Thorn Guardian', 3: 'Hollow Dryad' },
  'lunar-zebra': { 2: 'Ochre Stalker', 3: 'Thistle Stalker' },
  'gentle-phoenix': { 2: 'Wild Wolf', 3: 'Sun Phantom' },
  'lavender-moth': { 2: 'Aurel Otter', 3: 'Coral Dryad' },
  'berry-cobra': { 2: 'Opal Whale', 3: 'Gloam Shark' },
  'amber-wolf': { 2: 'Gale Serpent', 3: 'Tide Lynx' },
  'dusk-piglet': { 2: 'Willow Owl', 3: 'Violet Griffin' },
  'dreamy-ferret': { 2: 'Wild Monarch', 3: 'Lunar Emperor' },
  'honey-phoenix': { 2: 'Pearl Snail', 3: 'Dune Lizard' },
  'bubble-octopus': { 2: 'Spruce Lynx', 3: 'Thorn Sylph' },
  'jade-gorilla': { 2: 'Ember Spirit', 3: 'Umber Emperor' },
  'dawn-elephant': { 2: 'Silver Behemoth', 3: 'Zenith Hydra' },
  'sneaky-beetle': { 2: 'Star Stalker', 3: 'Saffron Revenant' },
  'thunder-pelican': { 2: 'Quartz Fox', 3: 'Nectar Serpent' },
  'cloud-chick': { 2: 'Ivory Champion', 3: 'Amber Tiger' },
  'silly-turtle': { 2: 'Aurel Empress', 3: 'Scarlet Colossus' },
  'sunbeam-pigeon': { 2: 'Thistle Empress', 3: 'Frost Lynx' },
  'gentle-serpent': { 2: 'Wisp Rex', 3: 'Sage Baron' },
  'willow-toad': { 2: 'Zenith Pegasus', 3: 'Blaze Rhino' },
  'golden-serpent': { 2: 'Thorn Moose', 3: 'Amber Sphinx' },
  'cheery-llama': { 2: 'Willow Sovereign', 3: 'Cinder Revenant' },
  'sugar-flamingo': { 2: 'Thistle Swan', 3: 'Willow Eel' },
  'mint-panda': { 2: 'Spectral Wisp', 3: 'Soothe Raven' },
  'grumpy-griffin': { 2: 'Rime Keeper', 3: 'Sun Emperor' },
  'copper-ferret': { 2: 'Magma Nymph', 3: 'Thistle Wisp' },
  'spooky-otter': { 2: 'Dusk Empress', 3: 'Opal Imp' },
  'lunar-mole': { 2: 'Solar Kirin', 3: 'Mire Imp' },
  'honey-beetle': { 2: 'Moss Rex', 3: 'Obsidian Sylph' },
  'storm-lion': { 2: 'Thorn Ray', 3: 'Sapphire Wolf' },
  'tiny-firefly': { 2: 'Moss Leviathan', 3: 'Dune Oracle' },
  'cedar-badger': { 2: 'Solar Shark', 3: 'Hollow Moth' },
  'amber-bat': { 2: 'Haze Raptor', 3: 'Lotus Lizard' },
  'mint-lion': { 2: 'Hollow Owl', 3: 'Fern Raven' },
  'nova-kiwi': { 2: 'Cinder Salamander', 3: 'Nectar Lynx' },
  'mango-squid': { 2: 'Saffron Unicorn', 3: 'Rime Moose' },
  'dune-hen': { 2: 'Rime Pegasus', 3: 'Zephyr Golem' },
  'bubble-toucan': { 2: 'Shade Herald', 3: 'Star Heron' },
  'acorn-bat': { 2: 'Ember Titan', 3: 'Glimmer Monarch' },
  'mist-hamster': { 2: 'Wild Fox', 3: 'Onyx Salamander' },
  'aurora-possum': { 2: 'Silver Tiger', 3: 'Zephyr Raven' },
  'spooky-gorilla': { 2: 'Glacier Golem', 3: 'Shade Dino' },
  'thorn-panda': { 2: 'Vesper Behemoth', 3: 'Lotus Otter' },
  'chalk-gorilla': { 2: 'Blaze Nymph', 3: 'Gale Robin' },
  'violet-dragon': { 2: 'Willow Duchess', 3: 'Wisp Toad' },
  'glacier-worm': { 2: 'Frost Gecko', 3: 'Prism Swan' },
  'snow-possum': { 2: 'Quartz Bison', 3: 'Willow Emperor' },
  'dizzy-mole': { 2: 'Rime Newt', 3: 'Sage Whale' },
  'cedar-ram': { 2: 'Ash Raven', 3: 'Sage Herald' },
  'golden-fox': { 2: 'Ochre Tiger', 3: 'Thistle Colossus' },
  'velvet-ferret': { 2: 'Indigo Hare', 3: 'Quartz Raven' },
  'ocean-squid': { 2: 'Rime Heron', 3: 'Lunar Serpent' },
  'tide-goat': { 2: 'Sapphire Pegasus', 3: 'Scarlet Swan' },
  'honey-squirrel': { 2: 'Blaze Serpent', 3: 'Dawn Guardian' },
  'acorn-unicorn': { 2: 'Thorn Kraken', 3: 'Flint Sentinel' },
  'cedar-crab': { 2: 'Wild Kraken', 3: 'Ochre Gecko' },
  'cloud-bunny': { 2: 'Prism Keeper', 3: 'Sable Empress' },
  'comet-tapir': { 2: 'Ash Bison', 3: 'Crystal Dragon' },
  'coral-firefly': { 2: 'Magma Fiend', 3: 'Radiant Lizard' },
  'pearl-pigeon': { 2: 'Dusk Sentinel', 3: 'Verdant Dino' },
  'maple-camel': { 2: 'Noble Wisp', 3: 'Lucent Ray' },
  'crystal-crab': { 2: 'Rime Shark', 3: 'Vesper Golem' },
  'crystal-hedgehog': { 2: 'Quartz Gecko', 3: 'Wild Raven' },
  'peach-worm': { 2: 'Frost Phantom', 3: 'Solar Robin' },
  'amber-unicorn': { 2: 'Jade Emperor', 3: 'Ash Newt' },
  'golden-phoenix': { 2: 'Moon Sovereign', 3: 'Verdant Lindworm' },
  'lucky-fish': { 2: 'Moon Whale', 3: 'Nectar Beetle' },
  'ember-boar': { 2: 'Jasper Pixie', 3: 'Ochre Basilisk' },
  'sugar-tortoise': { 2: 'Storm Mammoth', 3: 'Verdant Drake' },
  'scarlet-corgi': { 2: 'Onyx Fiend', 3: 'Solar Fox' },
  'acorn-pelican': { 2: 'Scarlet Salamander', 3: 'Velvet Wyvern' },
  'lantern-rhino': { 2: 'Silver Newt', 3: 'Rose Wren' },
  'mist-golem': { 2: 'Topaz Owl', 3: 'Verdant Pegasus' },
  // Epic
  'thunder-hamster': { 2: 'Pearl Empress', 3: 'Jasper Griffin' },
  'capsule-dragon': { 2: 'Ember Phantom', 3: 'Coral Nymph' },
  'ghost-pickle': { 2: 'Mire Griffin', 3: 'Wisp Hydra' },
  'cuddle-kraken': { 2: 'Saffron Basilisk', 3: 'Fern Empress' },
  'volcano-tortoise': { 2: 'Saffron Monarch', 3: 'Ash Phantom' },
  'ice-queen-owl': { 2: 'Jasper Ray', 3: 'Sun Gecko' },
  'storm-dragon': { 2: 'Willow Drake', 3: 'Wisp Newt' },
  'crystal-unicorn': { 2: 'Ember Behemoth', 3: 'Magma Sovereign' },
  'shadow-panther': { 2: 'Rime Banshee', 3: 'Ochre Otter' },
  'golden-griffin': { 2: 'Gilded Revenant', 3: 'Zenith Kraken' },
  'mecha-gorilla': { 2: 'Jade Robin', 3: 'Scarlet Rhino' },
  'coral-leviathan': { 2: 'Sage Wyvern', 3: 'Ember Monarch' },
  'sandworm-sultan': { 2: 'Jade Eel', 3: 'Rose Dino' },
  'plasma-phoenix': { 2: 'Spruce Imp', 3: 'Moon Crane' },
  'mushroom-monarch': { 2: 'Spectral Toad', 3: 'Amber Duchess' },
  'comet-cheetah': { 2: 'Zenith Griffin', 3: 'Moon Tiger' },
  'deep-sea-angler': { 2: 'Ochre Whale', 3: 'Opal Ray' },
  'clockwork-crab': { 2: 'Radiant Owl', 3: 'Quartz Dryad' },
  'dream-tapir': { 2: 'Scarlet Wyvern', 3: 'Wild Hare' },
  'thunder-rhino': { 2: 'Nectar Nymph', 3: 'Lucent Wisp' },
  'frost-golem': { 2: 'Fern Serpent', 3: 'Spectral Drake' },
  'toxic-toad': { 2: 'Soothe Warden', 3: 'Gloam Raven' },
  'ember-kitty': { 2: 'Sun Empress', 3: 'Shade Unicorn' },
  'storm-hen': { 2: 'Jasper Fox', 3: 'Verdant Warden' },
  'honey-mouse': { 2: 'Dawn Phantom', 3: 'Wisp Unicorn' },
  'sugar-panda': { 2: 'Crest Fox', 3: 'Spruce Wyvern' },
  'grumpy-boar': { 2: 'Jade Warden', 3: 'Moss Oracle' },
  'gentle-mouse': { 2: 'Crystal Robin', 3: 'Hollow Wolf' },
  'reef-stag': { 2: 'Magma Dragon', 3: 'Flint Keeper' },
  'mint-turtle': { 2: 'Sage Bison', 3: 'Gloam Champion' },
  'ocean-kitty': { 2: 'Quartz Falcon', 3: 'Hollow Lynx' },
  'dune-lion': { 2: 'Noble Dino', 3: 'Silver Stalker' },
  'lavender-beetle': { 2: 'Rose Gecko', 3: 'Indigo Sentinel' },
  'glacier-axolotl': { 2: 'Frost Sylph', 3: 'Gloam Sprite' },
  'storm-turtle': { 2: 'Shade Raptor', 3: 'Onyx Nymph' },
  'thorn-flamingo': { 2: 'Tide Duchess', 3: 'Umber Crab' },
  'giant-chick': { 2: 'Frost Salamander', 3: 'Shade Rex' },
  'magma-possum': { 2: 'Verdant Griffin', 3: 'Frost Lindworm' },
  'azure-mole': { 2: 'Silver Raven', 3: 'Willow Crane' },
  'bramble-beetle': { 2: 'Haze Fox', 3: 'Quartz Squid' },
  'sneaky-moth': { 2: 'Elder Nymph', 3: 'Blaze Behemoth' },
  'indigo-firefly': { 2: 'Elder Lindworm', 3: 'Amber Phoenix' },
  'cheery-dragon': { 2: 'Sun Duchess', 3: 'Opal Behemoth' },
  'giant-frog': { 2: 'Dusk Raven', 3: 'Dusk Owl' },
  'chalk-mantis': { 2: 'Storm Dino', 3: 'Onyx Lindworm' },
  'shadow-kiwi': { 2: 'Noble Titan', 3: 'Petal Wyvern' },
  'nova-kraken': { 2: 'Magma Behemoth', 3: 'Crystal Crane' },
  'mango-griffin': { 2: 'Gloam Pixie', 3: 'Spectral Stag' },
  'lucky-hamster': { 2: 'Wisp Otter', 3: 'Blaze Beetle' },
  'meadow-firefly': { 2: 'Shade Whale', 3: 'Dune Lindworm' },
  'rainbow-golem': { 2: 'Haze Dryad', 3: 'Ember Oracle' },
  'frostbite-chick': { 2: 'Haze Ray', 3: 'Gale Wolf' },
  'bronze-shrimp': { 2: 'Dusk Titan', 3: 'Crest Tiger' },
  'mango-kitty': { 2: 'Soothe Behemoth', 3: 'Rune Chimera' },
  'scarlet-frog': { 2: 'Hollow Chimera', 3: 'Obsidian Toad' },
  'orchard-dragon': { 2: 'Rune Swan', 3: 'Jasper Unicorn' },
  'solar-sloth': { 2: 'Glacier Crane', 3: 'Obsidian Wyrm' },
  'sneaky-squirrel': { 2: 'Jasper Moth', 3: 'Topaz Sylph' },
  'glacier-joey': { 2: 'Vesper Stag', 3: 'Fern Eel' },
  'meadow-squid': { 2: 'Velvet Titan', 3: 'Umber Sentinel' },
  'chalk-puppy': { 2: 'Spruce Raven', 3: 'Sun Serpent' },
  'bubble-rhino': { 2: 'Glacier Wyvern', 3: 'Moon Drake' },
  'crystal-panther': { 2: 'Gale Owl', 3: 'Umber Spirit' },
  'jungle-zebra': { 2: 'Twilight Toad', 3: 'Twilight Guardian' },
  'chalk-otter': { 2: 'Rune Baron', 3: 'Storm Wisp' },
  'acorn-hen': { 2: 'Fern Unicorn', 3: 'Rose Guardian' },
  'meadow-boar': { 2: 'Glimmer Hydra', 3: 'Umber Lynx' },
  'prism-elephant': { 2: 'Gale Sentinel', 3: 'Quartz Kirin' },
  'lavender-zebra': { 2: 'Scarlet Phoenix', 3: 'Ash Crane' },
  'opal-bunny': { 2: 'Tide Champion', 3: 'Amber Basilisk' },
  'copper-snail': { 2: 'Zephyr Guardian', 3: 'Rune Moth' },
  'berry-owl': { 2: 'Wisp Sprite', 3: 'Aurel Golem' },
  'tiny-crab': { 2: 'Zenith Baron', 3: 'Hollow Whale' },
  'zephyr-panther': { 2: 'Moon Fox', 3: 'Rune Wyvern' },
  'ocean-snake': { 2: 'Ochre Guardian', 3: 'Blaze Hare' },
  'silver-bee': { 2: 'Onyx Rhino', 3: 'Twilight Stalker' },
  'pebble-golem': { 2: 'Silver Serpent', 3: 'Thorn Heron' },
  'snow-gecko': { 2: 'Gloam Imp', 3: 'Wild Serpent' },
  'gentle-fox': { 2: 'Haze Rex', 3: 'Gilded Leviathan' },
  'mint-hen': { 2: 'Onyx Colossus', 3: 'Magma Titan' },
  'dreamy-seal': { 2: 'Onyx Champion', 3: 'Thorn Keeper' },
  'cedar-panther': { 2: 'Soothe Griffin', 3: 'Onyx Falcon' },
  'orchard-sloth': { 2: 'Tide Nymph', 3: 'Opal Lynx' },
  'bubble-frog': { 2: 'Willow Stalker', 3: 'Jasper Baron' },
  'dizzy-owl': { 2: 'Star Rhino', 3: 'Rose Golem' },
  'opal-koala': { 2: 'Fern Chimera', 3: 'Dusk Golem' },
  'willow-sloth': { 2: 'Dune Keeper', 3: 'Gloam Crane' },
  'lucky-camel': { 2: 'Aurel Wisp', 3: 'Wisp Owl' },
  'comet-penguin': { 2: 'Wild Heron', 3: 'Fern Dryad' },
  'bronze-bat': { 2: 'Solar Monarch', 3: 'Rose Champion' },
  'ember-snake': { 2: 'Indigo Phantom', 3: 'Fern Beetle' },
  'storm-panda': { 2: 'Blaze Wren', 3: 'Vesper Empress' },
  'dawn-mantis': { 2: 'Gale Empress', 3: 'Violet Guardian' },
  'ink-pigeon': { 2: 'Storm Moth', 3: 'Moon Kraken' },
  'peach-llama': { 2: 'Noble Shark', 3: 'Ash Dragon' },
  'brave-frog': { 2: 'Spectral Otter', 3: 'Jade Hydra' },
  'velvet-snail': { 2: 'Hollow Keeper', 3: 'Prism Lindworm' },
  'cloud-koala': { 2: 'Sun Bison', 3: 'Cinder Colossus' },
  'brave-rhino': { 2: 'Ember Leviathan', 3: 'Amber Champion' },
  'ember-squid': { 2: 'Noble Sylph', 3: 'Tide Emperor' },
  'bramble-zebra': { 2: 'Noble Drake', 3: 'Solar Stag' },
  'rain-wolf': { 2: 'Rose Dryad', 3: 'Quartz Serpent' },
  'dusk-whale': { 2: 'Dune Shark', 3: 'Rose Empress' },
  'petal-joey': { 2: 'Amber Sovereign', 3: 'Umber Mammoth' },
  'azure-angler': { 2: 'Gilded Mammoth', 3: 'Velvet Newt' },
  'aurora-koala': { 2: 'Amber Squid', 3: 'Elder Pixie' },
  'scarlet-chick': { 2: 'Moss Salamander', 3: 'Rose Drake' },
  'bronze-wolf': { 2: 'Violet Lindworm', 3: 'Gloam Whale' },
  'onyx-gecko': { 2: 'Flint Chimera', 3: 'Star Phoenix' },
  'maple-toad': { 2: 'Shade Stag', 3: 'Bramble Crane' },
  // Legendary
  'orbit-otter': { 2: 'Crystal Sovereign', 3: 'Velvet Tiger' },
  'rainbow-axolotl': { 2: 'Glimmer Bison', 3: 'Mire Colossus' },
  'king-gummy': { 2: 'Ochre Crab', 3: 'Moss Crane' },
  'star-whale': { 2: 'Saffron Snail', 3: 'Sun Newt' },
  'solar-lion': { 2: 'Amber Eel', 3: 'Hollow Rhino' },
  'lunar-wolf': { 2: 'Solar Titan', 3: 'Star Lizard' },
  'elder-phoenix': { 2: 'Flint Squid', 3: 'Sable Raven' },
  'abyss-dragon': { 2: 'Dune Imp', 3: 'Flint Revenant' },
  'world-turtle': { 2: 'Saffron Dragon', 3: 'Topaz Unicorn' },
  'celestial-stag': { 2: 'Gale Wyrm', 3: 'Lotus Raptor' },
  'chaos-kitty': { 2: 'Sage Pegasus', 3: 'Wisp Dragon' },
  'aurora-serpent': { 2: 'Ochre Titan', 3: 'Violet Phantom' },
  'ocean-otter': { 2: 'Umber Sylph', 3: 'Cinder Wren' },
  'bramble-fox': { 2: 'Prism Drake', 3: 'Hollow Rex' },
  'rain-panther': { 2: 'Aurel Crane', 3: 'Onyx Shark' },
  'dizzy-angler': { 2: 'Glimmer Serpent', 3: 'Kelpie Wisp' },
  'silver-monkey': { 2: 'Ember Owl', 3: 'Glacier Keeper' },
  'amber-pelican': { 2: 'Wisp Stalker', 3: 'Opal Snail' },
  'sneaky-phoenix': { 2: 'Flint Champion', 3: 'Obsidian Moose' },
  'tide-lizard': { 2: 'Topaz Beetle', 3: 'Thorn Fox' },
  'crimson-tortoise': { 2: 'Shade Crane', 3: 'Dawn Herald' },
  'grumpy-firefly': { 2: 'Pearl Dryad', 3: 'Umber Phantom' },
  'violet-toad': { 2: 'Indigo Banshee', 3: 'Haze Owl' },
  'pearl-kiwi': { 2: 'Velvet Fox', 3: 'Tide Behemoth' },
  'opal-tapir': { 2: 'Gloam Dragon', 3: 'Prism Whale' },
  'onyx-possum': { 2: 'Sun Banshee', 3: 'Coral Sovereign' },
  'maple-monkey': { 2: 'Willow Spirit', 3: 'Aurel Phoenix' },
  'thorn-tortoise': { 2: 'Radiant Crane', 3: 'Kelpie Pegasus' },
  'silver-camel': { 2: 'Coral Dino', 3: 'Haze Basilisk' },
  'shadow-joey': { 2: 'Thistle Nymph', 3: 'Thorn Wren' },
  'indigo-badger': { 2: 'Quartz Guardian', 3: 'Frost Wyrm' },
  'velvet-seal': { 2: 'Violet Serpent', 3: 'Jade Behemoth' },
  'meadow-griffin': { 2: 'Scarlet Snail', 3: 'Sun Sentinel' },
  'mango-boar': { 2: 'Wild Beetle', 3: 'Blaze Griffin' },
  'frost-lizard': { 2: 'Tide Raptor', 3: 'Topaz Moth' },
  'scarlet-octopus': { 2: 'Bramble Wisp', 3: 'Thistle Dragon' },
  'moonlit-elephant': { 2: 'Moss Otter', 3: 'Fern Owl' },
  'starry-panther': { 2: 'Violet Rex', 3: 'Gilded Pixie' },
  'sleepy-hen': { 2: 'Dusk Lynx', 3: 'Gilded Behemoth' },
  'pebble-lizard': { 2: 'Saffron Stalker', 3: 'Storm Salamander' },
  'jade-mantis': { 2: 'Gilded Herald', 3: 'Velvet Wren' },
  'coral-boar': { 2: 'Magma Monarch', 3: 'Solar Leviathan' },
  'breezy-bee': { 2: 'Tide Stalker', 3: 'Elder Moose' },
  'lunar-squirrel': { 2: 'Fern Warden', 3: 'Mire Raptor' },
  'snow-koala': { 2: 'Zenith Chimera', 3: 'Ash Snail' },
  'lunar-owl': { 2: 'Topaz Otter', 3: 'Flint Dryad' },
  'glacier-duck': { 2: 'Dune Chimera', 3: 'Glimmer Titan' },
  'sleepy-pelican': { 2: 'Fern Sentinel', 3: 'Shade Owl' },
  'speedy-dragon': { 2: 'Wisp Falcon', 3: 'Indigo Moose' },
  'breezy-camel': { 2: 'Cinder Guardian', 3: 'Ivory Rex' },
  'tiny-stag': { 2: 'Soothe Wisp', 3: 'Aurel Spirit' },
  'jungle-owl': { 2: 'Jade Lizard', 3: 'Glimmer Eel' },
  'pebble-seal': { 2: 'Velvet Unicorn', 3: 'Flint Wyvern' },
  'golden-mouse': { 2: 'Aurel Robin', 3: 'Sun Kraken' },
  'moonlit-fox': { 2: 'Lucent Nymph', 3: 'Elder Snail' },
  'frost-rhino': { 2: 'Star Stag', 3: 'Verdant Dragon' },
  'mist-fish': { 2: 'Spruce Ray', 3: 'Coral Fox' },
  'lavender-owl': { 2: 'Verdant Herald', 3: 'Noble Squid' },
  'dune-pelican': { 2: 'Wisp Raven', 3: 'Lunar Dryad' },
  'prism-otter': { 2: 'Lunar Herald', 3: 'Nectar Dryad' },
  'ember-griffin': { 2: 'Astral Leviathan', 3: 'Ethereal Leviathan' },
  'frost-unicorn': { 2: 'Sovereign Leviathan', 3: 'Celestial Leviathan' },
  'storm-pegasus': { 2: 'Eternal Leviathan', 3: 'Radiant Leviathan' },
  'crystal-golem': { 2: 'Abyssal Leviathan', 3: 'Primordial Leviathan' },
  'shadow-lynx': { 2: 'Mythic Leviathan', 3: 'Ancient Leviathan' },
  'dawn-phoenix': { 2: 'Arcane Leviathan', 3: 'Divine Leviathan' },
  'tide-leviathan': { 2: 'Thunder Griffin', 3: 'Thunder Kraken' },
  'thunder-roc': { 2: 'Runic Leviathan', 3: 'Titanic Leviathan' },
  'jade-kirin': { 2: 'Golden Leviathan', 3: 'Obsidian Leviathan' },
  'obsidian-hydra': { 2: 'Lunar Leviathan', 3: 'Crystal Leviathan' },
  'prism-fox': { 2: 'Frost Leviathan', 3: 'Storm Leviathan' },
  'moonveil-moth': { 2: 'Verdant Leviathan', 3: 'Cosmic Leviathan' },
  'solar-tortoise': { 2: 'Sacred Leviathan', 3: 'Royal Leviathan' },
  'mist-serpent': { 2: 'Dread Leviathan', 3: 'Glorious Leviathan' },
  'rune-stag': { 2: 'Infinite Leviathan', 3: 'Serene Leviathan' },
  'comet-wyvern': { 2: 'Thunder Leviathan', 3: 'Shadow Leviathan' },
  'golden-sphinx': { 2: 'Dawn Leviathan', 3: 'Dusk Leviathan' },
  'emerald-behemoth': { 2: 'Jade Leviathan', 3: 'Silver Leviathan' },
  'sapphire-kraken': { 2: 'Amber Leviathan', 3: 'Ivory Leviathan' },
  'ruby-chimera': { 2: 'Sapphire Leviathan', 3: 'Thunder Pegasus' },
  'fossil-dragon': { 2: 'Emerald Leviathan', 3: 'Opal Leviathan' },
  'amber-titan': { 2: 'Nebula Leviathan', 3: 'Comet Leviathan' },
  'sandstone-colossus': { 2: 'Aurora Leviathan', 3: 'Zenith Leviathan' },
  'iron-minotaur': { 2: 'Astral Wyvern', 3: 'Ethereal Wyvern' },
  'bronze-centaur': { 2: 'Sovereign Wyvern', 3: 'Celestial Wyvern' },
  'ivory-oracle': { 2: 'Eternal Wyvern', 3: 'Radiant Wyvern' },
  'onyx-scorpion': { 2: 'Abyssal Wyvern', 3: 'Primordial Wyvern' },
  'magma-mastodon': { 2: 'Mythic Wyvern', 3: 'Ancient Wyvern' },
  'glacier-wyrm': { 2: 'Arcane Wyvern', 3: 'Divine Wyvern' },
  'crowned-basilisk': { 2: 'Starlit Wyvern', 3: 'Luminous Wyvern' },
  'tomb-guardian': { 2: 'Runic Wyvern', 3: 'Titanic Wyvern' },
  'golden-scarab': { 2: 'Thunder Sphinx', 3: 'Obsidian Wyvern' },
  'abyss-leviathan': { 2: 'Solar Wyvern', 3: 'Lunar Wyvern' },
  'dune-reaper': { 2: 'Crystal Wyvern', 3: 'Ember Wyvern' },
  'moss-golem': { 2: 'Frost Wyvern', 3: 'Storm Wyvern' },
  'coral-guardian': { 2: 'Verdant Wyvern', 3: 'Cosmic Wyvern' },
  'vine-titan': { 2: 'Sacred Wyvern', 3: 'Royal Wyvern' },
  'bone-pegasus': { 2: 'Dread Wyvern', 3: 'Glorious Wyvern' },
  'cinder-hydra': { 2: 'Infinite Wyvern', 3: 'Serene Wyvern' },
  'granite-griffin': { 2: 'Thunder Wyvern', 3: 'Shadow Wyvern' },
  'starfall-dragon': { 2: 'Dawn Wyvern', 3: 'Dusk Wyvern' },
  'nebula-phoenix': { 2: 'Jade Wyvern', 3: 'Silver Wyvern' },
  'eclipse-wolf': { 2: 'Amber Wyvern', 3: 'Ivory Wyvern' },
  'aurora-swan': { 2: 'Sapphire Wyvern', 3: 'Ruby Wyvern' },
  'zodiac-lion': { 2: 'Emerald Wyvern', 3: 'Opal Wyvern' },
  'galaxy-whale': { 2: 'Nebula Wyvern', 3: 'Aurora Wyvern' },
  'meteor-bear': { 2: 'Zenith Wyvern', 3: 'Astral Chimera' },
  'moonlit-sphinx': { 2: 'Ethereal Chimera', 3: 'Sovereign Chimera' },
  'sun-eater': { 2: 'Celestial Chimera', 3: 'Eternal Chimera' },
  'void-raven': { 2: 'Radiant Chimera', 3: 'Abyssal Chimera' },
  'astral-tiger': { 2: 'Primordial Chimera', 3: 'Mythic Chimera' },
  'cosmic-otter': { 2: 'Ancient Chimera', 3: 'Arcane Chimera' },
  'cloud-kirin': { 2: 'Divine Chimera', 3: 'Starlit Chimera' },
  'planet-golem': { 2: 'Luminous Chimera', 3: 'Runic Chimera' },
  'nova-mermaid': { 2: 'Titanic Chimera', 3: 'Golden Chimera' },
  'saturn-serpent': { 2: 'Obsidian Chimera', 3: 'Solar Chimera' },
  'galactic-mantis': { 2: 'Lunar Chimera', 3: 'Ember Chimera' },
  'starlight-fox': { 2: 'Storm Chimera', 3: 'Cosmic Chimera' },
  'orbit-elephant': { 2: 'Sacred Chimera', 3: 'Royal Chimera' },
  'meteor-owl': { 2: 'Dread Chimera', 3: 'Glorious Chimera' },
  'divine-dragon': { 2: 'Infinite Chimera', 3: 'Serene Chimera' },
  'seraph-phoenix': { 2: 'Thunder Chimera', 3: 'Shadow Chimera' },
  'godlight-lion': { 2: 'Dawn Chimera', 3: 'Dusk Chimera' },
  'holy-unicorn': { 2: 'Jade Chimera', 3: 'Silver Chimera' },
  'radiant-seraph': { 2: 'Ivory Chimera', 3: 'Sapphire Chimera' },
  'eternal-guardian': { 2: 'Emerald Chimera', 3: 'Opal Chimera' },
  'heavenly-leviathan': { 2: 'Nebula Chimera', 3: 'Comet Chimera' },
  'starborn-empress': { 2: 'Aurora Chimera', 3: 'Astral Sphinx' },
  'sacred-griffin': { 2: 'Ethereal Sphinx', 3: 'Sovereign Sphinx' },
  'angelic-pegasus': { 2: 'Celestial Sphinx', 3: 'Eternal Sphinx' },
  'golden-cherub': { 2: 'Radiant Sphinx', 3: 'Abyssal Sphinx' },
  'solar-deity': { 2: 'Primordial Sphinx', 3: 'Mythic Sphinx' },
  'lunar-deity': { 2: 'Ancient Sphinx', 3: 'Arcane Sphinx' },
  'sanctuary-turtle': { 2: 'Divine Sphinx', 3: 'Starlit Sphinx' },
  'ark-serpent': { 2: 'Luminous Sphinx', 3: 'Runic Sphinx' },
  'dawnbringer': { 2: 'Titanic Sphinx', 3: 'Obsidian Sphinx' },
  'lightbringer': { 2: 'Solar Sphinx', 3: 'Lunar Sphinx' },
  'elysium-stag': { 2: 'Crystal Sphinx', 3: 'Ember Sphinx' },
  'miracle-moth': { 2: 'Frost Sphinx', 3: 'Storm Sphinx' },
  'pearl-guardian': { 2: 'Verdant Sphinx', 3: 'Cosmic Sphinx' },
};

/** True when the card can be upgraded and evolved (the 580 normal cards). */
export function canUpgrade(card) {
  return (
    Boolean(card) &&
    RARITIES.includes(card.rarity) &&
    Object.prototype.hasOwnProperty.call(EVOLVED_NAMES, card.id)
  );
}

/** A stage number: true (old saves) counts as stage 2; anything else is 1 to 4. */
export function normalizeStage(raw) {
  if (raw === true) return 2;
  const stage = Math.floor(Number(raw));
  if (!Number.isFinite(stage) || stage < 2) return 1;
  return Math.min(MAX_STAGE, stage);
}

export function clampStage(raw) {
  return normalizeStage(raw);
}

/** The name of a card at stage 2, stage 3 or Ascended (stage 4), or null. */
export function evolvedName(cardId, stage = 2) {
  const names = EVOLVED_NAMES[cardId];
  if (!names) return null;
  const s = normalizeStage(stage);
  if (s === ASCEND_STAGE) return names[3] ? `${names[3]}, Ascended` : null;
  return names[s] || null;
}

/** The Ascended name of a card (stage 4), or null for special cards. */
export function ascendedName(cardId) {
  return evolvedName(cardId, ASCEND_STAGE);
}

/** The picture of a card at a stage: base, stage 2, stage 3 or Ascended. */
export function evolvedImage(cardId, stage = 2) {
  const s = normalizeStage(stage);
  if (s === ASCEND_STAGE) return `${ASCENDED_DIR}/${cardId}.jpg`;
  if (s >= 3) return `${EVOLVED3_DIR}/${cardId}.jpg`;
  if (s === 2) return `${EVOLVED_DIR}/${cardId}.jpg`;
  return `images/cards/${cardId}.jpg`;
}

/** Coins to go from `level` to the next level, or null when it is maxed or special. */
export function upgradeCostFor(card, level = 1) {
  if (!canUpgrade(card)) return null;
  const lv = clampLevel(level);
  if (lv >= MAX_LEVEL) return null;
  return UPGRADE_COST[card.rarity] * lv;
}

/** Coins to go from one evolution stage to the next, or null at stage 3 or Ascended. */
export function evolveCostFor(card, stage = 1) {
  if (!canUpgrade(card)) return null;
  const current = normalizeStage(stage);
  const next = current + 1;
  if (current >= EVOLVE_STAGES || next > EVOLVE_STAGES) return null;
  return EVOLVE_COSTS[next][card.rarity];
}

/** Coins for the Ascend step (stage 3 -> Ascended), or null for other stages/special cards. */
export function ascendCostFor(card, stage = EVOLVE_STAGES) {
  if (!canUpgrade(card)) return null;
  if (normalizeStage(stage) !== EVOLVE_STAGES) return null;
  return ASCEND_COST[card.rarity];
}

export function clampLevel(raw) {
  const level = Math.floor(Number(raw));
  if (!Number.isFinite(level) || level < 1) return 1;
  return Math.min(MAX_LEVEL, level);
}

/**
 * Clean the upgrade maps of a save. Only the 580 normal cards are kept.
 * `evolved` keeps the stage number (2, 3 or 4 = Ascended). An old save with
 * `true` counts as stage 2. Band cards and Sushi never have upgrades.
 */
export function normalizeUpgrades(rawLevels, rawEvolved) {
  const levels = {};
  const evolved = {};
  const levelsIn = rawLevels && typeof rawLevels === 'object' ? rawLevels : {};
  const evolvedIn = rawEvolved && typeof rawEvolved === 'object' ? rawEvolved : {};
  for (const card of NORMAL_CARDS) {
    const stage = normalizeStage(evolvedIn[card.id]);
    const level = clampLevel(levelsIn[card.id]);
    if (level > 1 || stage > 1) levels[card.id] = level;
    if (stage > 1) evolved[card.id] = stage;
  }
  return { levels, evolved };
}

/** Level (1 to 5), stage (1 to 4), evolved and ascended flags of one card in a profile. */
export function upgradesFor(profile, cardId) {
  const card = getCard(cardId);
  if (!canUpgrade(card)) return { level: 1, stage: 1, evolved: false, ascended: false };
  const level = clampLevel(profile && profile.levels ? profile.levels[cardId] : 1);
  const raw = profile && profile.evolved ? profile.evolved[cardId] : 1;
  const stage = normalizeStage(raw);
  return { level, stage, evolved: stage > 1, ascended: stage === ASCEND_STAGE };
}

/** Attack and health of a card at a level and stage (true counts as stage 2). */
export function statsAt(card, level = 1, stage = 1) {
  const levelGain = (clampLevel(level) - 1) * LEVEL_GAIN;
  const s = normalizeStage(stage);
  if (s === ASCEND_STAGE) {
    const base = ASCEND_STATS[card.rarity] || ASCEND_STATS.common;
    return { attack: base.attack + levelGain, health: base.health + levelGain };
  }
  const gain = levelGain + (s - 1) * EVOLVE_STAGE_GAIN;
  return { attack: card.attack + gain, health: card.health + gain };
}

/**
 * Everything the screens need to show one card for a profile:
 * level, stage, real stats, next level stats and the coin costs.
 */
export function cardProgress(profile, cardId) {
  const card = getCard(cardId);
  if (!card) return null;
  const upgradable = canUpgrade(card);
  const { level, stage } = upgradable
    ? upgradesFor(profile, cardId)
    : { level: 1, stage: 1 };
  const evolved = stage > 1;
  const ascended = stage === ASCEND_STAGE;
  const stats = statsAt(card, level, stage);
  const next = upgradable && level < MAX_LEVEL ? statsAt(card, level + 1, stage) : null;
  const upgradeCost = upgradable && level < MAX_LEVEL ? upgradeCostFor(card, level) : null;
  const copies = Math.max(0, Math.floor(Number(profile && profile.collection ? profile.collection[cardId] : 0) || 0));
  const copiesNeeded = Math.max(0, EVOLVE_COPIES - copies);
  const nextStage = upgradable && stage < EVOLVE_STAGES ? stage + 1 : null;
  const canEvolve = Boolean(nextStage) && copies >= EVOLVE_COPIES;
  const evolveCost = nextStage ? evolveCostFor(card, stage) : null;
  const ascendReady = upgradable && stage === EVOLVE_STAGES;
  const ascendCost = ascendReady ? ascendCostFor(card, stage) : null;
  const ascendStats = ascendReady ? statsAt(card, level, ASCEND_STAGE) : null;
  const ascendCopiesNeeded = Math.max(0, ASCEND_COPIES - copies);
  const canAscend = ascendReady && copies >= ASCEND_COPIES;
  return {
    card,
    level,
    stage,
    maxStage: MAX_STAGE,
    evolved,
    ascended,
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
    nextStage,
    evolveName: nextStage ? evolvedName(cardId, nextStage) : null,
    canEvolve,
    ascendStage: ASCEND_STAGE,
    ascendCopies: ASCEND_COPIES,
    ascendCopiesNeeded,
    ascendCost,
    ascendName: ascendReady ? ascendedName(cardId) : null,
    canAscend,
    ascendAttack: ascendStats ? ascendStats.attack : null,
    ascendHealth: ascendStats ? ascendStats.health : null,
    name: evolved ? evolvedName(cardId, stage) : card.name,
    image: evolved ? evolvedImage(cardId, stage) : card.image,
  };
}

/**
 * The card object used in a battle, for pickers and for online play:
 * the stage name and picture, the real attack and health, the stage number
 * and the same ability (or moves) as the card.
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
    stage: info.stage,
    evolved: info.evolved,
    ascended: info.ascended,
  };
}

export const battleCard = effectiveCard;

/** Spend one level upgrade with coins. Returns { ok, profile, cost, ... } or { ok: false, error }. */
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
 * Spend 3 copies and coins to evolve a card to its next stage (1 -> 2 or
 * 2 -> 3). The 3 copies become 1 card of the next stage, so the collection
 * count goes down by 2. The card keeps its level. Returns
 * { ok, profile, cost, name, stage, level, copies } or { ok: false, error }.
 */
export function evolveCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_evolve' };
  if (info.stage >= EVOLVE_STAGES) {
    return { ok: false, error: 'max_stage', stage: info.stage };
  }
  if (info.copies < EVOLVE_COPIES) {
    return {
      ok: false,
      error: 'not_enough_copies',
      copies: info.copies,
      needed: EVOLVE_COPIES - info.copies,
      cost: info.evolveCost,
      stage: info.stage,
      nextStage: info.stage + 1,
    };
  }
  const cost = info.evolveCost;
  if ((profile.coins || 0) < cost) {
    return { ok: false, error: 'not_enough_coins', cost, stage: info.stage, nextStage: info.stage + 1 };
  }
  const nextStage = info.stage + 1;
  const copiesLeft = info.copies - EVOLVE_COPIES + 1;
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    collection: { ...(profile.collection || {}), [cardId]: copiesLeft },
    evolved: { ...(profile.evolved || {}), [cardId]: nextStage },
  };
  const newStats = statsAt(info.card, info.level, nextStage);
  return {
    ok: true,
    profile: next,
    cost,
    name: info.evolveName,
    stage: nextStage,
    fromStage: info.stage,
    level: info.level,
    copies: copiesLeft,
    attack: newStats.attack,
    health: newStats.health,
  };
}

/**
 * Spend 3 Stage 3 copies and coins to Ascend a card (stage 3 -> stage 4).
 * The 3 copies become 1 Ascended card, so the collection count goes down by 2.
 * The card keeps its level, ability and moves. Returns
 * { ok, profile, cost, name, stage, level, copies, attack, health } or { ok: false, error }.
 */
export function ascendCard(profile, cardId) {
  const info = cardProgress(profile, cardId);
  if (!info) return { ok: false, error: 'unknown_card' };
  if (!info.upgradable) return { ok: false, error: 'cannot_ascend' };
  if (info.stage >= ASCEND_STAGE) return { ok: false, error: 'max_stage', stage: info.stage };
  if (info.stage !== EVOLVE_STAGES) {
    return { ok: false, error: 'not_stage3', stage: info.stage, nextStage: ASCEND_STAGE };
  }
  const cost = info.ascendCost;
  if (info.copies < ASCEND_COPIES) {
    return {
      ok: false,
      error: 'not_enough_copies',
      ascend: true,
      copies: info.copies,
      needed: ASCEND_COPIES - info.copies,
      cost,
      stage: info.stage,
      nextStage: ASCEND_STAGE,
    };
  }
  if ((profile.coins || 0) < cost) {
    return { ok: false, error: 'not_enough_coins', ascend: true, cost, stage: info.stage, nextStage: ASCEND_STAGE };
  }
  const copiesLeft = info.copies - ASCEND_COPIES + 1;
  const next = {
    ...profile,
    coins: profile.coins - cost,
    coinsSpent: (profile.coinsSpent || 0) + cost,
    collection: { ...(profile.collection || {}), [cardId]: copiesLeft },
    evolved: { ...(profile.evolved || {}), [cardId]: ASCEND_STAGE },
  };
  const newStats = statsAt(info.card, info.level, ASCEND_STAGE);
  return {
    ok: true,
    profile: next,
    cost,
    name: info.ascendName,
    stage: ASCEND_STAGE,
    fromStage: info.stage,
    level: info.level,
    copies: copiesLeft,
    attack: newStats.attack,
    health: newStats.health,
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
    const stage = normalizeStage(evolved[card.id]);
    if (stage >= 2) total += EVOLVE_COST[card.rarity];
    if (stage >= 3) total += EVOLVE_STAGE3_COST[card.rarity];
    if (stage >= 4) total += ASCEND_COST[card.rarity];
  }
  return total;
}

/** Combine two saves: keep the higher level and the higher stage of each card. */
export function mergeUpgrades(left, right) {
  const a = normalizeUpgrades(left && left.levels, left && left.evolved);
  const b = normalizeUpgrades(right && right.levels, right && right.evolved);
  const levels = {};
  const evolved = {};
  for (const card of NORMAL_CARDS) {
    const stage = Math.max(a.evolved[card.id] ?? 1, b.evolved[card.id] ?? 1);
    const level = Math.max(a.levels[card.id] ?? 1, b.levels[card.id] ?? 1);
    if (level > 1 || stage > 1) levels[card.id] = level;
    if (stage > 1) evolved[card.id] = stage;
  }
  return { levels, evolved };
}
