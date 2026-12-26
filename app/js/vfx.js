// Light visual effects for Daily Rip: CSS classes plus a small capped canvas
// particle layer. No video files and no large images. Works on old phones.

export const EFFECTS_STORAGE_KEY = 'daily-rip-effects-v1';
export const MAX_PARTICLES = 140;

// Tier colours from Ani's request: Common grey, Rare blue, Epic purple,
// Legendary gold, Mythic red, Ancient teal, Celestial white, Divine bright gold.
export const RARITY_FX = {
  common: { color: '#a7b0b5', count: 4, power: 2.1, size: 2.4 },
  rare: { color: '#3aa0ff', count: 6, power: 2.6, size: 2.7 },
  epic: { color: '#a66bff', count: 9, power: 3.1, size: 3.0 },
  legendary: { color: '#f1c40f', count: 13, power: 3.7, size: 3.4 },
  mythic: { color: '#ff4d5a', count: 17, power: 4.2, size: 3.7 },
  ancient: { color: '#2ee6c5', count: 21, power: 4.7, size: 4.0 },
  celestial: { color: '#ffffff', count: 25, power: 5.2, size: 4.3 },
  divine: { color: '#ffe066', count: 30, power: 5.8, size: 4.7 },
  untouchable: { color: '#ffd700', count: 24, power: 5.0, size: 4.2 },
  joke: { color: '#ff4d6d', count: 8, power: 2.8, size: 2.8 },
  season: { color: '#ffd23f', count: 22, power: 4.8, size: 4.0 },
};

const HIGH_TIERS = new Set(['legendary', 'mythic', 'ancient', 'celestial', 'divine']);
const UPGRADE_COLOR = '#FFD84D';

let effectsOn = true;
let canvas = null;
let ctx = null;
let particles = [];
let rafId = 0;
let lastTime = 0;
let viewW = 0;
let viewH = 0;
let resizeBound = false;

export function loadEffectsEnabled(storage) {
  try {
    if (!storage) return true;
    const raw = JSON.parse(storage.getItem(EFFECTS_STORAGE_KEY) || 'null');
    if (raw && typeof raw.enabled === 'boolean') return raw.enabled;
  } catch {
    // Bad saved value: use the default.
  }
  return true;
}

export function saveEffectsEnabled(storage, enabled) {
  effectsOn = Boolean(enabled);
  try {
    if (storage) storage.setItem(EFFECTS_STORAGE_KEY, JSON.stringify({ enabled: effectsOn }));
  } catch {
    // Storage can be full or blocked. The switch still works for this session.
  }
  return effectsOn;
}

export function setEffectsEnabled(enabled) {
  effectsOn = Boolean(enabled);
  if (!effectsOn) clearFx();
  return effectsOn;
}

export function getEffectsEnabled() {
  return effectsOn;
}

// Respect the phone's reduced motion setting.
export function motionReduced() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function fxActive() {
  return effectsOn && !motionReduced();
}

export function fxForRarity(rarity) {
  return RARITY_FX[rarity] || RARITY_FX.common;
}

export function isHighTier(rarity) {
  return HIGH_TIERS.has(rarity);
}

export function particleCountFor(rarity, big = true) {
  const base = fxForRarity(rarity).count;
  const count = big ? base : Math.max(2, Math.round(base * 0.35));
  return Math.min(count, MAX_PARTICLES);
}

export function isBigHit(dealt, maxHp) {
  const damage = Number(dealt) || 0;
  const hp = Number(maxHp) || 0;
  if (damage <= 0) return false;
  return damage >= Math.max(12, Math.round(hp * 0.25));
}

function ensureCanvas() {
  if (
    typeof document === 'undefined' ||
    !document.body ||
    typeof document.createElement !== 'function' ||
    typeof document.body.appendChild !== 'function' ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return null;
  }
  if (!canvas) {
    canvas = document.createElement('canvas');
    if (typeof canvas.getContext !== 'function' || !canvas.style) return null;
    canvas.id = 'vfx-canvas';
    canvas.className = 'vfx-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
  }
  if (!resizeBound) {
    resizeBound = true;
    window.addEventListener('resize', resizeCanvas);
  }
  resizeCanvas();
  return canvas;
}

