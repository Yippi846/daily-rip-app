// Steady glows for special cards on the binder (1.42.0, kept in 1.43.0).
// The Cards list scroll pauses animations and blurred shadows. Special cards
// get a static layered ring instead, so their glow never disappears while the
// finger moves. No animation, no filter and no blur in these rings.
export const BINDER_GLOW_KINDS = ['gold', 'season', 'holo', 'loser'];

/** Glow kind for one binder card, or '' for an ordinary card. */
export function binderGlowKind({ rarity, evolved, ascended, fused, loser, seasonCard, bossCard, variant } = {}) {
  if (rarity === 'joke' || loser) return 'loser';
  if (rarity === 'untouchable' || variant === 'holo') return 'holo';
  if (seasonCard || rarity === 'season') return 'season';
  if (bossCard || rarity === 'boss' || fused || evolved || ascended || variant === 'gold') return 'gold';
  return '';
}

/** Class names added to a glowing binder tile. Ordinary cards get ''. */
export function binderGlowClass(opts = {}) {
  const kind = binderGlowKind(opts);
  return kind ? `binder-glow glow-${kind}` : '';
}
