// Story mode: a 20-chapter, four-act campaign set in the world of the Rip.
// Pure rules and story text. No DOM, no storage. Easy to test.
//
// The Rip is a tear in the world. Creatures called Rips come through it and
// bind to a Ripper as cards. Duplicate cards are echoes of the same life.
// The eight tiers are the eight broken ranks of the Conclave.
// The four Queen band cards (Freddie_Mercury only) are never used here.

import { NORMAL_CARDS, RARITIES, getCard } from './cards.js';
import { AI_ID, PLAYER_ID } from './ai.js';
import { createBattle } from './game.js';

export const STORY_REWARD_NOTE = 'First clear gives bonus coins. You can replay any cleared chapter.';
export const STORY_TWIST_CHAPTER = 10;

export const STORY_ACTS = [
  { id: 1, title: 'The Tear in the Field', subtitle: 'Common to Rare. The first seals open.' },
  { id: 2, title: 'The Broken Ranks', subtitle: 'Rare to Legendary. A friend falls, and a truth comes out.' },
  { id: 3, title: "The Warden's War", subtitle: 'Legendary to Ancient. Old vows and older lies.' },
  { id: 4, title: 'The Last Gate', subtitle: 'Ancient to Divine. The first lord waits.' },
];

// Recurring people in the story. Each has a small portrait card image.
export const STORY_CHARACTERS = {
  narrator: { name: 'Narrator', role: 'Story', portrait: 'copper-fish' },
  player: { name: 'You', role: 'New Ripper', portrait: 'star-whale' },
  mentor: { name: 'Seren Vail', role: 'Your mentor', portrait: 'star-whale' },
  rival: { name: 'Kestrel Dune', role: 'Rival Ripper', portrait: 'ember-fox' },
  brann: { name: 'Brann Hollow', role: 'Friend', portrait: 'crumpet-corgi' },
  mirelle: { name: 'High Warden Mirelle', role: 'Conclave warden', portrait: 'fossil-dragon' },
  vaelor: { name: 'Lord Vaelor', role: 'First lord of the Conclave', portrait: 'divine-dragon' },
};