function resizeCanvas() {
  if (!canvas || typeof window === 'undefined') return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = Math.max(1, window.innerWidth || 1);
  viewH = Math.max(1, window.innerHeight || 1);
  const width = Math.max(1, Math.floor(viewW * dpr));
  const height = Math.max(1, Math.floor(viewH * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx = canvas.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clearFx() {
  particles = [];
  if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
  rafId = 0;
  if (canvas) canvas.style.display = 'none';
  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.vfx-screen-flash, .vfx-coin-pop, .vfx-shine, .vfx-boss-banner').forEach((node) => node.remove());
  }
}

// Spawn a burst of small dots. The total particle list never goes over MAX_PARTICLES.
export function spawnBurst({ x, y, color, count = 8, power = 3, size = 3, life = 560 }) {
  if (!fxActive()) return 0;
  const target = ensureCanvas();
  if (!target || !ctx) return 0;
  const room = Math.max(0, MAX_PARTICLES - particles.length);
  const allowed = Math.min(Math.max(0, Math.floor(count)), room);
  if (allowed <= 0) return 0;
  if (particles.length === 0) {
    canvas.style.display = 'block';
    lastTime = 0;
    if (!rafId && typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(drawFrame);
  }
  for (let i = 0; i < allowed; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.35 + Math.random() * 0.65) * power * 60;
    const pSize = size * (0.65 + Math.random() * 0.7);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - power * 12,
      size: pSize,
      color,
      life: life * (0.7 + Math.random() * 0.55),
      age: 0,
    });
  }
  if (particles.length > MAX_PARTICLES) particles.length = MAX_PARTICLES;
  return allowed;
}

function drawFrame(now) {
  rafId = 0;
  if (!canvas || !ctx) return;
  const dt = lastTime ? Math.min(32, Math.max(0, now - lastTime)) : 16;
  lastTime = now;
  ctx.clearRect(0, 0, viewW, viewH);
  for (const p of particles) {
    p.age += dt;
    if (p.age >= p.life) continue;
    p.x += (p.vx * dt) / 1000;
    p.y += (p.vy * dt) / 1000;
    p.vy += 26 * dt * 0.06;
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.8, p.size * (0.55 + alpha * 0.45)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  particles = particles.filter((p) => p.age < p.life);
  if (particles.length > 0 && typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(drawFrame);
  } else {
    particles = [];
    canvas.style.display = 'none';
    lastTime = 0;
  }
}

function centerOf(element) {
  if (!element || typeof element.getBoundingClientRect !== 'function') return null;
  const rect = element.getBoundingClientRect();
  if (!rect.width && !rect.height) return { x: 0, y: 0 };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function flashScreen(color, big = false) {
  if (
    !fxActive() ||
    typeof document === 'undefined' ||
    !document.body ||
    typeof document.createElement !== 'function' ||
    typeof document.body.appendChild !== 'function'
  ) {
    return;
  }
  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.vfx-screen-flash').forEach((node) => {
      if (typeof node.remove === 'function') node.remove();
    });
  }
  const flash = document.createElement('div');
  if (typeof flash.setAttribute !== 'function' || !flash.style || typeof flash.style.setProperty !== 'function') return;
  flash.className = `vfx-screen-flash${big ? ' vfx-flash-big' : ''}`;
  flash.setAttribute('aria-hidden', 'true');
  flash.style.setProperty('--fx-color', color);
  document.body.appendChild(flash);
  setTimeout(() => {
    if (typeof flash.remove === 'function') flash.remove();
  }, 520);
}

