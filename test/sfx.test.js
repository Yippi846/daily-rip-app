import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAX_SOUND_TOTAL_BYTES,
  SOUNDS,
  SOUND_FILES,
  SOUND_IDS,
  getSoundEnabled,
  isSoundUnlocked,
  playRevealSound,
  playSound,
  playTap,
  resetSoundForTests,
  setSoundEnabled,
  soundFor,
  soundUrl,
  unlockSound,
} from '../app/js/sfx.js';
import { defaultProfile, mergeProfiles, normalizeProfile } from '../app/js/profile.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('1.42.0 sound list has the 16 short effects and every file exists', () => {
  const ids = [
    'tap', 'rip', 'pack', 'hit', 'hit_big', 'crit', 'ko', 'coin', 'spend',
    'evolve', 'ascend', 'fusion', 'boss_hit', 'boss_roar', 'win', 'lose',
  ];
  assert.deepEqual(SOUND_IDS, ids);
  assert.equal(SOUNDS.length, 16);
  assert.equal(new Set(SOUND_IDS).size, 16);
  for (const sound of SOUNDS) {
    assert.equal(sound.file, `sounds/${sound.id}.wav`);
    assert.ok(sound.label.length > 0, `${sound.id} has a label`);
    assert.ok(sound.gain > 0 && sound.gain <= 1);
    assert.ok(existsSync(join(root, 'app', sound.file)), `${sound.file} exists`);
  }
  assert.equal(soundFor('boss_roar').label, 'Boss roar');
  assert.equal(soundFor('nope'), null);
  assert.equal(soundUrl('tap'), 'sounds/tap.wav');
  assert.equal(soundUrl('nope'), '');
  assert.deepEqual(SOUND_FILES, SOUNDS.map((sound) => `sounds/${sound.id}.wav`));
});