// A scene is [speakerKey, line]. "boss" uses the chapter's boss name and card.
const RAW_CHAPTERS = [
  // -----------------------------------------------------------------------
  // ACT I: THE TEAR IN THE FIELD
  // -----------------------------------------------------------------------
  {
    id: 1,
    act: 1,
    title: 'The Tear in the Field',
    tier: 'common',
    cardId: 'copper-fish',
    boss: 'Warden Tallow',
    difficulty: 'easy',
    reward: 10,
    codex: ['the-rip'],
    scenes: [
      ['narrator', 'A cold morning. The wheat field has a wound in the air.'],
      ['player', 'It was not there last night. It hums like a struck bell.'],
      ['mentor', 'That is the Rip. Stay close. Do not touch it without a binding word.'],
      ['boss', 'Halt, newblood. I am Warden Tallow. I keep the first seal, and you are standing on it.'],
      ['mentor', 'Tallow is loyal to the Conclave. Beat them, and the seal will hear you.'],
    ],
    win: 'Tallow kneels. "The seal accepts you. That has not happened in years."',
    lore: 'The Rip is a tear in the world. Rips slip through it, and a Ripper can bind them.',
  },
  {
    id: 2,
    act: 1,
    title: 'Echoes in the Grass',
    tier: 'common',
    cardId: 'mossy-turtle',
    boss: 'Warden Bracken',
    difficulty: 'easy',
    reward: 12,
    codex: ['rips-and-echoes'],
    scenes: [
      ['narrator', 'The grass moves. Something small watches from the stalks.'],
      ['brann', 'Hey! Newblood! I am Brann. I heard the bell too.'],
      ['player', 'A card fell out of the Rip. It has a face. It is breathing.'],
      ['mentor', 'That is a Rip. It is bound to you now. Its life is in your binder.'],
      ['boss', 'I am Bracken. You carry two copies of one Rip. Echoes. The same life, tied twice.'],
    ],
    win: 'Bracken nods slowly. "Echoes are not extra lives. They are the same one, called twice."',
    lore: 'A duplicate card is an echo: the same Rip, bound again. It is not a new life.',
  },
  {
    id: 3,
    act: 1,
    title: 'The Bell at the Border',
    tier: 'common',
    cardId: 'mochi-moth',
    boss: 'Warden Pella',
    difficulty: 'easy',
    reward: 15,
    codex: ['the-binder'],
    scenes: [
      ['narrator', 'At the border stone, a small warden rings a bronze bell.'],
      ['boss', 'I am Pella. The Conclave set eight ranks to guard the Rip. The lowest ranks are stone and dust.'],
      ['brann', 'Eight ranks? I thought those were just card colours.'],
      ['mentor', 'They were people once. Rippers. Each rank was sealed away when its founders fell.'],
      ['player', 'Then the cards are not just power. They are pieces of an order.'],
    ],
    win: 'Pella points past the stone. "The Rare Gate is open. Kestrel is already there."',
    lore: 'A binder is power because every bound Rip lends its strength to the Ripper who holds it.',
  },
  {
    id: 4,
    act: 1,
    title: "The Rival's Mark",
    tier: 'rare',
    cardId: 'ember-fox',
    boss: 'Kestrel Dune',
    difficulty: 'normal',
    reward: 18,
    codex: ['the-conclave'],
    scenes: [
      ['narrator', 'A girl in a patched coat waits at the Rare Gate. A fox of smoke curls at her feet.'],
      ['mentor', 'Kestrel has guarded this gate for two years. She is quick, and she is proud.'],
      ['rival', 'Kestrel Dune. Two years a Ripper. You have been one for what, two days?'],
      ['player', 'Long enough to get past three wardens.'],
      ['rival', 'Wardens bow to anyone. I do not. Show me your binder, newblood.'],
    ],
    win: 'Kestrel spits on the ground. "Fine. You hit hard. Do not expect me to clap."',
    lore: 'The Conclave was made by the first Rippers to control the Rip. Its eight ranks became the eight tiers.',
  },
  {
    id: 5,
    act: 1,
    title: 'The Rare Gate',
    tier: 'rare',
    cardId: 'sir-waffles',
    boss: 'Gate Warden Orla',
    difficulty: 'normal',
    reward: 22,
    codex: ['common-rank'],
    scenes: [
      ['narrator', 'The Rare Gate is a door of blue stone. A warden holds it with one hand.'],
      ['boss', 'I am Orla. I guard the second rank for the Conclave. None pass without a price.'],
      ['mentor', 'Orla is loyal. She will not stop until you show her a stronger will.'],
      ['player', 'Then I will show her.'],
    ],
    win: 'Orla falls to one knee. "You fight like her. Like the one who opened the gate. Ask your mentor what she buried here."',
    lore: 'The Rare Gate remembers the hand that opened the Rip. That hand came from this side.',
  },

  // -----------------------------------------------------------------------
  // ACT II: THE BROKEN RANKS
  // -----------------------------------------------------------------------
  {
    id: 6,
    act: 2,
    title: 'A Loyal Heart',
    tier: 'rare',
    cardId: 'frost-ferret',
    boss: 'Brother Ferris',
    difficulty: 'normal',
    reward: 25,
    codex: ['rare-rank'],
    scenes: [
      ['narrator', 'Beyond the blue gate, a stone cloister leans into the hill.'],
      ['boss', 'I am Brother Ferris. I tend the Rare reliquary. The Conclave is broken, but I still keep my vow.'],
      ['mentor', 'He was kind once. The Conclave made loyalty into a chain.'],
      ['player', 'I do not want to break a man who only kept his word.'],
      ['boss', 'Then beat me gently, Ripper. The seal must see your strength.'],
    ],
    win: 'Ferris smiles through a split lip. "Good. The next vault is louder."',
    lore: 'Rare was the second rank: gate wardens who kept the vaults closed, even after the order fell.',
  },
  {
    id: 7,
    act: 2,
    title: 'The Sealed Vault',
    tier: 'rare',
    cardId: 'storm-jellyfish',
    boss: 'Sister Lumen',
    difficulty: 'normal',
    reward: 28,
    codex: ['the-rival'],
    scenes: [
      ['narrator', 'A vault door floats in the air, held by a web of blue light.'],
      ['rival', 'Took you long enough, newblood. I have been watching this door for a week.'],
      ['player', 'Waiting for me to open it?'],
      ['rival', 'Waiting to see if you are dumb enough to try. Lumen is not like the others.'],
      ['mentor', 'Lumen is loyal to the vault, not to you. Show her why the door must open.'],
      ['boss', 'I am Sister Lumen. The vault is sealed for a reason. Turn back.'],
    ],
    win: 'Lumen lets the web fall. "The seal answers you now. That is what worries me."',
    lore: 'Kestrel Dune wants to be the best Ripper of her age. She hates that you might beat her.',
  },
  {
    id: 8,
    act: 2,
    title: 'The Friend Who Sold You',
    tier: 'epic',
    cardId: 'shadow-panther',
    boss: 'Brann Hollow',
    difficulty: 'normal',
    reward: 32,
    codex: ['brann', 'epic-rank'],
    scenes: [
      ['narrator', 'At the Epic door, Brann waits with a black cat made of shadow.'],
      ['player', 'Brann? You said you were going back to the village.'],
      ['brann', 'I lied. The wardens offered me a rank if I told them where you would be.'],
      ['player', 'We crossed the first field together.'],
      ['brann', 'You are breaking seals, one after another. They said you would wake something terrible. I was scared.'],
      ['brann', 'I am still scared. Fight me, and prove I was wrong.'],
    ],
    win: 'Brann drops his binder. "I was wrong. I am sorry. I hope you can still win without me."',
    lore: 'Epic was the third rank, the Vow-Bearers. Brann broke his vow out of fear, not hate.',
  },
  {
    id: 9,
    act: 2,
    title: 'Two Rippers, One Scar',
    tier: 'epic',
    cardId: 'crystal-unicorn',
    boss: 'Kestrel Dune',
    difficulty: 'normal',
    reward: 35,
    codex: ['the-mentor'],
    scenes: [
      ['narrator', 'Rain falls on the Epic vault. Kestrel stands in the open door.'],
      ['rival', 'I saw your mentor at the Rip the night it opened. She was not running from it.'],
      ['player', 'You are lying.'],
      ['rival', 'I do not lie, newblood. I want the truth more than I want to beat you. But I will still beat you.'],
    ],
    win: 'Kestrel lowers her blade. "Ask her what she lost. Then ask her why the Rip is on our side."',
    lore: 'The Rip was opened from this side. Kestrel saw a hand reach into the tear and pull it wide.',
  },
  {
    id: 10,
    act: 2,
    title: 'The Hand Behind the Tear',
    tier: 'legendary',
    cardId: 'rainbow-axolotl',
    boss: 'Lord Harrow',
    difficulty: 'normal',
    reward: 40,
    codex: ['the-twist', 'the-choice', 'legendary-rank'],
    scenes: [
      ['narrator', 'The Legendary seal is a ring of gold light. Seren Vail waits inside it.'],
      ['boss', 'I am Harrow, last lord of the fifth seal. I will not let the keeper of the tear pass.'],
      ['boss', 'She opened the Rip. From our side. To bring back the dead.'],
      ['player', 'What?'],
      ['mentor', 'My sister Elowen died in the first Ripstorm. I opened the tear to bring her back. Every card you pulled was a life taken from somewhere else.'],
      ['mentor', 'I am sorry. I needed a new Ripper to bind them. I needed you.'],
    ],
    win: 'Harrow falls. The gold seal breaks. "You carry stolen lives, Ripper. What will you do with them?"',
    lore: 'Seren Vail opened the Rip to bring her sister Elowen back. Every card you pulled is a life taken from elsewhere.',
  },

  // -----------------------------------------------------------------------
  // ACT III: THE WARDEN'S WAR
  // -----------------------------------------------------------------------
  {
    id: 11,
    act: 3,
    title: 'Ashes of the Conclave',
    tier: 'legendary',
    cardId: 'solar-lion',
    boss: 'Knight Vane',
    difficulty: 'normal',
    reward: 45,
    codex: ['the-sealed-ranks'],
    scenes: [
      ['narrator', 'The gold road breaks into ash. A knight in cracked gold armor blocks the way.'],
      ['boss', 'I am Vane. Seren Vail was my teacher too. She used us all.'],
      ['player', 'She used me. That does not make the Conclave innocent.'],
      ['boss', 'No. But I still have a vow to keep. The seal says you do not pass.'],
    ],
    win: 'Vane lets the broken seal fall. "Then go and see what her little sister became."',
    lore: 'Seren Vail trained other Rippers before you. Knight Vane learned the same lessons, and the same lies.',
  },
  {
    id: 12,
    act: 3,
    title: 'The Cave That Breathes',
    tier: 'mythic',
    cardId: 'ember-griffin',
    boss: 'Nyx',
    difficulty: 'normal',
    reward: 50,
    codex: ['mythic-rank'],
    scenes: [
      ['narrator', 'The Mythic vault is a cave. Warm wind breathes out of the dark.'],
      ['rival', 'I followed you. Not to fight. I want to see her sister too.'],
      ['player', 'You think Elowen is real?'],
      ['rival', 'The Rip is a door. Doors have two sides. Something came back through it.'],
      ['boss', 'I am Nyx. I guard the sixth rank. The thing you seek has feathers and fire.'],
    ],
    win: 'Nyx bows, smoke curling from her wings. "The deep vault is below. Mind the bones."',
    lore: 'Mythic was the sixth rank. The Conclave hid its greatest mistakes in the caves below.',
  },
  {
    id: 13,
    act: 3,
    title: 'The Silent Archive',
    tier: 'mythic',
    cardId: 'frost-unicorn',
    boss: 'Keeper Sable',
    difficulty: 'normal',
    reward: 55,
    codex: ['the-archive'],
    scenes: [
      ['narrator', 'A library without doors. Books hang in the air like sleeping birds.'],
      ['boss', 'I am Keeper Sable. Every Ripper has a true name written here. Even you.'],
      ['player', 'Then write mine next to the word warning.'],
      ['boss', 'I wrote it next to hope. That is why I must test you.'],
    ],
    win: 'Sable closes a floating book. "Your name is not the one that frightens me. It is hers."',
    lore: 'The Silent Archive holds the true name of every Ripper, and the name of the one who opened the Rip.',
  },
  {
    id: 14,
    act: 3,
    title: 'Enemies No More',
    tier: 'mythic',
    cardId: 'storm-pegasus',
    boss: 'Kestrel Dune',
    difficulty: 'normal',
    reward: 60,
    codex: ['the-ally'],
    scenes: [
      ['narrator', 'Kestrel waits under a storm cloud. This time she is not smirking.'],
      ['rival', 'Mirelle is at the Ancient Gate. She wants to close the Rip for good.'],
      ['player', 'Closing it would stop the theft.'],
      ['rival', 'And trap every stolen life here. Maybe that is justice. Maybe it is murder. I need to know you can choose.'],
      ['rival', 'So fight me. Last time. If you win, I stand with you.'],
    ],
    win: 'Kestrel sheathes her blade and holds out a hand. "All right, newblood. Allies. Try not to die."',
    lore: 'Kestrel Dune fought you three times. She is no longer your rival. She is your ally.',
  },
  {
    id: 15,
    act: 3,
    title: 'The Warden Who Would Close It',
    tier: 'ancient',
    cardId: 'fossil-dragon',
    boss: 'High Warden Mirelle',
    difficulty: 'normal',
    reward: 70,
    codex: ['ancient-rank', 'mirelle'],
    scenes: [
      ['narrator', 'The Ancient Gate is a ring of old stone. High Warden Mirelle stands inside it with a key of bone.'],
      ['mirelle', 'I know what Seren Vail did. I built the seals to shut the Rip forever.'],
      ['player', 'You want to close it with every life still inside.'],
      ['mirelle', 'Yes. I would rather bury a thousand strangers than let the Conclave feed on them again. You are the danger now, Ripper. Your binder is a mouth.'],
      ['rival', 'She is not wrong, you know.'],
    ],
    win: 'Mirelle falls against the stone. "Then it is already too late. Vaelor is awake. He heard the gate open."',
    lore: 'High Warden Mirelle tried to close the Rip for good. She thought you were the danger, because every card you bind makes the tear stronger.',
  },

  // -----------------------------------------------------------------------
  // ACT IV: THE LAST GATE
  // -----------------------------------------------------------------------
  {
    id: 16,
    act: 4,
    title: 'The Door With No Key',
    tier: 'ancient',
    cardId: 'amber-titan',
    boss: 'Tomb Warden Kael',
    difficulty: 'normal',
    reward: 75,
    codex: ['the-last-door'],
    scenes: [
      ['narrator', 'The road to the sky is lined with sleeping giants. One of them opens its eyes.'],
      ['boss', 'I am Kael. I kept the door below the sky. Mirelle asked me to hold it. I failed.'],
      ['player', 'You did not fail. I got through.'],
      ['boss', 'Then you are stronger than the seal. That is the problem. Fight me, and take the stair.'],
    ],
    win: 'Kael lies back in the amber dust. "The sky gate is open. Do not let him keep it that way."',
    lore: 'The Ancient ranks were the sleeping wardens. They held the last doors under the sky.',
  },
  {
    id: 17,
    act: 4,
    title: 'The Sky That Remembers',
    tier: 'celestial',
    cardId: 'starfall-dragon',
    boss: 'Luna',
    difficulty: 'normal',
    reward: 80,
    codex: ['celestial-rank'],
    scenes: [
      ['narrator', 'The Celestial stair hangs in the night. A dragon made of starlight coils around it.'],
      ['boss', 'I am Luna. I watched the first Rippers make the Conclave. I watched them fall.'],
      ['player', 'Then you know why Vaelor wants the Rip open.'],
      ['boss', 'He was the first lord. He does not want a door. He wants a throne. Show me you can stand against him.'],
    ],
    win: "Luna's stars dim gently. \"You shine, little Ripper. Go and meet the first lord.\"",
    lore: 'Celestial was the seventh rank: the sky wardens who watched the Conclave fall.',
  },
  {
    id: 18,
    act: 4,
    title: "The First Lord's Name",
    tier: 'celestial',
    cardId: 'nebula-phoenix',
    boss: 'Astra, Last Light',
    difficulty: 'normal',
    reward: 85,
    codex: ['divine-rank'],
    scenes: [
      ['narrator', 'At the edge of the sky, a phoenix burns without heat. Stars turn around her.'],
      ['boss', 'I am Astra. I keep the last light. Vaelor was my friend before he was a lord.'],
      ['player', 'What did he want?'],
      ['boss', 'He wanted the Rip under his hand. He still does. He calls it peace. It is a cage with the door left open.'],
      ['boss', 'Prove that a new Ripper can carry the truth. Then I will step aside.'],
    ],
    win: 'Astra folds into a single star. "The Divine Gate is open. He is waiting on the other side."',
    lore: 'Divine was the first rank of the Conclave. Its lords were the first Rippers who tried to rule the Rip.',
  },
  {
    id: 19,
    act: 4,
    title: 'The Lord Who Kept It Open',
    tier: 'divine',
    cardId: 'seraph-phoenix',
    boss: 'Seraphiel',
    difficulty: 'normal',
    reward: 90,
    codex: ['vaelor'],
    scenes: [
      ['narrator', 'The Divine Gate is a wound of bright gold. A seraph with six wings bars the way.'],
      ['boss', 'I am Seraphiel. Lord Vaelor commands the Rip to stay open. I keep his gate.'],
      ['player', 'Why does he want it open?'],
      ['boss', 'Because a closed Rip is a grave. An open Rip is a river. He would rather drown the world than lose his power.'],
      ['vaelor', 'Let the child pass, Seraphiel. I want to see what Seren built.'],
    ],
    win: 'Seraphiel steps aside. The gate opens on a hall of white fire. "He is waiting, Ripper."',
    lore: 'Lord Vaelor was the first lord of the Conclave. He wants to keep the Rip open forever.',
  },
  {
    id: 20,
    act: 4,
    title: 'The Last Gate',
    tier: 'divine',
    cardId: 'divine-dragon',
    boss: 'Lord Vaelor',
    difficulty: 'hard',
    reward: 100,
    codex: ['the-last-gate'],
    scenes: [
      ['narrator', 'The last gate stands in white fire. Lord Vaelor sits on a throne of broken seals.'],
      ['boss', 'You are Seren\'s little key. She opened the door. You turned it. Now you think you can shut it.'],
      ['player', 'You want to keep it open. You want to rule what comes through.'],
      ['boss', 'I want a world with no walls. No graves. No endings. Is that not mercy?'],
      ['rival', 'It is a cage with the door left open.'],
      ['mentor', 'I started this. Let me help you end it. Whatever you choose.'],
    ],
    win: 'The white fire breaks. Vaelor falls from his throne. The Rip hangs behind him, bright and waiting.',
    lore: 'The last gate is yours to close, guard, or walk through. Free play begins where the story ends.',
  },
];

