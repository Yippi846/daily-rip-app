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

// Fresh stage 2 and stage 3 names for the 1080 normal cards. The four band cards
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
  // New cards #581-#830: strongest Common
  'ivory-ferret': { 2: 'Crystal Swan', 3: 'Aurora Lobster' },
  'bloom-possum': { 2: 'Ivory Crab', 3: 'Jasper Seal' },
  'storm-moose': { 2: 'Zircon Hedgehog', 3: 'Snow Frog' },
  'crest-panther': { 2: 'Zephyr Colt', 3: 'Pyre Heron' },
  'ash-lobster': { 2: 'Scarlet Eagle', 3: 'Lucent Gecko' },
  'zephyr-meerkat': { 2: 'Aurel Lion', 3: 'Storm Octopus' },
  'gilded-marmot': { 2: 'Prism Marten', 3: 'Violet Otter' },
  'wisp-camel': { 2: 'Sage Hamster', 3: 'Rain Stoat' },
  'jade-puppy': { 2: 'Lucent Corgi', 3: 'Ochre Ocelot' },
  'beryl-swan': { 2: 'Crest Octopus', 3: 'Rain Hippo' },
  'cloud-sheep': { 2: 'Haze Chick', 3: 'Lucent Bee' },
  'solar-turtle': { 2: 'Rose Crab', 3: 'Kelpie Bunny' },
  'hollow-llama': { 2: 'Jade Frog', 3: 'Cinder Parrot' },
  'kelpie-octopus': { 2: 'Moss Joey', 3: 'Dusk Squid' },
  'elder-piglet': { 2: 'Lotus Leopard', 3: 'Violet Crab' },
  'bramble-hamster': { 2: 'Vesper Mole', 3: 'Topaz Hedgehog' },
  'sage-fox': { 2: 'Polar Badger', 3: 'Ember Panther' },
  'jasper-cheetah': { 2: 'Star Vole', 3: 'Verdant Seal' },
  'willow-seal': { 2: 'Fern Octopus', 3: 'Zephyr Bee' },
  'nectar-panda': { 2: 'Gloam Panther', 3: 'Moon Camel' },
  'pearl-donkey': { 2: 'Mist Platypus', 3: 'Indigo Dolphin' },
  'magma-moose': { 2: 'Obsidian Snail', 3: 'Garnet Platypus' },
  'gilded-rhino': { 2: 'Cinder Duck', 3: 'Tide Falcon' },
  'wild-eagle': { 2: 'Garnet Crane', 3: 'Echo Calf' },
  'moon-rhino': { 2: 'Nimbus Toucan', 3: 'Spirit Turtle' },
  'topaz-meerkat': { 2: 'Coral Lynx', 3: 'Beryl Tiger' },
  'kelpie-panther': { 2: 'Onyx Giraffe', 3: 'Rain Fox' },
  'rain-lion': { 2: 'Zenith Bison', 3: 'Indigo Marten' },
  'moon-mule': { 2: 'Nectar Parrot', 3: 'Lucent Pony' },
  'aurel-marten': { 2: 'Thistle Hedgehog', 3: 'Bramble Crab' },
  'ash-cheetah': { 2: 'Kelpie Shark', 3: 'Sapphire Sloth' },
  'jasper-stag': { 2: 'Glimmer Stoat', 3: 'Mist Sheep' },
  'echo-rhino': { 2: 'Crest Ferret', 3: 'Mire Lobster' },
  'rain-mole': { 2: 'Shade Shrimp', 3: 'Glimmer Sheep' },
  'cinder-walrus': { 2: 'Quartz Lamb', 3: 'Lotus Lion' },
  'glacier-colt': { 2: 'Coral Fish', 3: 'Ember Bear' },
  'onyx-pony': { 2: 'Ash Rhino', 3: 'Vale Mouse' },
  'opal-leopard': { 2: 'Moss Crab', 3: 'Echo Hen' },
  'opal-bat': { 2: 'Rust Hen', 3: 'Cinder Swan' },
  'zenith-octopus': { 2: 'Sage Crane', 3: 'Amber Newt' },
  'topaz-snail': { 2: 'Pyre Seal', 3: 'Scarlet Giraffe' },
  'silver-platypus': { 2: 'Gloam Octopus', 3: 'Radiant Wolf' },
  'willow-hippo': { 2: 'Coral Hedgehog', 3: 'Nimbus Ram' },
  'wisp-walrus': { 2: 'Nectar Moose', 3: 'Storm Marten' },
  'zenith-frog': { 2: 'Cinder Stoat', 3: 'Topaz Marmot' },
  'elder-corgi': { 2: 'Silver Donkey', 3: 'Dusk Duck' },
  'rust-crab': { 2: 'Mist Toucan', 3: 'Flint Crane' },
  'velvet-turtle': { 2: 'Wild Parrot', 3: 'Jade Jaguar' },
  'snow-snail': { 2: 'Jasper Piglet', 3: 'Spirit Crab' },
  'star-bunny': { 2: 'Drift Robin', 3: 'Sun Meerkat' },
  'flint-bison': { 2: 'Topaz Rhino', 3: 'Vesper Boar' },
  'magma-hedgehog': { 2: 'Dune Donkey', 3: 'Glacier Bat' },
  'vesper-stoat': { 2: 'Zenith Boar', 3: 'Crystal Chick' },
  'noble-snail': { 2: 'Aurel Piglet', 3: 'Quartz Colt' },
  'zenith-squid': { 2: 'Kelpie Toucan', 3: 'Velvet Platypus' },
  'spruce-seal': { 2: 'Coral Donkey', 3: 'Fern Bear' },
  'gilded-sloth': { 2: 'Zircon Shrimp', 3: 'Moon Hippo' },
  'beryl-piglet': { 2: 'Pyre Bunny', 3: 'Sapphire Walrus' },
  'glimmer-tiger': { 2: 'Dusk Walrus', 3: 'Gilded Piglet' },
  'aurel-bee': { 2: 'Ochre Badger', 3: 'Zenith Possum' },
  'sage-swan': { 2: 'Nimbus Bison', 3: 'Radiant Chick' },
  'quartz-ram': { 2: 'Rain Seal', 3: 'Ash Lynx' },
  'tide-eagle': { 2: 'Rose Rhino', 3: 'Fern Ram' },
  'aurel-marmot': { 2: 'Amber Jaguar', 3: 'Pyre Hamster' },
  'sage-octopus': { 2: 'Jasper Turtle', 3: 'Topaz Donkey' },
  'nimbus-mule': { 2: 'Echo Ocelot', 3: 'Nectar Lobster' },
  'moss-panther': { 2: 'Hollow Duck', 3: 'Willow Raven' },
  'jasper-calf': { 2: 'Topaz Piglet', 3: 'Lotus Wolf' },
  'zircon-snail': { 2: 'Moon Stoat', 3: 'Willow Heron' },
  'crystal-dolphin': { 2: 'Elder Badger', 3: 'Spruce Mouse' },
  'saffron-ram': { 2: 'Rune Otter', 3: 'Soothe Llama' },
  'hollow-donkey': { 2: 'Rose Bear', 3: 'Dusk Bunny' },
  'drift-ram': { 2: 'Amber Parrot', 3: 'Dawn Mole' },
  'radiant-heron': { 2: 'Glimmer Wolf', 3: 'Indigo Wren' },
  'garnet-pony': { 2: 'Wild Bear', 3: 'Haze Stoat' },
  'zephyr-chick': { 2: 'Drift Cheetah', 3: 'Coral Otter' },
  'ember-badger': { 2: 'Opal Mule', 3: 'Scarlet Stag' },
  'zephyr-frog': { 2: 'Lunar Goat', 3: 'Rime Hippo' },
  'nectar-eagle': { 2: 'Crest Bat', 3: 'Blaze Turtle' },
  'radiant-walrus': { 2: 'Glacier Shark', 3: 'Bramble Lobster' },
  'magma-hamster': { 2: 'Cinder Marmot', 3: 'Crystal Duck' },
  'lunar-ram': { 2: 'Dune Eagle', 3: 'Rain Crane' },
  'crystal-lamb': { 2: 'Blaze Badger', 3: 'Jade Newt' },
  'ash-marmot': { 2: 'Mire Robin', 3: 'Fern Donkey' },
  'garnet-toucan': { 2: 'Storm Chick', 3: 'Topaz Puppy' },
  'violet-hen': { 2: 'Kelpie Marmot', 3: 'Dawn Firefly' },
  'nimbus-snail': { 2: 'Dusk Hamster', 3: 'Verdant Meerkat' },
  'velvet-hamster': { 2: 'Twilight Fish', 3: 'Vesper Tapir' },
  'spruce-boar': { 2: 'Gale Rhino', 3: 'Gloam Platypus' },
  'coral-lobster': { 2: 'Twilight Hedgehog', 3: 'Thistle Whale' },
  'elder-seal': { 2: 'Rust Hedgehog', 3: 'Zenith Cheetah' },
  'dawn-panda': { 2: 'Flint Fish', 3: 'Solar Toucan' },
  'jade-camel': { 2: 'Amber Lion', 3: 'Star Stoat' },
  'soothe-boar': { 2: 'Zircon Bison', 3: 'Mist Joey' },
  'indigo-mule': { 2: 'Prism Leopard', 3: 'Shade Ferret' },
  'thistle-wren': { 2: 'Beryl Hedgehog', 3: 'Fern Zebra' },
  'quartz-sloth': { 2: 'Dusk Ocelot', 3: 'Twilight Eagle' },
  'blaze-marten': { 2: 'Verdant Stoat', 3: 'Crystal Colt' },
  'solar-lamb': { 2: 'Opal Mouse', 3: 'Ivory Piglet' },
  'lunar-hedgehog': { 2: 'Rose Snail', 3: 'Lotus Vole' },
  'flint-mouse': { 2: 'Garnet Penguin', 3: 'Spectral Llama' },
  'beryl-lynx': { 2: 'Petal Frog', 3: 'Zircon Pony' },
  'umber-newt': { 2: 'Flint Camel', 3: 'Glacier Possum' },
  'coral-owl': { 2: 'Dawn Bee', 3: 'Spectral Dolphin' },
  'snow-stag': { 2: 'Rust Penguin', 3: 'Zircon Ocelot' },
  'flint-walrus': { 2: 'Polar Mole', 3: 'Garnet Vole' },
  'quartz-mule': { 2: 'Willow Stag', 3: 'Noble Otter' },
  'lucent-parrot': { 2: 'Solar Vole', 3: 'Moss Rhino' },
  'spirit-corgi': { 2: 'Spectral Duck', 3: 'Bramble Fish' },
  'bramble-robin': { 2: 'Solar Puppy', 3: 'Citrine Panda' },
  'kelpie-calf': { 2: 'Amber Raven', 3: 'Garnet Koala' },
  'crystal-bear': { 2: 'Vesper Hamster', 3: 'Aurora Pigeon' },
  'thistle-stoat': { 2: 'Pyre Moose', 3: 'Citrine Bear' },
  'spirit-jaguar': { 2: 'Zenith Goat', 3: 'Cloud Bear' },
  'bramble-shark': { 2: 'Topaz Ram', 3: 'Moon Seal' },
  'quartz-boar': { 2: 'Ember Stag', 3: 'Verdant Bison' },
  'glimmer-meerkat': { 2: 'Lucent Piglet', 3: 'Mist Colt' },
  'prism-colt': { 2: 'Onyx Piglet', 3: 'Willow Lobster' },
  'aurel-shrimp': { 2: 'Rust Llama', 3: 'Wild Turtle' },
  'dawn-pony': { 2: 'Gloam Eagle', 3: 'Shade Camel' },
  'haze-raven': { 2: 'Star Marmot', 3: 'Rust Squid' },
  'garnet-stoat': { 2: 'Ivory Koala', 3: 'Shade Ram' },
  'jade-panda': { 2: 'Scarlet Stoat', 3: 'Mire Hippo' },
  'echo-foal': { 2: 'Umber Zebra', 3: 'Soothe Fox' },
  'jasper-bunny': { 2: 'Wren Corgi', 3: 'Umber Bison' },
  'lunar-stag': { 2: 'Obsidian Marten', 3: 'Sage Piglet' },
  'ash-crab': { 2: 'Ember Ocelot', 3: 'Pyre Possum' },
  'coral-seal': { 2: 'Pyre Bat', 3: 'Indigo Ram' },
  'aurel-stag': { 2: 'Fern Parrot', 3: 'Elder Frog' },
  'spruce-jaguar': { 2: 'Haze Swan', 3: 'Scarlet Colt' },
  'willow-swan': { 2: 'Zephyr Calf', 3: 'Gale Koala' },
  'ochre-penguin': { 2: 'Thorn Marten', 3: 'Radiant Marmot' },
  'pearl-bear': { 2: 'Glacier Mule', 3: 'Dune Meerkat' },
  'solar-marten': { 2: 'Magma Rhino', 3: 'Zenith Crane' },
  'soothe-frog': { 2: 'Jade Squid', 3: 'Star Joey' },
  'hollow-robin': { 2: 'Petal Crab', 3: 'Zircon Puppy' },
  'velvet-squid': { 2: 'Bloom Marmot', 3: 'Rain Meerkat' },
  'wisp-mole': { 2: 'Thorn Falcon', 3: 'Glimmer Robin' },
  'thistle-jaguar': { 2: 'Soothe Corgi', 3: 'Ash Panda' },
  'polar-shark': { 2: 'Rain Panda', 3: 'Cinder Ferret' },
  'jasper-raven': { 2: 'Noble Owl', 3: 'Drift Lamb' },
  'solar-foal': { 2: 'Crest Joey', 3: 'Ember Fish' },
  'dawn-giraffe': { 2: 'Ivory Octopus', 3: 'Lucent Duck' },
  'gale-heron': { 2: 'Opal Crab', 3: 'Spruce Fox' },
  'cloud-marten': { 2: 'Frost Octopus', 3: 'Opal Hedgehog' },
  'hollow-firefly': { 2: 'Pyre Squid', 3: 'Aurora Robin' },
  'fern-bee': { 2: 'Rain Mule', 3: 'Lotus Heron' },
  'sable-boar': { 2: 'Vale Bear', 3: 'Rune Chick' },
  'frost-shark': { 2: 'Rust Tapir', 3: 'Rune Shrimp' },
  'storm-marmot': { 2: 'Coral Panda', 3: 'Wild Swan' },
  'snow-jaguar': { 2: 'Saffron Tapir', 3: 'Gloam Hippo' },
  'ivory-swan': { 2: 'Noble Lynx', 3: 'Fern Foal' },
  'lunar-wren': { 2: 'Haze Lamb', 3: 'Solar Squirrel' },
  'thorn-tiger': { 2: 'Pyre Giraffe', 3: 'Jasper Penguin' },
  'umber-lamb': { 2: 'Drift Boar', 3: 'Petal Wren' },
  'garnet-duck': { 2: 'Sun Heron', 3: 'Bloom Frog' },
  'echo-lamb': { 2: 'Titan Falcon', 3: 'Elder Swan' },
  'zephyr-sheep': { 2: 'Kelpie Camel', 3: 'Shade Octopus' },
  'prism-crab': { 2: 'Star Tapir', 3: 'Obsidian Bunny' },
  'violet-lynx': { 2: 'Drift Crab', 3: 'Titan Otter' },
  'hollow-otter': { 2: 'Zephyr Hippo', 3: 'Indigo Stoat' },
  'cinder-goat': { 2: 'Rain Raven', 3: 'Jasper Bat' },
  'cloud-hen': { 2: 'Kelpie Snail', 3: 'Beryl Owl' },
  'gilded-vole': { 2: 'Bramble Bee', 3: 'Fern Stoat' },
  'moss-duck': { 2: 'Wren Seal', 3: 'Haze Leopard' },
  'soothe-snail': { 2: 'Rust Sheep', 3: 'Glacier Fish' },
  'thorn-gecko': { 2: 'Violet Panther', 3: 'Tide Wolf' },
  'dune-calf': { 2: 'Glacier Lion', 3: 'Moon Corgi' },
  'flint-platypus': { 2: 'Storm Owl', 3: 'Saffron Walrus' },
  'vesper-lion': { 2: 'Spruce Squid', 3: 'Shade Piglet' },
  'glacier-vole': { 2: 'Mist Piglet', 3: 'Fern Koala' },
  'sage-meerkat': { 2: 'Zircon Hippo', 3: 'Petal Sheep' },
  'shade-colt': { 2: 'Sable Ferret', 3: 'Violet Ocelot' },
  'flint-hamster': { 2: 'Quartz Pigeon', 3: 'Garnet Corgi' },
  'opal-joey': { 2: 'Aurel Bat', 3: 'Rune Parrot' },
  'echo-stoat': { 2: 'Beryl Gecko', 3: 'Obsidian Stag' },
  'gilded-possum': { 2: 'Haze Ocelot', 3: 'Nimbus Platypus' },
  'pyre-goat': { 2: 'Rune Robin', 3: 'Silver Sheep' },
  'flint-swan': { 2: 'Rose Piglet', 3: 'Mire Crane' },
  'jade-seal': { 2: 'Coral Eagle', 3: 'Verdant Hippo' },
  'wild-colt': { 2: 'Prism Meerkat', 3: 'Rust Lobster' },
  'spruce-frog': { 2: 'Echo Wolf', 3: 'Fern Whale' },
  'pyre-mule': { 2: 'Petal Swan', 3: 'Scarlet Hippo' },
  'cinder-penguin': { 2: 'Rime Octopus', 3: 'Velvet Gecko' },
  'pyre-squirrel': { 2: 'Verdant Puppy', 3: 'Citrine Tiger' },
  'wren-panther': { 2: 'Magma Llama', 3: 'Obsidian Puppy' },
  'wisp-cheetah': { 2: 'Gale Seal', 3: 'Spirit Wren' },
  'nectar-hedgehog': { 2: 'Soothe Seal', 3: 'Nimbus Meerkat' },
  'wren-giraffe': { 2: 'Citrine Newt', 3: 'Crystal Vole' },
  'pyre-bear': { 2: 'Wisp Marmot', 3: 'Pearl Fish' },
  'ochre-wren': { 2: 'Quartz Swan', 3: 'Rime Piglet' },
  'lucent-pigeon': { 2: 'Prism Eagle', 3: 'Bramble Corgi' },
  'topaz-koala': { 2: 'Wren Parrot', 3: 'Saffron Robin' },
  'snow-fox': { 2: 'Tide Ocelot', 3: 'Tide Whale' },
  'soothe-vole': { 2: 'Lunar Mouse', 3: 'Ivory Snail' },
  'lucent-hamster': { 2: 'Aurora Tiger', 3: 'Blaze Lamb' },
  'silver-falcon': { 2: 'Jasper Mule', 3: 'Topaz Bear' },
  'vale-moose': { 2: 'Twilight Lynx', 3: 'Sable Toucan' },
  'sun-swan': { 2: 'Beryl Falcon', 3: 'Dune Corgi' },
  'polar-hamster': { 2: 'Mist Shark', 3: 'Indigo Mouse' },
  'nectar-pony': { 2: 'Shade Donkey', 3: 'Pearl Marten' },
  'lucent-hen': { 2: 'Snow Lobster', 3: 'Ember Chick' },
  'nimbus-giraffe': { 2: 'Storm Shrimp', 3: 'Opal Penguin' },
  'blaze-bat': { 2: 'Zircon Mouse', 3: 'Bramble Piglet' },
  'onyx-squirrel': { 2: 'Radiant Donkey', 3: 'Topaz Bee' },
  'silver-piglet': { 2: 'Titan Boar', 3: 'Garnet Crab' },
  'velvet-bat': { 2: 'Beryl Squirrel', 3: 'Bramble Firefly' },
  'opal-raven': { 2: 'Pearl Bee', 3: 'Mist Mule' },
  'titan-raven': { 2: 'Rose Penguin', 3: 'Mist Wolf' },
  'vale-corgi': { 2: 'Cloud Firefly', 3: 'Sage Possum' },
  'obsidian-whale': { 2: 'Blaze Panda', 3: 'Titan Octopus' },
  'moon-frog': { 2: 'Star Walrus', 3: 'Vale Tiger' },
  'crystal-raven': { 2: 'Wisp Marten', 3: 'Ember Sloth' },
  'indigo-snail': { 2: 'Ochre Rhino', 3: 'Rune Piglet' },
  'blaze-mule': { 2: 'Gloam Wolf', 3: 'Nimbus Walrus' },
  'saffron-badger': { 2: 'Titan Lamb', 3: 'Spruce Moose' },
  'solar-shrimp': { 2: 'Zephyr Rhino', 3: 'Soothe Bunny' },
  'radiant-pigeon': { 2: 'Flint Hedgehog', 3: 'Dawn Rhino' },
  'star-robin': { 2: 'Haze Gecko', 3: 'Indigo Tiger' },
  'glimmer-parrot': { 2: 'Petal Hedgehog', 3: 'Titan Cheetah' },
  'garnet-zebra': { 2: 'Ash Whale', 3: 'Amber Shark' },
  'gloam-owl': { 2: 'Zircon Leopard', 3: 'Shade Hedgehog' },
  'pearl-tiger': { 2: 'Lucent Shrimp', 3: 'Gilded Moose' },
  'sable-possum': { 2: 'Lucent Ferret', 3: 'Beryl Frog' },
  'spruce-owl': { 2: 'Wild Wren', 3: 'Crest Shark' },
  'thorn-whale': { 2: 'Prism Mouse', 3: 'Titan Marten' },
  'storm-pigeon': { 2: 'Sable Puppy', 3: 'Aurel Badger' },
  'echo-heron': { 2: 'Jade Koala', 3: 'Crest Lobster' },
  'kelpie-chick': { 2: 'Onyx Bison', 3: 'Gloam Giraffe' },
  'onyx-firefly': { 2: 'Zephyr Whale', 3: 'Jasper Newt' },
  'hollow-badger': { 2: 'Sable Tapir', 3: 'Spirit Swan' },
  'lucent-goat': { 2: 'Cloud Crab', 3: 'Titan Seal' },
  'crystal-stoat': { 2: 'Nectar Crane', 3: 'Storm Corgi' },
  'glacier-stag': { 2: 'Quartz Calf', 3: 'Radiant Crab' },
  'ash-octopus': { 2: 'Spirit Bunny', 3: 'Mist Mouse' },
  'titan-moose': { 2: 'Opal Camel', 3: 'Star Mole' },
  'zephyr-lamb': { 2: 'Obsidian Lobster', 3: 'Cloud Puppy' },
  'glimmer-llama': { 2: 'Titan Marmot', 3: 'Aurora Meerkat' },
  'crest-calf': { 2: 'Wild Lamb', 3: 'Bramble Penguin' },
  'jade-ram': { 2: 'Zephyr Possum', 3: 'Indigo Ocelot' },
  'umber-hippo': { 2: 'Pearl Camel', 3: 'Crest Raven' },
  'silver-chick': { 2: 'Saffron Sloth', 3: 'Garnet Sloth' },
  'violet-pony': { 2: 'Mist Stoat', 3: 'Lotus Marten' },
  'rust-foal': { 2: 'Flint Corgi', 3: 'Gilded Donkey' },
  'shade-swan': { 2: 'Gale Bunny', 3: 'Wren Hamster' },
  'elder-pony': { 2: 'Aurora Turtle', 3: 'Quartz Lobster' },
  'sage-parrot': { 2: 'Umber Turtle', 3: 'Dawn Walrus' },
  'moss-firefly': { 2: 'Jasper Giraffe', 3: 'Rime Jaguar' },
  'sun-ocelot': { 2: 'Zenith Penguin', 3: 'Haze Toucan' },
  'topaz-sloth': { 2: 'Sable Tiger', 3: 'Dune Stag' },
  // New cards #831-#1080: strongest Rare
  'topaz-platypus': { 2: 'Moon Squid', 3: 'Willow Bear' },
  'glacier-squirrel': { 2: 'Spirit Fox', 3: 'Gloam Moose' },
  'jasper-sheep': { 2: 'Sage Calf', 3: 'Jade Raven' },
  'haze-hen': { 2: 'Dune Robin', 3: 'Obsidian Penguin' },
  'aurel-panda': { 2: 'Gilded Jaguar', 3: 'Fern Vole' },
  'indigo-eagle': { 2: 'Magma Foal', 3: 'Zephyr Crab' },
  'thorn-ferret': { 2: 'Wren Octopus', 3: 'Glimmer Firefly' },
  'moon-gecko': { 2: 'Wren Chick', 3: 'Solar Falcon' },
  'fern-falcon': { 2: 'Crystal Heron', 3: 'Wren Goat' },
  'prism-goat': { 2: 'Soothe Ferret', 3: 'Garnet Snail' },
  'jade-llama': { 2: 'Moon Lamb', 3: 'Citrine Crane' },
  'aurora-foal': { 2: 'Spruce Falcon', 3: 'Ash Robin' },
  'wisp-leopard': { 2: 'Pearl Wolf', 3: 'Soothe Jaguar' },
  'verdant-bear': { 2: 'Scarlet Wolf', 3: 'Sapphire Fox' },
  'obsidian-tiger': { 2: 'Scarlet Vole', 3: 'Cloud Seal' },
  'jade-shark': { 2: 'Obsidian Wren', 3: 'Haze Foal' },
  'topaz-whale': { 2: 'Twilight Marten', 3: 'Haze Hedgehog' },
  'ochre-firefly': { 2: 'Spectral Rhino', 3: 'Sage Raven' },
  'verdant-sloth': { 2: 'Wisp Shrimp', 3: 'Amber Hedgehog' },
  'cloud-mole': { 2: 'Flint Pony', 3: 'Echo Octopus' },
  'citrine-bat': { 2: 'Rain Pigeon', 3: 'Jade Chick' },
  'prism-tapir': { 2: 'Spirit Camel', 3: 'Violet Mule' },
  'tide-hen': { 2: 'Frost Robin', 3: 'Violet Raven' },
  'rune-fish': { 2: 'Glacier Camel', 3: 'Sable Wren' },
  'shade-shark': { 2: 'Quartz Meerkat', 3: 'Onyx Hen' },
  'dune-whale': { 2: 'Gale Goat', 3: 'Radiant Calf' },
  'bloom-lion': { 2: 'Rime Lamb', 3: 'Glimmer Ocelot' },
  'velvet-foal': { 2: 'Aurora Panther', 3: 'Zircon Stoat' },
  'radiant-colt': { 2: 'Aurel Meerkat', 3: 'Cloud Hamster' },
  'velvet-meerkat': { 2: 'Frost Panther', 3: 'Dusk Koala' },
  'willow-llama': { 2: 'Snow Bat', 3: 'Rain Tiger' },
  'spectral-seal': { 2: 'Saffron Toucan', 3: 'Willow Eagle' },
  'moss-calf': { 2: 'Lunar Tiger', 3: 'Ember Ram' },
  'storm-ferret': { 2: 'Zircon Raven', 3: 'Soothe Piglet' },
  'star-ocelot': { 2: 'Rain Crab', 3: 'Storm Penguin' },
  'onyx-robin': { 2: 'Gloam Pony', 3: 'Gloam Camel' },
  'onyx-ocelot': { 2: 'Dune Piglet', 3: 'Glimmer Bunny' },
  'sable-gecko': { 2: 'Radiant Mole', 3: 'Dune Turtle' },
  'onyx-bear': { 2: 'Coral Frog', 3: 'Beryl Shrimp' },
  'haze-rhino': { 2: 'Bramble Frog', 3: 'Hollow Hedgehog' },
  'magma-wolf': { 2: 'Solar Panda', 3: 'Onyx Fish' },
  'lunar-snail': { 2: 'Echo Eagle', 3: 'Ochre Bison' },
  'radiant-badger': { 2: 'Quartz Hedgehog', 3: 'Lotus Joey' },
  'obsidian-wolf': { 2: 'Gilded Koala', 3: 'Rose Lamb' },
  'rime-foal': { 2: 'Garnet Ram', 3: 'Ochre Toucan' },
  'moon-fish': { 2: 'Onyx Boar', 3: 'Crystal Foal' },
  'jasper-jaguar': { 2: 'Zephyr Bear', 3: 'Vesper Parrot' },
  'opal-firefly': { 2: 'Moon Heron', 3: 'Bloom Bee' },
  'umber-meerkat': { 2: 'Lucent Marmot', 3: 'Mire Bee' },
  'vesper-rhino': { 2: 'Titan Panda', 3: 'Sapphire Mule' },
  'cloud-leopard': { 2: 'Silver Toucan', 3: 'Thorn Stag' },
  'bramble-stag': { 2: 'Zenith Dolphin', 3: 'Thistle Hippo' },
  'cloud-wolf': { 2: 'Ash Marten', 3: 'Gilded Badger' },
  'spectral-foal': { 2: 'Ochre Corgi', 3: 'Willow Dolphin' },
  'cloud-platypus': { 2: 'Bloom Tiger', 3: 'Ember Hippo' },
  'pyre-lynx': { 2: 'Blaze Giraffe', 3: 'Petal Bee' },
  'dune-stoat': { 2: 'Petal Panther', 3: 'Zenith Firefly' },
  'indigo-crab': { 2: 'Rain Foal', 3: 'Jasper Heron' },
  'quartz-moose': { 2: 'Snow Panther', 3: 'Moon Pigeon' },
  'jasper-badger': { 2: 'Zircon Frog', 3: 'Obsidian Mole' },
  'mire-duck': { 2: 'Spruce Koala', 3: 'Violet Whale' },
  'violet-bee': { 2: 'Snow Cheetah', 3: 'Gale Possum' },
  'magma-mule': { 2: 'Radiant Vole', 3: 'Gilded Crane' },
  'moss-shark': { 2: 'Ivory Donkey', 3: 'Glimmer Octopus' },
  'zephyr-penguin': { 2: 'Sage Newt', 3: 'Moon Walrus' },
  'cinder-bee': { 2: 'Gale Dolphin', 3: 'Zephyr Piglet' },
  'verdant-sheep': { 2: 'Sapphire Stoat', 3: 'Shade Koala' },
  'ochre-marten': { 2: 'Rust Boar', 3: 'Zircon Whale' },
  'echo-owl': { 2: 'Rust Lynx', 3: 'Verdant Newt' },
  'mist-raven': { 2: 'Topaz Firefly', 3: 'Topaz Mule' },
  'haze-goat': { 2: 'Willow Calf', 3: 'Onyx Mouse' },
  'gilded-llama': { 2: 'Dusk Giraffe', 3: 'Storm Hamster' },
  'blaze-octopus': { 2: 'Titan Crane', 3: 'Solar Firefly' },
  'lunar-sloth': { 2: 'Vale Ferret', 3: 'Opal Pigeon' },
  'mire-camel': { 2: 'Rune Cheetah', 3: 'Coral Lamb' },
  'magma-corgi': { 2: 'Onyx Dolphin', 3: 'Soothe Pigeon' },
  'titan-mole': { 2: 'Nectar Fish', 3: 'Verdant Crane' },
  'cloud-ferret': { 2: 'Aurora Hedgehog', 3: 'Rose Bunny' },
  'umber-fox': { 2: 'Coral Hamster', 3: 'Ivory Calf' },
  'mire-frog': { 2: 'Wren Mule', 3: 'Wisp Crab' },
  'nimbus-lamb': { 2: 'Violet Possum', 3: 'Titan Walrus' },
  'petal-camel': { 2: 'Glimmer Frog', 3: 'Rose Hippo' },
  'zephyr-pigeon': { 2: 'Kelpie Swan', 3: 'Amber Meerkat' },
  'spirit-heron': { 2: 'Echo Puppy', 3: 'Twilight Puppy' },
  'ochre-panther': { 2: 'Coral Wren', 3: 'Dawn Ocelot' },
  'sapphire-frog': { 2: 'Zenith Pony', 3: 'Zenith Moose' },
  'echo-crane': { 2: 'Kelpie Falcon', 3: 'Titan Frog' },
  'velvet-dolphin': { 2: 'Polar Raven', 3: 'Prism Hamster' },
  'ember-joey': { 2: 'Snow Llama', 3: 'Velvet Swan' },
  'radiant-mouse': { 2: 'Haze Sloth', 3: 'Moon Marmot' },
  'obsidian-zebra': { 2: 'Rain Ram', 3: 'Sage Snail' },
  'gloam-bunny': { 2: 'Tide Shrimp', 3: 'Moon Hedgehog' },
  'zircon-parrot': { 2: 'Tide Ferret', 3: 'Nectar Boar' },
  'drift-corgi': { 2: 'Saffron Ocelot', 3: 'Spectral Walrus' },
  'sun-stag': { 2: 'Pyre Hedgehog', 3: 'Moss Pigeon' },
  'gale-lion': { 2: 'Shade Walrus', 3: 'Storm Fox' },
  'nimbus-turtle': { 2: 'Amber Piglet', 3: 'Jade Crane' },
  'umber-marmot': { 2: 'Radiant Squid', 3: 'Prism Vole' },
  'indigo-meerkat': { 2: 'Prism Hippo', 3: 'Topaz Frog' },
  'quartz-toucan': { 2: 'Dusk Swan', 3: 'Rust Koala' },
  'coral-wolf': { 2: 'Ivory Lynx', 3: 'Gloam Mole' },
  'thistle-otter': { 2: 'Obsidian Newt', 3: 'Zircon Wolf' },
  'titan-newt': { 2: 'Star Ferret', 3: 'Soothe Rhino' },
  'sage-wren': { 2: 'Spectral Goat', 3: 'Star Cheetah' },
  'mist-hedgehog': { 2: 'Shade Bear', 3: 'Lunar Bison' },
  'petal-ferret': { 2: 'Sable Bat', 3: 'Quartz Dolphin' },
  'opal-swan': { 2: 'Star Hamster', 3: 'Twilight Ferret' },
  'blaze-meerkat': { 2: 'Elder Firefly', 3: 'Mist Owl' },
  'ochre-platypus': { 2: 'Amber Hippo', 3: 'Spectral Mouse' },
  'rime-mouse': { 2: 'Velvet Penguin', 3: 'Star Bee' },
  'spirit-eagle': { 2: 'Wren Piglet', 3: 'Frost Bison' },
  'garnet-dolphin': { 2: 'Obsidian Llama', 3: 'Mire Possum' },
  'rust-walrus': { 2: 'Rose Squid', 3: 'Flint Heron' },
  'onyx-lamb': { 2: 'Rust Stoat', 3: 'Vale Vole' },
  'flint-shark': { 2: 'Sapphire Chick', 3: 'Crest Bison' },
  'sapphire-snail': { 2: 'Glacier Bee', 3: 'Elder Dolphin' },
  'crystal-firefly': { 2: 'Moss Cheetah', 3: 'Thorn Crab' },
  'rose-calf': { 2: 'Cloud Dolphin', 3: 'Haze Piglet' },
  'moss-fox': { 2: 'Rune Colt', 3: 'Ochre Bear' },
  'zircon-platypus': { 2: 'Cloud Camel', 3: 'Garnet Meerkat' },
  'sapphire-boar': { 2: 'Prism Walrus', 3: 'Sage Squirrel' },
  'gloam-puppy': { 2: 'Magma Joey', 3: 'Saffron Tiger' },
  'elder-octopus': { 2: 'Willow Zebra', 3: 'Lotus Puppy' },
  'magma-marten': { 2: 'Thistle Donkey', 3: 'Frost Giraffe' },
  'rose-crane': { 2: 'Bramble Shrimp', 3: 'Sable Octopus' },
  'fern-fish': { 2: 'Ember Lamb', 3: 'Tide Stag' },
  'beryl-stag': { 2: 'Mire Mule', 3: 'Glimmer Koala' },
  'saffron-panda': { 2: 'Beryl Jaguar', 3: 'Rose Shrimp' },
  'flint-bunny': { 2: 'Umber Gecko', 3: 'Lotus Tapir' },
  'flint-mole': { 2: 'Saffron Panther', 3: 'Ash Dolphin' },
  'jasper-dolphin': { 2: 'Gloam Sloth', 3: 'Silver Marten' },
  'star-ram': { 2: 'Amber Ocelot', 3: 'Petal Giraffe' },
  'zenith-piglet': { 2: 'Nectar Newt', 3: 'Spectral Donkey' },
  'mire-fox': { 2: 'Soothe Colt', 3: 'Ochre Koala' },
  'coral-piglet': { 2: 'Pearl Lobster', 3: 'Echo Boar' },
  'elder-raven': { 2: 'Sun Colt', 3: 'Spirit Pigeon' },
  'sun-tiger': { 2: 'Kelpie Firefly', 3: 'Velvet Marmot' },
  'gilded-shrimp': { 2: 'Soothe Bison', 3: 'Coral Snail' },
  'jade-fox': { 2: 'Radiant Koala', 3: 'Titan Corgi' },
  'polar-cheetah': { 2: 'Sapphire Giraffe', 3: 'Zenith Chick' },
  'velvet-stoat': { 2: 'Star Hedgehog', 3: 'Glimmer Otter' },
  'zircon-meerkat': { 2: 'Shade Boar', 3: 'Crest Gecko' },
  'pearl-octopus': { 2: 'Wild Panda', 3: 'Bramble Boar' },
  'gloam-newt': { 2: 'Rust Swan', 3: 'Ember Bee' },
  'mire-eagle': { 2: 'Vale Wren', 3: 'Blaze Whale' },
  'rust-parrot': { 2: 'Lotus Moose', 3: 'Silver Frog' },
  'nectar-pigeon': { 2: 'Umber Mouse', 3: 'Vale Squid' },
  'storm-boar': { 2: 'Crystal Bison', 3: 'Aurora Lynx' },
  'rust-whale': { 2: 'Dusk Dolphin', 3: 'Star Otter' },
  'mist-panther': { 2: 'Solar Frog', 3: 'Wren Moose' },
  'vesper-otter': { 2: 'Thistle Penguin', 3: 'Spirit Calf' },
  'drift-foal': { 2: 'Solar Bison', 3: 'Petal Goat' },
  'spectral-lynx': { 2: 'Sun Tapir', 3: 'Ivory Joey' },
  'noble-joey': { 2: 'Dusk Newt', 3: 'Saffron Lobster' },
  'silver-swan': { 2: 'Jade Joey', 3: 'Pearl Colt' },
  'fern-colt': { 2: 'Tide Meerkat', 3: 'Snow Tapir' },
  'onyx-pigeon': { 2: 'Lucent Robin', 3: 'Velvet Pony' },
  'obsidian-marmot': { 2: 'Indigo Turtle', 3: 'Tide Hamster' },
  'ember-mule': { 2: 'Haze Marmot', 3: 'Hollow Stag' },
  'ember-snail': { 2: 'Frost Otter', 3: 'Crest Hen' },
  'crystal-hen': { 2: 'Bloom Platypus', 3: 'Cinder Tapir' },
  'prism-calf': { 2: 'Amber Possum', 3: 'Beryl Wolf' },
  'rime-parrot': { 2: 'Radiant Hamster', 3: 'Lunar Lion' },
  'violet-calf': { 2: 'Spruce Lion', 3: 'Dune Lobster' },
  'vale-mole': { 2: 'Flint Marmot', 3: 'Bloom Parrot' },
  'violet-duck': { 2: 'Petal Cheetah', 3: 'Lotus Lobster' },
  'haze-possum': { 2: 'Shade Tapir', 3: 'Pearl Panther' },
  'lucent-dolphin': { 2: 'Polar Vole', 3: 'Blaze Parrot' },
  'ivory-hen': { 2: 'Vale Mule', 3: 'Coral Zebra' },
  'star-seal': { 2: 'Saffron Shrimp', 3: 'Hollow Mole' },
  'moss-mouse': { 2: 'Topaz Turtle', 3: 'Silver Crab' },
  'jasper-vole': { 2: 'Gilded Squid', 3: 'Pyre Whale' },
  'rime-vole': { 2: 'Echo Giraffe', 3: 'Zephyr Bat' },
  'willow-moose': { 2: 'Bloom Lynx', 3: 'Rime Walrus' },
  'blaze-hamster': { 2: 'Wren Sheep', 3: 'Spruce Bunny' },
  'garnet-fox': { 2: 'Thorn Meerkat', 3: 'Gilded Swan' },
  'petal-zebra': { 2: 'Coral Falcon', 3: 'Glimmer Seal' },
  'dusk-sloth': { 2: 'Wild Firefly', 3: 'Obsidian Pigeon' },
  'fern-calf': { 2: 'Pearl Penguin', 3: 'Sage Hen' },
  'twilight-panda': { 2: 'Storm Mule', 3: 'Noble Stoat' },
  'sun-parrot': { 2: 'Jasper Fish', 3: 'Garnet Lion' },
  'gale-marten': { 2: 'Bramble Badger', 3: 'Lunar Rhino' },
  'obsidian-bison': { 2: 'Rime Otter', 3: 'Pearl Mule' },
  'cinder-foal': { 2: 'Aurora Squid', 3: 'Scarlet Mole' },
  'velvet-otter': { 2: 'Echo Bat', 3: 'Elder Ocelot' },
  'bloom-sheep': { 2: 'Pearl Jaguar', 3: 'Spruce Newt' },
  'glacier-zebra': { 2: 'Sun Falcon', 3: 'Sage Cheetah' },
  'lunar-turtle': { 2: 'Zenith Wren', 3: 'Velvet Wolf' },
  'polar-tapir': { 2: 'Dune Newt', 3: 'Prism Camel' },
  'fern-sheep': { 2: 'Mist Goat', 3: 'Thistle Mule' },
  'umber-parrot': { 2: 'Ember Shrimp', 3: 'Gale Turtle' },
  'pearl-badger': { 2: 'Spirit Otter', 3: 'Saffron Raven' },
  'moon-falcon': { 2: 'Ember Squirrel', 3: 'Thistle Wolf' },
  'violet-moose': { 2: 'Fern Duck', 3: 'Nimbus Bee' },
  'moon-zebra': { 2: 'Lunar Robin', 3: 'Cinder Pigeon' },
  'ash-fox': { 2: 'Thistle Crab', 3: 'Indigo Panther' },
  'wren-tiger': { 2: 'Zircon Piglet', 3: 'Pearl Llama' },
  'wisp-rhino': { 2: 'Gloam Boar', 3: 'Moon Colt' },
  'ivory-hamster': { 2: 'Glimmer Pigeon', 3: 'Lotus Fish' },
  'spruce-goat': { 2: 'Hollow Lobster', 3: 'Zephyr Cheetah' },
  'sun-hedgehog': { 2: 'Crystal Corgi', 3: 'Nectar Marten' },
  'glacier-meerkat': { 2: 'Pearl Moose', 3: 'Gale Bear' },
  'zircon-goat': { 2: 'Spectral Colt', 3: 'Rust Mole' },
  'rose-sheep': { 2: 'Wisp Meerkat', 3: 'Sable Shrimp' },
  'thistle-cheetah': { 2: 'Wisp Possum', 3: 'Violet Leopard' },
  'amber-crab': { 2: 'Garnet Heron', 3: 'Shade Penguin' },
  'titan-stag': { 2: 'Quartz Mole', 3: 'Thorn Koala' },
  'opal-eagle': { 2: 'Fern Sloth', 3: 'Spruce Toucan' },
  'saffron-bison': { 2: 'Mist Leopard', 3: 'Jade Whale' },
  'garnet-seal': { 2: 'Zircon Penguin', 3: 'Citrine Turtle' },
  'umber-ram': { 2: 'Wren Bunny', 3: 'Beryl Zebra' },
  'solar-rhino': { 2: 'Nectar Ferret', 3: 'Rust Newt' },
  'ash-fish': { 2: 'Glimmer Ram', 3: 'Mist Lamb' },
  'zenith-robin': { 2: 'Prism Platypus', 3: 'Aurora Zebra' },
  'crest-moose': { 2: 'Crystal Boar', 3: 'Aurora Crab' },
  'shade-rhino': { 2: 'Cloud Panda', 3: 'Nimbus Tapir' },
  'zenith-zebra': { 2: 'Mire Turtle', 3: 'Saffron Marten' },
  'pyre-octopus': { 2: 'Bloom Panther', 3: 'Rust Meerkat' },
  'bramble-lamb': { 2: 'Coral Tiger', 3: 'Opal Squid' },
  'sun-possum': { 2: 'Violet Squirrel', 3: 'Verdant Marmot' },
  'ochre-hippo': { 2: 'Blaze Camel', 3: 'Glimmer Wren' },
  'wisp-zebra': { 2: 'Ember Colt', 3: 'Aurel Panther' },
  'kelpie-walrus': { 2: 'Spectral Pony', 3: 'Twilight Squirrel' },
  'umber-walrus': { 2: 'Crest Goat', 3: 'Cinder Corgi' },
  'petal-calf': { 2: 'Twilight Giraffe', 3: 'Spruce Llama' },
  'aurora-platypus': { 2: 'Crystal Seal', 3: 'Beryl Rhino' },
  'spectral-heron': { 2: 'Scarlet Boar', 3: 'Crest Puppy' },
  'ivory-corgi': { 2: 'Mire Falcon', 3: 'Cinder Lynx' },
  'haze-bear': { 2: 'Prism Llama', 3: 'Mist Wren' },
  'dusk-panther': { 2: 'Fern Puppy', 3: 'Saffron Eagle' },
  'tide-gecko': { 2: 'Pyre Panther', 3: 'Pearl Dolphin' },
  'radiant-fox': { 2: 'Petal Mule', 3: 'Glimmer Lynx' },
  'obsidian-sheep': { 2: 'Drift Firefly', 3: 'Rose Leopard' },
  'kelpie-joey': { 2: 'Ochre Pigeon', 3: 'Wild Ferret' },
  'thorn-toucan': { 2: 'Crest Foal', 3: 'Polar Hen' },
  'indigo-ferret': { 2: 'Moss Lion', 3: 'Moon Lion' },
  'velvet-mule': { 2: 'Ash Ram', 3: 'Crest Giraffe' },
  'polar-seal': { 2: 'Vesper Toucan', 3: 'Dawn Stoat' },
  'nimbus-llama': { 2: 'Pearl Squirrel', 3: 'Quartz Firefly' },
  'rime-llama': { 2: 'Sapphire Bat', 3: 'Spruce Octopus' },
  'wild-jaguar': { 2: 'Echo Meerkat', 3: 'Sage Seal' },
  'beryl-cheetah': { 2: 'Ochre Shark', 3: 'Glimmer Colt' },
  'tide-badger': { 2: 'Coral Colt', 3: 'Hollow Vole' },
  'glacier-eagle': { 2: 'Sage Colt', 3: 'Drift Penguin' },
  'crystal-stag': { 2: 'Twilight Koala', 3: 'Amber Pigeon' },
  'gale-joey': { 2: 'Wisp Robin', 3: 'Lotus Camel' },
  'prism-panda': { 2: 'Polar Meerkat', 3: 'Soothe Leopard' },
  'jasper-snail': { 2: 'Blaze Toucan', 3: 'Ash Llama' },
  'noble-toucan': { 2: 'Twilight Frog', 3: 'Scarlet Joey' },
  'glimmer-marten': { 2: 'Crystal Ferret', 3: 'Elder Vole' },
};

/** True when the card can be upgraded and evolved (the 1080 normal cards). */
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
 * Clean the upgrade maps of a save. Only the 1080 normal cards are kept.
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
