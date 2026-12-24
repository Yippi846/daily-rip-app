// Card catalog and pack rolling for Daily Rip.
// 100 creatures with original, free-to-use pictures, plus four special cards:
// Freddie Mercury, Brian May, Roger Taylor and John Deacon (rarity "untouchable"),
// owned only by the username Freddie_Mercury.
// Their pictures are free-licensed photographs (see README.md, "Photo credits").
// Every card has a picture at images/cards/<id>.jpg (see the image field).

export const RARITIES = ['common', 'rare', 'epic', 'legendary'];

// Special rarity: never in packs, rewards or computer picks. Not part of RARITIES.
export const SPECIAL_RARITY = 'untouchable';
export const UNTOUCHABLE_ID = 'freddie-mercury';
export const SPECIAL_CARD_IDS = ['freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon'];

// The Sushi joke card. Only the username Sushi gets it (from the online service).
// It is never in packs, rewards or computer picks.
export const SUSHI_USERNAME = 'Sushi';
export const SUSHI_RARITY = 'joke';
export const SUSHI_CARD_ID = 'sushi-loser';
export const ALL_SPECIAL_CARD_IDS = [...SPECIAL_CARD_IDS, SUSHI_CARD_ID];

// `weight` is used for the first two cards in a pack.
// `lateWeight` is used for the last card, which never comes out common.
export const RARITY_INFO = {
  common: { label: 'Common', color: 0x95a5a6, weight: 62, lateWeight: 0 },
  rare: { label: 'Rare', color: 0x3498db, weight: 25, lateWeight: 55 },
  epic: { label: 'Epic', color: 0x9b59b6, weight: 10, lateWeight: 35 },
  legendary: { label: 'Legendary', color: 0xf1c40f, weight: 3, lateWeight: 10 },
  untouchable: { label: 'Untouchable', color: 0xffd700, weight: 0, lateWeight: 0 },
  joke: { label: 'Loser', color: 0xff4d6d, weight: 0, lateWeight: 0 },
};

export const PACK_SIZE = 3;