function buildChapter(raw) {
  const bossPortrait = raw.cardId;
  const scenes = raw.scenes.map(([key, text]) => {
    if (key === 'boss') {
      return { speakerKey: 'boss', speaker: raw.boss, portrait: bossPortrait, text };
    }
    const person = STORY_CHARACTERS[key] || STORY_CHARACTERS.narrator;
    return { speakerKey: key, speaker: person.name, portrait: person.portrait, text };
  });
  const act = STORY_ACTS.find((row) => row.id === raw.act) || STORY_ACTS[0];
  return {
    ...raw,
    name: raw.title,
    actTitle: act.title,
    bossPortrait,
    scenes,
  };
}

export const STORY_CHAPTERS = RAW_CHAPTERS.map(buildChapter);
export const STORY_COUNT = STORY_CHAPTERS.length;

export const STORY_CHOICES = ['keep', 'release'];

export const STORY_ENDINGS = {
  keep: {
    title: 'The Binder Stays Full',
    lines: [
      'You keep the binder. Every card stays bound to you.',
      'The Rip settles into a thin gold scar. Vaelor\'s throne is empty.',
      'The stolen lives are still in your hands. You will carry them with care.',
      'The Conclave is broken. A new order rises with you at its first rank.',
      'Free play is open. Fight random computer foes for coins and extra rips. Every win is a promise to remember.',
    ],
  },
  release: {
    title: 'The Long Letting Go',
    lines: [
      'You open your binder and start letting them go.',
      'One by one, the stolen lives turn to warm light and slip back through the Rip.',
      'What stays in your binder are echoes they left with you. Small copies. Not cages.',
      'The Rip closes to a thin gold scar. Seren Vail cries, and Kestrel holds her hand.',
      'Free play is open. Fight random computer foes for coins and extra rips. Each echo that fights is a life you remembered.',
    ],
  },
};