function addShine(element) {
  if (
    !element ||
    !element.classList ||
    typeof element.classList.add !== 'function' ||
    typeof element.appendChild !== 'function' ||
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function'
  ) {
    return;
  }
  element.classList.add('vfx-card-in');
  if (typeof element.querySelector === 'function' && element.querySelector('.vfx-shine')) return;
  const shine = document.createElement('span');
  if (typeof shine.setAttribute !== 'function') return;
  shine.className = 'vfx-shine';
  shine.setAttribute('aria-hidden', 'true');
  element.appendChild(shine);
  setTimeout(() => {
    if (typeof shine.remove === 'function') shine.remove();
  }, 1100);
}

// A battle hit: flash the target card, shake it, spawn a tier-coloured burst,
// and fade/drop the card if it was knocked out.
export function playHitFx(element, { rarity = 'common', big = false, ko = false } = {}) {
  if (!fxActive() || !element || !element.classList || !element.style) return;
  const fx = fxForRarity(rarity);
  element.style.setProperty('--fx', fx.color);
  element.classList.remove('vfx-hit', 'vfx-shake', 'vfx-hit-big', 'vfx-ko');
  // Restart CSS animations on quick repeated hits.
  void element.offsetWidth;
  element.classList.add('vfx-hit', 'vfx-shake');
  if (big) element.classList.add('vfx-hit-big');
  if (ko) element.classList.add('vfx-ko');
  const point = centerOf(element);
  if (point) {
    spawnBurst({
      x: point.x,
      y: point.y,
      color: fx.color,
      count: big ? Math.min(28, fx.count * 2) : Math.min(14, fx.count + 3),
      power: big ? fx.power * 1.45 : fx.power,
      size: big ? fx.size * 1.3 : fx.size,
      life: big ? 620 : 480,
    });
  }
  setTimeout(() => {
    if (typeof element.classList.remove === 'function') element.classList.remove('vfx-hit', 'vfx-shake', 'vfx-hit-big', 'vfx-ko');
  }, 1000);
}

// A rip or shop pull: flip/scale in with a shine sweep. A high-tier pull also
// flashes the screen and gets a bigger burst. Only the best pull in a bulk
// open uses big=true.
export function playCardRevealFx(element, rarity = 'common', { big = true } = {}) {
  if (!fxActive() || !element) return;
  const fx = fxForRarity(rarity);
  addShine(element);
  if (!big) return;
  const point = centerOf(element);
  if (isHighTier(rarity)) flashScreen(fx.color, rarity === 'divine' || rarity === 'celestial');
  if (point) {
    spawnBurst({
      x: point.x,
      y: point.y,
      color: fx.color,
      count: particleCountFor(rarity, big),
      power: fx.power,
      size: fx.size,
      life: 620,
    });
    if (isHighTier(rarity)) {
      spawnBurst({
        x: point.x,
        y: point.y,
        color: fx.color,
        count: Math.max(3, Math.round(fx.count * 0.4)),
        power: fx.power * 1.25,
        size: fx.size * 0.8,
        life: 760,
      });
    }
  }
}

// Evolve or Ascend: a bright flash and a quick scale-up on the new card.
export function playUpgradeFx(element, action = 'evolve') {
  if (!fxActive()) return;
  flashScreen(UPGRADE_COLOR, action === 'ascend');
  if (element && element.classList && typeof element.classList.add === 'function' && element.style) {
    element.style.setProperty('--fx', UPGRADE_COLOR);
    element.classList.remove('vfx-upgrade');
    void element.offsetWidth;
    element.classList.add('vfx-upgrade');
    const point = centerOf(element);
    if (point) {
      spawnBurst({
        x: point.x,
        y: point.y,
        color: UPGRADE_COLOR,
        count: action === 'ascend' ? 30 : 22,
        power: action === 'ascend' ? 5.6 : 4.6,
        size: action === 'ascend' ? 4.6 : 3.8,
        life: 640,
      });
    }
    setTimeout(() => {
      if (typeof element.classList.remove === 'function') element.classList.remove('vfx-upgrade');
    }, 900);
  }
}

