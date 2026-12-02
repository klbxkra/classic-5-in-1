// Battle City (Tank 1990) - Game Controller, Input & HUD Wiring

import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell } from '../../shared/shell.js';
import { BattleCityEngine, ENEMY_SPECS, STAGES } from './engine.js';
import { BattleCityRenderer } from './renderer.js';
import { getStageMeta } from './maps.js';

const HELP_HTML = `
  <div class="bc-help">
    <p><strong>Defend your Base Eagle</strong> at the bottom center and destroy all <strong>20 enemy tanks</strong> to clear each stage!</p>
    <h4>Controls</h4>
    <ul>
      <li><strong>Move:</strong> Arrow Keys / WASD, or slide your thumb on the virtual <strong>D-Pad</strong></li>
      <li><strong>Fire:</strong> Space / Z, or hold the red <strong>FIRE</strong> button</li>
      <li><strong>Pause:</strong> P key or <strong>PAUSE</strong> button</li>
    </ul>
    <h4>Terrain</h4>
    <ul>
      <li><strong>Brick:</strong> Chips away in half-tiles when shot</li>
      <li><strong>Steel:</strong> Blocks normal shells; broken by <strong>Tier 4 (★★★)</strong> tanks</li>
      <li><strong>Water:</strong> Blocks tanks; shells fly over</li>
      <li><strong>Forest:</strong> Hides tanks beneath canopy</li>
      <li><strong>Ice:</strong> Slippery momentum</li>
    </ul>
    <h4>Power-Ups (shoot flashing red tanks)</h4>
    <ul>
      <li><strong>★ Star:</strong> Upgrade tank tier (faster shells → double shot → steel-piercing)</li>
      <li><strong>Helmet:</strong> 10s invulnerability shield</li>
      <li><strong>Shovel:</strong> 15s Steel fortress around Base Eagle</li>
      <li><strong>Clock:</strong> Freeze all enemies for 10s</li>
      <li><strong>Grenade:</strong> Destroy all active enemies on screen</li>
      <li><strong>Tank:</strong> +1 extra life</li>
    </ul>
  </div>
`;

initGameShell({
  id: 'battle-city',
  title: 'Battle City',
  subtitle: 'Tank 1990 Arcade',
  accent: '#eab308',
  helpHtml: HELP_HTML,
});

const savedStats = storage.getGameStats('battle-city');
const engine = new BattleCityEngine({ highScore: savedStats.highScore || 0 });
const canvas = document.getElementById('bc-canvas');
const renderer = new BattleCityRenderer(canvas);

// DOM Elements
const els = {
  hudScore: document.getElementById('hud-score'),
  hudHi: document.getElementById('hud-hi'),
  hudLives: document.getElementById('hud-lives'),
  hudTier: document.getElementById('hud-tier'),
  hudStage: document.getElementById('hud-stage'),
  hudFoesCount: document.getElementById('hud-foes-count'),
  hudEnemyGrid: document.getElementById('hud-enemy-grid'),
  sideLives: document.getElementById('side-lives'),
  sideTier: document.getElementById('side-tier'),
  sideStage: document.getElementById('side-stage'),
  statusBadges: document.getElementById('bc-status-badges'),

  overlayTitle: document.getElementById('overlay-title'),
  overlayPause: document.getElementById('overlay-pause'),
  overlayClear: document.getElementById('overlay-clear'),
  overlayGameOver: document.getElementById('overlay-gameover'),

  titleStageNum: document.getElementById('title-stage-num'),
  titleStageName: document.getElementById('title-stage-name'),
  titleHi: document.getElementById('title-hi'),
  titleBestStreak: document.getElementById('title-best-streak'),

  clearStageLabel: document.getElementById('clear-stage-label'),
  tallyBasic: document.getElementById('tally-basic'),
  tallyFast: document.getElementById('tally-fast'),
  tallyPower: document.getElementById('tally-power'),
  tallyArmor: document.getElementById('tally-armor'),
  tallyTotal: document.getElementById('tally-total'),

  goReason: document.getElementById('gameover-reason'),
  goScore: document.getElementById('go-score'),
  goHi: document.getElementById('go-hi'),
  goCleared: document.getElementById('go-cleared'),
};

