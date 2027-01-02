// Iron Bastion - Game Controller, Input & HUD Wiring

import { dailyRng } from '../../shared/daily.js';
import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { BastionEngine, ENEMY_SPECS, STAGES } from './engine.js';
import { BastionRenderer } from './renderer.js';
import { getStageMeta, ENEMIES_PER_STAGE, decodeSectorCode } from './maps.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';

const HELP_HTML = `
  <div class="bc-help">
    <p><strong>Defend your Power Core</strong> at the bottom center and destroy all <strong>16 enemy tanks</strong> to clear each sector!</p>
    <h4>Controls</h4>
    <ul>
      <li><strong>Move:</strong> Arrow Keys / WASD, or slide your thumb on the virtual <strong>D-Pad</strong></li>
      <li><strong>Fire:</strong> Space / Z, or hold the red <strong>FIRE</strong> button</li>
      <li><strong>Pause:</strong> P key or <strong>PAUSE</strong> button</li>
      <li><strong>Game controller:</strong> D-pad or left stick to move, A / B / triggers to fire, Start to pause</li>
    </ul>
    <p><strong>Local co-op</strong> on campaign sectors adds a tank. Teal uses WASD and Space, gold uses arrows and /. Two controllers work too. Tanks block one another. Friendly shells pass through teammates and can destroy your Core. Share lives, score and upgrades. Losing a tank resets both weapons.</p>
    <h4>Threats and medals</h4>
    <p>Red raiders race for the Core. Violet heavies cut through brick. Orange gunners hunt the nearest player. Siege pierces steel in sector 10, Viper fires pairs in 15, and Titan fires faster at half health in 20.</p>
    <p>In the Frontier, Sentinel (25) and Tempest (30) block four head-on hits with cyan plates. Flank them or use tier four to bypass the plates. At half health Tempest starts hunting you and firing pairs.</p>
    <p>Earn Cover for keeping the fortress intact, Survival for losing no tanks and Speed for finishing within 75 seconds. Collect medals over multiple clears on each difficulty. Blitz sends the next tank in almost twice as fast.</p>
    <h4>Terrain</h4>
    <ul>
      <li><strong>Brick:</strong> Chips away in half-tiles when shot</li>
      <li><strong>Steel:</strong> Blocks normal shells; broken by <strong>Tier 4 (★★★★)</strong> tanks</li>
      <li><strong>Water:</strong> Blocks tanks; shells fly over</li>
      <li><strong>Forest:</strong> Hides tanks beneath canopy</li>
      <li><strong>Ice:</strong> Slippery momentum</li>
      <li><strong>Conveyor belts</strong> (sectors 11+): push tanks the way the arrows point</li>
      <li><strong>Land mines</strong> (sectors 11+): blow up the first tank that drives over them; shells pass over</li>
    </ul>
    <h4>Campaign</h4>
    <ul>
      <li>Sectors 1–10 are open from the start. Unlock 11–20 as you reach them and 21–30 in the Frontier after defeating Titan.</li>
      <li><strong>Continue</strong> starts from the furthest sector you've reached; <strong>Retry Sector</strong> replays the one you lost.</li>
      <li><strong>Difficulty:</strong> Easy = 5 lives and calmer enemies, Hard = 2 lives and faster, sharper enemies.</li>
      <li><strong>Daily:</strong> Open <em>Daily</em> from the menu for one shared sector a day on Normal. Clear it to keep your streak and share your result.</li>
      <li><strong>Sector editor:</strong> draw your own sector and share it as a link or code.</li>
    </ul>
    <h4>Power-Ups (shoot tanks with a blinking gold beacon)</h4>
    <ul>
      <li><strong>Upgrade (chevrons):</strong> Raise your tank tier (faster shells → double shot → steel-piercing)</li>
      <li><strong>Shield:</strong> 10s force field</li>
      <li><strong>Fortify (wall):</strong> 15s steel armor around the Power Core</li>
      <li><strong>Freeze (snowflake):</strong> Freeze all enemies for 10s</li>
      <li><strong>EMP (bolt):</strong> Destroy ordinary enemies and deal four damage to bosses</li>
      <li><strong>Life (heart):</strong> +1 extra life (you also earn one every 15,000 pts)</li>
    </ul>
  </div>
`;