// Card fusion: a bright yellow flash, a shine sweep and a quick burst on the new card.
export function playFusionFx(element, rarity = 'common') {
  if (!fxActive()) return;
  flashScreen('#FFD84D', rarity === 'divine' || rarity === 'celestial');
  const fx = fxForRarity(rarity);
  if (element && element.classList && typeof element.classList.add === 'function' && element.style) {
    element.style.setProperty('--fx', '#FFD84D');
    addShine(element);
    element.classList.remove('vfx-upgrade');
    void element.offsetWidth;
    element.classList.add('vfx-upgrade');
    const point = centerOf(element);
    if (point) {
      spawnBurst({
        x: point.x,
        y: point.y,
        color: '#FFD84D',
        count: 24,
        power: 5.0,
        size: 4.2,
        life: 640,
      });
      spawnBurst({
        x: point.x,
        y: point.y,
        color: fx.color,
        count: 10,
        power: 3.6,
        size: 3.2,
        life: 560,
      });
    }
    setTimeout(() => {
      if (typeof element.classList.remove === 'function') element.classList.remove('vfx-upgrade');
    }, 900);
  }
}

// A small coin pop with the number floating up when coins are earned or spent.
export function playCoinPop(delta) {
  if (!fxActive() || !delta || delta === 0 || typeof document === 'undefined') return;
  if (typeof document.getElementById !== 'function' || typeof document.createElement !== 'function') return;
  const chip = document.getElementById('coinChip');
  if (!chip || !chip.classList || typeof chip.appendChild !== 'function') return;
  const pop = document.createElement('span');
  if (typeof pop.setAttribute !== 'function') return;
  const gain = delta > 0;
  pop.className = `vfx-coin-pop ${gain ? 'gain' : 'loss'}`;
  pop.textContent = `${gain ? '+' : '−'}${Math.abs(Math.round(delta))}`;
  pop.setAttribute('aria-hidden', 'true');
  chip.appendChild(pop);
  chip.classList.remove('pulse');
  void chip.offsetWidth;
  chip.classList.add('pulse');
  setTimeout(() => {
    if (typeof pop.remove === 'function') pop.remove();
    if (typeof chip.classList.remove === 'function') chip.classList.remove('pulse');
  }, 950);
}

// ---------------------------------------------------------------------------
// 1.38.0: boss fight effects
// ---------------------------------------------------------------------------

function addBodyClass(className, ms) {
  if (!fxActive() || typeof document === 'undefined' || !document.body || !document.body.classList) return false;
  document.body.classList.remove(className);
  void document.body.offsetWidth;
  document.body.classList.add(className);
  setTimeout(() => {
    if (document.body && document.body.classList) document.body.classList.remove(className);
  }, ms);
  return true;
}

/** Shake the whole screen. level: 'normal' or 'hard'. */
export function playScreenShake(level = 'normal') {
  if (!fxActive()) return false;
  const cls = level === 'hard' ? 'vfx-screen-shake-hard' : 'vfx-screen-shake';
  return addBodyClass(cls, level === 'hard' ? 520 : 380);
}

function setFxTimeout(fn, ms) {
  if (typeof setTimeout !== 'function') return;
  setTimeout(fn, ms);
}

/**
 * A boss hit on the boss card: the normal hit plus a stronger burst, a tier
 * colour flash and a screen shake on heavy hits. All particles go through the
 * capped spawnBurst, so the total never goes over MAX_PARTICLES.
 */
export function playBossHitFx(element, { rarity = 'divine', heavy = false, ko = false, crit = false } = {}) {
  if (!fxActive() || !element || !element.classList || !element.style) return false;
  playHitFx(element, { rarity, big: heavy, ko });
  const fx = fxForRarity(rarity);
  const point = centerOf(element);
  if (point) {
    spawnBurst({
      x: point.x,
      y: point.y,
      color: fx.color,
      count: heavy ? 16 : 8,
      power: heavy ? fx.power * 1.8 : fx.power * 1.3,
      size: heavy ? fx.size * 1.45 : fx.size * 1.1,
      life: heavy ? 680 : 500,
    });
    if (crit) {
      spawnBurst({
        x: point.x,
        y: point.y,
        color: '#FFD84D',
        count: 10,
        power: fx.power * 1.5,
        size: 3.4,
        life: 640,
      });
    }
  }
  if (heavy) {
    flashScreen(fx.color, crit);
    playScreenShake('hard');
  } else if (crit) {
    flashScreen('#FFD84D', false);
    playScreenShake('normal');
  }
  return true;
}