// Build 20 mini enemy tank icons in classic right HUD
const enemyIcons = [];
for (let i = 0; i < 20; i++) {
  const icon = document.createElement('div');
  icon.className = 'bc-enemy-icon';
  els.hudEnemyGrid.appendChild(icon);
  enemyIcons.push(icon);
}

// Input state
const keyDirStack = [];
let keyFire = false;
let touchDir = null;
let touchFire = false;
let lastPhase = engine.phase;
let statsSavedForRun = false;

function playEvents(events) {
  for (const ev of events) {
    audio.play(ev);
  }
}

function persistStats(wonStage = false) {
  const current = storage.getGameStats('battle-city');
  storage.updateGameStats('battle-city', {
    highScore: Math.max(current.highScore || 0, engine.highScore, engine.score),
    gamesWon: (current.gamesWon || 0) + (wonStage ? 1 : 0),
    bestStreak: Math.max(current.bestStreak || 0, engine.stagesCleared),
  });
}

function recordGamePlayed() {
  const current = storage.getGameStats('battle-city');
  storage.updateGameStats('battle-city', {
    gamesPlayed: (current.gamesPlayed || 0) + 1,
  });
}

function updateTitleMeta() {
  const meta = getStageMeta(engine.selectedStage);
  els.titleStageNum.textContent = `STAGE ${String(engine.selectedStage).padStart(2, '0')}`;
  els.titleStageName.textContent = meta.name;
  const stats = storage.getGameStats('battle-city');
  els.titleHi.textContent = String(Math.max(stats.highScore || 0, engine.highScore));
  els.titleBestStreak.textContent = String(stats.bestStreak || 0);
}

function syncOverlays(phase) {
  els.overlayTitle.classList.toggle('hidden', phase !== 'title');
  els.overlayPause.classList.toggle('hidden', phase !== 'paused');
  els.overlayClear.classList.toggle('hidden', phase !== 'stage_clear');
  els.overlayGameOver.classList.toggle('hidden', phase !== 'game_over');

  if (phase === 'title') {
    updateTitleMeta();
  } else if (phase === 'stage_clear') {
    const k = engine.stageKills;
    els.clearStageLabel.textContent = `STAGE ${String(engine.stage).padStart(2, '0')} — ${getStageMeta(engine.stage).name.toUpperCase()}`;
    els.tallyBasic.textContent = `${k.basic} × ${ENEMY_SPECS.basic.points} = ${k.basic * ENEMY_SPECS.basic.points}`;
    els.tallyFast.textContent = `${k.fast} × ${ENEMY_SPECS.fast.points} = ${k.fast * ENEMY_SPECS.fast.points}`;
    els.tallyPower.textContent = `${k.power} × ${ENEMY_SPECS.power.points} = ${k.power * ENEMY_SPECS.power.points}`;
    els.tallyArmor.textContent = `${k.armor} × ${ENEMY_SPECS.armor.points} = ${k.armor * ENEMY_SPECS.armor.points}`;
    els.tallyTotal.textContent = String(k.basic + k.fast + k.power + k.armor);
    persistStats(true);
  } else if (phase === 'game_over') {
    els.goReason.textContent = engine.baseDestroyed ? 'BASE EAGLE DESTROYED' : 'ALL TANKS LOST';
    els.goScore.textContent = String(engine.score);
    els.goHi.textContent = String(engine.highScore);
    els.goCleared.textContent = String(engine.stagesCleared);
    if (!statsSavedForRun) {
      statsSavedForRun = true;
      persistStats(false);
    }
  }
}

