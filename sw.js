/**
 * CLASSIC 5-IN-1 — Offline Service Worker (GitHub Pages relative-path safe)
 */

const CACHE_NAME = 'classic-5in1-v4';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './shared/theme.css',
  './shared/storage.js',
  './shared/audio.js',
  './shared/shell.js',
  './shared/device.js',
];

const GAME_ASSETS = [
  // Game 01: Word Twister
  './games/word-twister/index.html',
  './games/word-twister/style.css',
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
  './games/minesweeper/engine.js',
  './games/minesweeper/app.js',
  // Game 05: Iron Bastion
  './games/iron-bastion/index.html',
  './games/iron-bastion/style.css',
  './games/iron-bastion/maps.js',
  './games/iron-bastion/engine.js',
  './games/iron-bastion/renderer.js',
  './games/iron-bastion/app.js',
];

async function cacheIfClean(cache, url) {
  try {
    const res = await fetch(url);
    if (res && res.ok && !res.redirected) {
      await cache.put(url, res);
    }
  } catch {
    // Ignore transient fetch errors during install
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS.map((url) => cacheIfClean(cache, url))
      );
      // Pre-cache game assets individually so a missing optional file never aborts install
      await Promise.allSettled(
        GAME_ASSETS.map((url) => cacheIfClean(cache, url))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Network-first for HTML navigations so stale cached redirects never break page loads
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic' && !response.redirected) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic' && !response.redirected) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