/**
 * Boss attack: the boss card charges up (glow + pull back), then hits the
 * player card with an impact flash, shake and burst. Returns true when played.
 * Nothing blocks the screen: total is about 0.6 seconds.
 */
export function playBossAttackFx(bossEl, targetEl, { heavy = true } = {}) {
  if (!fxActive()) return false;
  const bossOk = bossEl && bossEl.classList && typeof bossEl.classList.add === 'function' && bossEl.style;
  if (bossOk) {
    bossEl.style.setProperty('--fx', '#ff4d5a');
    bossEl.classList.remove('vfx-boss-charge', 'vfx-boss-impact');
    void bossEl.offsetWidth;
    bossEl.classList.add('vfx-boss-charge');
  }
  addBodyClass('vfx-boss-charge-glow', 420);
  setFxTimeout(() => {
    if (bossOk) bossEl.classList.remove('vfx-boss-charge');
    if (targetEl && targetEl.classList && typeof targetEl.classList.add === 'function' && targetEl.style) {
      targetEl.style.setProperty('--fx', '#ff4d5a');
      targetEl.classList.remove('vfx-boss-impact');
      void targetEl.offsetWidth;
      targetEl.classList.add('vfx-boss-impact');
      setFxTimeout(() => {
        if (typeof targetEl.classList.remove === 'function') targetEl.classList.remove('vfx-boss-impact');
      }, 520);
      const point = centerOf(targetEl);
      if (point) {
        spawnBurst({
          x: point.x,
          y: point.y,
          color: '#ff4d5a',
          count: heavy ? 22 : 12,
          power: heavy ? 6.4 : 4.2,
          size: heavy ? 4.6 : 3.4,
          life: 560,
        });
        spawnBurst({
          x: point.x,
          y: point.y,
          color: '#FFD84D',
          count: heavy ? 8 : 4,
          power: 3.6,
          size: 3.0,
          life: 480,
        });
      }
    }
    flashScreen('#ff4d5a', heavy);
    playScreenShake(heavy ? 'hard' : 'normal');
  }, 230);
  return true;
}

/** Boss roar: a gold/red pulse on the boss card and a short shake, no hit. */
export function playBossRoarFx(element) {
  if (!fxActive()) return false;
  if (element && element.classList && typeof element.classList.add === 'function' && element.style) {
    element.style.setProperty('--fx', '#FFD84D');
    element.classList.remove('vfx-boss-roar');
    void element.offsetWidth;
    element.classList.add('vfx-boss-roar');
    setFxTimeout(() => {
      if (typeof element.classList.remove === 'function') element.classList.remove('vfx-boss-roar');
    }, 640);
    const point = centerOf(element);
    if (point) {
      spawnBurst({ x: point.x, y: point.y, color: '#FFD84D', count: 14, power: 3.4, size: 3.6, life: 560 });
      spawnBurst({ x: point.x, y: point.y, color: '#ff4d5a', count: 8, power: 2.8, size: 3.0, life: 520 });
    }
  }
  addBodyClass('vfx-boss-roar-shake', 420);
  return true;
}

/**
 * Flash the shared boss HP bar when its HP drops a lot in one step.
 * Returns 'big' (15% or more), 'small' (8% or more) or false.
 */