test('1.42.0 sound clips are small 16 kHz mono WAV files under 1 second, total under 400 KB', () => {
  let total = 0;
  for (const sound of SOUNDS) {
    const buf = readFileSync(join(root, 'app', 'sounds', `${sound.id}.wav`));
    total += buf.length;
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `${sound.id} RIFF`);
    assert.equal(buf.toString('ascii', 8, 12), 'WAVE', `${sound.id} WAVE`);
    assert.equal(buf.toString('ascii', 12, 16), 'fmt ', `${sound.id} fmt`);
    assert.equal(buf.readUInt16LE(20), 1, `${sound.id} PCM`);
    assert.equal(buf.readUInt16LE(22), 1, `${sound.id} mono`);
    assert.equal(buf.readUInt32LE(24), 16000, `${sound.id} 16 kHz`);
    assert.equal(buf.readUInt16LE(34), 16, `${sound.id} 16-bit`);
    const dataBytes = buf.length - 44;
    const seconds = dataBytes / (16000 * 2);
    assert.ok(seconds > 0.02, `${sound.id} is not empty`);
    assert.ok(seconds < 1, `${sound.id} is under 1 second (${seconds.toFixed(2)}s)`);
    assert.ok(buf.length < 30 * 1024, `${sound.id} is small`);
  }
  assert.equal(total, SOUNDS.reduce((sum, sound) => sum + statSync(join(root, 'app', 'sounds', `${sound.id}.wav`)).size, 0));
  assert.ok(total < MAX_SOUND_TOTAL_BYTES, `total ${total} is under 400 KB`);
  assert.equal(MAX_SOUND_TOTAL_BYTES, 400 * 1024);
  // Only WAV clips: no music and no video files.
  const sw = read('app/sw.js');
  assert.ok(!/\.(?:mp3|ogg|m4a|mp4|webm|mov)['"]/.test(sw));
  for (const rel of SOUND_FILES) assert.ok(sw.includes(`'${rel}'`), `sw caches ${rel}`);
});

test('1.42.0 sound switch defaults on, saves in the profile and merges with the newer side winning', () => {
  resetSoundForTests();
  assert.equal(defaultProfile().sound, true);
  assert.equal(normalizeProfile({}).sound, true);
  assert.equal(normalizeProfile({ sound: true }).sound, true);
  assert.equal(normalizeProfile({ sound: false }).sound, false);
  assert.equal(normalizeProfile({ sound: 'no' }).sound, true, 'only false turns it off');
  const off = normalizeProfile({ ...defaultProfile(), sound: false });
  const on = normalizeProfile({ ...defaultProfile(), sound: true });
  // Local save to server: incoming (right) value wins, so a toggle syncs.
  assert.equal(mergeProfiles(on, off).sound, false);
  assert.equal(mergeProfiles(off, on).sound, true);
  // Survives a JSON save round trip.
  const saved = JSON.parse(JSON.stringify(off));
  assert.equal(normalizeProfile(saved).sound, false);
  // The switch is separate from the Effects switch.
  assert.ok(!read('app/js/sfx.js').includes('daily-rip-effects'));
});

test('1.42.0 sfx respects the switch, does not unlock before a tap and never starts audio at import', () => {
  resetSoundForTests();
  assert.equal(getSoundEnabled(), true);
  assert.equal(isSoundUnlocked(), false);
  // No browser here: unlock/play must fail safely and must not throw.
  assert.equal(unlockSound(), false);
  assert.equal(isSoundUnlocked(), false);
  assert.equal(playSound('tap'), false);
  assert.equal(playTap(), false);
  assert.equal(playRevealSound('divine'), false);
  setSoundEnabled(false);
  assert.equal(getSoundEnabled(), false);
  assert.equal(playSound('hit'), false);
  assert.equal(playTap(), false);
  setSoundEnabled(true);
  assert.equal(getSoundEnabled(), true);
  resetSoundForTests();

  const src = read('app/js/sfx.js');
  // Importing the module does not build an audio engine or fetch a clip.
  const beforeAny = src.slice(0, src.indexOf('export function soundFor'));
  assert.ok(!beforeAny.includes('new AudioCtor'), 'no audio context at import');
  assert.ok(!beforeAny.includes('new AudioContext'), 'no audio context at import');
  assert.ok(!beforeAny.includes('fetch('), 'no sound fetch at import');
  // warmCoreSounds() warms only the 4 core clips and never unlocks playback.
  const warmBlock = src.slice(src.indexOf('export function warmCoreSounds'), src.indexOf('export function unlockSound'));
  assert.ok(warmBlock.includes('for (const id of PRELOAD_SOUND_IDS) loadBuffer(id);'), 'warm-up loads the core clips');
  assert.ok(!warmBlock.includes('unlocked = true'), 'warm-up does not start audio');
  assert.ok(src.includes('export function unlockSound'));
  assert.ok(src.includes('export function playSound'));
  assert.ok(src.includes('export function setSoundEnabled'));
  assert.ok(src.includes('export function playTap'));
  assert.ok(src.includes('export function playRevealSound'));
  assert.ok(src.includes("if (!soundOn) return false;"));
  assert.ok(src.includes('isHighTier(rarity)'));
});

test('1.42.0 sound switch sits next to Effects in Profile and main.js wires every action sound', () => {
  const main = read('app/js/main.js');
  const html = read('app/index.html');
  assert.ok(html.includes('data-tab="profile"'));
  // Profile switch markup: next to Effects, default on from the profile, notes mute and autoplay.
  assert.ok(main.includes('for="soundToggle"'));
  assert.ok(main.includes('id="soundToggle"'));
  assert.ok(main.includes('role="switch" aria-label="Sound"'));
  assert.ok(main.includes("${profile.sound !== false ? 'checked' : ''}"));
  assert.ok(main.indexOf('id="effectsToggle"') < main.indexOf('id="soundToggle"'), 'Sound switch comes after Effects');
  assert.ok(main.includes("event.target.id === 'soundToggle'"));
  assert.ok(main.includes('toggleSound(event.target.checked)'));
  assert.ok(main.includes('Sound starts after your first tap.'));
  assert.ok(main.includes('The phone mute button always wins. No music.'));
  // Audio only starts from a gesture.
  assert.ok(main.includes("document.addEventListener('pointerdown', wakeSound"));
  assert.ok(main.includes("document.addEventListener('keydown', wakeSound"));
  assert.ok(main.includes('const wakeSound = () => {\n  unlockSound();\n};'));
  assert.ok(!/^(?:unlockSound|playSound|playTap)\(/m.test(main), 'no top-level sound call in main.js');
  // Sounds on the matching actions.
  for (const text of [
    "playSound('pack')",
    'playRevealSound(card ? card.rarity : \'common\')',
    'playRevealSound(best.rarity)',
    "playSound('coin')",
    "playSound(profile.coins - lastWalletCoins > 0 ? 'coin' : 'spend')",
    "playSound(action === 'ascend' ? 'ascend' : 'evolve')",
    "playSound('fusion')",
    "if (isHighTier(card.rarity)) playSound('crit')",
    "playSound('tap')",
    "if (index === 0) playSound('evolve')",
    "if (ko) playSound('ko')",
    "else if (isHighTier(rarity) || big) playSound('crit')",
    "else playSound('hit')",
    "if (state.playerWon) playSound('win')",
    "else if (battle.winner_id) playSound('lose')",
    "playSound('boss_hit')",
    "playSound('boss_roar')",
    "playSound('hit_big')",
    "playSound('spend')",
    'syncSoundFromProfile()',
  ]) {
    assert.ok(main.includes(text), `main.js includes ${text}`);
  }
});

test('1.42.0 boss fight effects are wired: shake, tier burst, HP flash, charge/impact, banner and flourishes', () => {
  const vfx = read('app/js/vfx.js');
  const main = read('app/js/main.js');
  const css = read('app/styles.css');
  for (const fn of [
    'export function playScreenShake',
    'export function playBossHitFx',
    'export function playBossAttackFx',
    'export function playBossHpFlash',
    'export function playBossRoarFx',
    'export function playBossBanner',
    'export function playFlourishFx',
  ]) {
    assert.ok(vfx.includes(fn), `vfx.js exports ${fn}`);
  }
  assert.ok(vfx.includes('const MAX_PARTICLES = 140;'), 'particle cap stays at 140');
  // Boss hit / attack / HP flash all check the Effects switch and stay capped.
  assert.ok(read('app/js/sfx.js').includes("import { isHighTier } from './vfx.js';"));
  assert.ok(!vfx.includes("from './sfx.js'"));
  assert.ok(vfx.includes("playScreenShake('hard')"));
  assert.ok(vfx.includes("share >= 0.15"));
  assert.ok(vfx.includes("share < 0.08"));
  assert.ok(vfx.includes("playBossBanner('👑 BOSS CROWN!', 'win')"));
  for (const text of ["kind === 'crown'", "kind === 'week'", "color: '#f1c40f'", 'banner.textContent = msg', 'aria-hidden']) {
    assert.ok(vfx.includes(text), `vfx.js includes ${text}`);
  }
  // main.js hooks.
  for (const text of [
    'playBossHitFx(bossEl, { rarity, heavy, ko, crit })',
    'playBossHpFlash(barEl, bossLost, bossSide.max_hp)',
    'playBossAttackFx(bossEl, playerEl, { heavy })',
    'playBossRoarFx(bossEl)',
    "playBossBanner('💥 BOSS DEFEATED!', 'win')",
    "playBossBanner('VICTORY!', 'win')",
    "playBossBanner('DEFEATED', 'lose')",
    "playFlourishFx('week')",
    "playFlourishFx('crown')",
    "playFlourishFx('top3')",
    'boss.flourishKey',
  ]) {
    assert.ok(main.includes(text), `main.js includes ${text}`);
  }
  // CSS for every boss effect, and off switches for Effects off and reduced motion.
  for (const text of [
    'body.vfx-screen-shake #app',
    'body.vfx-screen-shake-hard #app',
    '.fighter.vfx-boss-charge .f-art',
    '.fighter.vfx-boss-impact .f-art',
    '.fighter.vfx-boss-roar .f-art',
    '.hp-bar.vfx-hp-drop',
    '.hp-bar.vfx-hp-drop-big',
    '.vfx-boss-banner',
    '.vfx-boss-banner-lose',
    'pointer-events: none',
  ]) {
    assert.ok(css.includes(text), `styles.css includes ${text}`);
  }
  const offBlock = css.slice(css.indexOf('.effects-off .vfx-canvas'), css.indexOf('.effects-off .flip-card'));
  const motionBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'), css.indexOf('.flip-card .flipper, .settings-switch'));
  for (const el of ['.vfx-boss-banner', '.fighter.vfx-boss-charge .f-art', '.fighter.vfx-boss-impact .f-art', '.fighter.vfx-boss-roar .f-art', '.hp-bar.vfx-hp-drop-big']) {
    assert.ok(offBlock.includes(el), `effects-off covers ${el}`);
    assert.ok(motionBlock.includes(el), `reduced motion covers ${el}`);
  }
});

test('1.42.0 version, offline cache, Android, iOS and release notes', () => {
  assert.ok(read('app/version.json').includes('1.42.0'));
  assert.ok(read('app/js/version.js').includes("APP_VERSION = '1.42.0'"));
  assert.ok(read('package.json').includes('"version": "1.42.0"'));
  assert.ok(read('android/app/build.gradle').includes('versionCode 14200'));
  assert.ok(read('android/app/build.gradle').includes('versionName "1.42.0"'));
  const ios = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal((ios.match(/CURRENT_PROJECT_VERSION = 14200;/g) || []).length, 2);
  assert.equal((ios.match(/MARKETING_VERSION = 1\.42\.0;/g) || []).length, 2);
  const sw = read('app/sw.js');
  assert.ok(sw.includes("const CACHE = 'daily-rip-web-v54';"));
  assert.ok(sw.includes("'js/sfx.js'"));
  assert.ok(!sw.includes('daily-rip-web-v49'));
  assert.ok(existsSync(join(root, 'release-notes', '1.42.0.md')));
  const notes = read('release-notes/1.42.0.md');
  for (const text of ['1.42.0', 'Lazy sounds', 'offline cache', 'boss', 'daily-rip-web-v54', '16']) {
    assert.ok(notes.includes(text), `release notes mention ${text}`);
  }
  const readme = read('README.md');
  for (const text of ['1.42.0', 'daily-rip-web-v54', 'test/sfx.test.js', 'sound effects']) {
    assert.ok(readme.includes(text), `README mentions ${text}`);
  }
});