const shell = initGameShell({
  id: 'iron-bastion',
  title: 'Iron Bastion',
  subtitle: 'Tank Defense Arcade',
  accent: '#14b8a6',
  helpHtml: HELP_HTML,
});

const savedStats = storage.getGameStats('iron-bastion');
const DIFFICULTY_KEY = 'iron-bastion:difficulty';
const engine = new BastionEngine({
  highScore: savedStats.highScore || 0,
  difficulty: storage.get(DIFFICULTY_KEY, 'normal'),
});

// An editor-made sector arrives as ?sector=IB1-... in the link
const sharedCode = new URLSearchParams(window.location.search).get('sector');
let customLayout = sharedCode ? decodeSectorCode(sharedCode) : null;

// Opened as ?daily: today's shared sector (3-20) on Normal
let daily = createDailySession('iron-bastion', 'Iron Bastion');
const dailyStage = daily ? 3 + Math.floor(daily.rng() * 18) : 0;
let dailyInBattle = false;

/** Furthest sector reached in the campaign (sectors 1-10 are always open). */
function highestSector() {
  const s = storage.getGameStats('iron-bastion');
  // Previous builds wrapped from 20 to 1. A team victory also stores a medal entry.
  const titanCleared = s.extra?.campaignClears > 0 ||
    Object.keys(s.extra?.medals || {}).some(key => key.endsWith('-20'));
  return Math.max(titanCleared ? 21 : 1, Math.min(STAGES.length, Number(s.extra?.highestSector) || 1));
}

function unlockedSectors() {
  return Math.min(STAGES.length, Math.max(10, highestSector()));
}

function noteSectorReached() {
  // A daily sector can be one you haven't unlocked yet; it doesn't count as reached
  if (engine.customLayout || dailyInBattle) return;
  const reached = storage.getGameStats('iron-bastion').extra?.highestSector || 1;
  if (engine.stage > reached) {
    storage.updateGameStats('iron-bastion', { extra: { highestSector: engine.stage } });
  }
}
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
  titleNote: document.getElementById('title-note'),
  btnContinue: document.getElementById('btn-continue'),
  btnRetrySector: document.getElementById('btn-retry-sector'),
  btnNextStage: document.getElementById('btn-next-stage'),
  btnEditSector: document.getElementById('btn-edit-sector'),
  btnStagePrev: document.getElementById('btn-stage-prev'),
  btnStageNext: document.getElementById('btn-stage-next'),
  diffButtons: [...document.querySelectorAll('[data-diff]')],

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
const secondKeys = [];
let secondFire = false;
let team = false;
const teamButton = document.getElementById('btn-coop');
const medalKey = (stage) => `${team ? 'team' : 'solo'}-${engine.difficulty}-${stage}`;
let hudKey = '';
let keyFire = false;
let touchDir = null;
let touchFire = false;
let lastPhase = engine.phase;
let statsSavedForRun = false;

function playEvents(events) {
  for (const ev of new Set(events)) {
    audio.play(ev);
  }
}

function persistStats(wonStage = false) {
  // Editor-made sectors can be made trivially easy, so they don't count toward records
  if (engine.customLayout) return;
  const current = storage.getGameStats('iron-bastion');
  const extra = {};
  if (wonStage && !dailyInBattle) {
    const key = medalKey(engine.stage);
    const previous = current.extra?.medals || {};
    extra.medals = { ...previous, [key]: [...new Set([...(previous[key] || []), ...engine.medals()])] };
  }
  if (engine.coop) {
    extra.teamHigh = Math.max(current.extra?.teamHigh || 0, engine.score);
    extra.teamBest = Math.max(current.extra?.teamBest || 0, engine.stagesCleared);
    storage.updateGameStats('iron-bastion', { extra });
    return;
  }
  const titan = wonStage && !dailyInBattle && engine.stage === 20;
  const finale = wonStage && !dailyInBattle && engine.stage === STAGES.length;
  storage.updateGameStats('iron-bastion', {
    highScore: Math.max(current.highScore || 0, engine.highScore, engine.score),
    gamesWon: (current.gamesWon || 0) + (wonStage ? 1 : 0),
    bestStreak: Math.max(current.bestStreak || 0, engine.stagesCleared),
    extra: { ...extra, campaignClears: (current.extra?.campaignClears || 0) + Number(titan),
      frontierClears: (current.extra?.frontierClears || 0) + Number(finale) },
  });
}

