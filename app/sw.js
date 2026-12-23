// Daily Rip web app service worker.
// Network first: a reload or reopen gets the newest files when online.
// The cache is only a fallback so the game still opens with no internet.

const CACHE = 'daily-rip-web-v12';
const CORE = [
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/main.js',
  'js/auth.js',
  'js/online.js',
  'js/cards.js',
  'js/game.js',
  'js/ai.js',
  'js/profile.js',
  'js/storage.js',
  'js/updater.js',
  'js/version.js',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'images/cards/nibbles-sock-goblin.jpg',
  'images/cards/mochi-moth.jpg',
  'images/cards/pebble-penguin.jpg',
  'images/cards/burp-frog.jpg',
  'images/cards/sleepy-snail.jpg',
  'images/cards/bubble-bee.jpg',
  'images/cards/puddle-duck.jpg',
  'images/cards/crumb-pigeon.jpg',
  'images/cards/mossy-turtle.jpg',
  'images/cards/dizzy-bat.jpg',
  'images/cards/nibble-rabbit.jpg',
  'images/cards/sandy-hermit.jpg',
  'images/cards/puddle-squid.jpg',
  'images/cards/woolly-sheep.jpg',
  'images/cards/acorn-squirrel.jpg',
  'images/cards/sticky-gecko.jpg',
  'images/cards/peeping-chick.jpg',
  'images/cards/grumpy-goat.jpg',
  'images/cards/bubble-goldfish.jpg',
  'images/cards/snoozy-sloth.jpg',
  'images/cards/hop-hop-joey.jpg',
  'images/cards/muddy-piglet.jpg',
  'images/cards/clucky-hen.jpg',
  'images/cards/bramble-hedgehog.jpg',
  'images/cards/dust-bunny.jpg',
  'images/cards/lantern-firefly.jpg',
  'images/cards/snow-pup.jpg',
  'images/cards/cocoa-mouse.jpg',
  'images/cards/moss-froglet.jpg',
  'images/cards/twig-stick-bug.jpg',
  'images/cards/pocket-hamster.jpg',
  'images/cards/tiny-octo.jpg',
  'images/cards/marshmallow-mole.jpg',
  'images/cards/puddle-newt.jpg',
  'images/cards/candy-crab.jpg',
  'images/cards/sleepy-koala.jpg',
  'images/cards/crumpet-corgi.jpg',
  'images/cards/sir-waffles.jpg',
  'images/cards/gremlin-toaster.jpg',
  'images/cards/spaghetti-cat.jpg',
  'images/cards/blobfish-baron.jpg',
  'images/cards/ember-fox.jpg',
  'images/cards/frost-ferret.jpg',
  'images/cards/cactus-cowboy.jpg',
  'images/cards/lava-llama.jpg',
  'images/cards/storm-jellyfish.jpg',
  'images/cards/mango-monkey.jpg',
  'images/cards/disco-worm.jpg',
  'images/cards/knight-owl.jpg',
  'images/cards/pirate-parrot.jpg',
  'images/cards/ninja-noodle.jpg',
  'images/cards/bamboo-panda.jpg',
  'images/cards/cannon-shrimp.jpg',
  'images/cards/magnet-mouse.jpg',
  'images/cards/boulder-badger.jpg',
  'images/cards/salsa-snake.jpg',
  'images/cards/bubblegum-yeti.jpg',
  'images/cards/trumpet-elephant.jpg',
  'images/cards/coconut-crab.jpg',
  'images/cards/zigzag-zebra.jpg',
  'images/cards/potion-possum.jpg',
  'images/cards/rocket-raccoon.jpg',
  'images/cards/sushi-seal.jpg',
  'images/cards/tornado-toucan.jpg',
  'images/cards/honey-badger.jpg',
  'images/cards/lantern-lizard.jpg',
  'images/cards/thunder-hamster.jpg',
  'images/cards/capsule-dragon.jpg',
  'images/cards/ghost-pickle.jpg',
  'images/cards/cuddle-kraken.jpg',
  'images/cards/volcano-tortoise.jpg',
  'images/cards/ice-queen-owl.jpg',
  'images/cards/storm-dragon.jpg',
  'images/cards/crystal-unicorn.jpg',
  'images/cards/shadow-panther.jpg',
  'images/cards/golden-griffin.jpg',
  'images/cards/mecha-gorilla.jpg',
  'images/cards/coral-leviathan.jpg',
  'images/cards/sandworm-sultan.jpg',
  'images/cards/plasma-phoenix.jpg',
  'images/cards/mushroom-monarch.jpg',
  'images/cards/comet-cheetah.jpg',
  'images/cards/deep-sea-angler.jpg',
  'images/cards/clockwork-crab.jpg',
  'images/cards/dream-tapir.jpg',
  'images/cards/thunder-rhino.jpg',
  'images/cards/frost-golem.jpg',
  'images/cards/toxic-toad.jpg',
  'images/cards/orbit-otter.jpg',
  'images/cards/rainbow-axolotl.jpg',
  'images/cards/king-gummy.jpg',
  'images/cards/star-whale.jpg',
  'images/cards/solar-lion.jpg',
  'images/cards/lunar-wolf.jpg',
  'images/cards/elder-phoenix.jpg',
  'images/cards/abyss-dragon.jpg',
  'images/cards/world-turtle.jpg',
  'images/cards/celestial-stag.jpg',
  'images/cards/chaos-kitty.jpg',
  'images/cards/aurora-serpent.jpg',
  'images/cards/freddie-mercury.jpg',
  'images/cards/brian-may.jpg',
  'images/cards/roger-taylor.jpg',
  'images/cards/john-deacon.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()),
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

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Online play calls the service directly. Never cache or fake the API.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') return caches.match('index.html');
          return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
        }),
      ),
  );
});
