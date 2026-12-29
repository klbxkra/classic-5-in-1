/**
 * CLASSIC ARCADE — Settings dialog (menu and every game)
 *
 * Sound, music, display and comfort options in one place. Every change is saved
 * straight away and applies to the whole collection.
 */
import { containFocus } from './modal-focus.js';
import { audio, canVibrate } from './audio.js';
import { storage } from './storage.js';

const STATS_URL = new URL('../stats.html', import.meta.url).href;

let backdrop = null;
let returnFocus = null;

function row(label, hint, control) {
  return `
    <div class="set-row">
      <div class="set-copy"><span class="set-label">${label}</span>${hint ? `<span class="set-hint">${hint}</span>` : ''}</div>
      ${control}
    </div>`;
}

const toggle = (name, label) =>
  `<label class="set-switch"><input type="checkbox" data-set="${name}" aria-label="${label}"><span class="set-slider" aria-hidden="true"></span></label>`;

const range = (name, label) =>
  `<input type="range" class="set-range" min="0" max="100" step="5" data-set="${name}" aria-label="${label}">`;

function build() {
  backdrop = document.createElement('div');
  backdrop.className = 'shell-modal-backdrop settings-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'settings-title');
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="shell-modal settings-modal">
      <div class="shell-modal-header">
        <h2 class="shell-modal-title" id="settings-title">Settings</h2>
        <button type="button" class="shell-modal-close" aria-label="Close settings">×</button>
      </div>
      <div class="shell-modal-body settings-body">
        <h3 class="set-group">Sound</h3>
        ${row('All sound', '', toggle('sfx', 'All sound'))}
        ${row('Master volume', '', range('volume', 'Master volume'))}
        ${row('Effects volume', '', range('sfxVolume', 'Effects volume'))}
        ${row('Music', 'Chiptune loops while you play.', toggle('music', 'Music'))}
        ${row('Music volume', '', range('musicVolume', 'Music volume'))}
        ${canVibrate() ? row('Vibration', 'A short buzz on mistakes and wins.', toggle('vibrate', 'Vibration')) : ''}

        <h3 class="set-group">Display</h3>
        ${row('Text size', '', `
          <div class="set-seg" role="radiogroup" aria-label="Text size">
            <button type="button" role="radio" data-text="normal">A</button>
            <button type="button" role="radio" data-text="large">A+</button>
            <button type="button" role="radio" data-text="larger">A++</button>
          </div>`)}
        ${row('Colour-blind friendly colours', 'Blue and orange instead of green and red.', toggle('colorblind', 'Colour-blind friendly colours'))}
        ${row('Reduce motion', 'Fewer animations, no screen shake.', toggle('reduceMotion', 'Reduce motion'))}
        ${row('CRT scanlines', 'Old-TV look.', toggle('crt', 'CRT scanlines'))}

        <h3 class="set-group">Controls</h3>
        ${row('Left-handed touch controls', 'Swaps the stick and FIRE in Iron Bastion, and the letter deck in Word Twister on a sideways phone.', toggle('leftHanded', 'Left-handed touch controls'))}

        <a class="set-link" href="${STATS_URL}">Stats, achievements &amp; backup →</a>
      </div>
    </div>`;
  containFocus(backdrop);
  document.body.appendChild(backdrop);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSettings();
  });
  backdrop.querySelector('.shell-modal-close').addEventListener('click', closeSettings);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeSettings();
    }
  }, true);

  backdrop.addEventListener('change', (e) => {
    const name = e.target.dataset.set;
    if (!name) return;
    if (name === 'sfx') {
      audio.setMuted(!e.target.checked);
      if (e.target.checked) audio.play('toggle');
    } else if (name === 'volume' || name === 'sfxVolume') {
      audio.play('toggle');
    } else if (name !== 'musicVolume') {
      storage.setSettings({ [name]: e.target.checked });
      audio.play('toggle');
      if (name === 'vibrate' && e.target.checked && canVibrate()) navigator.vibrate(30);
    }
    render();
  });
  backdrop.addEventListener('input', (e) => {
    if (e.target.dataset.set === 'sfxVolume') audio.setEffectsVolume(Number(e.target.value) / 100);
    if (e.target.dataset.set === 'volume') audio.setVolume(Number(e.target.value) / 100);
    if (e.target.dataset.set === 'musicVolume') storage.setSettings({ musicVolume: Number(e.target.value) / 100 });
  });
  backdrop.querySelector('.set-seg').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-text]');
    if (!btn) return;
    storage.setSettings({ textSize: btn.dataset.text });
    audio.play('toggle');
    render();
    // Text size changes the layout, so let games re-fit
    window.dispatchEvent(new Event('resize'));
  });
}

function render() {
  const s = storage.getSettings();
  const q = (name) => backdrop.querySelector(`[data-set="${name}"]`);
  q('sfx').checked = !s.muted;
  q('sfxVolume').value = String(Math.round(s.sfxVolume * 100));
  q('volume').value = String(Math.round(s.volume * 100));
  q('music').checked = s.music;
  q('musicVolume').value = String(Math.round(s.musicVolume * 100));
  q('musicVolume').disabled = !s.music;
  q('colorblind').checked = s.colorblind;
  q('reduceMotion').checked = s.reduceMotion;
  q('crt').checked = s.crt;
  q('leftHanded').checked = s.leftHanded;
  if (q('vibrate')) q('vibrate').checked = s.vibrate;
  for (const btn of backdrop.querySelectorAll('[data-text]')) {
    const on = btn.dataset.text === s.textSize;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-checked', String(on));
  }
}

export function openSettings() {
  if (!backdrop) build();
  returnFocus = document.activeElement;
  audio.unlock();
  render();
  backdrop.hidden = false;
  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
    backdrop.querySelector('.shell-modal-close').focus();
  });
}

export function closeSettings() {
  if (!backdrop || backdrop.hidden) return;
  backdrop.classList.remove('is-open');
  window.setTimeout(() => {
    if (!backdrop.classList.contains('is-open')) backdrop.hidden = true;
  }, 170);
  window.dispatchEvent(new Event('resize'));
  if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
}

/** Turn a header button into the ⚙ Settings button. */
export function attachSettingsButton(button) {
  button.setAttribute('aria-label', 'Settings');
  button.setAttribute('aria-haspopup', 'dialog');
  button.title = 'Settings';
  button.innerHTML = '<span aria-hidden="true">⚙️</span><span class="shell-btn-label">Settings</span>';
  button.addEventListener('click', () => {
    audio.play('uiClick');
    openSettings();
  });
}
