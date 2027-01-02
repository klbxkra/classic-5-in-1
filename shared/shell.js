/**
 * CLASSIC ARCADE — Shared Game Shell HUD & Help Modal
 * Injects a compact sticky top bar, syncs Sound/CRT preferences, and manages the Help modal.
 */

import { containFocus } from './modal-focus.js';
import { audio } from './audio.js';
import { storage } from './storage.js';
import { initDeviceProfile } from './device.js';
import { initUpdates } from './update.js';
import { attachSoundControl } from './sound-control.js';
import { attachSettingsButton } from './settings-panel.js';
import { watchAchievements } from './achievements.js';
import { showToast } from './toast.js';
import { initMusic } from './music.js';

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

/** Games ignore gameplay keys while help, settings or the sound panel is open. */
export function isHelpOpen() {
  return typeof document !== 'undefined' && Boolean(document.querySelector('.shell-modal-backdrop.is-open, .sound-pop.is-open'));
}

const tips = {
  'word-twister': 'Try common endings like -ER or -ING. Press Space to shuffle without losing your words.',
  'penguin-plunge': 'Choose an episode in Categories for five linked phrases. In the finale, pick up to three letters before solving.',
  hangman: 'Start with vowels, then look for repeated letters. A whole-word miss costs two of your six strikes.',
  minesweeper: 'When the flags around a number match it, tap that number to open its other neighbours. Check each flag first.',
  'iron-bastion': 'Keep a clear route back to the Core. Leave cover in place until you need a firing lane.',
  'five-guess': 'If a guess has two copies of a letter and only one gets colour, the answer has just one. Review explains each guess.',
  klondike: 'Only a King or a run headed by a King can fill an empty column. Press D to draw or recycle the stock.',
  sudoku: 'Look for a row with just one gap. Press N to switch between notes and final digits.',
  freecell: 'Keep a cell free for long moves. An empty column doubles your carrying capacity unless it is the destination.',
  'pixel-picnic': 'In a line of five, a run of three always covers the middle square. Cross off gaps to narrow the possibilities.',
  switchyard: 'Check where the driver will stand for the next push. A crate in a corner needs Undo unless it belongs there.',
  emberwild: 'Your second move leaves wild creatures with at least 1 HP. Weaken one, then use a lantern to invite it along.',
  'prism-break': 'Aim with the edges of the paddle. With three bricks left, a centre hit targets the nearest one.',
};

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
      href: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23070b16'/%3E%3Crect x='4' y='4' width='56' height='56' rx='11' fill='%23162038' stroke='%2338bdf8' stroke-width='3'/%3E%3Ctext x='32' y='41' text-anchor='middle' font-family='system-ui,sans-serif' font-weight='900' font-size='26' fill='%23f1f5f9'%3ECA%3C/text%3E%3C/svg%3E",
    });
    document.head.appendChild(icon);
  }

  // Home-screen icon for iOS when a game page itself is saved to the home screen
  if (typeof document !== 'undefined' && document.head && !document.querySelector('link[rel="apple-touch-icon"]')) {
    document.head.appendChild(createEl('link', {
      rel: 'apple-touch-icon',
      href: new URL('../icons/apple-touch-icon-180.png', import.meta.url).href,
    }));
  }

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
      'aria-label': 'Back to Classic Arcade Menu',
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

  // Sound button: opens a volume slider + mute switch
  const muteBtn = createEl('button', { type: 'button', class: 'shell-btn' });
  attachSoundControl(muteBtn);

  // Settings button (CRT, music, text size and comfort options live in there)
  const settingsBtn = createEl('button', { type: 'button', class: 'shell-btn' });
  attachSettingsButton(settingsBtn);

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

  actions.append(muteBtn, settingsBtn, helpBtn);
  header.append(left, actions);
  // Leave native button and link activation intact without also submitting a guess.
  header.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });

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

  if (tips[id]) {
    const tip = createEl('p', { class: 'play-tip' });
    const heading = createEl('strong', {});
    heading.textContent = 'Playing tip';
    tip.append(heading, tips[id]);
    modalBody.prepend(tip);
  }
  modalBody.tabIndex = 0;
  modalBody.setAttribute('role', 'region');
  modalBody.setAttribute('aria-label', 'Game instructions');

  const modalFooter = createEl('div', { class: 'shell-modal-footer' });
  const gotItBtn = createEl('button', { type: 'button', class: 'btn btn-primary' }, 'Got it');
  modalFooter.appendChild(gotItBtn);

  modal.append(modalHeader, modalBody, modalFooter);
  backdrop.appendChild(modal);

  function openHelp() {
    backdrop.removeAttribute('hidden');
    modalBody.scrollTop = 0;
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
    // Give keyboard and screen-reader users their place back
    helpBtn.focus();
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
  containFocus(backdrop);
  document.body.appendChild(backdrop);

  // Re-measure now that the header exists so --content-height excludes it
  initDeviceProfile();

  // Offline support + background update checks (no notice mid-game; the menu shows it)
  initUpdates();

  // Achievement notices and the optional music loop
  watchAchievements(showToast);
  initMusic(id);

  return {
    setStatusText(text) {
      statusEl.textContent = text ? String(text) : '';
    },
    openHelp,
    closeHelp,
  };
}
