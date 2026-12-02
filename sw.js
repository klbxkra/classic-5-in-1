/**
 * CLASSIC 5-IN-1 — Offline Service Worker (GitHub Pages relative-path safe)
 *
 * Strategy: network-first for every same-origin file, cache as the offline fallback.
 *   - Online: pages, scripts and styles always come from the server together, so a
 *     player never runs a new page against old scripts (or the reverse).
 *   - Slow network: if the server hasn't answered within NETWORK_TIMEOUT_MS and a
 *     cached copy exists, the cached copy is used and the fresh one is stored for next time.
 *   - Offline: everything is served from the cache filled at install time.
 *
 * Updates: bump CACHE_NAME on every deploy that changes site files (CI checks this).
 * A changed sw.js is what tells installed copies that a new version exists. The new
 * worker downloads the whole game set, then waits; shared/update.js offers a
 * "refresh" button on the menu screen, never in the middle of a game. If the app is
 * fully closed instead, the new version simply takes over on the next launch.
 */

const CACHE_NAME = 'classic-5in1-v6';
const NETWORK_TIMEOUT_MS = 4000;

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './shared/theme.css',
  './shared/storage.js',
  './shared/audio.js',
  './shared/shell.js',
  './shared/device.js',
  './shared/update.js',
];

const GAME_ASSETS = [
  // Game 01: Word Twister
  './games/word-twister/index.html',
  './games/word-twister/style.css',
  './games/word-twister/wordlist.js',
  './games/word-twister/dictionary.js',
  './games/word-twister/engine.js',
  './games/word-twister/app.js',
  // Game 02: Penguin Plunge
  './games/penguin-plunge/index.html',
  './games/penguin-plunge/style.css',
  './games/penguin-plunge/phrases.js',
  './games/penguin-plunge/engine.js',
  './games/penguin-plunge/app.js',
  // Game 03: Hangman
  './games/hangman/index.html',
  './games/hangman/style.css',
  './games/hangman/words.js',
  './games/hangman/engine.js',
  './games/hangman/app.js',
  // Game 04: Minesweeper
  './games/minesweeper/index.html',
  './games/minesweeper/style.css',
  './games/minesweeper/solver.js',
  './games/minesweeper/engine.js',
  './games/minesweeper/app.js',
  // Game 05: Iron Bastion
  './games/iron-bastion/index.html',
  './games/iron-bastion/style.css',
  './games/iron-bastion/maps.js',
  './games/iron-bastion/engine.js',
  './games/iron-bastion/renderer.js',
  './games/iron-bastion/app.js',
  './games/iron-bastion/editor.html',
  './games/iron-bastion/editor.css',
  './games/iron-bastion/editor.js',
];

function isCacheable(response) {
  return response && response.ok && response.type === 'basic' && !response.redirected;
}

async function precache(cache, url) {
  try {
    // cache: 'reload' skips the browser's HTTP cache (GitHub Pages allows 10 minutes),
    // so a new version never gets bundled with files from the previous one.
    const res = await fetch(url, { cache: 'reload' });
    if (isCacheable(res)) await cache.put(url, res);
  } catch {
    // A missing optional file must not abort the install
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled([...CORE_ASSETS, ...GAME_ASSETS].map((url) => precache(cache, url)));
    // First install: take control straight away. Updates wait for the player (see header).
    if (!self.registration.active) {
      await self.skipWaiting();
    }
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function fromCache(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  // Directory URLs (…/games/hangman/) fall back to their index.html
  if (request.mode === 'navigate') {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/')) {
      return cache.match(new URL('index.html', url).href);
    }
  }
  return undefined;
}

async function fromNetwork(request) {
  const isNavigation = request.mode === 'navigate';
  // 'no-cache' revalidates with the server (cheap 304s) instead of trusting a stale
  // HTTP-cached copy. Navigation requests can't be re-initialised, so use their URL.
  let response = await fetch(
    isNavigation
      ? new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' })
      : new Request(request, { cache: 'no-cache' })
  );
  // GitHub Pages redirects folder URLs without a trailing slash; a redirected response
  // can't answer a navigation, so let the browser follow the redirect itself.
  if (isNavigation && response.redirected) {
    response = await fetch(request);
  }
  if (isCacheable(response)) {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
}

async function networkFirst(request) {
  const network = fromNetwork(request);
  network.catch(() => {}); // a late failure after the cache already answered is fine
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(async () => resolve(await fromCache(request)), NETWORK_TIMEOUT_MS);
  });
  try {
    // Whichever comes first: the server's answer, or the cached copy after the timeout
    const winner = await Promise.race([network, slow.then((cached) => cached || network)]);
    return winner;
  } catch {
    const cached = await fromCache(request);
    if (cached) return cached;
    return new Response('Offline and not cached yet.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