export const STORY_ENDING_TITLE = 'The Last Gate Is Yours';
export const STORY_ENDING_LINES = STORY_ENDINGS.keep.lines;

// Readable Codex entries. Each one unlocks when its chapter is cleared.
export const CODEX_ENTRIES = [
  {
    id: 'the-rip',
    category: 'The Rip',
    title: 'The Rip',
    unlockChapter: 1,
    text: 'The Rip is a tear in the world. It opened on a quiet morning and has never closed. Rips slip through it: living creatures made of instinct and strange light. A Ripper can bind a Rip into a card. The card is not a picture. It is a living thing, tied to the Ripper who holds it.',
  },
  {
    id: 'rips-and-echoes',
    category: 'The Rip',
    title: 'Rips and Echoes',
    unlockChapter: 2,
    text: 'Every card in a binder is a Rip that came through the tear. When the same Rip is bound twice, the second card is an echo. An echo is not a new life. It is the same life, called again. That is why duplicate cards exist, and why they still carry power.',
  },
  {
    id: 'the-binder',
    category: 'The Rip',
    title: 'Why a Binder Is Power',
    unlockChapter: 3,
    text: 'A binder is not paper. It is a knot of promises between a Ripper and the Rips they carry. Every bound Rip adds its strength to the Ripper. A full binder can break seals. An empty binder can barely light a candle.',
  },
  {
    id: 'the-conclave',
    category: 'The Conclave',
    title: 'The Broken Conclave',
    unlockChapter: 4,
    text: 'The Conclave was made by the first Rippers. They wanted to control the Rip, so they split themselves into eight ranks and set a seal on each one. Then they fell, one rank at a time. The seals stayed. The order became a ruin with a memory.',
  },
  {
    id: 'common-rank',
    category: 'The Ranks',
    title: 'Common: The Weakest Relics',
    unlockChapter: 5,
    text: 'Common is the lowest rank of the Conclave. Its members were the keepers of small seals and old stones. Most were loyal to the last. Their relics are weak, but they remember every Ripper who passes.',
  },
  {
    id: 'rare-rank',
    category: 'The Ranks',
    title: 'Rare: The Gate Wardens',
    unlockChapter: 6,
    text: 'Rare was the second rank: the gate wardens. They held the vaults shut and kept their vows even after the Conclave broke. Some still bow to any Ripper who can beat them. Some only want the vaults to stay closed.',
  },
  {
    id: 'the-rival',
    category: 'People',
    title: 'Kestrel Dune',
    unlockChapter: 7,
    text: 'Kestrel Dune has been a Ripper for two years. She is quick, sharp, and very tired of being second. She fights you at the Rare Gate, the Epic vault, and the Mythic road. Each time she watches you more closely. She wants the truth about the Rip as much as she wants to win.',
  },
  {
    id: 'brann',
    category: 'People',
    title: 'Brann Hollow',
    unlockChapter: 8,
    text: 'Brann Hollow crossed the first field beside you. He laughs too loud and worries too much. When the wardens told him you would wake something terrible, he sold your path for a rank. He was afraid, not cruel. Fear can make a friend do a strange thing.',
  },
  {
    id: 'epic-rank',
    category: 'The Ranks',
    title: 'Epic: The Vow-Bearers',
    unlockChapter: 8,
    text: 'Epic was the third rank. Its members bound their promises into their cards, so a broken vow hurt them like a wound. Brann broke his vow when he betrayed you. The Epic seals remember that kind of pain.',
  },
  {
    id: 'the-mentor',
    category: 'People',
    title: 'Seren Vail',
    unlockChapter: 9,
    text: 'Seren Vail found you when the bell first rang. She taught you the binding words and told you not to touch the Rip. She knows more than she says. She was seen at the tear on the night it opened. She did not run from it.',
  },
  {
    id: 'the-twist',
    category: 'The Rip',
    title: 'The Hand Behind the Tear',
    unlockChapter: 10,
    text: 'The Rip was opened from our side. Seren Vail tore it open to bring back her sister Elowen, who died in the first Ripstorm. To keep the tear wide, she needed a new Ripper to bind the lives that came through. That Ripper is you. Every card you pulled was a life taken from somewhere else.',
  },
  {
    id: 'the-choice',
    category: 'The Rip',
    title: 'Keep or Release',
    unlockChapter: 10,
    text: 'You can keep your binder, or you can start letting the stolen lives go. Keeping the binder holds every Rip close and makes you strong. Letting them go sends the lives back through the tear, one by one, and leaves only echoes behind. Either way, the story ends differently.',
  },
  {
    id: 'legendary-rank',
    category: 'The Ranks',
    title: 'Legendary: The Seal Lords',
    unlockChapter: 10,
    text: 'Legendary was the fourth rank, the seal lords. They guarded the middle gates and spoke to the first lords face to face. Lord Harrow was the last of them. He stayed loyal to the Conclave even when he learned what Seren Vail had done.',
  },
  {
    id: 'the-sealed-ranks',
    category: 'The Conclave',
    title: 'The Sealed Ranks',
    unlockChapter: 11,
    text: 'Each rank of the Conclave was sealed away when its creators fell. The seal kept the rank\'s power in one place. Breaking a seal does not free the dead. It lets a Ripper carry what the rank once was. That is why every victory opens a deeper door.',
  },
  {
    id: 'mythic-rank',
    category: 'The Ranks',
    title: 'Mythic: The Deep Vaults',
    unlockChapter: 12,
    text: 'Mythic was the sixth rank. The Conclave sent its mistakes to the caves below and called it guarding. Nyx has watched those caves for a long time. She knows the shape of the thing that came back through the Rip.',
  },
  {
    id: 'the-archive',
    category: 'The Conclave',
    title: 'The Silent Archive',
    unlockChapter: 13,
    text: 'The Silent Archive keeps the true name of every Ripper. It also keeps one name that is not a Ripper: the name of the one who opened the tear. Keeper Sable has read it. She does not say it out loud.',
  },
  {
    id: 'the-ally',
    category: 'People',
    title: 'Kestrel\'s Turn',
    unlockChapter: 14,
    text: 'Kestrel fought you three times. The first time she wanted to win. The second time she wanted the truth. The third time she wanted to know if you could choose. Then she held out her hand. She is still sharp and still proud. She is also your ally now.',
  },
  {
    id: 'ancient-rank',
    category: 'The Ranks',
    title: 'Ancient: The Sleeping Wardens',
    unlockChapter: 15,
    text: 'Ancient was the seventh rank. Its wardens slept for centuries under the old gates. They were loyal to the Conclave in a way that outlasted the Conclave itself. When they wake, they still ask who holds the keys.',
  },
  {
    id: 'mirelle',
    category: 'Bosses',
    title: 'High Warden Mirelle',
    unlockChapter: 15,
    text: 'High Warden Mirelle helped build the seals that keep the Rip contained. She learned what Seren Vail did and decided the only safe end was to close the Rip for good. She thinks you are the danger now, because every card you bind makes the tear stronger.',
  },
  {
    id: 'the-last-door',
    category: 'The Conclave',
    title: 'The Door Below the Sky',
    unlockChapter: 16,
    text: 'The last doors stand under the sky. The Ancient wardens were told to hold them until a true Ripper came. They did not expect the true Ripper to be someone carrying stolen lives.',
  },
  {
    id: 'celestial-rank',
    category: 'The Ranks',
    title: 'Celestial: The Sky Wardens',
    unlockChapter: 17,
    text: 'Celestial was the seventh step above the world: the sky wardens. They watched the Conclave fall from a distance and kept the record of it. Luna remembers the first Rippers. She remembers Lord Vaelor before he had a throne.',
  },
  {
    id: 'divine-rank',
    category: 'The Ranks',
    title: 'Divine: The First Lords',
    unlockChapter: 18,
    text: 'Divine was the first rank of the Conclave: the first lords. They were the strongest Rippers who ever lived. They made the Rip into a tool, then into a weapon, then into a crown. One of them never let go.',
  },
  {
    id: 'vaelor',
    category: 'Bosses',
    title: 'Lord Vaelor',
    unlockChapter: 19,
    text: 'Lord Vaelor was the first lord of the Conclave. He wants the Rip to stay open forever. He says a closed Rip is a grave and an open Rip is a river. He does not say who would rule the river. He is waiting at the last gate.',
  },
  {
    id: 'the-last-gate',
    category: 'The Rip',
    title: 'The Last Gate',
    unlockChapter: 20,
    text: 'At the last gate, the choice in your binder becomes the shape of the ending. Keep the binder, and the stolen lives stay in your care. Let them go, and they return home as warm light, leaving echoes behind. Free play begins after the gate opens.',
  },
];

