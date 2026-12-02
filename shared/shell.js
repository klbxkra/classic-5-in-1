/**
 * CLASSIC 5-IN-1 — Shared Game Shell HUD & Help Modal
 * Injects a compact sticky top bar, syncs Sound/CRT preferences, and manages the Help modal.
 */

import { audio } from './audio.js';
import { storage } from './storage.js';
import { initDeviceProfile } from './device.js';
import { initUpdates } from './update.js';

function createEl(tag, attrs = {}, html = '') {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else el.setAttribute(k, String(v));
  }
  if (html) el.innerHTML = html;
  return el;
}

/** True while the shared How-to-Play dialog is open (games ignore gameplay keys then). */
export function isHelpOpen() {
  return typeof document !== 'undefined' && Boolean(document.querySelector('.shell-modal-backdrop.is-open'));
}

export function initGameShell({
  id = '',
  title = 'Classic Game',
  subtitle = '',
  accent = null,
  helpHtml = '<p>Have fun playing!</p>',
  onBeforeExit = null,
} = {}) {
  // Tag <html> with device/layout info before anything is laid out
  initDeviceProfile();

  // Apply saved settings (CRT + mute sync)
  const settings = storage.applySettings();
  audio.setMuted(settings.muted);

  if (accent && typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--accent', accent);
  }

  // Ensure a crisp inline SVG favicon exists to avoid /favicon.ico 404s
  if (typeof document !== 'undefined' && document.head && !document.querySelector('link[rel~="icon"]')) {
    const icon = createEl('link', {
      rel: 'icon',
      type: 'image/svg+xml',
      href: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23070b16'/%3E%3Crect x='4' y='4' width='56' height='56' rx='11' fill='%23162038' stroke='%2338bdf8' stroke-width='3'/%3E%3Ctext x='32' y='41' text-anchor='middle' font-family='system-ui,sans-serif' font-weight='900' font-size='22' fill='%23f1f5f9'%3E5in1%3C/text%3E%3C/svg%3E",
    });
    document.head.appendChild(icon);
  }

  // Unlock audio cleanly on first gesture
  const unlockOnce = () => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockOnce, { once: true, capture: true, passive: true });
  window.addEventListener('keydown', unlockOnce, { once: true, capture: true, passive: true });

  // Prevent duplicate shell injection
  const existingHeader = document.querySelector('.shell-header');
  if (existingHeader) existingHeader.remove();
  const existingModal = document.querySelector('.shell-modal-backdrop[data-shell-help="true"]');
  if (existingModal) existingModal.remove();

  // Build Header
  const header = createEl('header', {
    class: 'shell-header',
    'data-game-id': id,
  });

  const left = createEl('div', { class: 'shell-left' });

  const backLink = createEl(
    'a',
    {
      class: 'shell-back',
      href: '../../index.html',
      'aria-label': 'Back to Classic 5-in-1 Menu',
    },
    '<span aria-hidden="true">←</span><span>Menu</span>'
  );

  backLink.addEventListener('click', (e) => {
    audio.play('uiClick');
    if (typeof onBeforeExit === 'function') {
      const result = onBeforeExit();
      if (result === false) {
        e.preventDefault();
      }
    }
  });

  const titleWrap = createEl('div', { class: 'shell-title-wrap' });
  const titleEl = createEl('h1', { class: 'shell-title' });
  titleEl.textContent = title;
  titleWrap.appendChild(titleEl);

  if (subtitle) {
    const subEl = createEl('span', { class: 'shell-subtitle' });
    subEl.textContent = subtitle;
    titleWrap.appendChild(subEl);
  }

  const statusEl = createEl('span', {
    class: 'shell-status',
    'aria-live': 'polite',
  });

  left.append(backLink, titleWrap, statusEl);

  const actions = createEl('div', { class: 'shell-actions' });

  // Mute button
  const muteBtn = createEl('button', {
    type: 'button',
    class: 'shell-btn',
    'aria-label': 'Toggle Sound',
    'aria-pressed': String(!audio.isMuted()),
    title: 'Toggle Sound',
  });

  function renderMuteBtn() {
    const isMuted = audio.isMuted();
    muteBtn.setAttribute('aria-pressed', String(!isMuted));
    muteBtn.innerHTML = isMuted
      ? '<span aria-hidden="true">🔇</span><span class="shell-btn-label">Muted</span>'
      : '<span aria-hidden="true">🔊</span><span class="shell-btn-label">SFX</span>';
  }
  renderMuteBtn();

  muteBtn.addEventListener('click', () => {
    audio.unlock();
    const nowMuted = audio.toggleMute();
    renderMuteBtn();
    if (!nowMuted) audio.play('toggle');
  });

  // CRT button
  const crtBtn = createEl('button', {
    type: 'button',
    class: 'shell-btn',
    'aria-label': 'Toggle CRT Scanlines',
    'aria-pressed': String(storage.getSettings().crt),
    title: 'Toggle CRT Scanlines',
  });

  function renderCrtBtn() {
    const crtOn = storage.getSettings().crt;
    crtBtn.setAttribute('aria-pressed', String(crtOn));
    crtBtn.innerHTML = '<span aria-hidden="true">📺</span><span class="shell-btn-label">CRT</span>';
  }
  renderCrtBtn();

  crtBtn.addEventListener('click', () => {
    audio.unlock();
    const nextCrt = !storage.getSettings().crt;
    storage.setSettings({ crt: nextCrt });
    renderCrtBtn();
    audio.play('toggle');
  });

  // Help button
  const helpBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'shell-btn',
      'aria-label': 'How to Play',
      title: 'How to Play',
    },
    '<span aria-hidden="true">?</span>'
  );

  actions.append(muteBtn, crtBtn, helpBtn);
  header.append(left, actions);

  // Build Help Modal
  const backdrop = createEl('div', {
    class: 'shell-modal-backdrop',
    'data-shell-help': 'true',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'shell-help-title',
    hidden: '',
  });

  const modal = createEl('div', { class: 'shell-modal' });

  const modalHeader = createEl('div', { class: 'shell-modal-header' });
  const modalTitle = createEl('h2', {
    class: 'shell-modal-title',
    id: 'shell-help-title',
  });
  modalTitle.textContent = `${title} — How to Play`;

  const closeX = createEl(
    'button',
    {
      type: 'button',
      class: 'shell-modal-close',
      'aria-label': 'Close Help',
    },
    '×'
  );
  modalHeader.append(modalTitle, closeX);

  const modalBody = createEl('div', { class: 'shell-modal-body' }, helpHtml);

  const modalFooter = createEl('div', { class: 'shell-modal-footer' });
  const gotItBtn = createEl('button', { type: 'button', class: 'btn btn-primary' }, 'Got it');
  modalFooter.appendChild(gotItBtn);

  modal.append(modalHeader, modalBody, modalFooter);
  backdrop.appendChild(modal);

  function openHelp() {
    backdrop.removeAttribute('hidden');
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      closeX.focus();
    });
    audio.play('uiClick');
  }

  function closeHelp() {
    if (!backdrop.classList.contains('is-open')) return;
    backdrop.classList.remove('is-open');
    audio.play('uiClick');
    window.setTimeout(() => {
      if (!backdrop.classList.contains('is-open')) {
        backdrop.setAttribute('hidden', '');
      }
    }, 170);
  }

  helpBtn.addEventListener('click', openHelp);
  closeX.addEventListener('click', closeHelp);
  gotItBtn.addEventListener('click', closeHelp);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeHelp();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('is-open')) {
      closeHelp();
    }
  });

  // Mount into DOM
  document.body.prepend(header);
  document.body.appendChild(backdrop);

  // Re-measure now that the header exists so --content-height excludes it
  initDeviceProfile();

  // Offline support + background update checks (no notice mid-game; the menu shows it)
  initUpdates();

  return {
    setStatusText(text) {
      statusEl.textContent = text ? String(text) : '';
    },
    openHelp,
    closeHelp,
  };
}