// Rarity pools: 36 Common, 30 Rare, 22 Epic, 12 Legendary = 100 cards.
// Stats stay in a fair band per rarity (attack + health):
//   Common 22-24, Rare 29-30, Epic 34-35, Legendary 40-42.
// Attack and health are higher than in 1.12.1. Every normal card has at least
// 16 health, so a normal battle cannot end before move 3 (fastest case).
const RAW_CARDS = [
  // ---------- Common (36) ----------
  {
    id: 'nibbles-sock-goblin',
    name: 'Nibbles the Sock Goblin',
    emoji: '🧦',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Snack Attack', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'mochi-moth',
    name: 'Mochi Moth',
    emoji: '🦋',
    rarity: 'common',
    attack: 4,
    health: 19,
    ability: { name: 'Dust Puff', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'pebble-penguin',
    name: 'Pebble Penguin',
    emoji: '🐧',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Belly Slide', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'burp-frog',
    name: 'Burp Frog',
    emoji: '🐸',
    rarity: 'common',
    attack: 5,
    health: 17,
    ability: { name: 'Big Burp', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'sleepy-snail',
    name: 'Sleepy Snail',
    emoji: '🐌',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Nap Time', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'bubble-bee',
    name: 'Bubble Bee',
    emoji: '🐝',
    rarity: 'common',
    attack: 6,
    health: 16,
    ability: { name: 'Sticky Buzz', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'puddle-duck',
    name: 'Puddle Duck',
    emoji: '🦆',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Splash Nap', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'crumb-pigeon',
    name: 'Crumb Pigeon',
    emoji: '🐦',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Peck Power', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'mossy-turtle',
    name: 'Mossy Turtle',
    emoji: '🐢',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Shell Up', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'dizzy-bat',
    name: 'Dizzy Bat',
    emoji: '🦇',
    rarity: 'common',
    attack: 5,
    health: 17,
    ability: { name: 'Echo Squeak', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'nibble-rabbit',
    name: 'Nibble Rabbit',
    emoji: '🐰',
    rarity: 'common',
    attack: 6,
    health: 16,
    ability: { name: 'Carrot Charge', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'sandy-hermit',
    name: 'Sandy Hermit',
    emoji: '🦀',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Pinch Guard', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'puddle-squid',
    name: 'Puddle Squid',
    emoji: '🦑',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Inky Sip', type: 'drain', value: 1, text: 'Deal 1 damage and heal 1 HP.' },
  },
  {
    id: 'woolly-sheep',
    name: 'Woolly Sheep',
    emoji: '🐑',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Warm Fluff', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'acorn-squirrel',
    name: 'Acorn Squirrel',
    emoji: '🐿️',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Nut Toss', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'sticky-gecko',
    name: 'Sticky Gecko',
    emoji: '🦎',
    rarity: 'common',
    attack: 5,
    health: 17,
    ability: { name: 'Tongue Snap', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'peeping-chick',
    name: 'Peeping Chick',
    emoji: '🐤',
    rarity: 'common',
    attack: 4,
    health: 19,
    ability: { name: 'Cheep Cheer', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'grumpy-goat',
    name: 'Grumpy Goat',
    emoji: '🐐',
    rarity: 'common',
    attack: 6,
    health: 17,
    ability: { name: 'Headbutt', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'bubble-goldfish',
    name: 'Bubble Goldfish',
    emoji: '🐠',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Bubble Wrap', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'snoozy-sloth',
    name: 'Snoozy Sloth',
    emoji: '🦥',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Slow Snooze', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'hop-hop-joey',
    name: 'Hop Hop Joey',
    emoji: '🦘',
    rarity: 'common',
    attack: 6,
    health: 16,
    ability: { name: 'Spring Kick', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'muddy-piglet',
    name: 'Muddy Piglet',
    emoji: '🐷',
    rarity: 'common',
    attack: 5,
    health: 19,
    ability: { name: 'Mud Mask', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'clucky-hen',
    name: 'Clucky Hen',
    emoji: '🐔',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Feather Fluff', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'bramble-hedgehog',
    name: 'Bramble Hedgehog',
    emoji: '🦔',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Spike Ball', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'dust-bunny',
    name: 'Dust Bunny',
    emoji: '🐇',
    rarity: 'common',
    attack: 5,
    health: 17,
    ability: { name: 'Sneeze Cloud', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'lantern-firefly',
    name: 'Lantern Firefly',
    emoji: '🪲',
    rarity: 'common',
    attack: 4,
    health: 19,
    ability: { name: 'Glow Spark', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'snow-pup',
    name: 'Snow Pup',
    emoji: '🐶',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Snow Lick', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'cocoa-mouse',
    name: 'Cocoa Mouse',
    emoji: '🐭',
    rarity: 'common',
    attack: 5,
    health: 17,
    ability: { name: 'Warm Sip', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'moss-froglet',
    name: 'Moss Froglet',
    emoji: '🐸',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Dew Drop', type: 'heal', value: 2, text: 'Heal 2 HP.' },
  },
  {
    id: 'twig-stick-bug',
    name: 'Twig Stick Bug',
    emoji: '🦗',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Camouflage', type: 'shield', value: 2, text: 'Gain 2 shield.' },
  },
  {
    id: 'pocket-hamster',
    name: 'Pocket Hamster',
    emoji: '🐹',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Cheek Puff', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'tiny-octo',
    name: 'Tiny Octo',
    emoji: '🐙',
    rarity: 'common',
    attack: 5,
    health: 17,
    ability: { name: 'Tiny Squeeze', type: 'drain', value: 1, text: 'Deal 1 damage and heal 1 HP.' },
  },
  {
    id: 'marshmallow-mole',
    name: 'Marshmallow Mole',
    emoji: '🦫',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Soft Dig', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'puddle-newt',
    name: 'Puddle Newt',
    emoji: '🦎',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Dew Sip', type: 'drain', value: 1, text: 'Deal 1 damage and heal 1 HP.' },
  },
  {
    id: 'candy-crab',
    name: 'Candy Crab',
    emoji: '🍬',
    rarity: 'common',
    attack: 5,
    health: 18,
    ability: { name: 'Sugar Pinch', type: 'boost', value: 2, text: 'Next attack deals +2 damage.' },
  },
  {
    id: 'sleepy-koala',
    name: 'Sleepy Koala',
    emoji: '🐨',
    rarity: 'common',
    attack: 4,
    health: 20,
    ability: { name: 'Eucalyptus Nap', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },

  // ---------- Rare (30) ----------
  {
    id: 'crumpet-corgi',
    name: 'Crumpet Corgi',
    emoji: '🐕',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Zoomies', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'sir-waffles',
    name: 'Sir Waffles',
    emoji: '🧇',
    rarity: 'rare',
    attack: 7,
    health: 23,
    ability: { name: 'Syrup Shield', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'gremlin-toaster',
    name: 'Gremlin Toaster',
    emoji: '🍞',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Crumb Shot', type: 'drain', value: 2, text: 'Deal 2 damage and heal 2 HP.' },
  },
  {
    id: 'spaghetti-cat',
    name: 'Spaghetti Cat',
    emoji: '🍝',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Noodle Lasso', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'blobfish-baron',
    name: 'Blobfish Baron',
    emoji: '🐟',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Soggy Hug', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'ember-fox',
    name: 'Ember Fox',
    emoji: '🦊',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Cinder Dash', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'frost-ferret',
    name: 'Frost Ferret',
    emoji: '🦡',
    rarity: 'rare',
    attack: 7,
    health: 23,
    ability: { name: 'Ice Coat', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'cactus-cowboy',
    name: 'Cactus Cowboy',
    emoji: '🌵',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Prickle Vest', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'lava-llama',
    name: 'Lava Llama',
    emoji: '🦙',
    rarity: 'rare',
    attack: 8,
    health: 22,
    ability: { name: 'Hot Spit', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'storm-jellyfish',
    name: 'Storm Jellyfish',
    emoji: '🪼',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Zap Sting', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'mango-monkey',
    name: 'Mango Monkey',
    emoji: '🐒',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Juice Break', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'disco-worm',
    name: 'Disco Worm',
    emoji: '🪱',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Wiggle Groove', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'knight-owl',
    name: 'Knight Owl',
    emoji: '🦉',
    rarity: 'rare',
    attack: 7,
    health: 23,
    ability: { name: 'Feather Armor', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'pirate-parrot',
    name: 'Pirate Parrot',
    emoji: '🦜',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Plunder Peck', type: 'drain', value: 2, text: 'Deal 2 damage and heal 2 HP.' },
  },
  {
    id: 'ninja-noodle',
    name: 'Ninja Noodle',
    emoji: '🍜',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Slurp Wrap', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'bamboo-panda',
    name: 'Bamboo Panda',
    emoji: '🐼',
    rarity: 'rare',
    attack: 7,
    health: 23,
    ability: { name: 'Bamboo Snack', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'cannon-shrimp',
    name: 'Cannon Shrimp',
    emoji: '🦐',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Pop Shot', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'magnet-mouse',
    name: 'Magnet Mouse',
    emoji: '🧲',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Pull Pulse', type: 'drain', value: 2, text: 'Deal 2 damage and heal 2 HP.' },
  },
  {
    id: 'boulder-badger',
    name: 'Boulder Badger',
    emoji: '🪨',
    rarity: 'rare',
    attack: 8,
    health: 22,
    ability: { name: 'Rock Roll', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'salsa-snake',
    name: 'Salsa Snake',
    emoji: '🐍',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Spicy Bite', type: 'drain', value: 2, text: 'Deal 2 damage and heal 2 HP.' },
  },
  {
    id: 'bubblegum-yeti',
    name: 'Bubblegum Yeti',
    emoji: '🧊',
    rarity: 'rare',
    attack: 8,
    health: 22,
    ability: { name: 'Minty Fur', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'trumpet-elephant',
    name: 'Trumpet Elephant',
    emoji: '🐘',
    rarity: 'rare',
    attack: 7,
    health: 23,
    ability: { name: 'Loud Toot', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'coconut-crab',
    name: 'Coconut Crab',
    emoji: '🥥',
    rarity: 'rare',
    attack: 8,
    health: 22,
    ability: { name: 'Hard Shell', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'zigzag-zebra',
    name: 'Zigzag Zebra',
    emoji: '🦓',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Striped Charge', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'potion-possum',
    name: 'Potion Possum',
    emoji: '🧪',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Fizz Tonic', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },
  {
    id: 'rocket-raccoon',
    name: 'Rocket Raccoon',
    emoji: '🚀',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Blast Off', type: 'boost', value: 3, text: 'Next attack deals +3 damage.' },
  },
  {
    id: 'sushi-seal',
    name: 'Sushi Seal',
    emoji: '🍣',
    rarity: 'rare',
    attack: 7,
    health: 22,
    ability: { name: 'Roll Up', type: 'shield', value: 3, text: 'Gain 3 shield.' },
  },
  {
    id: 'tornado-toucan',
    name: 'Tornado Toucan',
    emoji: '🌪️',
    rarity: 'rare',
    attack: 8,
    health: 21,
    ability: { name: 'Spin Beak', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'honey-badger',
    name: 'Honey Badger',
    emoji: '🍯',
    rarity: 'rare',
    attack: 8,
    health: 22,
    ability: { name: 'Sticky Swipe', type: 'drain', value: 2, text: 'Deal 2 damage and heal 2 HP.' },
  },
  {
    id: 'lantern-lizard',
    name: 'Lantern Lizard',
    emoji: '🏮',
    rarity: 'rare',
    attack: 7,
    health: 23,
    ability: { name: 'Warm Glow', type: 'heal', value: 3, text: 'Heal 3 HP.' },
  },

  // ---------- Epic (22) ----------
  {
    id: 'thunder-hamster',
    name: 'Thunder Hamster',
    emoji: '⚡',
    rarity: 'epic',
    attack: 10,
    health: 24,
    ability: { name: 'Static Zap', type: 'drain', value: 3, text: 'Deal 3 damage and heal 3 HP.' },
  },
  {
    id: 'capsule-dragon',
    name: 'Capsule Dragon',
    emoji: '🐉',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Toy Flame', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'ghost-pickle',
    name: 'Ghost Pickle',
    emoji: '🥒',
    rarity: 'epic',
    attack: 9,
    health: 25,
    ability: { name: 'Spooky Brine', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'cuddle-kraken',
    name: 'Cuddle Kraken',
    emoji: '🐙',
    rarity: 'epic',
    attack: 9,
    health: 26,
    ability: { name: 'Eight Hugs', type: 'heal', value: 4, text: 'Heal 4 HP.' },
  },
  {
    id: 'volcano-tortoise',
    name: 'Volcano Tortoise',
    emoji: '🌋',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Magma Shell', type: 'shield', value: 4, text: 'Gain 4 shield.' },
  },
  {
    id: 'ice-queen-owl',
    name: 'Ice Queen Owl',
    emoji: '❄️',
    rarity: 'epic',
    attack: 10,
    health: 24,
    ability: { name: 'Freeze Gaze', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'storm-dragon',
    name: 'Storm Dragon',
    emoji: '🌩️',
    rarity: 'epic',
    attack: 11,
    health: 24,
    ability: { name: 'Thunder Wing', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'crystal-unicorn',
    name: 'Crystal Unicorn',
    emoji: '🦄',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Prism Horn', type: 'heal', value: 4, text: 'Heal 4 HP.' },
  },
  {
    id: 'shadow-panther',
    name: 'Shadow Panther',
    emoji: '🐆',
    rarity: 'epic',
    attack: 11,
    health: 24,
    ability: { name: 'Night Pounce', type: 'drain', value: 3, text: 'Deal 3 damage and heal 3 HP.' },
  },
  {
    id: 'golden-griffin',
    name: 'Golden Griffin',
    emoji: '🦅',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Sun Dive', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'mecha-gorilla',
    name: 'Mecha Gorilla',
    emoji: '🤖',
    rarity: 'epic',
    attack: 11,
    health: 24,
    ability: { name: 'Steel Fists', type: 'shield', value: 4, text: 'Gain 4 shield.' },
  },
  {
    id: 'coral-leviathan',
    name: 'Coral Leviathan',
    emoji: '🐚',
    rarity: 'epic',
    attack: 9,
    health: 25,
    ability: { name: 'Tidal Hug', type: 'heal', value: 4, text: 'Heal 4 HP.' },
  },
  {
    id: 'sandworm-sultan',
    name: 'Sandworm Sultan',
    emoji: '🐛',
    rarity: 'epic',
    attack: 10,
    health: 24,
    ability: { name: 'Dune Gulp', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'plasma-phoenix',
    name: 'Plasma Phoenix',
    emoji: '🔥',
    rarity: 'epic',
    attack: 11,
    health: 24,
    ability: { name: 'Rebirth Flame', type: 'drain', value: 3, text: 'Deal 3 damage and heal 3 HP.' },
  },
  {
    id: 'mushroom-monarch',
    name: 'Mushroom Monarch',
    emoji: '🍄',
    rarity: 'epic',
    attack: 9,
    health: 25,
    ability: { name: 'Spore Feast', type: 'heal', value: 4, text: 'Heal 4 HP.' },
  },
  {
    id: 'comet-cheetah',
    name: 'Comet Cheetah',
    emoji: '☄️',
    rarity: 'epic',
    attack: 11,
    health: 24,
    ability: { name: 'Meteor Dash', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'deep-sea-angler',
    name: 'Deep Sea Angler',
    emoji: '🎣',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Lure Bite', type: 'drain', value: 3, text: 'Deal 3 damage and heal 3 HP.' },
  },
  {
    id: 'clockwork-crab',
    name: 'Clockwork Crab',
    emoji: '⚙️',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Gear Guard', type: 'shield', value: 4, text: 'Gain 4 shield.' },
  },
  {
    id: 'dream-tapir',
    name: 'Dream Tapir',
    emoji: '💤',
    rarity: 'epic',
    attack: 9,
    health: 25,
    ability: { name: 'Sweet Dreams', type: 'heal', value: 4, text: 'Heal 4 HP.' },
  },
  {
    id: 'thunder-rhino',
    name: 'Thunder Rhino',
    emoji: '🦏',
    rarity: 'epic',
    attack: 11,
    health: 24,
    ability: { name: 'Charge Bolt', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'frost-golem',
    name: 'Frost Golem',
    emoji: '⛄',
    rarity: 'epic',
    attack: 10,
    health: 25,
    ability: { name: 'Ice Wall', type: 'shield', value: 4, text: 'Gain 4 shield.' },
  },
  {
    id: 'toxic-toad',
    name: 'Toxic Toad',
    emoji: '☠️',
    rarity: 'epic',
    attack: 10,
    health: 24,
    ability: { name: 'Poison Croak', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },

  // ---------- Legendary (12) ----------
  {
    id: 'orbit-otter',
    name: 'Orbit Otter',
    emoji: '🦦',
    rarity: 'legendary',
    attack: 12,
    health: 28,
    ability: { name: 'Gravity Belly', type: 'boost', value: 4, text: 'Next attack deals +4 damage.' },
  },
  {
    id: 'rainbow-axolotl',
    name: 'Rainbow Axolotl',
    emoji: '🌈',
    rarity: 'legendary',
    attack: 11,
    health: 29,
    ability: { name: 'Regrow Tail', type: 'heal', value: 5, text: 'Heal 5 HP.' },
  },
  {
    id: 'king-gummy',
    name: 'King Gummy',
    emoji: '👑',
    rarity: 'legendary',
    attack: 13,
    health: 28,
    ability: { name: 'Gummy Trap', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'star-whale',
    name: 'Star Whale',
    emoji: '🐋',
    rarity: 'legendary',
    attack: 12,
    health: 30,
    ability: { name: 'Deep Hug', type: 'shield', value: 5, text: 'Gain 5 shield.' },
  },
  {
    id: 'solar-lion',
    name: 'Solar Lion',
    emoji: '🦁',
    rarity: 'legendary',
    attack: 13,
    health: 28,
    ability: { name: 'Sun Roar', type: 'boost', value: 5, text: 'Next attack deals +5 damage.' },
  },
  {
    id: 'lunar-wolf',
    name: 'Lunar Wolf',
    emoji: '🐺',
    rarity: 'legendary',
    attack: 12,
    health: 29,
    ability: { name: 'Moon Howl', type: 'heal', value: 5, text: 'Heal 5 HP.' },
  },
  {
    id: 'elder-phoenix',
    name: 'Elder Phoenix',
    emoji: '🐦',
    rarity: 'legendary',
    attack: 13,
    health: 28,
    ability: { name: 'Rebirth Fire', type: 'drain', value: 4, text: 'Deal 4 damage and heal 4 HP.' },
  },
  {
    id: 'abyss-dragon',
    name: 'Abyss Dragon',
    emoji: '🐲',
    rarity: 'legendary',
    attack: 13,
    health: 28,
    ability: { name: 'Void Roar', type: 'stun', value: 0, text: 'The enemy skips their next turn.' },
  },
  {
    id: 'world-turtle',
    name: 'World Turtle',
    emoji: '🌍',
    rarity: 'legendary',
    attack: 12,
    health: 30,
    ability: { name: 'Island Shell', type: 'shield', value: 5, text: 'Gain 5 shield.' },
  },
  {
    id: 'celestial-stag',
    name: 'Celestial Stag',
    emoji: '🦌',
    rarity: 'legendary',
    attack: 12,
    health: 29,
    ability: { name: 'Star Antlers', type: 'heal', value: 5, text: 'Heal 5 HP.' },
  },
  {
    id: 'chaos-kitty',
    name: 'Chaos Kitty',
    emoji: '😼',
    rarity: 'legendary',
    attack: 13,
    health: 28,
    ability: { name: 'Nine Lives Fury', type: 'boost', value: 5, text: 'Next attack deals +5 damage.' },
  },
  {
    id: 'aurora-serpent',
    name: 'Aurora Serpent',
    emoji: '🌌',
    rarity: 'legendary',
    attack: 12,
    health: 29,
    ability: { name: 'Polar Glow', type: 'drain', value: 4, text: 'Deal 4 damage and heal 4 HP.' },
  },

  // ---------- Special (4) - only for the username Freddie_Mercury ----------
  {
    id: 'freddie-mercury',
    name: 'Freddie Mercury',
    emoji: '🎤',
    rarity: 'untouchable',
    attack: 3939,
    health: 3939,
    ability: {
      name: 'Untouchable',
      type: 'untouchable',
      value: 0,
      text: 'Takes no damage. No attack or ability can hurt or stop him.',
    },
    // Two named moves. Freddie_Mercury picks either one on every turn.
    moves: [
      {
        id: 'death-on-two-legs',
        name: 'Death on Two Legs',
        type: 'strike',
        icon: '🗡️',
        text: 'Hits hard. Deals 3939 damage.',
      },
      {
        id: 'mr-bad-guy',
        name: 'Mr. Bad Guy',
        type: 'power-up',
        icon: '😈',
        boost: 500,
        heal: 500,
        text: 'Next attack deals +500 damage. Heal 500 HP.',
      },
    ],
  },
  {
    id: 'brian-may',
    name: 'Brian May',
    emoji: '🎸',
    rarity: 'untouchable',
    attack: 3939,
    health: 3939,
    ability: {
      name: 'Untouchable',
      type: 'untouchable',
      value: 0,
      text: 'Takes no damage. No attack or ability can hurt or stop them.',
    },
    moves: [
      {
        id: 'all-dead-all-dead',
        name: 'All Dead, All Dead',
        type: 'strike',
        icon: '🎸',
        bonus: 500,
        text: 'Hits hard. Deals 4439 damage.',
      },
      {
        id: 'too-much-love-will-kill-you',
        name: 'Too Much Love Will Kill You',
        type: 'power-up',
        icon: '💜',
        boost: 400,
        heal: 700,
        text: 'Next attack deals +400 damage. Heal 700 HP.',
      },
    ],
  },
  {
    id: 'roger-taylor',
    name: 'Roger Taylor',
    emoji: '🥁',
    rarity: 'untouchable',
    attack: 3939,
    health: 3939,
    ability: {
      name: 'Untouchable',
      type: 'untouchable',
      value: 0,
      text: 'Takes no damage. No attack or ability can hurt or stop them.',
    },
    moves: [
      {
        id: 'im-in-love-with-my-car',
        name: "I'm in Love with My Car",
        type: 'strike',
        icon: '🚗',
        bonus: 900,
        text: 'Hits hard. Deals 4839 damage.',
      },
      {
        id: 'we-will-rock-you',
        name: 'We Will Rock You',
        type: 'power-up',
        icon: '👏',
        boost: 900,
        heal: 200,
        text: 'Next attack deals +900 damage. Heal 200 HP.',
      },
    ],
  },
  // ---------- Sushi joke card (only for the username Sushi) ----------
  {
    id: SUSHI_CARD_ID,
    name: 'Sushi the Loser',
    emoji: '🤡',
    rarity: SUSHI_RARITY,
    attack: -99,
    health: 0.1,
    loser: true,
    ability: {
      name: 'registered no d',
      type: 'heal_foe',
      value: 99,
      text: 'Heals the opponent by 99 HP.',
    },
    moves: [
      {
        id: 'registered-no-d',
        name: 'registered no d',
        type: 'heal-foe',
        icon: '🤡',
        heal: 99,
        text: 'Heals the opponent by 99 HP.',
      },
    ],
  },
  {
    id: 'john-deacon',
    name: 'John Deacon',
    emoji: '🎹',
    rarity: 'untouchable',
    attack: 3939,
    health: 3939,
    ability: {
      name: 'Untouchable',
      type: 'untouchable',
      value: 0,
      text: 'Takes no damage. No attack or ability can hurt or stop them.',
    },
    moves: [
      {
        id: 'youre-my-best-friend',
        name: "You're My Best Friend",
        type: 'power-up',
        icon: '🤝',
        boost: 300,
        heal: 1000,
        text: 'Next attack deals +300 damage. Heal 1000 HP.',
      },
      {
        id: 'i-want-to-break-free',
        name: 'I Want to Break Free',
        type: 'strike',
        icon: '🕊️',
        bonus: 300,
        text: 'Hits hard. Deals 4239 damage.',
      },
    ],
  },
];

export const CARDS = RAW_CARDS.map((card) => ({
  ...card,
  image: `images/cards/${card.id}.jpg`,
}));

const byId = new Map(CARDS.map((card) => [card.id, card]));
// Pack pools only hold the four normal rarities. The special cards are never here.
const byRarity = new Map(
  RARITIES.map((rarity) => [rarity, CARDS.filter((card) => card.rarity === rarity)]),
);

/** The 100 normal cards. Packs, rewards and computer picks use only these. */
export const NORMAL_CARDS = CARDS.filter((card) => RARITIES.includes(card.rarity));

/** The four Untouchable band cards. */
export const SPECIAL_CARDS = CARDS.filter((card) => card.rarity === SPECIAL_RARITY);

/** The Sushi joke card. */
export const JOKE_CARDS = CARDS.filter((card) => card.rarity === SUSHI_RARITY);

/** True for the special cards that are not in the packs (band cards and the Sushi card). */
export function isSpecialCard(card) {
  return Boolean(card) && (card.rarity === SPECIAL_RARITY || card.rarity === SUSHI_RARITY);
}

export const CARD_IDS = CARDS.map((card) => card.id);

/** Get a card by id. Returns undefined when the id is unknown. */
export function getCard(id) {
  return byId.get(id);
}

/** Pick a rarity using the given weights. */
function pickWeighted(entries, rng) {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll < 0) return key;
  }
  return entries[entries.length - 1][0];
}

/** Roll a rarity. `late` uses the boosted weights for the last card in a pack. */
export function rollRarity(rng = Math.random, { late = false } = {}) {
  const entries = RARITIES.map((rarity) => [
    rarity,
    late ? RARITY_INFO[rarity].lateWeight : RARITY_INFO[rarity].weight,
  ]);
  return pickWeighted(entries, rng);
}

/** Roll one random card, optionally of a fixed rarity. */
export function rollCard(rng = Math.random, { rarity } = {}) {
  const pool = byRarity.get(rarity ?? rollRarity(rng));
  const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[index];
}

/**
 * Roll a pack of 3 cards. The first two cards use normal odds.
 * The third card is never common (boosted odds).
 * The pack is sorted from lowest to highest rarity, so the best card is revealed last.
 */
export function rollPack(rng = Math.random) {
  const cards = [];
  for (let i = 0; i < PACK_SIZE; i += 1) {
    const rarity = rollRarity(rng, { late: i === PACK_SIZE - 1 });
    cards.push(rollCard(rng, { rarity }));
  }
  return cards.sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity));
}