export function getStoryAct(actId) {
  const id = Math.floor(Number(actId));
  return STORY_ACTS.find((act) => act.id === id) ?? null;
}

export function getStoryChapter(chapterId) {
  const id = Math.floor(Number(chapterId));
  return STORY_CHAPTERS.find((chapter) => chapter.id === id) ?? null;
}

export function getCodexEntry(entryId) {
  return CODEX_ENTRIES.find((entry) => entry.id === entryId) ?? null;
}

export function chapterCodexIds(chapter) {
  if (!chapter) return [];
  const raw = Array.isArray(chapter.codex) ? chapter.codex : chapter.codex ? [chapter.codex] : [];
  return raw.filter((id) => Boolean(getCodexEntry(id)));
}

/** Codex entries unlocked by the chapters a player has cleared, in Codex order. */
export function unlockedCodex(story) {
  const cleared = normalizeStory(story).cleared;
  return CODEX_ENTRIES.filter((entry) => cleared.includes(entry.unlockChapter));
}

/** All Codex entries with an unlocked flag for the Codex screen. */
export function codexRows(story) {
  const cleared = normalizeStory(story).cleared;
  return CODEX_ENTRIES.map((entry) => ({ ...entry, unlocked: cleared.includes(entry.unlockChapter) }));
}

