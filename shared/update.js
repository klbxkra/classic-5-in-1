/**
 * CLASSIC ARCADE — Service worker registration & update notice
 *
 * Every page registers the service worker (so offline play works even if the first
 * visit is straight into a game) and keeps checking for a new version: on load, when
 * the app comes back to the foreground, and every 30 minutes while open.
 *
 * When a new version has finished downloading it waits. Pages that opt in with
 * { showPrompt: true } — the menu screen — show a small "Update ready" notice; tapping
 * Refresh switches to the new version and reloads. Game screens never interrupt play;
 * the notice appears the next time the player is on the menu. If the player closes the
 * app instead, the new version starts automatically on the next launch.
 */

const SW_URL = new URL('../sw.js', import.meta.url);
const SCOPE_URL = new URL('../', import.meta.url);
const CHECK_INTERVAL_MS = 30 * 60 * 1000;

let started = false;
let promptEnabled = false;
let acceptedUpdate = false;
let toastEl = null;

function ensureToast(worker) {
  if (toastEl) {
    toastEl.hidden = false;
    toastEl._worker = worker;
    return;
  }

  toastEl = document.createElement('div');
  toastEl.className = 'update-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  toastEl.innerHTML = `
    <span class="update-toast-text"><strong>Update ready.</strong> Refresh to get the latest version.</span>
    <span class="update-toast-actions">
      <button type="button" class="update-toast-btn is-primary" data-update-action="refresh">Refresh</button>
      <button type="button" class="update-toast-btn" data-update-action="later" aria-label="Dismiss update notice">Later</button>
    </span>
  `;
  toastEl._worker = worker;

  toastEl.addEventListener('click', (e) => {
    const action = e.target.closest('[data-update-action]')?.dataset.updateAction;
    if (action === 'later') {
      toastEl.hidden = true;
    } else if (action === 'refresh') {
      acceptedUpdate = true;
      const waiting = toastEl._worker;
      if (waiting) {
        waiting.postMessage({ type: 'SKIP_WAITING' });
        // Fallback in case 'controllerchange' never fires (worker already gone)
        setTimeout(() => window.location.reload(), 3000);
      } else {
        window.location.reload();
      }
    }
  });

  document.body.appendChild(toastEl);
}

function announce(worker) {
  window.dispatchEvent(new CustomEvent('appupdateready'));
  if (promptEnabled) ensureToast(worker);
}

function watchRegistration(reg) {
  const checkWaiting = () => {
    // Only an *update* counts: the very first install has no controlling worker yet
    if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
  };

  checkWaiting();
  reg.addEventListener('updatefound', () => {
    const incoming = reg.installing;
    if (!incoming) return;
    incoming.addEventListener('statechange', () => {
      if (incoming.state === 'installed') checkWaiting();
    });
  });

  const checkForUpdate = () => reg.update().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
  window.addEventListener('online', checkForUpdate);
  setInterval(checkForUpdate, CHECK_INTERVAL_MS);
}

/**
 * Register the service worker and watch for updates. Call once per page.
 * @param {{ showPrompt?: boolean }} options showPrompt: show the "Update ready" notice here
 */
export function initUpdates({ showPrompt = false } = {}) {
  promptEnabled = promptEnabled || showPrompt;
  if (started) return;
  started = true;

  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.location.protocol === 'file:') return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Reload only when the player asked for the update, never by surprise mid-game
    if (acceptedUpdate) window.location.reload();
  });

  const register = () => {
    navigator.serviceWorker
      .register(SW_URL.href, { scope: SCOPE_URL.href })
      .then(watchRegistration)
      .catch(() => {
        // Non-fatal: the site still works online without a service worker
      });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