function syncHud() {
  const snap = engine.getSnapshot();
  els.hudScore.textContent = String(snap.score);
  els.hudHi.textContent = String(snap.highScore);
  els.hudLives.textContent = String(Math.max(0, snap.lives));
  const stars = '★'.repeat(snap.playerTier);
  els.hudTier.textContent = stars;
  const stgStr = String(snap.stage).padStart(2, '0');
  els.hudStage.textContent = stgStr;
  els.hudFoesCount.textContent = String(snap.remainingEnemies);

  els.sideLives.textContent = String(Math.max(0, snap.lives));
  els.sideTier.textContent = stars;
  els.sideStage.textContent = `⚑ ${stgStr}`;

  // Update 20-icon enemy queue grid (classic NES shows remaining unspawned + active)
  const remaining = snap.remainingEnemies;
  for (let i = 0; i < enemyIcons.length; i++) {
    enemyIcons[i].classList.toggle('spent', i >= remaining);
  }

  // Active power-up status chips
  const chips = [];
  if (snap.freezeTimer > 0) {
    chips.push(`<span class="bc-status-chip freeze">❄ FREEZE ${Math.ceil(snap.freezeTimer)}s</span>`);
  }
  if (snap.shovelTimer > 0) {
    chips.push(`<span class="bc-status-chip shovel">🛡 FORT ${Math.ceil(snap.shovelTimer)}s</span>`);
  }
  const badgeHtml = chips.join('');
  if (els.statusBadges.innerHTML !== badgeHtml) {
    els.statusBadges.innerHTML = badgeHtml;
  }
}

// Actions
function startBattle() {
  audio.unlock();
  audio.play('uiClick');
  statsSavedForRun = false;
  recordGamePlayed();
  const events = engine.startGame(engine.selectedStage);
  playEvents(events);
  syncOverlays(engine.phase);
  syncHud();
}

function restartCurrentStage() {
  audio.play('uiClick');
  const events = engine.startStage(engine.stage);
  playEvents(events);
  syncOverlays(engine.phase);
  syncHud();
}

function advanceNextStage() {
  audio.play('uiClick');
  const events = engine.nextStage();
  playEvents(events);
  syncOverlays(engine.phase);
  syncHud();
}

function returnToTitle() {
  audio.play('uiClick');
  engine.resetToTitle(engine.stage);
  syncOverlays(engine.phase);
  syncHud();
}

function handleTogglePause() {
  if (engine.togglePause()) {
    audio.play('uiClick');
    syncOverlays(engine.phase);
  }
}

// Title / Overlay Buttons
document.getElementById('btn-stage-prev').addEventListener('click', () => {
  audio.play('uiClick');
  engine.selectedStage = engine.selectedStage <= 1 ? STAGES.length : engine.selectedStage - 1;
  engine.resetToTitle(engine.selectedStage);
  updateTitleMeta();
});

document.getElementById('btn-stage-next').addEventListener('click', () => {
  audio.play('uiClick');
  engine.selectedStage = engine.selectedStage >= STAGES.length ? 1 : engine.selectedStage + 1;
  engine.resetToTitle(engine.selectedStage);
  updateTitleMeta();
});

document.getElementById('btn-start').addEventListener('click', startBattle);
document.getElementById('btn-resume').addEventListener('click', handleTogglePause);
document.getElementById('btn-restart-stage').addEventListener('click', restartCurrentStage);
document.getElementById('btn-quit-title').addEventListener('click', returnToTitle);
document.getElementById('btn-next-stage').addEventListener('click', advanceNextStage);
document.getElementById('btn-retry').addEventListener('click', startBattle);
document.getElementById('btn-go-title').addEventListener('click', returnToTitle);

for (const id of ['btn-pause', 'btn-pause-portrait', 'btn-side-pause']) {
  const btn = document.getElementById(id);
  if (btn) btn.addEventListener('click', handleTogglePause);
}