/** Clean story state from a save: real chapter numbers sorted, plus the binder choice. */
export function normalizeStory(raw) {
  const cleared = [];
  const list = raw && Array.isArray(raw.cleared) ? raw.cleared : [];
  for (const value of list) {
    const id = Math.floor(Number(value));
    if (id >= 1 && id <= STORY_COUNT && !cleared.includes(id)) cleared.push(id);
  }
  cleared.sort((a, b) => a - b);
  const choice = raw && (raw.choice === 'keep' || raw.choice === 'release') ? raw.choice : null;
  return { cleared, choice };
}

/** Merge two story states (two devices): cleared chapters stay cleared, and a choice is kept. */
export function mergeStory(a, b) {
  const left = normalizeStory(a);
  const right = normalizeStory(b);
  const cleared = [...left.cleared];
  for (const id of right.cleared) if (!cleared.includes(id)) cleared.push(id);
  cleared.sort((x, y) => x - y);
  return { cleared, choice: left.choice || right.choice || null };
}

/** Chapters unlock in order. A cleared chapter can always be replayed. */
export function isStoryChapterUnlocked(story, chapterId) {
  const id = Math.floor(Number(chapterId));
  if (!Number.isFinite(id) || id < 1 || id > STORY_COUNT) return false;
  const cleared = normalizeStory(story).cleared;
  for (let n = 1; n < id; n += 1) if (!cleared.includes(n)) return false;
  return true;
}