function recordGamePlayed() {
  if (customLayout || team) return;
  const current = storage.getGameStats('iron-bastion');
  storage.updateGameStats('iron-bastion', {
    gamesPlayed: (current.gamesPlayed || 0) + 1,
  });
}

function leaveDaily() {
  if (!daily) return;
  daily = null;
  dailyInBattle = false;
  leaveDailyUrl();
  shell.setStatusText('');
  engine.setDifficulty(storage.get(DIFFICULTY_KEY, 'normal'));
}

function endDaily(won) {
  if (!daily || !dailyInBattle || daily.finished || daily.existing) return;
  const snap = engine.getSnapshot();
  const sector = `Sector ${String(dailyStage).padStart(2, '0')}`;
  const kills = ENEMIES_PER_STAGE - snap.remainingEnemies;
  const lives = Math.max(0, snap.lives);
  finishDaily(daily, {
    won,
    score: engine.score,
    headline: won ? `${sector} held!` : `${sector} fell`,
    summary: won
      ? `${lives} ${lives === 1 ? 'tank' : 'tanks'} left · ${engine.score.toLocaleString()} pts`
      : `${kills}/${ENEMIES_PER_STAGE} enemies destroyed · ${engine.score.toLocaleString()} pts`,
    grid: won ? '🛡️'.repeat(Math.min(5, Math.max(1, lives))) : `${'💥'.repeat(Math.round(kills / 4))}${'▫️'.repeat(4 - Math.round(kills / 4))}`,
  }, {
    onFreePlay: () => {
      leaveDaily();
      returnToTitle();
    },
  });
}

