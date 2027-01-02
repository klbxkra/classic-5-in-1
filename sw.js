/**
 * CLASSIC ARCADE — Offline Service Worker (GitHub Pages relative-path safe)
 *
 * Strategy: network-first, with an offline copy saved whole at install time.
 *   - Online: pages, scripts and styles always come from the server together.
 *   - Slow network: if a page hasn't arrived within NETWORK_TIMEOUT_MS, the page and
 *     everything it loads come from the offline copy instead (never a mix of the two).
 *   - Offline: everything is served from the offline copy.
 *
 * Updates: bump CACHE_NAME on every deploy that changes site files (CI checks this).
 * A changed sw.js is what tells installed copies that a new version exists. The new
 * worker downloads the whole game set, then waits; shared/update.js offers a
 * "refresh" button on the menu screen, never in the middle of a game. If the app is
 * fully closed instead, the new version simply takes over on the next launch.
 */

const CACHE_NAME = 'classic-arcade-v21';
const NETWORK_TIMEOUT_MS = 4000;

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/apple-touch-icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './shared/theme.css',
  './shared/launcher.css',
  './shared/launcher.js',
  './icons/arcade/summit.png',
  './icons/arcade/summit-small.png',
  './icons/arcade/word-twister.png',
  './icons/arcade/penguin-plunge.png',
  './icons/arcade/hangman.png',
  './icons/arcade/minesweeper.png',
  './icons/arcade/iron-bastion.png',
  './icons/arcade/five-guess.png',
  './icons/arcade/klondike.png',
  './icons/arcade/sudoku.png',
  './icons/arcade/freecell.png',
  './icons/arcade/pixel-picnic.png',
  './icons/arcade/switchyard.png',
  './icons/arcade/prism-break.png',
  './icons/arcade/emberwild.png',
  './shared/catalogue.js',
  './shared/storage.js',
  './shared/audio.js',
  './shared/shell.js',
  './shared/modal-focus.js',
  './shared/device.js',
  './shared/update.js',
  './shared/backup.js',
  './shared/sound-control.js',
  './shared/daily.js',
  './shared/daily-ui.js',
  './shared/share.js',
  './shared/toast.js',
  './shared/achievements.js',
  './shared/settings-panel.js',
  './shared/music.js',
  './stats.html',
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
  './games/iron-bastion/tactics.js',
  './games/iron-bastion/engine.js',
  './games/iron-bastion/renderer.js',
  './games/iron-bastion/app.js',
  './games/iron-bastion/editor.html',
  './games/iron-bastion/editor.css',
  './games/iron-bastion/editor.js',
  // Game 06: Five Guess
  './games/five-guess/index.html',
  './games/five-guess/style.css',
  './games/five-guess/words.js',
  './games/five-guess/engine.js',
  './games/five-guess/app.js',
  // Game 07: Klondike
  './games/klondike/index.html',
  './games/klondike/style.css',
  './games/klondike/engine.js',
  './games/klondike/challenges.js',
  './games/klondike/club.js',
  './games/klondike/search.js',
  './games/klondike/worker.js',
  './games/klondike/app.js',
  // Game 08: Sudoku Daily
  './games/sudoku/index.html',
  './games/sudoku/style.css',
  './games/sudoku/engine.js',
  './games/sudoku/worker.js',
  './games/sudoku/app.js',
  './games/freecell/index.html',
  './games/freecell/style.css',
  './games/freecell/engine.js',
  './games/freecell/app.js',
  './games/pixel-picnic/index.html',
  './games/pixel-picnic/style.css',
  './games/pixel-picnic/engine.js',
  './games/pixel-picnic/app.js',
  './games/switchyard/app.js',
  './games/switchyard/engine.js',
  './games/switchyard/guide.js',
  './games/switchyard/rooms.js',
  './games/switchyard/index.html',
  './games/switchyard/style.css',
  './games/prism-break/app.js',
  './games/prism-break/engine.js',
  './games/prism-break/render.js',
  './games/prism-break/index.html',
  './games/prism-break/style.css',
  './games/emberwild/index.html',
  './games/emberwild/app.js',
  './games/emberwild/style.css',
  './games/emberwild/battle.js',
  './games/emberwild/world.js',
  './games/emberwild/art.js',
  './games/emberwild/sprites.js',
  './games/emberwild/engine.js',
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
    // Other apps can share this web address, so only clear out our own old copies
    await Promise.all(keys
      .filter((key) => /^classic-(5in1|arcade)-/.test(key) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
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

/**
 * The offline copy is written ONLY at install time, so it always holds exactly
 * one version of the site. (Updating it file by file as pages load would slowly
 * mix two versions, and a page could then start with old HTML and new scripts.)
 */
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
  return response;
}

function offlineResponse() {
  return new Response('Offline and not saved for offline play yet.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

// Pages whose HTML came from the offline copy (no connection, or the server was too
// slow). Everything such a page loads also comes from the offline copy, so a page
// never mixes files from two versions.
const pagesOnOfflineCopy = new Set();

async function handleNavigation(event) {
  const { request } = event;
  const network = fromNetwork(request);
  network.catch(() => {}); // a late failure after the offline copy answered is fine
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve('slow'), NETWORK_TIMEOUT_MS);
  });
  const useOfflineCopy = async () => {
    const cached = await fromCache(request);
    if (cached && event.resultingClientId) pagesOnOfflineCopy.add(event.resultingClientId);
    return cached;
  };
  try {
    const first = await Promise.race([network, slow]);
    if (first !== 'slow') return first;
    return (await useOfflineCopy()) || (await network);
  } catch {
    return (await useOfflineCopy()) || offlineResponse();
  } finally {
    clearTimeout(timer);
  }
}

async function handleFile(event) {
  const { request } = event;
  if (pagesOnOfflineCopy.has(event.clientId)) {
    const cached = await fromCache(request);
    if (cached) return cached;
  }
  try {
    return await fromNetwork(request);
  } catch {
    return (await fromCache(request)) || offlineResponse();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? handleNavigation(event) : handleFile(event));
});