/** How many chapters are cleared. */
export function storyClearedCount(story) {
  return normalizeStory(story).cleared.length;
}

/** True after the last chapter is cleared. */
export function isStoryComplete(story) {
  return storyClearedCount(story) >= STORY_COUNT;
}

/** The first chapter not cleared yet, or null when the story is complete. */
export function nextStoryChapter(story) {
  const cleared = normalizeStory(story).cleared;
  return STORY_CHAPTERS.find((chapter) => !cleared.includes(chapter.id)) ?? null;
}

/** Ending for the binder choice. Defaults to keep before a choice is made. */
export function storyEnding(choice) {
  return STORY_ENDINGS[choice === 'release' ? 'release' : 'keep'];
}

/** Save the binder choice (keep or release) on the profile. */
export function setStoryChoice(profile, choice) {
  if (!STORY_CHOICES.includes(choice)) return { ok: false, error: 'bad_choice' };
  const story = normalizeStory(profile && profile.story);
  const next = { ...profile, story: { cleared: story.cleared, choice } };
  return { ok: true, choice, profile: next };
}

/**
 * Mark a chapter cleared. First-time clear gives the chapter's small coin
 * reward and never more than once. Returns { ok, firstClear, reward, chapter, profile }.
 * `profile` must be a normalized profile object.
 */
export function clearStoryChapter(profile, chapterId) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return { ok: false, error: 'bad_chapter' };
  const story = normalizeStory(profile && profile.story);
  if (!isStoryChapterUnlocked(story, chapter.id)) {
    return { ok: false, error: 'locked', chapter };
  }
  if (story.cleared.includes(chapter.id)) {
    return { ok: true, firstClear: false, reward: 0, chapter, profile };
  }
  const cleared = [...story.cleared, chapter.id].sort((a, b) => a - b);
  const reward = Math.max(0, Math.floor(Number(chapter.reward) || 0));
  const coins = Math.max(0, Math.floor(Number(profile.coins) || 0)) + reward;
  const coinsEarned = Math.max(0, Math.floor(Number(profile.coinsEarned) || 0)) + reward;
  return {
    ok: true,
    firstClear: true,
    reward,
    chapter,
    profile: { ...profile, story: { cleared, choice: story.choice }, coins, coinsEarned },
  };
}