function updateTitleMeta() {
  const stats = storage.getGameStats('iron-bastion');
  teamButton.hidden = Boolean(customLayout || daily);
  teamButton.setAttribute('aria-pressed', String(team));
  teamButton.textContent = team ? '2P CO-OP ✓' : '2P CO-OP';
  engine.highScore = (team ? stats.extra?.teamHigh : stats.highScore) || 0;
  engine.lives = engine.difficultySpec.lives + Number(team);
  if (daily && !customLayout) {
    const meta = getStageMeta(dailyStage);
    els.titleStageNum.textContent = `DAILY #${daily.number} · SECTOR ${String(dailyStage).padStart(2, '0')}`;
    els.titleStageName.textContent = meta.name + (meta.boss ? ' · BOSS' : '') + ' · NORMAL';
    els.titleNote.hidden = false;
    els.titleNote.textContent = '◀ ▶ or a difficulty button returns to the campaign';
    els.btnContinue.hidden = true;
  } else if (customLayout) {
    els.titleStageNum.textContent = 'CUSTOM';
    els.titleStageName.textContent = 'Shared sector';
    els.titleNote.hidden = false;
    els.titleNote.textContent = '◀ ▶ returns to the campaign';
    els.btnContinue.hidden = true;
  } else {
    const meta = getStageMeta(engine.selectedStage);
    els.titleStageNum.textContent = `SECTOR ${String(engine.selectedStage).padStart(2, '0')}`;
    els.titleStageName.textContent = meta.name + (meta.boss ? ' · BOSS' : '');
    const earned = stats.extra?.medals?.[medalKey(engine.selectedStage)] || [];
    els.titleNote.hidden = false;
    const hint = team ? 'P1 WASD + Space · P2 arrows + Slash'
      : meta.hint || ['Stop red raiders', 'Violet heavies breach brick', 'Orange gunners hunt you'][engine.selectedStage - 1]
        || (meta.boss ? meta.wave.at(-1).toUpperCase() : 'Protect the Core');
    els.titleNote.textContent = `${hint} · ${earned.length ? earned.join(' · ') : '0/3 medals'}`;
    const furthest = highestSector();
    els.btnContinue.hidden = furthest <= 1;
    els.btnContinue.textContent = `CONTINUE · SECTOR ${String(furthest).padStart(2, '0')}`;
  }
  for (const btn of els.diffButtons) {
    const on = btn.dataset.diff === engine.difficulty;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  els.titleHi.textContent = String(engine.highScore);
  els.titleBestStreak.textContent = String((team ? stats.extra?.teamBest : stats.bestStreak) || 0);
}

function syncOverlays(phase) {
  lastPhase = phase;
  for (const link of document.querySelectorAll('.edit-return')) {
    link.hidden = !engine.customLayout;
    if (engine.customLayout) link.href = `./editor.html?sector=${encodeURIComponent(sharedCode)}`;
  }
  els.overlayTitle.classList.toggle('hidden', phase !== 'title');
  els.overlayPause.classList.toggle('hidden', phase !== 'paused');
  els.overlayClear.classList.toggle('hidden', phase !== 'stage_clear');
  els.overlayGameOver.classList.toggle('hidden', phase !== 'game_over');

  if (phase === 'title') {
    updateTitleMeta();
  } else if (phase === 'stage_clear') {
    endDaily(true);
    const k = engine.stageKills;
    const finale = !engine.customLayout && engine.stage >= STAGES.length;
    els.clearStageLabel.textContent = engine.customLayout
      ? 'CUSTOM SECTOR'
      : `SECTOR ${String(engine.stage).padStart(2, '0')} — ${getStageMeta(engine.stage).name.toUpperCase()}${finale ? ' · CAMPAIGN COMPLETE!' : ''}`;
    els.btnNextStage.textContent = engine.customLayout ? 'PLAY AGAIN ▶' : finale ? 'BACK TO SECTOR 01 ▶' : 'NEXT SECTOR ▶';
    els.btnEditSector.hidden = !engine.customLayout;
    if (engine.customLayout && sharedCode) els.btnEditSector.href = `./editor.html?sector=${encodeURIComponent(sharedCode)}`;
    els.tallyScout.textContent = `${k.scout} × ${ENEMY_SPECS.scout.points} = ${k.scout * ENEMY_SPECS.scout.points}`;
    els.tallyRaider.textContent = `${k.raider} × ${ENEMY_SPECS.raider.points} = ${k.raider * ENEMY_SPECS.raider.points}`;
    els.tallyGunner.textContent = `${k.gunner} × ${ENEMY_SPECS.gunner.points} = ${k.gunner * ENEMY_SPECS.gunner.points}`;
    els.tallyHeavy.textContent = `${k.heavy} × ${ENEMY_SPECS.heavy.points} = ${k.heavy * ENEMY_SPECS.heavy.points}`;
    const boss = Object.keys(k).find(type => ENEMY_SPECS[type].boss && k[type]);
    const row = document.getElementById('tally-boss');
    row.hidden = !boss;
    if (boss) row.textContent = `${boss.toUpperCase()} +${ENEMY_SPECS[boss].points}`;
    els.tallyTotal.textContent = String(Object.values(k).reduce((a, b) => a + b, 0));
    const medals = engine.medals();
    document.getElementById('clear-medals').textContent = `${engine.stageSeconds.toFixed(1)}s · ${medals.length ? '★ ' + medals.join('  ★ ') : '0/3 medals'}`;
    persistStats(true);
  } else if (phase === 'game_over') {
    els.goReason.textContent = engine.baseDestroyed ? 'POWER CORE DESTROYED' : 'ALL TANKS LOST';
    els.goScore.textContent = String(engine.score);
    els.goHi.textContent = String(engine.highScore);
    els.goCleared.textContent = String(engine.stagesCleared);
    els.btnRetrySector.textContent = engine.customLayout
      ? 'RETRY CUSTOM SECTOR'
      : `RETRY SECTOR ${String(engine.stage).padStart(2, '0')}`;
    if (!statsSavedForRun) {
      statsSavedForRun = true;
      persistStats(false);
    }
    endDaily(false);
  }
}

function syncHud() {
  const snap = engine.getSnapshot();
  const shields = [engine.player, engine.player2].map(p => p?.alive ? Math.ceil(p.shieldTimer) : 0);
  const danger = engine.enemies.some(e => e.y >= 144 && Math.abs(e.x - 96) < 42)
    || engine.bullets.some(b => b.owner === 'enemy' && b.dir === 'down' && b.y >= 130 && Math.abs(b.x - 102) < 10);
  const key = [snap.score, snap.highScore, snap.lives, snap.playerTier, snap.stage, snap.phase,
    snap.remainingEnemies, ...shields, danger, Math.ceil(snap.freezeTimer), Math.ceil(snap.fortifyTimer), snap.boss?.hp, snap.boss?.plates].join(',');
  if (hudKey === key) return;
  hudKey = key;
  els.hudScore.textContent = String(snap.score);
  els.hudHi.textContent = String(snap.highScore);
  els.hudLives.previousElementSibling.textContent = team ? 'TEAM' : '1P';
  els.sideLives.previousElementSibling.textContent = team ? 'TEAM LIVES' : '1P LIVES';
  els.hudLives.textContent = String(Math.max(0, snap.lives));
  const stars = '★'.repeat(snap.playerTier);
  els.hudTier.textContent = stars;
  const stgStr = snap.custom ? 'C' : String(snap.stage).padStart(2, '0');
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
  if (danger) chips.push('<span class="bc-status-chip danger">CORE AT RISK</span>');
  if (snap.boss) {
    const { type, hp, plates } = snap.boss;
    chips.push(`<span class="bc-status-chip">${type.toUpperCase()} ${hp} HP${plates ? ' · ' + plates + ' PLATES' : ''}</span>`);
  }
  shields.forEach((sec, i) => {
    if (sec) chips.push(`<span class="bc-status-chip freeze">${engine.coop ? 'P' + (i + 1) : 'SHIELD'} ◇ ${sec}s</span>`);
  });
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
function startBattle(fromStage = engine.selectedStage) {
  if (daily?.finished) return;
  audio.unlock();
  audio.play('uiClick');
  statsSavedForRun = false;
  if (daily && (fromStage !== dailyStage || customLayout)) leaveDaily();
  dailyInBattle = Boolean(daily);
  if (dailyInBattle) shell.setStatusText(dailyLabel(daily));
  engine.rng = dailyInBattle ? dailyRng('iron-bastion:events', daily.key) : Math.random;
  recordGamePlayed();
  const events = customLayout ? engine.startCustom(customLayout) : engine.startGame(fromStage, { coop: team && !dailyInBattle });
  noteSectorReached();
  playEvents(events);
  syncOverlays(engine.phase);
  syncHud();
}

function retrySector() {
  startBattle(engine.stage);
}

function restartCurrentStage() {
  audio.play('uiClick');
  if (dailyInBattle) engine.rng = dailyRng('iron-bastion:events', daily.key);
  const events = engine.restartStage();
  playEvents(events);
  syncOverlays(engine.phase);
  syncHud();
}

function advanceNextStage() {
  if (dailyInBattle) return;
  audio.play('uiClick');
  const events = engine.nextStage();
  noteSectorReached();
  playEvents(events);
  syncOverlays(engine.phase);
  syncHud();
}

function returnToTitle() {
  if (daily?.finished) return;
  audio.play('uiClick');
  engine.resetToTitle(dailyInBattle ? dailyStage : engine.customLayout ? engine.selectedStage : Math.min(engine.stage || 1, unlockedSectors()));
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
function stepSector(delta) {
  audio.play('uiClick');
  if (daily) {
    leaveDaily();
    engine.resetToTitle(Math.min(highestSector(), unlockedSectors()));
    updateTitleMeta();
    return;
  }
  if (customLayout) {
    customLayout = null; // leave the shared sector, back to the campaign list
  } else {
    const max = unlockedSectors();
    engine.selectedStage = ((engine.selectedStage - 1 + delta + max) % max) + 1;
  }
  engine.resetToTitle(engine.selectedStage);
  updateTitleMeta();
}

teamButton.addEventListener('click', () => {
  team = !team;
  updateTitleMeta();
  syncHud();
});

els.btnStagePrev.addEventListener('click', () => stepSector(-1));
els.btnStageNext.addEventListener('click', () => stepSector(1));

for (const btn of els.diffButtons) {
  btn.addEventListener('click', () => {
    audio.play('toggle');
    if (daily) {
      leaveDaily();
      engine.resetToTitle(Math.min(highestSector(), unlockedSectors()));
    }
    engine.setDifficulty(btn.dataset.diff);
    storage.set(DIFFICULTY_KEY, engine.difficulty);
    updateTitleMeta();
    syncHud();
  });
}

els.btnContinue.addEventListener('click', () => {
  engine.selectedStage = highestSector();
  startBattle(engine.selectedStage);
});
els.btnRetrySector.addEventListener('click', retrySector);

document.getElementById('btn-start').addEventListener('click', () => startBattle());
document.getElementById('btn-resume').addEventListener('click', handleTogglePause);
document.getElementById('btn-restart-stage').addEventListener('click', restartCurrentStage);
document.getElementById('btn-quit-title').addEventListener('click', returnToTitle);
document.getElementById('btn-next-stage').addEventListener('click', advanceNextStage);
document.getElementById('btn-retry').addEventListener('click', () => startBattle());
document.getElementById('btn-go-title').addEventListener('click', returnToTitle);

// Auto-fire (touch): keeps shooting so one thumb can steer
const AUTOFIRE_KEY = 'iron-bastion:autoFire';
let autoFire = storage.get(AUTOFIRE_KEY, false) === true;
const autoFireButtons = [...document.querySelectorAll('[data-autofire]')];
function renderAutoFire() {
  for (const btn of autoFireButtons) {
    btn.setAttribute('aria-pressed', String(autoFire));
    btn.classList.toggle('is-on', autoFire);
    btn.textContent = autoFire ? 'AUTO ✓' : 'AUTO';
    btn.setAttribute('aria-label', autoFire ? 'Auto-fire on' : 'Auto-fire off');
  }
}
for (const btn of autoFireButtons) {
  btn.addEventListener('click', () => {
    audio.play('toggle');
    autoFire = !autoFire;
    storage.set(AUTOFIRE_KEY, autoFire);
    renderAutoFire();
  });
}
renderAutoFire();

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
  if (e.repeat && ['Enter','KeyP','Escape'].includes(e.code)) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (engine.phase === 'playing' || engine.phase === 'paused') {
      e.preventDefault();
      handleTogglePause();
    }
    return;
  }

  if (engine.phase !== 'playing' && e.target.closest?.('button, a') &&
      ['Space', 'Enter'].includes(e.code)) return;
  if (e.code === 'Enter') {
    if (primaryAction()) e.preventDefault();
    return;
  }

  if (team && e.code === 'Slash') {
    e.preventDefault();
    secondFire = true;
    return;
  }
  const dir = KEY_TO_DIR[e.code];
  if (dir) {
    e.preventDefault();
    const stack = team && e.code.startsWith('Arrow') ? secondKeys : keyDirStack;
    if (!stack.includes(dir)) stack.push(dir);
    return;
  }

  if (e.code === 'Space' || e.code === 'KeyZ') {
    e.preventDefault();
    keyFire = true;
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Slash') secondFire = false;
  const dir = KEY_TO_DIR[e.code];
  if (dir) {
    const stack = team && e.code.startsWith('Arrow') ? secondKeys : keyDirStack;
    const idx = stack.indexOf(dir);
    if (idx !== -1) stack.splice(idx, 1);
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
  secondKeys.length = 0;
  secondFire = false;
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

/** Enter / controller A or Start on a menu screen: the screen's main button. */
function primaryAction() {
  if (engine.phase === 'title') {
    startBattle();
  } else if (engine.phase === 'stage_clear') {
    advanceNextStage();
  } else if (engine.phase === 'game_over') {
    retrySector();
  } else {
    return false;
  }
  return true;
}

// ---------- Game controllers (Gamepad API, standard mapping) ----------
const padPrevious = [[], []];

function readGamepad(slot = 0) {
  let index = 0;
  const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad || !pad.connected || index++ !== slot) continue;
    const pressed = (i) => Boolean(pad.buttons[i] && pad.buttons[i].pressed);
    const justPressed = (i) => pressed(i) && !padPrevious[slot][i];

    let dir = null;
    if (pressed(12)) dir = 'up';
    else if (pressed(13)) dir = 'down';
    else if (pressed(14)) dir = 'left';
    else if (pressed(15)) dir = 'right';
    else {
      const ax = pad.axes[0] || 0;
      const ay = pad.axes[1] || 0;
      if (Math.max(Math.abs(ax), Math.abs(ay)) > 0.5) {
        dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : ay > 0 ? 'down' : 'up';
      }
    }
    const fire = [0, 1, 2, 3, 5, 7].some(pressed);

    if (slot === 0 && justPressed(9)) {
      if (engine.phase === 'playing' || engine.phase === 'paused') handleTogglePause();
      else primaryAction();
    } else if (slot === 0 && justPressed(0) && engine.phase !== 'playing' && engine.phase !== 'stage_intro') {
      if (engine.phase === 'paused') handleTogglePause();
      else primaryAction();
    }

    padPrevious[slot] = pad.buttons.map((b) => b.pressed);
    return { dir, fire: fire && engine.phase === 'playing' };
  }
  padPrevious[slot] = [];
  return { dir: null, fire: false };
}

window.addEventListener('gamepadconnected', () => shell.setStatusText('🎮 Controller'));
window.addEventListener('gamepaddisconnected', () => shell.setStatusText(''));

// Initial UI Sync
updateTitleMeta();
syncOverlays(engine.phase);
syncHud();
renderer.render(engine);

// 60 FPS Main Loop
let lastTime = performance.now();

let lastMenuFrame = 0;
function frame(now) {
  // The title and result screens only animate slow pulses behind the menus.
  if (engine.phase !== 'playing' && engine.phase !== 'stage_intro' && engine.phase === lastPhase) {
    if (now - lastMenuFrame < 1000 / 12) {
      requestAnimationFrame(frame);
      return;
    }
    lastMenuFrame = now;
  }
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  // Opening the Help dialog mid-battle pauses the game
  const blocked = isHelpOpen() || document.hidden;
  if (engine.phase === 'playing' && blocked) {
    touchDir = null;
    touchFire = false;
    secondKeys.length = 0;
    secondFire = false;
    keyDirStack.length = 0;
    keyFire = false;
    handleTogglePause();
  }

  const pad = blocked ? {} : readGamepad();
  const activeDir = touchDir || pad.dir || (keyDirStack.length > 0 ? keyDirStack[keyDirStack.length - 1] : null);
  const pad2 = engine.coop && !blocked ? readGamepad(1) : null;
  const { events, phase } = engine.advance(dt, {
    p2: pad2 && { dir: pad2.dir || secondKeys.at(-1), fire: secondFire || pad2.fire },
    dir: activeDir,
    fire: touchFire || keyFire || pad.fire || (autoFire && engine.phase === 'playing'),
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

// Daily: put today's sector on the title screen (Normal difficulty for everyone)
if (daily && !daily.existing && !customLayout) {
  engine.setDifficulty('normal');
  engine.resetToTitle(dailyStage);
  updateTitleMeta();
  syncHud();
  shell.setStatusText(dailyLabel(daily));
} else if (daily) {
  const session = daily;
  leaveDaily();
  if (session.existing) showDailyDialog(session);
}

if (customLayout && new URLSearchParams(location.search).get('test') === '1') startBattle();
requestAnimationFrame(frame);
