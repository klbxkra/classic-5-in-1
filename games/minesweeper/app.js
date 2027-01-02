import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import {
  MinesweeperEngine,
  GAME_STATUS,
  getPresetConfig,
  clampCustomConfig,
} from './engine.js';
import { checkStrip, deduction, strips } from './solver.js';
import { dailyRng } from '../../shared/daily.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';

/** Daily board: Intermediate size, no-guess, opened at a seeded cell near the middle. */
const DAILY_BOARD = { rows: 16, cols: 16, mines: 40 };

const HELP_HTML = `
  <p><strong>Goal:</strong> Reveal every safe tile without detonating a mine.</p>
  <ul>
    <li><strong>Safe First Click:</strong> Your first tap is always safe and opens a clear area.</li>
    <li><strong>Numbers (1–8):</strong> Show how many mines touch that tile in its 8 surrounding neighbors.</li>
    <li><strong>Dig / Flag Toggle:</strong> Switch between digging and flagging below the board for effortless one-handed play.</li>
    <li><strong>Quick Flag:</strong> Hold any hidden tile (~0.35s) on touchscreens or right-click on desktop to toggle a flag.</li>
    <li>Tap a number with matching flags to open its remaining neighbors. A misplaced flag can trigger a mine.</li>
    <li>Hold a number to preview a chord. Slide away to cancel. Coach assumes your flags are correct. Explained moves and retries have separate practice records. The daily has no coach.</li>
    <li><strong>Zoom:</strong> Use <strong>− / Fit / +</strong> to resize tiles for larger grids.</li>
    <li><strong>Daily:</strong> Open <em>Daily</em> from the menu for one shared 16×16 board a day. It opens itself and never needs a guess; the clock starts on your first move.</li>
    <li><strong>Keyboard:</strong> Tab to the board, move with the <strong>arrow keys</strong>, <strong>Enter</strong>/<strong>Space</strong> to dig (or chord a number), <strong>X</strong> to flag. <strong>F</strong> switches Dig/Flag mode, <strong>R</strong> starts a new game.</li>
  </ul>
`;

// 7-segment bitmask: [a, b, c, d, e, f, g]
const SEGMENT_MAP = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};

const SEGMENT_POLYGONS = [
  '3,1 13,1 11,3.5 5,3.5',       // a (top)
  '14,2 14,12 11.8,10.2 11.8,4', // b (top-right)
  '14,14 14,24 11.8,22 11.8,15.8', // c (bottom-right)
  '3,25 13,25 11,22.5 5,22.5',   // d (bottom)
  '2,14 4.2,15.8 4.2,22 2,24',   // e (bottom-left)
  '2,2 4.2,4 4.2,10.2 2,12',     // f (top-left)
  '3,13 5,11.4 11,11.4 13,13 11,14.6 5,14.6', // g (middle)
];

const SMILEY_SVGS = {
  happy: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
      <circle cx="11.5" cy="12.5" r="1.9" fill="#0f172a"/>
      <circle cx="20.5" cy="12.5" r="1.9" fill="#0f172a"/>
      <path d="M10.2 19.2c1.4 2.7 3.6 4 5.8 4s4.4-1.3 5.8-4" fill="none" stroke="#0f172a" stroke-width="2.1" stroke-linecap="round"/>
    </svg>`,
  surprised: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
      <circle cx="11.5" cy="12" r="2" fill="#0f172a"/>
      <circle cx="20.5" cy="12" r="2" fill="#0f172a"/>
      <circle cx="16" cy="20.5" r="3.1" fill="#0f172a"/>
    </svg>`,
  cool: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
      <rect x="6.5" y="10.2" width="8.5" height="5.4" rx="1.5" fill="#0f172a"/>
      <rect x="17" y="10.2" width="8.5" height="5.4" rx="1.5" fill="#0f172a"/>
      <line x1="15" y1="12.2" x2="17" y2="12.2" stroke="#0f172a" stroke-width="2"/>
      <line x1="3.6" y1="12.5" x2="6.8" y2="12.5" stroke="#0f172a" stroke-width="1.8"/>
      <line x1="25.2" y1="12.5" x2="28.4" y2="12.5" stroke="#0f172a" stroke-width="1.8"/>
      <path d="M10.5 19.8c1.5 2.3 3.5 3.4 5.5 3.4s4-1.1 5.5-3.4" fill="none" stroke="#0f172a" stroke-width="2.1" stroke-linecap="round"/>
    </svg>`,
  dead: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
      <path d="M9.5 10.5l4 4m0-4l-4 4M18.5 10.5l4 4m0-4l-4 4" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
      <path d="M10.5 22.5c1.5-2.4 3.5-3.5 5.5-3.5s4 1.1 5.5 3.5" fill="none" stroke="#0f172a" stroke-width="2.1" stroke-linecap="round"/>
    </svg>`,
};

const ICON_FLAG = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4L5 8.5L12 13V4Z" fill="#dc2626"/>
    <rect x="11.5" y="4" width="2" height="14" rx="0.8" fill="#0f172a"/>
    <path d="M7 18.5h10v2H7z" fill="#0f172a"/>
    <path d="M9 16.8h6v1.8H9z" fill="#334155"/>
  </svg>`;

const ICON_MINE = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <line x1="12" y1="2.5" x2="12" y2="21.5" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="2.5" y1="12" x2="21.5" y2="12" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="5.3" y1="5.3" x2="18.7" y2="18.7" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
    <line x1="18.7" y1="5.3" x2="5.3" y2="18.7" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="6" fill="#0f172a"/>
    <circle cx="9.8" cy="9.8" r="1.7" fill="#f8fafc"/>
  </svg>`;