/**
 * Build a story battle. The player fights with their own hero card.
 * The opponent is the chapter's fixed boss card of its tier.
 * Returns { ok, chapter, battle, difficulty } or { ok: false, error }.
 */
export function createStoryBattle({
  chapterId,
  profile = null,
  playerCard = null,
  playerName = 'You',
  now = new Date(),
  id,
}) {
  const chapter = getStoryChapter(chapterId);
  if (!chapter) return { ok: false, error: 'bad_chapter' };
  if (profile && !isStoryChapterUnlocked(profile.story, chapter.id)) {
    return { ok: false, error: 'locked', chapter };
  }
  if (!playerCard) return { ok: false, error: 'no_card' };
  const opponentCard = getCard(chapter.cardId);
  if (!opponentCard) return { ok: false, error: 'no_card' };
  const battle = createBattle({
    id: id ?? `story-${chapter.id}-${new Date(now).getTime()}`,
    channelId: null,
    challenger: { userId: PLAYER_ID, name: playerName || 'You', card: playerCard },
    opponent: { userId: AI_ID, name: chapter.boss || chapter.name, card: opponentCard },
    now,
  });
  return { ok: true, chapter, battle, difficulty: chapter.difficulty };
}

export function storyChapterCard(chapter) {
  return getCard(chapter.cardId);
}

/** True when the chapter data is safe to use as opponents and story text. */
export function validateStoryChapters() {
  if (STORY_COUNT < 18 || STORY_COUNT > 20) return false;
  if (STORY_ACTS.length !== 4) return false;
  const names = new Set();
  const ids = new Set();
  const cardIds = new Set();
  const actCounts = new Map(STORY_ACTS.map((act) => [act.id, 0]));
  let previousTier = -1;
  for (const chapter of STORY_CHAPTERS) {
    if (!chapter.title || names.has(chapter.title)) return false;
    names.add(chapter.title);
    if (ids.has(chapter.id)) return false;
    ids.add(chapter.id);
    if (!actCounts.has(chapter.act)) return false;
    actCounts.set(chapter.act, actCounts.get(chapter.act) + 1);
    const card = getCard(chapter.cardId);
    if (!card || cardIds.has(card.id)) return false;
    cardIds.add(card.id);
    if (!NORMAL_CARDS.includes(card)) return false;
    if (!RARITIES.includes(card.rarity)) return false;
    if (card.rarity !== chapter.tier) return false;
    const tierIndex = RARITIES.indexOf(chapter.tier);
    if (tierIndex < previousTier) return false;
    previousTier = tierIndex;
    if (!chapter.boss || typeof chapter.boss !== 'string') return false;
    if (!Array.isArray(chapter.scenes) || chapter.scenes.length < 3 || chapter.scenes.length > 6) return false;
    for (const scene of chapter.scenes) {
      if (!scene || typeof scene.text !== 'string' || scene.text.length < 3) return false;
      if (!scene.speaker || typeof scene.speaker !== 'string') return false;
      if (!scene.portrait || !getCard(scene.portrait)) return false;
    }
    if (typeof chapter.win !== 'string' || chapter.win.length < 3) return false;
    if (typeof chapter.lore !== 'string' || chapter.lore.length < 3) return false;
    if (!(chapter.reward > 0 && chapter.reward <= 100)) return false;
    const codexIds = chapterCodexIds(chapter);
    if (codexIds.length === 0) return false;
    if (!chapter.difficulty || !['easy', 'normal', 'hard'].includes(chapter.difficulty)) return false;
  }
  for (const count of actCounts.values()) if (count === 0) return false;
  if (STORY_CHAPTERS[0].tier !== 'common') return false;
  if (STORY_CHAPTERS[STORY_COUNT - 1].tier !== 'divine') return false;
  const codexIds = new Set();
  for (const entry of CODEX_ENTRIES) {
    if (!entry.id || codexIds.has(entry.id)) return false;
    codexIds.add(entry.id);
    if (!entry.title || !entry.category || !entry.text) return false;
    if (!(entry.unlockChapter >= 1 && entry.unlockChapter <= STORY_COUNT)) return false;
  }
  for (const chapter of STORY_CHAPTERS) {
    for (const id of chapterCodexIds(chapter)) {
      const entry = getCodexEntry(id);
      if (!entry || entry.unlockChapter !== chapter.id) return false;
    }
  }
  for (const tier of RARITIES) {
    if (!STORY_CHAPTERS.some((chapter) => chapter.tier === tier)) return false;
  }
  if (!STORY_CHOICES.includes('keep') || !STORY_CHOICES.includes('release')) return false;
  if (!STORY_ENDINGS.keep.title || !STORY_ENDINGS.release.title) return false;
  if (STORY_ENDINGS.keep.title === STORY_ENDINGS.release.title) return false;
  if (STORY_ENDINGS.keep.lines.join(' ') === STORY_ENDINGS.release.lines.join(' ')) return false;
  return true;
}
