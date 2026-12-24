// Iron Bastion - Sector Editor
// Paint a 13x13 sector, test it in the game, share it as a code or link.

import { blockedPads } from './tactics.js';
import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell } from '../../shared/shell.js';
import { BastionRenderer, CANVAS_SIZE } from './renderer.js';
import {
  STAGES,
  TILE_GRID_SIZE,
  buildGridFromLayout,
  emptyLayout,
  isLockedTile,
  encodeSectorCode,
  decodeSectorCode,
} from './maps.js';

const DRAFT_KEY = 'iron-bastion:editor-draft';

initGameShell({
  id: 'iron-bastion-editor',
  title: 'Sector Editor',
  subtitle: 'Iron Bastion',
  accent: '#14b8a6',
  helpHtml: `
    <p>Design your own Iron Bastion sector.</p>
    <ul>
      <li>Pick a tile on the right, then tap or drag on the map to paint it. <strong>Empty</strong> erases.</li>
      <li>Enemy spawns (top), your spawn and the Power Core (bottom) are fixed.</li>
      <li><strong>Play</strong> tests it straight away with a standard 16-tank wave.</li>
      <li><strong>Copy link</strong> gives a link that opens the game with your sector loaded; <strong>Copy code</strong> gives a short code anyone can paste into <strong>Load</strong>.</li>
      <li>Your work is saved on this device automatically.</li>
    </ul>`,
});

const PALETTE = [
  { ch: '.', label: 'Empty' },
  { ch: 'B', label: 'Brick' },
  { ch: 'S', label: 'Steel' },
  { ch: 'W', label: 'Water' },
  { ch: 'F', label: 'Forest' },
  { ch: 'I', label: 'Ice' },
  { ch: '<', label: 'Belt ←' },
  { ch: '>', label: 'Belt →' },
  { ch: '^', label: 'Belt ↑' },
  { ch: 'v', label: 'Belt ↓' },
  { ch: 'X', label: 'Mine' },
];

const canvas = document.getElementById('ed-canvas');
const renderer = new BastionRenderer(canvas);
const paletteEl = document.getElementById('ed-palette');
const codeInput = document.getElementById('ed-code');
const statusEl = document.getElementById('ed-status');
const templateSelect = document.getElementById('ed-template');

let layout = loadInitialLayout();
let brush = 'B';
let painting = false;

function loadInitialLayout() {
  const fromLink = decodeSectorCode(new URLSearchParams(window.location.search).get('sector'));
  if (fromLink) return fromLink;
  const draft = storage.get(DRAFT_KEY, null);
  if (typeof draft === 'string') {
    const decoded = decodeSectorCode(draft);
    if (decoded) return decoded;
  }
  return emptyLayout();
}

function currentCode() {
  return encodeSectorCode(layout);
}

function playUrl() {
  return new URL(`./index.html?sector=${encodeURIComponent(currentCode())}`, window.location.href).href;
}

function saveDraft() {
  storage.set(DRAFT_KEY, currentCode());
  codeInput.value = currentCode();
}

function setStatus(text) {
  statusEl.textContent = text;
}

// ---------- Drawing ----------
function draw() {
  // A still frame of the sector, drawn by the game's own renderer
  const grid = buildGridFromLayout(layout);
  const blocked = blockedPads(grid);
  const route = document.getElementById('ed-route');
  route.textContent = blocked.length
    ? `${blocked.length} red spawn pad(s) cut off by steel or water. Check the lanes.`
    : 'All three pads reachable after clearing brick.';
  route.style.color = blocked.length ? '#fda4af' : '#5eead4';
  renderer.render({
    grid,
    time: 0,
    baseDestroyed: false,
    spawnEffects: [],
    player: null,
    enemies: [],
    bullets: [],
    powerUps: [],
    explosions: [],
    floatingScores: [],
    phase: 'title',
    gameOverDelay: 0,
    freezeTimer: 0,
  });

  // Mark the cells that can't be edited
  const ctx = canvas.getContext('2d');
  const cell = CANVAS_SIZE / TILE_GRID_SIZE;
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.8)';
  for (const [tx, ty] of [[0, 0], [6, 0], [12, 0], [4, 12]]) {
    ctx.strokeStyle = ty === 0 && blocked.includes(tx) ? '#fb3958' : '#5eead4';
    ctx.strokeRect(tx * cell + 2, ty * cell + 2, cell - 4, cell - 4);
  }
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
  ctx.strokeRect(5 * cell + 2, 11 * cell + 2, 3 * cell - 4, 2 * cell - 4);
  ctx.restore();
}

