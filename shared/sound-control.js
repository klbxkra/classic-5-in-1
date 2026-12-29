/**
 * CLASSIC ARCADE — Sound button with a volume popover
 *
 * Turns a header button into: tap → small panel with a volume slider and a mute
 * switch. The button's icon shows the current state. Used by every game's header
 * and by the launcher.
 */
import { audio } from './audio.js';
import { containFocus } from './modal-focus.js';

function iconFor(muted, volume) {
  if (muted || volume === 0) return '🔇';
  if (volume < 0.4) return '🔈';
  if (volume < 0.75) return '🔉';
  return '🔊';
}

/**
 * @param {HTMLButtonElement} button  the header button to enhance
 * @param {(muted:boolean, volume:number) => string} [formatIcon] optional trusted icon markup
 * @returns {{ render: () => void }}
 */
export function attachSoundControl(button, formatIcon) {
  const panel = document.createElement('div');
  panel.className = 'sound-pop';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Sound settings');
  panel.innerHTML = `
    <label class="sound-pop-row">
      <span class="sound-pop-label">Master</span>
      <input type="range" class="sound-pop-range" min="0" max="100" step="5" aria-label="Master volume">
      <span class="sound-pop-value" aria-hidden="true"></span>
    </label>
    <label class="sound-pop-row">
      <span class="sound-pop-label">Effects</span>
      <input type="range" class="sound-pop-range" min="0" max="100" step="5" aria-label="Effects volume">
      <span class="sound-pop-value" aria-hidden="true"></span>
    </label>
    <button type="button" class="sound-pop-mute" aria-pressed="false">Mute</button>
  `;
  document.body.appendChild(panel);

  containFocus(panel);
  const [range, effects] = panel.querySelectorAll('.sound-pop-range');
  const [value, fxValue] = panel.querySelectorAll('.sound-pop-value');
  const muteBtn = panel.querySelector('.sound-pop-mute');

  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', 'Sound settings');
  button.title = 'Sound settings';

  function render() {
    const muted = audio.isMuted();
    const volume = audio.getVolume();
    const pct = Math.round(volume * 100);
    button.setAttribute('aria-pressed', String(!muted));
    button.innerHTML = formatIcon ? formatIcon(muted, volume) : `<span aria-hidden="true">${iconFor(muted, volume)}</span><span class="shell-btn-label">${muted ? 'Muted' : `${pct}%`}</span>`;
    range.value = String(pct);
    value.textContent = `${pct}%`;
    effects.value = Math.round(audio.getEffectsVolume() * 100);
    fxValue.textContent = effects.value + '%';
    muteBtn.textContent = muted ? 'Unmute' : 'Mute';
    muteBtn.setAttribute('aria-pressed', String(muted));
    panel.classList.toggle('is-muted', muted);
  }

  function place() {
    const r = button.getBoundingClientRect();
    const width = Math.min(260, window.innerWidth - 16);
    panel.style.width = `${width}px`;
    panel.style.top = `${Math.round(r.bottom + 8)}px`;
    panel.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width)))}px`;
  }

  function open() {
    audio.unlock();
    render();
    place();
    panel.hidden = false;
    panel.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    range.focus();
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    panel.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
  }

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.hidden) open();
    else close();
  });

  range.addEventListener('input', () => {
    audio.setVolume(Number(range.value) / 100);
  });
  effects.addEventListener('input', () => audio.setEffectsVolume(Number(effects.value) / 100));
  effects.addEventListener('change', () => audio.play('ink'));
  // A short blip at the chosen level once the slider is let go
  range.addEventListener('change', () => audio.play('toggle'));

  muteBtn.addEventListener('click', () => {
    const nowMuted = audio.toggleMute();
    render();
    if (!nowMuted) audio.play('toggle');
  });

  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) close();
  });
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !panel.hidden) {
      close();
      button.focus();
    }
  });
  window.addEventListener('resize', () => {
    if (!panel.hidden) place();
  });

  // Stay in step with the Settings dialog
  window.addEventListener('classic5in1:settings', render);

  render();
  return { render, close };
}
