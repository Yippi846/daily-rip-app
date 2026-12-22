// Shared helpers for tests.

/** Small seeded random number generator (mulberry32), returns 0..1. */
export function seededRng(seed = 12345) {
  let state = seed >>> 0;
  return function rng() {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const utc = (iso) => new Date(iso);