// ---------- Palette ----------
for (const item of PALETTE) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ed-swatch';
  btn.dataset.ch = item.ch;
  btn.setAttribute('role', 'radio');
  btn.textContent = item.label;
  btn.addEventListener('click', () => {
    brush = item.ch;
    audio.play('uiClick');
    renderPalette();
  });
  paletteEl.appendChild(btn);
}

function renderPalette() {
  for (const btn of paletteEl.children) {
    const on = btn.dataset.ch === brush;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-checked', String(on));
  }
}

// ---------- Painting ----------
function tileAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const tx = Math.floor(((clientX - rect.left) / rect.width) * TILE_GRID_SIZE);
  const ty = Math.floor(((clientY - rect.top) / rect.height) * TILE_GRID_SIZE);
  if (tx < 0 || ty < 0 || tx >= TILE_GRID_SIZE || ty >= TILE_GRID_SIZE) return null;
  return { tx, ty };
}

function paintAt(clientX, clientY) {
  const t = tileAt(clientX, clientY);
  if (!t || isLockedTile(t.tx, t.ty)) return;
  const row = layout[t.ty];
  if (row[t.tx] === brush) return;
  layout[t.ty] = row.slice(0, t.tx) + brush + row.slice(t.tx + 1);
  audio.play('brickHit');
  draw();
  saveDraft();
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  painting = true;
  canvas.setPointerCapture(e.pointerId);
  paintAt(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  if (painting) paintAt(e.clientX, e.clientY);
});
const stopPainting = () => {
  painting = false;
};
canvas.addEventListener('pointerup', stopPainting);
canvas.addEventListener('pointercancel', stopPainting);

// ---------- Test & share ----------
document.getElementById('ed-play').addEventListener('click', () => {
  audio.play('uiClick');
  saveDraft();
  window.location.href = playUrl() + '&test=1';
});

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(`${label} copied.`);
  } catch {
    codeInput.value = text;
    codeInput.select();
    setStatus(`Select and copy the ${label.toLowerCase()} above.`);
  }
}

document.getElementById('ed-copy-link').addEventListener('click', () => {
  audio.play('uiClick');
  copyText(playUrl(), 'Link');
});
document.getElementById('ed-copy-code').addEventListener('click', () => {
  audio.play('uiClick');
  copyText(currentCode(), 'Code');
});
document.getElementById('ed-load-code').addEventListener('click', () => {
  const decoded = decodeSectorCode(codeInput.value);
  if (!decoded) {
    audio.play('steelHit');
    setStatus('That code is not a valid sector code (it should start with IB1-).');
    return;
  }
  audio.play('powerup');
  layout = decoded;
  draw();
  saveDraft();
  setStatus('Sector loaded.');
});

// ---------- Templates ----------
STAGES.forEach((stage, i) => {
  const opt = document.createElement('option');
  opt.value = String(i);
  opt.textContent = `Sector ${String(i + 1).padStart(2, '0')} — ${stage.name}`;
  templateSelect.appendChild(opt);
});
templateSelect.addEventListener('change', () => {
  const stage = STAGES[Number(templateSelect.value)];
  templateSelect.blur();
  if (!stage) return;
  audio.play('uiClick');
  layout = stage.grid.slice();
  templateSelect.value = '';
  draw();
  saveDraft();
  setStatus(`Copied ${stage.name}. Edit away!`);
});
document.getElementById('ed-clear').addEventListener('click', () => {
  audio.play('uiClick');
  layout = emptyLayout();
  draw();
  saveDraft();
  setStatus('Cleared.');
});

renderPalette();
draw();
codeInput.value = currentCode();
