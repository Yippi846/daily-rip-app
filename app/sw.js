// Daily Rip web app service worker.
// Lean offline cache (1.40.0): only the app shell and the small sound clips are
// stored at install. Card pictures are kept the first time they are shown, so
// the phone does not download 186 MB of pictures ahead of time. The full card
// list and the evolved names table are cached by the background warm-up after
// the first screen. A reload opens straight from the cache and refreshes the
// files in the background.

const CACHE = 'daily-rip-web-v59';
// The page is stored under the site root. '/index.html' redirects to '/' on the
// server, and a redirected response cannot be served back for a reload.
const PAGE_KEY = new URL('./', self.location.href).href;
// Card pictures never change, so they are cached the first time a card is on
// screen. Keep a cap so the cache stays lean on a phone.
const IMAGE_CACHE_LIMIT = 400;

const CORE = [
  './',
  'styles.css',
  'manifest.webmanifest',
  'js/main.js',
  'js/auth.js',
  'js/daily.js',
  'js/shop.js',
  'js/fusion.js',
  'js/vfx.js',
  'js/sfx.js',
  'js/leaderboard.js',
  'js/nav.js',
  'js/glow.js',
  'js/motion.js',
  'js/seasons.js',
  'js/boss.js',
  'js/binder.js',
  'js/achievements.js',
  'js/online.js',
  'js/cards.js',
  'js/game.js',
  'js/ai.js',
  'js/story.js',
  'js/profile.js',
  'js/upgrade.js',
  'js/storage.js',
  'js/updater.js',
  'js/version.js',
  'sounds/tap.wav',
  'sounds/rip.wav',
  'sounds/pack.wav',
  'sounds/hit.wav',
  'sounds/hit_big.wav',
  'sounds/crit.wav',
  'sounds/ko.wav',
  'sounds/coin.wav',
  'sounds/spend.wav',
  'sounds/evolve.wav',
  'sounds/ascend.wav',
  'sounds/fusion.wav',
  'sounds/boss_hit.wav',
  'sounds/boss_roar.wav',
  'sounds/win.wav',
  'sounds/lose.wav',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

function isImage(url) {
  return url.pathname.startsWith('/images/') && /\.(?:jpg|jpeg|png|webp|gif|svg)$/i.test(url.pathname);
}

function putInCache(request, response) {
  if (!response || !response.ok || response.type !== 'basic') return Promise.resolve();
  const copy = response.clone();
  return caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
}

// Keep the picture cache under IMAGE_CACHE_LIMIT entries: drop the oldest ones.
function trimImageCache() {
  return caches
    .open(CACHE)
    .then((cache) =>
      cache.keys().then((keys) => {
        const pictures = keys.filter((key) => isImage(new URL(key.url)));
        if (pictures.length <= IMAGE_CACHE_LIMIT) return;
        const drop = pictures.slice(0, pictures.length - IMAGE_CACHE_LIMIT);
        return Promise.all(drop.map((key) => cache.delete(key))).catch(() => {});
      }),
    )
    .catch(() => {});
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
  // After the first screen the page asks for the two lazy data files to be
  // saved, so offline play still works after one open.
  if (event.data && event.data.type === 'warm' && Array.isArray(event.data.urls)) {
    event.waitUntil(
      caches.open(CACHE).then(async (cache) => {
        for (const url of event.data.urls) {
          if (typeof url !== 'string' || !url) continue;
          if (await cache.match(url)) continue;
          try {
            const response = await fetch(url);
            if (response && response.ok && response.type === 'basic') await cache.put(url, response.clone());
          } catch {
            // Offline: the next open tries again.
          }
        }
      }),
    );
  }
});

// Picture: cache first, so a card seen once opens offline and scrolls fast.
// A picture is fetched only when it is needed on screen.
function cacheFirstImage(request) {
  return caches.match(request).then((cached) => {
    if (cached) return cached;
    return Promise.resolve()
      .then(() => fetch(request))
      .then((response) => {
        eventWaitPut(request, response);
        return response;
      })
      .catch(() => new Response('', { status: 504 }));
  });
}

let putQueue = Promise.resolve();
function eventWaitPut(request, response) {
  putQueue = putQueue.then(() => putInCache(request, response)).then(trimImageCache).catch(() => {});
  return putQueue;
}

// App files: answer from the cache at once (fast open) and refresh it in the
// background, so a new version lands on the next open and offline still works.
function staleWhileRevalidate(request) {
  return caches.match(request).then((cached) => {
    const fresh = Promise.resolve()
      .then(() => fetch(request))
      .then((response) => {
        putInCache(request, response);
        return response;
      })
      .catch(() => cached || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }));
    if (cached) {
      fresh.catch(() => {});
      return cached;
    }
    return fresh;
  });
}

// Page open (1.40.0): answer from the cached index.html at once, then fetch the
// newest page in the background. No network stall on a reload, and updates
// still land for the next open.
function cacheFirstPage(request) {
  return caches.match(PAGE_KEY).then((cached) => {
    if (cached) {
      // Refresh in the background with a plain GET. A reload request can throw
      // when fetched again, so it must never block the cached page.
      try {
        fetch(request.url, { cache: 'no-store' })
          .then((response) => {
            if (!response || !response.ok || response.type !== 'basic') return null;
            const copy = response.clone();
            return caches.open(CACHE).then((cache) => cache.put(PAGE_KEY, copy));
          })
          .catch(() => {});
      } catch {
        // The cached page is served anyway.
      }
      return cached;
    }
    return fetch(request).catch(() => new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }));
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Online play calls the service directly. Never cache or fake the API.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(cacheFirstPage(request));
    return;
  }
  if (isImage(url)) {
    event.respondWith(cacheFirstImage(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});
