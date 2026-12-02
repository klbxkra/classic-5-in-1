// Iron Bastion - Game Controller, Input & HUD Wiring

import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { BastionEngine, ENEMY_SPECS, STAGES } from './engine.js';
import { BastionRenderer } from './renderer.js';
import { getStageMeta, ENEMIES_PER_STAGE } from './maps.js';

const HELP_HTML = `
  <div class="bc-help">
    <p><strong>Defend your Power Core</strong> at the bottom center and destroy all <strong>16 enemy tanks</strong> to clear each sector!</p>
    <h4>Controls</h4>
    <ul>
      <li><strong>Move:</strong> Arrow Keys / WASD, or slide your thumb on the virtual <strong>D-Pad</strong></li>
      <li><strong>Fire:</strong> Space / Z, or hold the red <strong>FIRE</strong> button</li>
      <li><strong>Pause:</strong> P key or <strong>PAUSE</strong> button</li>
    </ul>
    <h4>Terrain</h4>
    <ul>
      <li><strong>Brick:</strong> Chips away in half-tiles when shot</li>
      <li><strong>Steel:</strong> Blocks normal shells; broken by <strong>Tier 4 (★★★★)</strong> tanks</li>
      <li><strong>Water:</strong> Blocks tanks; shells fly over</li>
      <li><strong>Forest:</strong> Hides tanks beneath canopy</li>
      <li><strong>Ice:</strong> Slippery momentum</li>
    </ul>
    <h4>Power-Ups (shoot tanks with a blinking gold beacon)</h4>
    <ul>
      <li><strong>Upgrade (chevrons):</strong> Raise your tank tier (faster shells → double shot → steel-piercing)</li>
      <li><strong>Shield:</strong> 10s force field</li>
      <li><strong>Fortify (wall):</strong> 15s steel armor around the Power Core</li>
      <li><strong>Freeze (snowflake):</strong> Freeze all enemies for 10s</li>
      <li><strong>EMP (bolt):</strong> Destroy every enemy on the field</li>
      <li><strong>Life (heart):</strong> +1 extra life (you also earn one every 15,000 pts)</li>
    </ul>
  </div>
`;

initGameShell({
  id: 'iron-bastion',
  title: 'Iron Bastion',
  subtitle: 'Tank Defense Arcade',
  accent: '#14b8a6',
  helpHtml: HELP_HTML,
});

const savedStats = storage.getGameStats('iron-bastion');
const engine = new BastionEngine({ highScore: savedStats.highScore || 0 });
const canvas = document.getElementById('bc-canvas');
const renderer = new BastionRenderer(canvas);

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
  tallyScout: document.getElementById('tally-scout'),
  tallyRaider: document.getElementById('tally-raider'),
  tallyGunner: document.getElementById('tally-gunner'),
  tallyHeavy: document.getElementById('tally-heavy'),
  tallyTotal: document.getElementById('tally-total'),

  goReason: document.getElementById('gameover-reason'),
  goScore: document.getElementById('go-score'),
  goHi: document.getElementById('go-hi'),
  goCleared: document.getElementById('go-cleared'),
};

// Build mini enemy tank icons in the side HUD
const enemyIcons = [];
for (let i = 0; i < ENEMIES_PER_STAGE; i++) {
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
  const current = storage.getGameStats('iron-bastion');
  storage.updateGameStats('iron-bastion', {
    highScore: Math.max(current.highScore || 0, engine.highScore, engine.score),
    gamesWon: (current.gamesWon || 0) + (wonStage ? 1 : 0),
    bestStreak: Math.max(current.bestStreak || 0, engine.stagesCleared),
  });
}

function recordGamePlayed() {
  const current = storage.getGameStats('iron-bastion');
  storage.updateGameStats('iron-bastion', {
    gamesPlayed: (current.gamesPlayed || 0) + 1,
  });
}

function updateTitleMeta() {
  const meta = getStageMeta(engine.selectedStage);
  els.titleStageNum.textContent = `SECTOR ${String(engine.selectedStage).padStart(2, '0')}`;
  els.titleStageName.textContent = meta.name;
  const stats = storage.getGameStats('iron-bastion');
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
    els.clearStageLabel.textContent = `SECTOR ${String(engine.stage).padStart(2, '0')} — ${getStageMeta(engine.stage).name.toUpperCase()}`;
    els.tallyScout.textContent = `${k.scout} × ${ENEMY_SPECS.scout.points} = ${k.scout * ENEMY_SPECS.scout.points}`;
    els.tallyRaider.textContent = `${k.raider} × ${ENEMY_SPECS.raider.points} = ${k.raider * ENEMY_SPECS.raider.points}`;
    els.tallyGunner.textContent = `${k.gunner} × ${ENEMY_SPECS.gunner.points} = ${k.gunner * ENEMY_SPECS.gunner.points}`;
    els.tallyHeavy.textContent = `${k.heavy} × ${ENEMY_SPECS.heavy.points} = ${k.heavy * ENEMY_SPECS.heavy.points}`;
    els.tallyTotal.textContent = String(k.scout + k.raider + k.gunner + k.heavy);
    persistStats(true);
  } else if (phase === 'game_over') {
    els.goReason.textContent = engine.baseDestroyed ? 'POWER CORE DESTROYED' : 'ALL TANKS LOST';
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
  // On the title screen show the full wave that is about to arrive
  const foes = snap.phase === 'title' ? ENEMIES_PER_STAGE : snap.remainingEnemies;
  els.hudFoesCount.textContent = String(foes);

  els.sideLives.textContent = String(Math.max(0, snap.lives));
  els.sideTier.textContent = stars;
  els.sideStage.textContent = `⚑ ${stgStr}`;

  // Enemy icon grid shows remaining unspawned + active enemies
  const remaining = foes;
  for (let i = 0; i < enemyIcons.length; i++) {
    enemyIcons[i].classList.toggle('spent', i >= remaining);
  }

  // Active power-up status chips
  const chips = [];
  if (snap.freezeTimer > 0) {
    chips.push(`<span class="bc-status-chip freeze">❄ FREEZE ${Math.ceil(snap.freezeTimer)}s</span>`);
  }
  if (snap.fortifyTimer > 0) {
    chips.push(`<span class="bc-status-chip fortify">🛡 FORT ${Math.ceil(snap.fortifyTimer)}s</span>`);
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
  if (isHelpOpen()) return;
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

// Auto-pause when the tab is hidden so the player never returns to a lost game
document.addEventListener('visibilitychange', () => {
  if (document.hidden && engine.phase === 'playing') {
    handleTogglePause();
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

  // Opening the Help dialog mid-battle pauses the game
  if (engine.phase === 'playing' && isHelpOpen()) {
    keyDirStack.length = 0;
    keyFire = false;
    handleTogglePause();
  }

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
