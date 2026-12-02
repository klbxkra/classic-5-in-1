/**
 * CLASSIC 5-IN-1 — Sound button with a volume popover
 *
 * Turns a header button into: tap → small panel with a volume slider and a mute
 * switch. The button's icon shows the current state. Used by every game's header
 * and by the launcher.
 */
import { audio } from './audio.js';

function iconFor(muted, volume) {
  if (muted || volume === 0) return '🔇';
  if (volume < 0.4) return '🔈';
  if (volume < 0.75) return '🔉';
  return '🔊';
}

/**
 * @param {HTMLButtonElement} button  the header button to enhance
 * @returns {{ render: () => void }}
 */
export function attachSoundControl(button) {
  const panel = document.createElement('div');
  panel.className = 'sound-pop';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Sound settings');
  panel.innerHTML = `
    <label class="sound-pop-row">
      <span class="sound-pop-label">Volume</span>
      <input type="range" class="sound-pop-range" min="0" max="100" step="5" aria-label="Volume">
      <span class="sound-pop-value" aria-hidden="true"></span>
    </label>
    <button type="button" class="sound-pop-mute" aria-pressed="false">Mute</button>
  `;
  document.body.appendChild(panel);

  const range = panel.querySelector('.sound-pop-range');
  const value = panel.querySelector('.sound-pop-value');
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
    button.innerHTML = `<span aria-hidden="true">${iconFor(muted, volume)}</span><span class="shell-btn-label">${muted ? 'Muted' : `${pct}%`}</span>`;
    range.value = String(pct);
    value.textContent = `${pct}%`;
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
    button.setAttribute('aria-expanded', 'true');
    range.focus();
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.hidden) open();
    else close();
  });

  range.addEventListener('input', () => {
    audio.setVolume(Number(range.value) / 100);
    if (audio.isMuted() && Number(range.value) > 0) audio.setMuted(false);
    render();
  });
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
  window.addEventListener('keydown', (e) => {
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
