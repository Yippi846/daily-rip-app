// Short sound effects for Daily Rip. Small WAV clips in app/sounds, played
// with the Web Audio API after the first tap (browser autoplay rules) and
// cached with the app for offline use. No music and no big files.
//
// The profile save holds the Sound switch (profile.sound, on by default).
// main.js calls setSoundEnabled() from the profile and unlockSound() from the
// first tap or key press. Nothing here starts audio before that.

import { isHighTier } from './vfx.js';

// Every clip is 16 kHz mono 16-bit PCM. Total set size is about 192 KB.
export const SOUNDS = [
  { id: 'tap', file: 'sounds/tap.wav', label: 'Button tap', gain: 0.5 },
  { id: 'rip', file: 'sounds/rip.wav', label: 'Card flip / rip', gain: 0.55 },
  { id: 'pack', file: 'sounds/pack.wav', label: 'Pack open', gain: 0.6 },
  { id: 'hit', file: 'sounds/hit.wav', label: 'Light hit', gain: 0.65 },
  { id: 'hit_big', file: 'sounds/hit_big.wav', label: 'Heavy hit', gain: 0.8 },
  { id: 'crit', file: 'sounds/crit.wav', label: 'High-tier hit', gain: 0.8 },
  { id: 'ko', file: 'sounds/ko.wav', label: 'Knock out', gain: 0.75 },
  { id: 'coin', file: 'sounds/coin.wav', label: 'Coin gain', gain: 0.55 },
  { id: 'spend', file: 'sounds/spend.wav', label: 'Coin spend', gain: 0.5 },
  { id: 'evolve', file: 'sounds/evolve.wav', label: 'Evolve', gain: 0.7 },
  { id: 'ascend', file: 'sounds/ascend.wav', label: 'Ascend', gain: 0.75 },
  { id: 'fusion', file: 'sounds/fusion.wav', label: 'Fusion', gain: 0.7 },
  { id: 'boss_hit', file: 'sounds/boss_hit.wav', label: 'Boss hit', gain: 0.9 },
  { id: 'boss_roar', file: 'sounds/boss_roar.wav', label: 'Boss roar', gain: 0.75 },
  { id: 'win', file: 'sounds/win.wav', label: 'Win sting', gain: 0.7 },
  { id: 'lose', file: 'sounds/lose.wav', label: 'Lose sting', gain: 0.65 },
];

export const SOUND_IDS = SOUNDS.map((sound) => sound.id);
export const SOUND_FILES = SOUNDS.map((sound) => sound.file);
export const MAX_SOUND_TOTAL_BYTES = 400 * 1024;
const BASE_PATH = 'sounds/';

let soundOn = true;
let ctx = null;
let unlocked = false;
let lastSpecificAt = 0;
const buffers = new Map();
const loading = new Map();
const lastPlayed = new Map();

export function soundFor(id) {
  return SOUNDS.find((sound) => sound.id === id) || null;
}

export function soundUrl(id) {
  const sound = soundFor(id);
  return sound ? `${BASE_PATH}${sound.file.replace(/^sounds\//, '')}` : '';
}

export function setSoundEnabled(enabled) {
  soundOn = Boolean(enabled);
  if (!soundOn) stopAllSound();
  return soundOn;
}

export function getSoundEnabled() {
  return soundOn;
}

export function isSoundUnlocked() {
  return Boolean(ctx && unlocked);
}

function stopAllSound() {
  lastPlayed.clear();
}

function loadBuffer(id) {
  if (!ctx || buffers.has(id) || loading.has(id)) return;
  const url = soundUrl(id);
  if (!url || typeof fetch !== 'function') return;
  try {
    const job = fetch(url)
      .then((response) => {
        if (!response || !response.ok) throw new Error('sound load failed');
        return response.arrayBuffer();
      })
      .then(
        (data) =>
          new Promise((resolve, reject) => {
            try {
              ctx.decodeAudioData(data, resolve, reject);
            } catch (error) {
              reject(error);
            }
          }),
      )
      .then((buffer) => {
        if (buffer) buffers.set(id, buffer);
      })
      .catch(() => {
        // A missing clip never breaks the game.
      })
      .finally(() => {
        loading.delete(id);
      });
    loading.set(id, job);
  } catch {
    // Ignore: sound is optional.
  }
}

/**
 * Start or wake the audio engine. Call this only from a real player tap or key
 * press. Browsers block audio before that, so nothing is created at page load.
 */
export function unlockSound() {
  if (typeof window === 'undefined') return false;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return false;
  if (!ctx) {
    try {
      ctx = new AudioCtor();
    } catch {
      ctx = null;
      return false;
    }
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      ctx = null;
      return false;
    }
    for (const sound of SOUNDS) loadBuffer(sound.id);
  }
  try {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
  } catch {
    // Resume can fail if the gesture was not trusted; the next tap tries again.
  }
  unlocked = true;
  return true;
}

/** Play one clip. Returns true when a sound actually started. */
export function playSound(id, { volume = 1 } = {}) {
  if (!soundOn) return false;
  if (!ctx || !unlocked) return false;
  const buffer = buffers.get(id);
  if (!buffer) return false;
  const now = Date.now();
  const last = lastPlayed.get(id) ?? 0;
  if (now - last < 35) return false;
  try {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    const sound = soundFor(id);
    gain.gain.value = Math.max(0, (sound ? sound.gain : 0.6) * volume);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);
    lastPlayed.set(id, now);
    if (id !== 'tap') lastSpecificAt = now;
    return true;
  } catch {
    return false;
  }
}

/** A soft click for buttons. Skipped when a bigger sound just played. */
export function playTap() {
  if (!soundOn) return false;
  if (Date.now() - lastSpecificAt < 90) return false;
  return playSound('tap');
}

/** Card flip/rip sound for a pull. High tiers get the bigger hit sound. */
export function playRevealSound(rarity, { big = true } = {}) {
  if (!soundOn) return false;
  if (big && isHighTier(rarity)) return playSound('crit');
  return playSound('rip');
}

/** Test helper: drop the audio engine and the throttles. */
export function resetSoundForTests() {
  ctx = null;
  unlocked = false;
  buffers.clear();
  loading.clear();
  lastPlayed.clear();
  lastSpecificAt = 0;
  soundOn = true;
}