const ICON_WRONG_FLAG = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="5.5" fill="#1e293b" opacity="0.75"/>
    <line x1="4" y1="4" x2="20" y2="20" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
    <line x1="20" y1="4" x2="4" y2="20" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
  </svg>`;

function renderLedDigits(container, value) {
  const clamped = Math.max(-99, Math.min(999, Math.trunc(value)));
  let text;
  if (clamped < 0) {
    text = '-' + String(Math.abs(clamped)).padStart(2, '0');
  } else {
    text = String(clamped).padStart(3, '0');
  }

  let html = '';
  for (const ch of text) {
    const mask = SEGMENT_MAP[ch] || SEGMENT_MAP[' '];
    html += '<svg viewBox="0 0 16 26" aria-hidden="true">';
    for (let i = 0; i < 7; i++) {
      html += `<polygon points="${SEGMENT_POLYGONS[i]}" class="${mask[i] ? 'seg-on' : 'seg-off'}"/>`;
    }
    html += '</svg>';
  }
  container.innerHTML = html;
}

// Initialize shared game shell
const shell = initGameShell({
  id: 'minesweeper',
  title: 'Minesweeper',
  subtitle: 'Classic Logic Grid',
  accent: '#ef4444',
  helpHtml: HELP_HTML,
});

// DOM references
const boardEl = document.getElementById('ms-board');
const viewportEl = document.getElementById('ms-viewport');
const mineCounterEl = document.getElementById('ms-mine-counter');
const timerEl = document.getElementById('ms-timer');
const smileyBtn = document.getElementById('ms-smiley-btn');
const bannerEl = document.getElementById('ms-banner');
const bannerTextEl = document.getElementById('ms-banner-text');
const bannerResetBtn = document.getElementById('ms-banner-reset');
const gridInfoEl = document.getElementById('ms-grid-info');
const bestTimeEl = document.getElementById('ms-best-time');
const noGuessBtn = document.getElementById('ms-noguess-btn');
const statsBtn = document.getElementById('ms-stats-btn');
const statsDialog = document.getElementById('ms-stats-dialog');
const statsBody = document.getElementById('ms-stats-body');
const statsCloseBtn = document.getElementById('ms-stats-close');
const presetButtons = Array.from(document.querySelectorAll('.ms-preset-btn'));
const customPanelEl = document.getElementById('ms-custom-panel');
const customFormEl = document.getElementById('ms-custom-form');
const customRowsInput = document.getElementById('custom-rows');
const customColsInput = document.getElementById('custom-cols');
const customMinesInput = document.getElementById('custom-mines');
const customMinesMaxEl = document.getElementById('custom-mines-max');
const modeDigBtn = document.getElementById('ms-mode-dig');
const modeFlagBtn = document.getElementById('ms-mode-flag');
const zoomOutBtn = document.getElementById('ms-zoom-out');
const zoomFitBtn = document.getElementById('ms-zoom-fit');
const zoomInBtn = document.getElementById('ms-zoom-in');

// App state
let currentPreset = 'beginner';
let customConfig = { rows: 12, cols: 12, mines: 20 };
let tapMode = 'dig'; // 'dig' | 'flag'
let isFitZoom = true;
let cellSize = 34;
const MIN_CELL_SIZE = 16;
const MAX_CELL_SIZE = 52;
const ZOOM_STEP = 4;

// No-guess boards: remembered between visits
let noGuess = storage.get('minesweeper:noGuess', false) === true;
let engine = new MinesweeperEngine({ ...getPresetConfig('beginner'), noGuess });
let cellEls = []; // 2D array of button elements
let timerInterval = null;
let startTimestamp = null;
let elapsedSeconds = 0;

// Pointer / long-press tracking
let activePointer = null;
let pressedCells = [];
let lastLongPressAt = 0;
const LONG_PRESS_MS = 350;
const MOVE_CANCEL_PX = 10;

function isPortraitViewport() {
  // Tall screens get the tall Expert board (16 wide x 30 high)
  return window.innerHeight > window.innerWidth;
}

function setSmiley(face) {
  if (smileyBtn.dataset.face === face && smileyBtn.innerHTML) return;
  smileyBtn.dataset.face = face;
  smileyBtn.innerHTML = SMILEY_SVGS[face] || SMILEY_SVGS.happy;
}

function getDefaultSmileyForStatus() {
  if (engine.status === GAME_STATUS.WON) return 'cool';
  if (engine.status === GAME_STATUS.LOST) return 'dead';
  return 'happy';
}

function updateCounters() {
  renderLedDigits(mineCounterEl, engine.getRemainingMines());
  renderLedDigits(timerEl, elapsedSeconds);
}

function stopTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

// Opened as ?daily: today's shared board
let daily = createDailySession('minesweeper', 'Minesweeper');
let dailyAwaitingStart = false;

function leaveDaily() {
  if (!daily) return;
  daily = null;
  dailyAwaitingStart = false;
  leaveDailyUrl();
  shell.setStatusText('');
}

function endDaily(won) {
  if (!daily || daily.finished || daily.existing) return;
  const pct = Math.floor((engine.revealedCount / engine.safeCellsTotal) * 100);
  const m = Math.floor(elapsedSeconds / 60);
  const time = m > 0 ? `${m}:${String(elapsedSeconds % 60).padStart(2, '0')}` : `${elapsedSeconds}s`;
  finishDaily(daily, {
    won,
    score: won ? Math.max(1, 999 - elapsedSeconds) : 0,
    headline: won ? 'Board cleared!' : 'Boom!',
    summary: won ? `cleared in ${time}` : `${pct}% cleared`,
    grid: won ? '🟩🟩🟩🟩🟩 🚩' : `${'🟩'.repeat(Math.floor(pct / 20))}${'⬜'.repeat(5 - Math.floor(pct / 20))} 💥`,
  }, { onFreePlay: () => startNewGame('intermediate') });
}

function startTimer() {
  stopTimer();
  startTimestamp = Date.now();
  elapsedSeconds = 0;
  renderLedDigits(timerEl, 0);
  timerInterval = setInterval(() => {
    const secs = Math.min(999, Math.floor((Date.now() - startTimestamp) / 1000));
    if (secs !== elapsedSeconds) {
      elapsedSeconds = secs;
      renderLedDigits(timerEl, elapsedSeconds);
    }
  }, 250);
}

function updateMetaStrip() {
  gridInfoEl.textContent = `${engine.cols}×${engine.rows} · ${engine.mineCount} Mines`;
  const stats = storage.getGameStats('minesweeper');
  const bestTimes = stats.extra?.bestTimes || {};
  if (currentPreset === 'custom') {
    bestTimeEl.textContent = `Wins: ${stats.gamesWon || 0}`;
  } else {
    const presetBest = bestTimes[currentPreset];
    bestTimeEl.textContent = presetBest != null ? `Best: ${presetBest}s` : 'Best: --';
  }
}

function applyCellSize(size, fitActive) {
  cellSize = Math.max(MIN_CELL_SIZE, Math.min(MAX_CELL_SIZE, Math.round(size)));
  isFitZoom = fitActive;
  boardEl.style.setProperty('--ms-cell-size', `${cellSize}px`);
  zoomFitBtn.classList.toggle('is-active', isFitZoom);
}

/**
 * Room the board viewport can use without making the page scroll:
 * width of the chassis column, and height between the board's top edge and
 * whatever sits below it (controls, tip, paddings).
 */
function measureBoardRoom() {
  const chassis = viewportEl.closest('.ms-chassis');
  const appEl = document.getElementById('ms-app');
  const vpStyle = getComputedStyle(viewportEl);
  const vpBorderX = parseFloat(vpStyle.borderLeftWidth) + parseFloat(vpStyle.borderRightWidth);
  const vpBorderY = parseFloat(vpStyle.borderTopWidth) + parseFloat(vpStyle.borderBottomWidth);
  const chStyle = getComputedStyle(chassis);
  const chassisChromeX = parseFloat(chStyle.paddingLeft) + parseFloat(chStyle.paddingRight)
    + parseFloat(chStyle.borderLeftWidth) + parseFloat(chStyle.borderRightWidth);

  // Width: the grid column (side-panel layout) or the app's content box
  const appStyle = getComputedStyle(appEl);
  let columnWidth = appEl.clientWidth - parseFloat(appStyle.paddingLeft) - parseFloat(appStyle.paddingRight);
  if (appStyle.display === 'grid') {
    const cols = appStyle.gridTemplateColumns.split(' ').map(parseFloat).filter(Number.isFinite);
    if (cols.length > 1) columnWidth = cols[cols.length - 1];
  }
  const availW = Math.max(160, columnWidth - chassisChromeX - vpBorderX);

  // Height: visible height minus everything above and below the board
  const appHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const vpRect = viewportEl.getBoundingClientRect();
  const top = vpRect.top + window.scrollY;
  // Content under the board (controls, tip, paddings) — measured from the app's own
  // bottom edge, because the page itself is at least as tall as the window
  const below = appEl.getBoundingClientRect().bottom - vpRect.bottom;
  const availH = Math.max(160, appHeight - top - below - vpBorderY - 4);
  return { availW, availH, vpBorderX, vpBorderY };
}

function updateViewportBounds() {
  // Reset first so the measurement isn't influenced by the previous bounds
  viewportEl.style.maxHeight = '';
  viewportEl.style.maxWidth = '';
  const room = measureBoardRoom();
  viewportEl.style.maxWidth = `${Math.floor(room.availW + room.vpBorderX)}px`;
  viewportEl.style.maxHeight = `${Math.floor(room.availH + room.vpBorderY)}px`;
  return room;
}

function fitBoardToViewport() {
  const room = updateViewportBounds();
  // Keep bigger boards scrollable on touch. Fit the full starter board in short landscape.
  const minCell = document.documentElement.dataset.input === 'touch' ? (engine.rows <= 9 ? 18 : 26) : MIN_CELL_SIZE;
  const fit = Math.floor(Math.min(room.availW / engine.cols, room.availH / engine.rows));
  applyCellSize(Math.max(minCell, Math.min(42, fit)), true);
}

function buildBoardDom() {
  boardEl.style.setProperty('--ms-cols', String(engine.cols));
  boardEl.style.setProperty('--ms-rows', String(engine.rows));
  boardEl.innerHTML = '';

  const frag = document.createDocumentFragment();
  cellEls = Array.from({ length: engine.rows }, () => new Array(engine.cols));

  for (let r = 0; r < engine.rows; r++) {
    for (let c = 0; c < engine.cols; c++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-cell is-hidden';
      btn.dataset.row = String(r);
      btn.dataset.col = String(c);
      btn.setAttribute('role', 'gridcell');
      // Roving focus: one cell is in the Tab order, arrow keys move between cells
      btn.tabIndex = r === 0 && c === 0 ? 0 : -1;
      btn.setAttribute('aria-label', `Row ${r + 1} column ${c + 1}, hidden`);
      cellEls[r][c] = btn;
      frag.appendChild(btn);
    }
  }

  boardEl.appendChild(frag);
  if (isFitZoom) {
    fitBoardToViewport();
  }
}

function syncCellDom(row, col, { animateFlag = false } = {}) {
  const cell = engine.getCell(row, col);
  const el = cellEls[row]?.[col];
  if (!cell || !el) return;

  el.className = 'ms-cell';
  delete el.dataset.num;

  if (cell.wrongFlag) {
    el.classList.add('is-revealed', 'is-wrong-flag');
    el.innerHTML = ICON_WRONG_FLAG;
    el.setAttribute('aria-label', `Row ${row + 1} column ${col + 1}, wrong flag`);
    return;
  }

  if (!cell.isRevealed) {
    el.classList.add('is-hidden');
    if (cell.isFlagged) {
      if (animateFlag) el.classList.add('just-flagged');
      el.innerHTML = ICON_FLAG;
      el.setAttribute('aria-label', `Row ${row + 1} column ${col + 1}, flagged`);
    } else {
      el.innerHTML = '';
      el.setAttribute('aria-label', `Row ${row + 1} column ${col + 1}, hidden`);
    }
    return;
  }

  // Revealed
  el.classList.add('is-revealed');
  if (cell.isMine) {
    if (cell.exploded) el.classList.add('is-exploded');
    el.innerHTML = ICON_MINE;
    el.setAttribute('aria-label', `Row ${row + 1} column ${col + 1}, mine`);
    return;
  }

  if (cell.adjacentMines > 0) {
    el.classList.add(`n-${cell.adjacentMines}`);
    el.dataset.num = String(cell.adjacentMines);
    el.textContent = String(cell.adjacentMines);
    el.setAttribute('aria-label', `Row ${row + 1} column ${col + 1}, ${cell.adjacentMines} adjacent mines`);
  } else {
    el.innerHTML = '';
    el.setAttribute('aria-label', `Row ${row + 1} column ${col + 1}, empty`);
  }
}

function syncAllCells() {
  for (let r = 0; r < engine.rows; r++) {
    for (let c = 0; c < engine.cols; c++) {
      syncCellDom(r, c);
    }
  }
}

function hideBanner() {
  bannerEl.hidden = true;
  bannerEl.classList.remove('is-win', 'is-loss');
}

function refitBoard() {
  if (isFitZoom) fitBoardToViewport();
  else updateViewportBounds();
}

function showBanner(type, message) {
  bannerEl.hidden = false;
  requestAnimationFrame(refitBoard);
  bannerEl.classList.toggle('is-win', type === 'win');
  bannerEl.classList.toggle('is-loss', type === 'loss');
  bannerTextEl.textContent = message;
}

const coach = document.getElementById('ms-coach');
const tip = document.getElementById('ms-tip');
const replay = document.getElementById('ms-replay');
let advice, assisted, retrying, startCell, fatal;
function cancelTip() {
  if (tip.hidden) return;
  tip.hidden = true;
  advice = null;
  coach.textContent = 'Coach';
  boardEl.querySelectorAll('.clue,.target').forEach(el => el.classList.remove('clue','target'));
  requestAnimationFrame(refitBoard);
}
document.getElementById('ms-dismiss').onclick = cancelTip;
coach.onclick = () => {
  if (daily || engine.status !== GAME_STATUS.PLAYING) return;
  const status = tip.querySelector('span');
  if (!advice) {
    advice = deduction(engine);
    tip.hidden = false;
    status.textContent = advice ? 'Study the outlined clues. Explain switches to assisted play.' : 'No certain move found. Check your flags.';
    if (advice) {
      coach.textContent = 'Explain';
      for (const c of advice.clues) cellEls[c.row][c.col].classList.add('clue');
    }
    requestAnimationFrame(refitBoard);
  } else if (!advice.shown) {
    assisted = advice.shown = true;
    const {row,col} = advice.target;
    status.textContent = advice.why + ' Assuming correct flags, ' + (advice.mine ? 'flag' : 'open') +
      ' row ' + (row+1) + ', column ' + (col+1) + '.';
    cellEls[row][col].classList.add('target');
    cellEls[row][col].scrollIntoView({block:'nearest',inline:'nearest'});
    coach.textContent = advice.mine ? 'Flag' : 'Open';
    bestTimeEl.textContent = retrying ? 'Retry' : 'Assisted';
    requestAnimationFrame(refitBoard);
  } else {
    const {target, mine} = advice;
    cancelTip();
    (mine ? performToggleFlag : performReveal)(target.row, target.col);
  }
};
replay.onclick = () => {
  if (daily || !startCell || !fatal) return;
  const mines = engine.grid.flat().filter(c => c.isMine).map(c => [c.row,c.col]);
  const verified = engine.lastDealNoGuess;
  engine.reset();
  engine.setMines(mines);
  engine.lastDealNoGuess = verified;
  retrying = true;
  elapsedSeconds = 0;
  hideBanner();
  syncAllCells();
  bestTimeEl.textContent = 'Retry';
  performReveal(...startCell);
  cellEls[fatal.row][fatal.col].classList.add('fatal');
  setSmiley('happy');
  requestAnimationFrame(refitBoard);
};

function recordGameResult(won) {
  if (retrying || assisted) {
    const key = retrying ? 'retries' : 'assisted';
    const old = storage.getGameStats('minesweeper').extra?.[key] || { played:0, won:0 };
    storage.updateGameStats('minesweeper', { extra:{ [key]:{ played:old.played+1, won:old.won+Number(won) } } });
    return { isNewBest:false };
  }
  const stats = storage.getGameStats('minesweeper');
  const prevExtra = stats.extra || {};
  const bestTimes = { ...(prevExtra.bestTimes || {}) };
  let currentStreak = prevExtra.currentStreak || 0;
  let bestStreak = stats.bestStreak || 0;
  let highScore = stats.highScore || 0;
  let bestTime = stats.bestTime;

  const gamesPlayed = (stats.gamesPlayed || 0) + 1;
  let gamesWon = stats.gamesWon || 0;
  let isNewBest = false;

  if (won) {
    const finalSeconds = Math.max(
      1,
      startTimestamp ? Math.floor((Date.now() - startTimestamp) / 1000) : elapsedSeconds
    );
    elapsedSeconds = Math.min(999, finalSeconds);
    renderLedDigits(timerEl, elapsedSeconds);

    gamesWon += 1;
    currentStreak += 1;
    if (currentStreak > bestStreak) bestStreak = currentStreak;

    if (currentPreset !== 'custom') {
      const prevPresetBest = bestTimes[currentPreset];
      if (prevPresetBest == null || finalSeconds < prevPresetBest) {
        bestTimes[currentPreset] = finalSeconds;
        isNewBest = true;
      }
      if (bestTime == null || finalSeconds < bestTime) {
        bestTime = finalSeconds;
      }
    }

    const basePoints =
      currentPreset === 'expert'
        ? 5000
        : currentPreset === 'intermediate'
          ? 2500
          : currentPreset === 'beginner'
            ? 1000
            : Math.min(3000, engine.mineCount * 30);
    const runScore = Math.max(100, basePoints - finalSeconds * 4);
    if (runScore > highScore) highScore = runScore;
  } else {
    currentStreak = 0;
  }

  // Per-difficulty record for the Stats panel
  const byPreset = { ...(prevExtra.byPreset || {}) };
  const p = { played: 0, won: 0, streak: 0, bestStreak: 0, ...(byPreset[currentPreset] || {}) };
  p.played += 1;
  if (won) {
    p.won += 1;
    p.streak += 1;
    p.bestStreak = Math.max(p.bestStreak, p.streak);
  } else {
    p.streak = 0;
  }
  byPreset[currentPreset] = p;
  const byMode = { ...(prevExtra.byMode || {}) };
  const mode = engine.lastDealNoGuess ? 'verified' : 'standard';
  const result = byMode[mode] || { played: 0, won: 0 };
  byMode[mode] = { played: result.played + 1, won: result.won + Number(won) };

  storage.updateGameStats('minesweeper', {
    highScore,
    bestTime,
    gamesPlayed,
    gamesWon,
    bestStreak,
    extra: {
      ...prevExtra,
      bestTimes,
      currentStreak,
      byPreset,
      byMode,
    },
  });

  updateMetaStrip();
  return { isNewBest };
}

function handleActionResult(res, wasReady) {
  if (!res.changed) return;

  cancelTip();
  coach.disabled = Boolean(daily) || engine.status !== GAME_STATUS.PLAYING;
  if ((wasReady || dailyAwaitingStart) && engine.status === GAME_STATUS.PLAYING) {
    dailyAwaitingStart = false;
    startTimer();
  }

  if (res.action === 'boom') {
    stopTimer();
    syncAllCells();
    setSmiley('dead');
    updateCounters();
    audio.play('mineBoom');
    recordGameResult(false);
    endDaily(false);
    replay.hidden = Boolean(daily);
    fatal = engine.explodedCell;
    showBanner('loss', 'Mine at ' + (fatal.row+1) + ', ' + (fatal.col+1) + '.');
    return;
  }

  if (res.action === 'win') {
    stopTimer();
    syncAllCells();
    setSmiley('cool');
    updateCounters();
    audio.play('mineWin');
    const { isNewBest } = recordGameResult(true);
    endDaily(true);
    replay.hidden = true;
    const bestLabel = retrying || assisted ? ' · Practice' : isNewBest ? ' · New Best!' : '';
    showBanner('win', `Cleared in ${elapsedSeconds}s!${bestLabel}`);
    return;
  }

  for (const pos of res.revealedCells) {
    syncCellDom(pos.row, pos.col);
  }
  updateCounters();
  audio.play(res.action === 'cascade' ? 'mineCascade' : 'mineReveal');
}

const retryDialog = document.getElementById('ms-retry');
let opening;
retryDialog.addEventListener('close', () => {
  const action = retryDialog.returnValue;
  if (!opening || !['retry', 'lower', 'standard'].includes(action)) return;
  const [row, col] = opening;
  if (action === 'lower') {
    customConfig = { rows: engine.rows, cols: engine.cols, mines: Math.max(1, Math.floor(engine.mineCount * 0.75)) };
    customRowsInput.value = engine.rows;
    customColsInput.value = engine.cols;
    customMinesInput.value = customConfig.mines;
    startNewGame('custom');
  }
  if (action === 'standard') engine.noGuess = false;
  performReveal(row, col);
});

function performReveal(row, col) {
  const wasReady = engine.status === GAME_STATUS.READY;
  const res = engine.reveal(row, col);
  if (wasReady && res.changed) startCell = [row,col];
  if (res.action === 'unverified') {
    opening = [row, col];
    document.getElementById('ms-lower').disabled = engine.mineCount <= 1;
    retryDialog.returnValue = '';
    retryDialog.showModal();
    return;
  }
  renderNoGuess();
  handleActionResult(res, wasReady);
}

function performChord(row, col) {
  const res = engine.chord(row, col);
  handleActionResult(res, false);
}

function performToggleFlag(row, col) {
  const res = engine.toggleFlag(row, col);
  if (!res.changed) return;
  cancelTip();
  syncCellDom(row, col, { animateFlag: res.flagged });
  updateCounters();
  audio.play(res.flagged ? 'mineFlag' : 'unflag');
}

function startNewGame(preset = currentPreset) {
  cancelTip();
  cancelActivePointer();
  coach.disabled = replay.hidden = true;
  startCell = fatal = null;
  assisted = retrying = false;
  // The daily board can be retried until it's finished; after that New Game deals Intermediate
  const playDaily = preset === 'daily' && daily && !daily.finished && !daily.existing;
  if (preset === 'daily' && !playDaily) preset = 'intermediate';
  if (!playDaily) leaveDaily();
  stopTimer();
  startTimestamp = null;
  elapsedSeconds = 0;
  currentPreset = preset;
  setActivePresetTab(preset);

  let cfg;
  if (playDaily) {
    cfg = { ...DAILY_BOARD };
    engine.rng = dailyRng('minesweeper', daily.key);
    engine.deterministic = true;
  } else if (preset === 'custom') {
    cfg = clampCustomConfig(customConfig);
    customConfig = { rows: cfg.rows, cols: cfg.cols, mines: cfg.mines };
  } else {
    cfg = getPresetConfig(preset, { portrait: isPortraitViewport() });
  }

  if (!playDaily) {
    engine.rng = Math.random;
    engine.deterministic = false;
  }
  engine.reset({ ...cfg, noGuess: playDaily ? true : noGuess });
  renderNoGuess();
  hideBanner();
  setSmiley('happy');
  buildBoardDom();
  updateCounters();
  updateMetaStrip();
  viewportEl.scrollTo({ top: 0, left: 0 });

  if (playDaily) {
    // Everyone starts from the same opened cell; the clock waits for your first move
    const r = 5 + Math.floor(engine.rng() * 6);
    const c = 5 + Math.floor(engine.rng() * 6);
    let result = engine.reveal(r, c);
    if (result.action === 'unverified') {
      // A fixed, solver-checked daily opening for the attempt-limit case.
      engine.rng = dailyRng('minesweeper', '2026-12-04');
      result = engine.reveal(8, 8);
    }
    renderNoGuess();
    handleActionResult(result, false);
    dailyAwaitingStart = true;
    shell.setStatusText(dailyLabel(daily));
  }
}

function clearPressedPreview() {
  for (const el of pressedCells) {
    el.classList.remove('is-pressed');
  }
  pressedCells = [];
}

function showPressedPreview(row, col) {
  clearPressedPreview();
  const cell = engine.getCell(row, col);
  if (!cell) return;

  if (!cell.isRevealed && !cell.isFlagged && tapMode === 'dig') {
    const el = cellEls[row][col];
    el.classList.add('is-pressed');
    pressedCells.push(el);
    setSmiley('surprised');
  } else if (cell.isRevealed && cell.adjacentMines > 0) {
    const around = engine.getNeighbors(row, col);
    if (around.filter(n => n.isFlagged).length !== cell.adjacentMines) return;
    for (const n of around) {
      if (!n.isRevealed && !n.isFlagged) {
        const el = cellEls[n.row][n.col];
        el.classList.add('is-pressed');
        pressedCells.push(el);
      }
    }
    if (pressedCells.length > 0) {
      setSmiley('surprised');
    }
  }
}

function cancelActivePointer() {
  if (activePointer?.timerId) {
    clearTimeout(activePointer.timerId);
  }
  activePointer = null;
  clearPressedPreview();
  setSmiley(getDefaultSmileyForStatus());
}

// Board pointer interactions (supports tap, long-press to flag, chording, and smooth scroll)
boardEl.addEventListener('pointerdown', (e) => {
  if (e.button === 2) return; // Right-click handled in contextmenu
  const target = e.target.closest('.ms-cell');
  if (!target) return;
  if (engine.status === GAME_STATUS.WON || engine.status === GAME_STATUS.LOST) return;

  const row = Number(target.dataset.row);
  const col = Number(target.dataset.col);
  const cell = engine.getCell(row, col);
  if (!cell) return;

  cancelActivePointer();
  showPressedPreview(row, col);

  const state = {
    pointerId: e.pointerId,
    row,
    col,
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    longPressTriggered: false,
    timerId: null,
  };

  // Long-press (~350ms) toggles flag on hidden cells even in Dig mode.
  // Touch/pen only: on desktop a slow mouse click should still dig (right-click flags).
  if (!cell.isRevealed && e.pointerType !== 'mouse') {
    state.timerId = setTimeout(() => {
      if (!activePointer || activePointer !== state || state.moved) return;
      state.longPressTriggered = true;
      lastLongPressAt = Date.now();
      clearPressedPreview();
      setSmiley(getDefaultSmileyForStatus());
      performToggleFlag(row, col);
      if (navigator.vibrate) {
        try {
          navigator.vibrate(18);
        } catch {
          // ignore vibration errors
        }
      }
    }, LONG_PRESS_MS);
  }

  activePointer = state;
});

window.addEventListener('pointermove', (e) => {
  if (!activePointer || e.pointerId !== activePointer.pointerId) return;
  const dx = e.clientX - activePointer.startX;
  const dy = e.clientY - activePointer.startY;
  if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
    activePointer.moved = true;
    if (activePointer.timerId) {
      clearTimeout(activePointer.timerId);
      activePointer.timerId = null;
    }
    clearPressedPreview();
    setSmiley(getDefaultSmileyForStatus());
  }
});

window.addEventListener('pointerup', (e) => {
  if (!activePointer || e.pointerId !== activePointer.pointerId) return;
  const state = activePointer;
  if (state.timerId) clearTimeout(state.timerId);
  activePointer = null;
  clearPressedPreview();

  if (!state.moved && !state.longPressTriggered &&
      document.elementFromPoint(e.clientX, e.clientY)?.closest('.ms-cell') === cellEls[state.row][state.col]) {
    const cell = engine.getCell(state.row, state.col);
    if (cell) {
      if (cell.isRevealed && cell.adjacentMines > 0) {
        performChord(state.row, state.col);
      } else if (!cell.isRevealed) {
        if (tapMode === 'flag') {
          performToggleFlag(state.row, state.col);
        } else {
          performReveal(state.row, state.col);
        }
      }
    }
  }

  setSmiley(getDefaultSmileyForStatus());
});

window.addEventListener('pointercancel', (e) => {
  if (!activePointer || e.pointerId !== activePointer.pointerId) return;
  cancelActivePointer();
});

// Right-click on desktop toggles flag (and suppresses mobile long-press context menu)
// Keyboard play on the board
function focusCell(row, col) {
  const r = Math.max(0, Math.min(engine.rows - 1, row));
  const c = Math.max(0, Math.min(engine.cols - 1, col));
  const target = cellEls[r]?.[c];
  if (!target) return;
  for (const rowEls of cellEls) for (const el of rowEls) if (el.tabIndex === 0) el.tabIndex = -1;
  target.tabIndex = 0;
  target.focus();
}

boardEl.addEventListener('keydown', (e) => {
  const target = e.target.closest('.ms-cell');
  if (!target || e.ctrlKey || e.metaKey || e.altKey) return;
  const row = Number(target.dataset.row);
  const col = Number(target.dataset.col);
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (moves[e.key]) {
    e.preventDefault();
    focusCell(row + moves[e.key][0], col + moves[e.key][1]);
    return;
  }
  if (engine.status === GAME_STATUS.WON || engine.status === GAME_STATUS.LOST) return;
  const cell = engine.getCell(row, col);
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (cell.isRevealed && cell.adjacentMines > 0) performChord(row, col);
    else if (!cell.isRevealed) {
      if (tapMode === 'flag') performToggleFlag(row, col);
      else performReveal(row, col);
    }
    // Keep focus on the same cell after the board re-renders
    cellEls[row][col].focus();
  } else if (e.key === 'x' || e.key === 'X') {
    e.preventDefault();
    e.stopPropagation();
    performToggleFlag(row, col);
  }
});

boardEl.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (Date.now() - lastLongPressAt < 450) return; // Avoid double-toggle after touch long-press
  const target = e.target.closest('.ms-cell');
  if (!target) return;
  const row = Number(target.dataset.row);
  const col = Number(target.dataset.col);
  performToggleFlag(row, col);
});

// No-guess toggle
function renderNoGuess() {
  noGuessBtn.disabled = Boolean(daily);
  noGuessBtn.setAttribute('aria-pressed', String(engine.noGuess));
  noGuessBtn.classList.toggle('is-active', engine.noGuess);
  noGuessBtn.textContent = engine.lastDealNoGuess ? '✓ Verified' : engine.noGuess ? 'No-guess: On' : 'Standard';
}

noGuessBtn.addEventListener('click', () => {
  audio.play('toggle');
  if (engine.status === GAME_STATUS.PLAYING && !window.confirm('Change board mode and restart this game?')) return;
  noGuess = !engine.noGuess;
  storage.set('minesweeper:noGuess', noGuess);
  startNewGame(currentPreset);
});

// Training never reads the current board or changes its score.
const drill = document.getElementById('ms-drill');
const strip = document.getElementById('ms-strip');
const feedback = document.getElementById('ms-feedback');
const drillKey = 'minesweeper:drills';
const drillWins = { ...storage.get(drillKey, {}) };
const flags = new Set();
const checkFlags = document.getElementById('ms-check');

function updateDrills() {
  const cleared = strips.filter((_,i) => drillWins[i]).length;
  document.getElementById('ms-progress').textContent = cleared + '/' + strips.length + ' cleared';
  strips.forEach((_,i) => {
    drill.options[i].textContent = '#' + (i+1) + (drillWins[i] ? ' ✓' : '');
  });
}

function startDrill() {
  flags.clear();
  const { mines, clues } = strips[drill.selectedIndex];
  strip.style.gridTemplateColumns = 'repeat(' + clues.length + ', 1fr)';
  strip.replaceChildren();
  const status = () => {
    feedback.textContent = flags.size + ' marked · ' + mines + ' mines';
    checkFlags.disabled = flags.size !== mines;
  };
  Array.from(clues, (_,i) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', 'Tile ' + (i+1));
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      if (flags.has(i)) flags.delete(i);
      else flags.add(i);
      button.textContent = flags.has(i) ? '⚑' : '';
      button.setAttribute('aria-pressed', String(flags.has(i)));
      audio.play('toggle');
      status();
    };
    strip.append(button);
  });
  for (const clue of clues) {
    const label = document.createElement('span');
    label.dataset.clue = label.textContent = clue;
    strip.append(label);
  }
  status();
}

strips.forEach((_,i) => drill.add(new Option('', i)));
updateDrills();
drill.selectedIndex = Math.max(0, strips.findIndex((_,i) => !drillWins[i]));
drill.onchange = startDrill;
startDrill();
checkFlags.onclick = () => {
  const index = drill.selectedIndex;
  const error = checkStrip(strips[index], flags);
  feedback.textContent = error || 'All clues match. Minefield cleared!';
  if (!error) {
    drillWins[index] = true;
    storage.set(drillKey, drillWins);
    updateDrills();
    checkFlags.disabled = true;
    audio.play('uiClick');
  }
};
document.getElementById('ms-next').onclick = () => {
  drill.selectedIndex = (drill.selectedIndex + 1) % strips.length;
  startDrill();
};

// Stats panel
const PRESET_LABELS = { beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Expert', custom: 'Custom', daily: 'Daily' };

function renderStats() {
  const stats = storage.getGameStats('minesweeper');
  const byPreset = stats.extra?.byPreset || {};
  const bestTimes = stats.extra?.bestTimes || {};
  const rows = Object.keys(PRESET_LABELS).map((id) => {
    const p = byPreset[id] || { played: 0, won: 0, streak: 0, bestStreak: 0 };
    const rate = p.played ? Math.round((100 * p.won) / p.played) + '%' : '--';
    const best = bestTimes[id] != null ? bestTimes[id] + 's' : '--';
    return `<tr><th scope="row">${PRESET_LABELS[id]}</th><td>${p.played}</td><td>${p.won}</td><td>${rate}</td><td>${id === 'custom' ? '--' : best}</td><td>${p.streak} / ${p.bestStreak}</td></tr>`;
  });
  const modes = ['verified', 'standard', 'assisted', 'retries'].map(mode => {
    const result = stats.extra?.byMode?.[mode] || stats.extra?.[mode];
    return (mode[0].toUpperCase() + mode.slice(1)) + ' ' + (result?.won || 0) + '/' + (result?.played || 0);
  });
  const totalPlayed = stats.gamesPlayed || 0;
  const totalWon = stats.gamesWon || 0;
  statsBody.innerHTML = `
    <table class="ms-stats-table">
      <thead><tr><th scope="col">Board</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Win rate</th><th scope="col">Best time</th><th scope="col">Streak / best</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
    <p class="ms-stats-note">All boards: ${totalPlayed} played, ${totalWon} won. Wins by mode since this update · ${modes.join(' · ')}.</p>`;
}

statsBtn.addEventListener('click', () => {
  audio.play('uiClick');
  renderStats();
  if (typeof statsDialog.showModal === 'function') statsDialog.showModal();
  else statsDialog.setAttribute('open', '');
});
statsCloseBtn.addEventListener('click', () => {
  audio.play('uiClick');
  statsDialog.close ? statsDialog.close() : statsDialog.removeAttribute('open');
});
statsDialog.addEventListener('click', (e) => {
  if (e.target === statsDialog) statsDialog.close();
});

// Smiley & Banner reset buttons
smileyBtn.addEventListener('click', () => {
  audio.play('uiClick');
  startNewGame(currentPreset);
});

bannerResetBtn.addEventListener('click', () => {
  audio.play('uiClick');
  startNewGame(currentPreset);
});

// Difficulty preset tabs
function setActivePresetTab(preset) {
  for (const btn of presetButtons) {
    const active = btn.dataset.preset === preset;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
}

for (const btn of presetButtons) {
  btn.addEventListener('click', () => {
    audio.play('uiClick');
    const preset = btn.dataset.preset;
    setActivePresetTab(preset);
    if (preset === 'custom') {
      customPanelEl.hidden = false;
      syncCustomLimits();
      refitBoard();
      return;
    }
    customPanelEl.hidden = true;
    isFitZoom = true;
    startNewGame(preset);
  });
}

function syncCustomLimits() {
  const clamped = clampCustomConfig({
    rows: customRowsInput.value,
    cols: customColsInput.value,
    mines: customMinesInput.value,
  });
  customMinesInput.max = String(clamped.maxMines);
  customMinesMaxEl.textContent = `(1–${clamped.maxMines})`;
}

customRowsInput.addEventListener('input', syncCustomLimits);
customColsInput.addEventListener('input', syncCustomLimits);

customFormEl.addEventListener('submit', (e) => {
  e.preventDefault();
  audio.play('uiClick');
  const clamped = clampCustomConfig({
    rows: customRowsInput.value,
    cols: customColsInput.value,
    mines: customMinesInput.value,
  });
  customRowsInput.value = String(clamped.rows);
  customColsInput.value = String(clamped.cols);
  customMinesInput.value = String(clamped.mines);
  syncCustomLimits();
  customConfig = { rows: clamped.rows, cols: clamped.cols, mines: clamped.mines };
  customPanelEl.hidden = true;
  isFitZoom = true;
  startNewGame('custom');
});

// Dig / Flag Mode Toggle
function setTapMode(mode) {
  tapMode = mode === 'flag' ? 'flag' : 'dig';
  const isDig = tapMode === 'dig';
  modeDigBtn.classList.toggle('is-active', isDig);
  modeDigBtn.setAttribute('aria-pressed', String(isDig));
  modeFlagBtn.classList.toggle('is-active', !isDig);
  modeFlagBtn.setAttribute('aria-pressed', String(!isDig));
}

modeDigBtn.addEventListener('click', () => {
  audio.play('uiClick');
  setTapMode('dig');
});

modeFlagBtn.addEventListener('click', () => {
  audio.play('uiClick');
  setTapMode('flag');
});

// Zoom controls (- / Fit / +)
zoomOutBtn.addEventListener('click', () => {
  audio.play('uiClick');
  applyCellSize(cellSize - ZOOM_STEP, false);
});

zoomInBtn.addEventListener('click', () => {
  audio.play('uiClick');
  applyCellSize(cellSize + ZOOM_STEP, false);
});

zoomFitBtn.addEventListener('click', () => {
  audio.play('uiClick');
  fitBoardToViewport();
});

// Keyboard shortcuts (desktop)
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || isHelpOpen() || statsDialog.open || retryDialog.open) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'r' || e.key === 'R') {
    audio.play('uiClick');
    startNewGame(currentPreset);
  } else if (e.key === 'f' || e.key === 'F') {
    audio.play('uiClick');
    setTapMode(tapMode === 'dig' ? 'flag' : 'dig');
  }
});

// Re-fit on resize / rotation (shared/device.js fires 'layoutchange')
let resizeTimer = null;
window.addEventListener('layoutchange', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    // Rotated before the first click on Expert? Swap to the board shape that suits the screen.
    if (currentPreset === 'expert' && engine.status === GAME_STATUS.READY) {
      const wantRows = getPresetConfig('expert', { portrait: isPortraitViewport() }).rows;
      if (wantRows !== engine.rows) {
        startNewGame('expert');
        return;
      }
    }
    if (isFitZoom) fitBoardToViewport();
    else updateViewportBounds();
  }, 120);
});

// Boot game
setTapMode('dig');
renderNoGuess();
if (daily && !daily.existing) {
  startNewGame('daily');
} else if (daily) {
  const session = daily;
  startNewGame('beginner');
  showDailyDialog(session);
} else {
  startNewGame('beginner');
}