export function playBossHpFlash(barEl, drop, maxHp) {
  if (!fxActive() || !barEl || !barEl.classList || !barEl.style) return false;
  const lost = Math.max(0, Number(drop) || 0);
  const max = Math.max(1, Number(maxHp) || 1);
  const share = lost / max;
  if (share < 0.08) return false;
  const big = share >= 0.15;
  const cls = big ? 'vfx-hp-drop-big' : 'vfx-hp-drop';
  barEl.classList.remove('vfx-hp-drop', 'vfx-hp-drop-big');
  void barEl.offsetWidth;
  barEl.classList.add(cls);
  setFxTimeout(() => {
    if (typeof barEl.classList.remove === 'function') barEl.classList.remove('vfx-hp-drop', 'vfx-hp-drop-big');
  }, big ? 900 : 640);
  if (big) {
    flashScreen('#FFD84D', false);
    playScreenShake('normal');
  }
  return big ? 'big' : 'small';
}

/** A short victory or defeat banner in the middle of the screen. */
export function playBossBanner(text, kind = 'win') {
  if (!fxActive() || typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') return false;
  const msg = String(text || '').slice(0, 40);
  if (!msg) return false;
  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.vfx-boss-banner').forEach((node) => {
      if (typeof node.remove === 'function') node.remove();
    });
  }
  const banner = document.createElement('div');
  if (typeof banner.setAttribute !== 'function') return false;
  banner.className = `vfx-boss-banner vfx-boss-banner-${kind === 'lose' ? 'lose' : 'win'}`;
  banner.setAttribute('aria-hidden', 'true');
  banner.textContent = msg;
  if (typeof document.body.appendChild !== 'function') return false;
  document.body.appendChild(banner);
  setFxTimeout(() => {
    if (typeof banner.remove === 'function') banner.remove();
  }, 1250);
  return true;
}

/**
 * Extra flourish for big moments. kind: 'crown' (Boss Crown win), 'week'
 * (weekly boss closing) or 'top3' (top 3 finish). Returns particles spawned.
 */
export function playFlourishFx(kind = 'top3') {
  if (!fxActive()) return 0;
  const cx = typeof window !== 'undefined' ? (window.innerWidth || 320) / 2 : 160;
  const cy = typeof window !== 'undefined' ? (window.innerHeight || 560) * 0.42 : 240;
  let total = 0;
  if (kind === 'crown') {
    flashScreen('#FFD84D', true);
    playScreenShake('normal');
    total += spawnBurst({ x: cx, y: cy, color: '#FFD84D', count: 36, power: 6.2, size: 5.0, life: 820 });
    total += spawnBurst({ x: cx, y: cy, color: '#ff4d5a', count: 18, power: 4.6, size: 4.0, life: 720 });
    total += spawnBurst({ x: cx, y: cy, color: '#ffffff', count: 12, power: 5.2, size: 3.2, life: 680 });
    playBossBanner('👑 BOSS CROWN!', 'win');
  } else if (kind === 'week') {
    flashScreen('#FFD84D', true);
    playScreenShake('hard');
    total += spawnBurst({ x: cx, y: cy, color: '#FFD84D', count: 40, power: 6.4, size: 4.8, life: 820 });
    total += spawnBurst({ x: cx - 70, y: cy + 20, color: '#ff4d5a', count: 18, power: 4.8, size: 4.0, life: 700 });
    total += spawnBurst({ x: cx + 70, y: cy + 20, color: '#2ee6c5', count: 18, power: 4.8, size: 4.0, life: 700 });
  } else {
    flashScreen('#f1c40f', false);
    total += spawnBurst({ x: cx, y: cy, color: '#f1c40f', count: 24, power: 5.0, size: 4.2, life: 720 });
    total += spawnBurst({ x: cx, y: cy, color: '#ffffff', count: 10, power: 4.2, size: 3.2, life: 620 });
  }
  return total;
}

// Story chapter title markup. CSS fades it in at the start of each chapter.
export function storyChapterTitleHtml(chapter) {
  if (!chapter) return '';
  const name = String(chapter.name || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  return `<div class="story-title-fx" aria-hidden="true"><span>Chapter ${Number(chapter.id) || 1}</span><b>${name}</b></div>`;
}