// Keyboard Controls (Arrow / WASD + Space / Z + P)
const KEY_TO_DIR = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (engine.phase === 'playing' || engine.phase === 'paused') {
      e.preventDefault();
      handleTogglePause();
    }
    return;
  }

  if (e.code === 'Enter') {
    if (engine.phase === 'title') {
      e.preventDefault();
      startBattle();
    } else if (engine.phase === 'stage_clear') {
      e.preventDefault();
      advanceNextStage();
    } else if (engine.phase === 'game_over') {
      e.preventDefault();
      startBattle();
    }
    return;
  }

  const dir = KEY_TO_DIR[e.code];
  if (dir) {
    e.preventDefault();
    if (!keyDirStack.includes(dir)) {
      keyDirStack.push(dir);
    }
    return;
  }

  if (e.code === 'Space' || e.code === 'KeyZ') {
    e.preventDefault();
    keyFire = true;
  }
});

window.addEventListener('keyup', (e) => {
  const dir = KEY_TO_DIR[e.code];
  if (dir) {
    const idx = keyDirStack.indexOf(dir);
    if (idx !== -1) keyDirStack.splice(idx, 1);
    return;
  }
  if (e.code === 'Space' || e.code === 'KeyZ') {
    keyFire = false;
  }
});

window.addEventListener('blur', () => {
  keyDirStack.length = 0;
  keyFire = false;
  touchDir = null;
  touchFire = false;
  highlightDpad(null);
  highlightFire(false);
});

// Virtual 4-Way D-Pad with Smooth Pointer Sliding (No Need to Lift Thumb!)
const dpadElements = [
  document.getElementById('bc-dpad'),
  document.getElementById('bc-dpad-portrait'),
].filter(Boolean);

function highlightDpad(dir) {
  for (const pad of dpadElements) {
    for (const zone of pad.querySelectorAll('.bc-dpad-zone')) {
      zone.classList.toggle('active', zone.dataset.dir === dir);
    }
  }
}

function computeDpadDirection(padEl, clientX, clientY) {
  const rect = padEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist < rect.width * 0.1) return null; // tiny center deadzone
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

for (const pad of dpadElements) {
  let activePointerId = null;

  const updateFromPointer = (e) => {
    const dir = computeDpadDirection(pad, e.clientX, e.clientY);
    touchDir = dir;
    highlightDpad(dir);
  };

  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    activePointerId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    updateFromPointer(e);
  });

  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    updateFromPointer(e);
  });

  const endPointer = (e) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    touchDir = null;
    highlightDpad(null);
  };

  pad.addEventListener('pointerup', endPointer);
  pad.addEventListener('pointercancel', endPointer);
}

// Virtual FIRE Button (supports hold-to-fire)
const fireButtons = [
  document.getElementById('btn-fire'),
  document.getElementById('btn-fire-portrait'),
].filter(Boolean);

function highlightFire(active) {
  for (const btn of fireButtons) {
    btn.classList.toggle('active', active);
  }
}

for (const btn of fireButtons) {
  let activePointerId = null;

  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    activePointerId = e.pointerId;
    btn.setPointerCapture(e.pointerId);
    touchFire = true;
    highlightFire(true);
  });

  const releaseFire = (e) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    touchFire = false;
    highlightFire(false);
  };

  btn.addEventListener('pointerup', releaseFire);
  btn.addEventListener('pointercancel', releaseFire);
}

// Initial UI Sync
updateTitleMeta();
syncOverlays(engine.phase);
syncHud();
renderer.render(engine);

// 60 FPS Main Loop
let lastTime = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const activeDir = touchDir || (keyDirStack.length > 0 ? keyDirStack[keyDirStack.length - 1] : null);
  const { events, phase } = engine.step(dt, {
    dir: activeDir,
    fire: touchFire || keyFire,
  });

  if (events.length > 0) {
    playEvents(events);
  }

  if (phase !== lastPhase) {
    lastPhase = phase;
    syncOverlays(phase);
  }

  syncHud();
  renderer.render(engine);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
