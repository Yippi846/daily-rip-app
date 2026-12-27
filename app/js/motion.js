// Pause looping card animations for cards that are off screen (1.47.0).
// The browser IntersectionObserver toggles one cheap class; CSS pauses all
// animations under it, including the decorative pseudo-element layers.

export const MOTION_PAUSED_CLASS = 'motion-paused';
export const MOTION_TARGETS =
  '.card-tile, .card-face, .pick-card, .fighter .f-art, .start-picked .sp-art, .story-chapter-art, .story-hero-art, .story-speaker-portrait, .story-foe-art';

export function initMotionPause(
  root = typeof document !== 'undefined' ? document.body : null,
  Observer = typeof IntersectionObserver === 'function' ? IntersectionObserver : null,
  Mutation = typeof MutationObserver === 'function' ? MutationObserver : null,
) {
  if (!root || typeof root.querySelectorAll !== 'function' || !Observer) {
    return { refresh() {}, stop() {} };
  }

  const tracked = new Set();
  const io = new Observer(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!el || !el.classList) continue;
        el.classList.toggle(MOTION_PAUSED_CLASS, !entry.isIntersecting);
      }
    },
    { rootMargin: '0px', threshold: 0 },
  );

  const add = (el) => {
    if (!el || tracked.has(el) || !el.classList) return;
    tracked.add(el);
    // Start paused until the observer reports the card is on screen.
    el.classList.add(MOTION_PAUSED_CLASS);
    io.observe(el);
  };

  const scan = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (typeof node.matches === 'function' && node.matches(MOTION_TARGETS)) add(node);
    if (typeof node.querySelectorAll === 'function') {
      for (const el of node.querySelectorAll(MOTION_TARGETS)) add(el);
    }
  };

  const remove = (node) => {
    if (!node || node.nodeType !== 1) return;
    const found = [];
    if (typeof node.matches === 'function' && node.matches(MOTION_TARGETS)) found.push(node);
    if (typeof node.querySelectorAll === 'function') found.push(...node.querySelectorAll(MOTION_TARGETS));
    for (const el of found) {
      if (!tracked.has(el)) continue;
      tracked.delete(el);
      io.unobserve(el);
      el.classList.remove(MOTION_PAUSED_CLASS);
    }
  };

  scan(root);

  let mo = null;
  if (Mutation && typeof Mutation !== 'function' && root.ownerDocument) {
    // Fallback guard for unexpected observer shapes.
    mo = null;
  } else if (Mutation && root.ownerDocument) {
    mo = new Mutation((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes || []) scan(node);
        for (const node of mutation.removedNodes || []) remove(node);
      }
    });
    mo.observe(root, { childList: true, subtree: true });
  }

  return {
    refresh() {
      scan(root);
    },
    stop() {
      if (mo) mo.disconnect();
      io.disconnect();
      for (const el of tracked) el.classList.remove(MOTION_PAUSED_CLASS);
      tracked.clear();
    },
  };
}
