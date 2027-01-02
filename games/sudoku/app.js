import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';
import { showToast } from '../../shared/toast.js';
import { lessons, nextStep, SudokuGame, gradePuzzle, generatePuzzle, dailyDifficulty, DIFFICULTIES, rowOf, colOf, boxOf } from './engine.js';

const GAME_ID = 'sudoku';

const HELP_HTML = `
  <h3>How to Play</h3>
  <p>Fill the grid so every <strong>row</strong>, every <strong>column</strong> and every <strong>3×3 box</strong> holds the numbers 1 to 9 once each. Every puzzle has exactly one answer.</p>
  <ul>
    <li><strong>Place a number:</strong> tap a square, then a number. Wrong numbers turn red and count as a mistake. In <em>Options</em> (⚙) you can hide mistakes until the grid is full, or end a puzzle at 3 mistakes.</li>
    <li><strong>Notes:</strong> turn on <em>Notes</em> to pencil in small candidates instead. <em>Auto notes</em> fills in every candidate for you. Press and hold a number to pencil it in without switching modes.</li>
    <li><strong>Hint:</strong> highlights a region. Press again to explain, and once more to apply. Options includes practice exercises.</li>
    <li><strong>Difficulty:</strong> Easy and Medium need only simple steps; Hard uses locked candidates, pairs or triples. Expert goes beyond those techniques.</li>
    <li><strong>Daily:</strong> one shared puzzle a day: Easy on Monday and Tuesday, Medium on Wednesday and Thursday, Hard on Friday and Saturday, Expert on Sunday. Your progress and time are saved.</li>
  </ul>
  <h3>Keyboard</h3>
  <ul>
    <li><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> move, <kbd>1</kbd>–<kbd>9</kbd> place</li>
    <li><kbd>Shift</kbd>+<kbd>1</kbd>–<kbd>9</kbd> or <kbd>N</kbd> for notes</li>
    <li><kbd>Backspace</kbd>/<kbd>0</kbd> erase, <kbd>U</kbd> undo, <kbd>H</kbd> hint</li>
  </ul>
`;

const shell = initGameShell({
  id: GAME_ID,
  title: 'Sudoku Daily',
  subtitle: 'Number Logic',
  accent: '#f472b6',
  helpHtml: HELP_HTML,
});

let daily = createDailySession(GAME_ID, 'Sudoku');

const els = {
  app: document.getElementById('sd-app'),
  levels: [...document.querySelectorAll('.sd-level')],
  newBtn: document.getElementById('sd-new'),
  wrap: document.getElementById('sd-board-wrap'),
  board: document.getElementById('sd-board'),
  diffLabel: document.getElementById('sd-diff-label'),
  mistakes: document.getElementById('sd-mistakes'),
  hints: document.getElementById('sd-hints'),
  time: document.getElementById('sd-time'),
  side: document.querySelector('.sd-side'),
  result: document.getElementById('sd-result'),
  resultTitle: document.getElementById('sd-result-title'),
  resultSub: document.getElementById('sd-result-sub'),
  again: document.getElementById('sd-again'),
  undo: document.getElementById('sd-undo'),
  erase: document.getElementById('sd-erase'),
  notes: document.getElementById('sd-notes'),
  notesState: document.getElementById('sd-notes-state'),
  auto: document.getElementById('sd-auto'),
  hint: document.getElementById('sd-hint'),
  pad: document.getElementById('sd-pad'),
  optionsBtn: document.getElementById('sd-options'),
  options: document.getElementById('sd-options-dialog'),
  optionsClose: document.getElementById('sd-options-close'),
  showMistakes: document.getElementById('sd-show-mistakes'),
  limitSegs: [...document.querySelectorAll('[data-limit]')],
};

const prefs = {
  get showMistakes() {
    return storage.get('sudoku:showMistakes', true) !== false;
  },
  set showMistakes(v) {
    storage.set('sudoku:showMistakes', Boolean(v));
  },
  get mistakeLimit() {
    return storage.get('sudoku:mistakeLimit', 0) === 3 ? 3 : 0;
  },
  set mistakeLimit(v) {
    storage.set('sudoku:mistakeLimit', v === 3 ? 3 : 0);
  },
};

/** The limit a new puzzle gets: free play only, and only while mistakes are shown. */
const newLimit = () => (daily || !prefs.showMistakes ? 0 : prefs.mistakeLimit);
let revealWrong = false; // set when a full grid is checked with "show mistakes" off

let game = null;
let selected = -1;
let highlightDigit = 0;
let notesMode = false;
let hinted = new Set();
const coach = document.getElementById('sd-coach');
const redo = document.getElementById('sd-redo');
let advice;
function dismiss() {
  advice = null;
  coach.hidden = true;
  els.hint.querySelector('small').textContent = 'Hint';
  fit();
}
document.getElementById('sd-close').onclick = () => { dismiss(); render(); };
let cellEls = [];
let padEls = [];
let timer = 0;
let lastSave = 0;

const fmtTime = (s) => {
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
};

// ---------- Saving ----------
function saveProgress(force = false) {
  if (!game) return;
  const now = Date.now();
  if (!force && now - lastSave < 4000) return;
  lastSave = now;
  const data = { ...game.toJSON(), hinted: [...hinted] };
  if (daily) storage.set('sudoku:daily', { key: daily.key, game: data });
  else storage.set('sudoku:current', { ...data, updated:Date.now() });
}

function restore(data) {
  const g = SudokuGame.fromJSON(data);
  if (!prefs.showMistakes) g.mistakeLimit = 0;
  // Regrade older fallback puzzles without changing their givens or notes.
  const level = gradePuzzle(g.puzzle).level;
  const spec = DIFFICULTIES[g.difficulty];
  if (level < spec.minLevel || level > spec.maxLevel) {
    g.difficulty = level === 1 ? 'medium' : level === 4 ? 'expert' : 'hard';
  }
  hinted = new Set(Array.isArray(data.hinted) ? data.hinted : []);
  return g;
}

function hasProgress() {
  return game && game.status === 'playing' && (game.values.some((v, i) => v !== game.puzzle[i]) || game.notes.some(Boolean));
}

function recordWin() {
  const prev = storage.getGameStats(GAME_ID);
  const x = prev.extra || {};
  const bestTimes = { ...(x.bestTimes || {}) };
  const t = game.elapsed;
  if (bestTimes[game.difficulty] == null || t < bestTimes[game.difficulty]) bestTimes[game.difficulty] = t;
  const wins = { ...(x.wins || {}) };
  wins[game.difficulty] = (Number(wins[game.difficulty]) || 0) + 1;
  const streak = (Number(x.streak) || 0) + 1;
  storage.updateGameStats(GAME_ID, {
    gamesPlayed: (prev.gamesPlayed || 0) + 1,
    gamesWon: (prev.gamesWon || 0) + 1,
    bestStreak: streak,
    extra: {
      bestTimes,
      wins,
      streak,
      cleanWins: (Number(x.cleanWins) || 0) + (game.mistakes === 0 && game.hintsUsed === 0 ? 1 : 0),
    },
  });
}

function recordAbandon() {
  const prev = storage.getGameStats(GAME_ID);
  storage.updateGameStats(GAME_ID, { gamesPlayed: (prev.gamesPlayed || 0) + 1, extra: { streak: 0 } });
}

// ---------- Build ----------
function buildBoard() {
  els.board.innerHTML = '';
  cellEls = [];
  for (let i = 0; i < 81; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sd-cell r-${rowOf(i)} c-${colOf(i)}`;
    btn.setAttribute('role', 'gridcell');
    btn.tabIndex = i === 0 ? 0 : -1;
    btn.addEventListener('click', () => select(i));
    els.board.appendChild(btn);
    cellEls.push(btn);
  }
}

function buildPad() {
  els.pad.innerHTML = '';
  padEls = [];
  for (let d = 1; d <= 9; d++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sd-num';
    btn.innerHTML = `${d}<small></small>`;
    let hold = 0;
    let held = false;
    btn.addEventListener('pointerdown', () => {
      held = false;
      window.clearTimeout(hold);
      hold = window.setTimeout(() => {
        held = true;
        pressDigit(d, !notesMode);
        if (navigator.vibrate && storage.getSettings().vibrate) navigator.vibrate(15);
      }, 450);
    });
    const cancel = () => window.clearTimeout(hold);
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      if (held) {
        held = false;
        return;
      }
      pressDigit(d);
    });
    els.pad.appendChild(btn);
    padEls.push(btn);
  }
}

// ---------- Sizing ----------
function fit() {
  const layout = document.documentElement.dataset.layout;
  const info = els.wrap.querySelector('.sd-info');
  const appStyle = getComputedStyle(els.app);
  const padY = parseFloat(appStyle.paddingTop) + parseFloat(appStyle.paddingBottom);
  let availH;
  let availW;
  if (layout === 'short-landscape') {
    // Board column uses the full height; the controls column needs at least 250px
    availH = els.app.clientHeight - padY - info.offsetHeight - 8;
    availW = els.app.clientWidth - 250 - 32;
  } else if (layout === 'wide') {
    availH = els.wrap.clientHeight - info.offsetHeight - 10;
    availW = els.app.clientWidth - Math.min(400, Math.max(260, els.side.offsetWidth)) - 24;
  } else {
    availH = els.wrap.clientHeight - info.offsetHeight - 10;
    availW = els.app.clientWidth - 8;
  }
  const cell = Math.floor(Math.max(20, Math.min(64, (availH - 8) / 9, (availW - 8) / 9)));
  els.app.style.setProperty('--sd-cell', `${cell}px`);
}

// ---------- Render ----------
function render() {
  const sel = selected;
  const selVal = sel >= 0 ? game.values[sel] : 0;
  const focusDigit = selVal || highlightDigit;
  const clashes = game.conflicts();
  const immediate = prefs.showMistakes;
  for (let i = 0; i < 81; i++) {
    const el = cellEls[i];
    const v = game.values[i];
    const given = game.isGiven(i);
    const wrong = game.isWrong(i) && (immediate || revealWrong || game.status !== 'playing');
    el.classList.toggle('is-given', given);
    el.classList.toggle('is-wrong', wrong);
    el.classList.toggle('is-conflict', clashes.has(i) && !wrong);
    el.classList.toggle('is-hinted', !given && hinted.has(i) && !wrong);
    el.classList.toggle('is-selected', i === sel);
    el.classList.toggle('is-peer', sel >= 0 && i !== sel && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel)));
    el.classList.toggle('is-same', Boolean(focusDigit) && v === focusDigit && i !== sel);
    el.classList.toggle('guide', Boolean(advice?.unit.includes(i)));
    el.classList.toggle('guide-target', advice?.stage === 2 && advice.i === i);
    const signature = [v,game.notes[i],focusDigit,given,wrong,clashes.has(i)].join('/');
    if (el.dataset.drawn === signature) continue;
    el.dataset.drawn = signature;
    if (v) {
      el.textContent = String(v);
    } else if (game.notes[i]) {
      const digits = game.noteDigits(i);
      el.innerHTML = `<span class="sd-notes" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 7, 8, 9]
        .map((d) => `<span class="${d === focusDigit ? 'is-match' : ''}">${digits.includes(d) ? d : ''}</span>`)
        .join('')}</span>`;
    } else {
      el.textContent = '';
    }
    const where = `Row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;
    const what = v
      ? `${v}${given ? ', given' : wrong ? ', wrong' : ''}${clashes.has(i) && !wrong ? ', clashes' : ''}`
      : game.notes[i]
        ? `notes ${game.noteDigits(i).join(' ')}`
        : 'empty';
    el.setAttribute('aria-label', `${where}: ${what}`);
  }
  const counts = game.digitCounts(!immediate);
  padEls.forEach((btn, k) => {
    const d = k + 1;
    const left = 9 - counts[d];
    btn.querySelector('small').textContent = left > 0 ? String(left) : '';
    btn.classList.toggle('is-done', left <= 0);
    btn.classList.toggle('is-notes', notesMode);
    btn.setAttribute('aria-label', `${notesMode ? 'Note' : 'Place'} ${d}${left > 0 ? `, ${left} left` : ', all placed'}`);
  });
  els.mistakes.textContent = prefs.showMistakes || game.status !== 'playing'
    ? `${game.mistakes}${game.mistakeLimit ? `/${game.mistakeLimit}` : ''}`
    : '–';
  els.hints.textContent = String(game.hintsUsed);
  els.time.textContent = fmtTime(game.elapsed);
  els.diffLabel.textContent = DIFFICULTIES[game.difficulty]?.label || game.difficulty;
  els.levels.forEach((b) => {
    b.disabled = Boolean(daily);
    b.classList.toggle('is-active', !daily && b.dataset.diff === game.difficulty);
  });
  els.newBtn.disabled = Boolean(daily);
  els.notes.setAttribute('aria-pressed', String(notesMode));
  els.notesState.textContent = notesMode ? 'ON' : 'OFF';
  const over = game.status !== 'playing';
  for (const b of [els.undo, els.erase, els.notes, els.auto, els.hint]) b.disabled = over;
  els.undo.disabled = over || !game.history.length;
  redo.disabled = over || !game.future.length;
  els.result.hidden = !over;
  if (over && game.status === 'lost') {
    els.resultTitle.textContent = 'Out of mistakes';
    els.resultSub.textContent = `${game.mistakeLimit} mistakes on this ${DIFFICULTIES[game.difficulty].label.toLowerCase()} puzzle.`;
    els.again.textContent = 'Try again';
  } else if (over) {
    els.resultTitle.textContent = 'Solved!';
    els.resultSub.textContent = `${DIFFICULTIES[game.difficulty].label} in ${fmtTime(game.elapsed)} · ${game.mistakes} mistake${game.mistakes === 1 ? '' : 's'} · ${game.hintsUsed} hints · ${['','Singles','Locked candidates','Pairs or triples','Beyond subsets'][gradePuzzle(game.puzzle).level]}`;
    els.again.textContent = daily ? 'Free play' : 'New puzzle';
  }
  shell.setStatusText(daily ? dailyLabel(daily) : '');
}

function flash(units) {
  if (!units || !units.length) return;
  const cells = new Set();
  for (const u of units) {
    const type = Math.floor(u / 9);
    const n = u % 9;
    for (let i = 0; i < 81; i++) {
      if ((type === 0 && rowOf(i) === n) || (type === 1 && colOf(i) === n) || (type === 2 && boxOf(i) === n)) cells.add(i);
    }
  }
  for (const i of cells) {
    const el = cellEls[i];
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
  }
  // The chime climbs as more of the board is finished (27 rows, columns and boxes)
  audio.play('sdUnit', { step: Math.floor((game.completedUnitCount() / 27) * 7) });
}

// ---------- Actions ----------
function select(i) {
  if (i < 0 || i > 80) return;
  selected = i;
  highlightDigit = 0;
  cellEls.forEach((el, j) => { el.tabIndex = j === i ? 0 : -1; });
  cellEls[i].focus({ preventScroll: true });
  audio.play('sdSelect');
  render();
}

function moveSelection(dr, dc) {
  const from = selected < 0 ? 40 : selected;
  const r = (rowOf(from) + dr + 9) % 9;
  const c = (colOf(from) + dc + 9) % 9;
  select(r * 9 + c);
}

function afterMove(res) {
  if (!res || !res.ok) return;
  if (advice) dismiss();
  if (!game.values.every(Boolean)) revealWrong = false;
  saveProgress(true);
  if (res.status === 'won') {
    win();
    return;
  }
  if (res.status === 'lost') {
    lose();
    return;
  }
  if (game.isFullButWrong() && !prefs.showMistakes) {
    revealWrong = true;
    audio.play('wrong');
    showToast('Not quite', { icon: '🔎', detail: 'The grid is full, but some numbers are wrong. They are marked in red.' });
  }
  if (prefs.showMistakes && res.completedUnits && res.completedUnits.length) flash(res.completedUnits);
}

function pressDigit(d, asNote = notesMode) {
  if (game.status !== 'playing') return;
  // A correct square is locked while mistakes are shown; with them hidden, locking it would give the answer away
  const lockedRight = prefs.showMistakes && game.values[selected] && game.values[selected] === game.solution[selected];
  if (selected < 0 || game.isGiven(selected) || lockedRight) {
    // No open square selected: highlight that number across the board instead
    highlightDigit = highlightDigit === d ? 0 : d;
    if (selected >= 0 && (game.isGiven(selected) || game.values[selected])) selected = -1;
    audio.play('uiClick');
    render();
    return;
  }
  if (asNote) {
    const res = game.toggleNote(selected, d);
    if (res.ok) audio.play('sdNote');
    afterMove(res);
  } else {
    const res = game.setValue(selected, d, { useAllValues: !prefs.showMistakes });
    if (res.ok) hinted.delete(selected);
    if (res.ok) audio.play(res.correct || !prefs.showMistakes ? 'ink' : 'wrong');
    if (res.ok) revealWrong = false;
    afterMove(res);
  }
  render();
}

function erase() {
  if (selected < 0) return;
  const res = game.erase(selected);
  if (res.ok) {
    hinted.delete(selected);
    audio.play('erase');
  }
  afterMove(res);
  render();
}

function undo(forward = false) {
  const res = forward === true ? game.redo() : game.undo();
  if (res.ok) hinted.delete(res.index);
  if (res.ok) {
    audio.play(forward === true ? 'redo' : 'undo');
    if (res.index >= 0) selected = res.index;
  }
  afterMove(res);
  render();
}

function hint() {
  if (game.status !== 'playing') return;
  const label = els.hint.querySelector('small');
  if (!advice) {
    const logical = !game.conflicts().size && nextStep(game.values);
    if (logical && logical.d === game.solution[logical.i]) advice = logical;
    else {
      const i = game.values.findIndex((v,j) => v !== game.solution[j]);
      if (i < 0) return;
      advice = { i, unit: game.values.map((_,j) => j).filter(j => rowOf(j) === rowOf(i)),
        name: 'Answer reveal', why: 'No verified deduction found. Apply will reveal the answer at R' + (rowOf(i)+1) + 'C' + (colOf(i)+1) + '.' };
    }
    advice.stage = 1;
    coach.hidden = false;
    coach.querySelector('span').textContent = advice.name + ' · Study the outline, then tap Explain.';
    label.textContent = 'Explain';
    fit();
    return render();
  }
  if (advice.stage === 1) {
    advice.stage++;
    coach.querySelector('span').textContent = advice.why;
    coach.scrollTop = 0;
    label.textContent = 'Apply';
    fit();
    return render();
  }
  const res = game.hint(advice.i);
  if (!res.ok) return;
  hinted.add(res.index);
  selected = res.index;
  audio.play('hint');
  afterMove(res);
  render();
}

function autoNotes() {
  const res = game.autoNotes({ useAllValues: !prefs.showMistakes });
  if (res.ok) audio.play('twist');
  afterMove(res);
  render();
}

function lose() {
  stopTimer();
  audio.play('lose');
  recordAbandon();
  saveProgress(true);
}

function win() {
  stopTimer();
  audio.play('win');
  recordWin();
  saveProgress(true);
  if (daily && !daily.finished && !daily.existing) {
    const t = fmtTime(game.elapsed);
    const label = DIFFICULTIES[game.difficulty].label;
    finishDaily(daily, {
      won: true,
      score: Math.max(100, 5000 - game.elapsed - game.mistakes * 60 - game.hintsUsed * 120),
      headline: `Solved in ${t}`,
      summary: `${label} · ${t} · ${game.mistakes} mistake${game.mistakes === 1 ? '' : 's'} · ${game.hintsUsed} hint${game.hintsUsed === 1 ? '' : 's'}`,
      grid: `${'⭐'.repeat(['easy', 'medium', 'hard', 'expert'].indexOf(game.difficulty) + 1)} ${game.mistakes === 0 && game.hintsUsed === 0 ? '✨ clean solve' : ''}`.trim(),
    }, { onFreePlay: returnToFree });
  }
}

// ---------- Timer ----------
function tick() {
  if (!game || game.status !== 'playing' || document.visibilityState === 'hidden') return;
  if (document.querySelector('.shell-modal-backdrop.is-open')) return;
  game.elapsed += 1;
  els.time.textContent = fmtTime(game.elapsed);
  saveProgress();
}

function startTimer() {
  stopTimer();
  timer = window.setInterval(tick, 1000);
}

function stopTimer() {
  window.clearInterval(timer);
  timer = 0;
}

// ---------- Puzzles ----------
function returnToFree() {
  if (!daily) return;
  saveProgress(true);
  daily = null;
  leaveDailyUrl();
  resumeOrNew();
}

function generate(difficulty) {
  stopTimer();
  game = null;
  els.app.inert = true;
  els.app.setAttribute('aria-busy', 'true');
  els.diffLabel.textContent = 'Generating…';
  let worker;
  const ready = (p) => {
    worker?.terminate();
    game = new SudokuGame({ ...p, mistakeLimit: newLimit() });
    hinted = new Set();
    els.app.inert = false;
    els.app.removeAttribute('aria-busy');
    showPuzzle();
  };
  const fallback = () => ready(generatePuzzle(difficulty, daily?.rng ?? Math.random));
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => ready(data);
    worker.onerror = fallback;
    worker.postMessage({ difficulty, date: daily?.key });
  } catch {
    fallback();
  }
}

function showPuzzle() {
  dismiss();
  selected = -1;
  highlightDigit = 0;
  revealWrong = false;
  notesMode = false;
  saveProgress(true);
  if (game.status === 'playing') startTimer();
  render();
  fit();
  if (daily && game.status === 'won' && !daily.existing) win();
}

function newPuzzle(difficulty, { confirmFirst = false } = {}) {
  if (daily) return;
  if (confirmFirst && hasProgress()) {
    if (!window.confirm('Start a new puzzle? Your current one will be lost.')) return;
    recordAbandon();
  }
  const diff = DIFFICULTIES[difficulty] ? difficulty : 'medium';
  storage.set('sudoku:diff', diff);
  generate(diff);
}

function startDaily() {
  const saved = storage.get('sudoku:daily', null);
  if (saved?.key === daily.key && saved.game) {
    game = restore(saved.game);
    showPuzzle();
  } else generate(dailyDifficulty(daily.key));
}

function resumeOrNew() {
  const saved = storage.get('sudoku:current', null);
  if (saved?.status === 'playing' && saved.puzzle) {
    game = restore(saved);
    showPuzzle();
  } else newPuzzle(storage.get('sudoku:diff', 'medium'));
}

// ---------- Events ----------
els.levels.forEach((btn) => btn.addEventListener('click', () => {
  audio.play('uiClick');
  newPuzzle(btn.dataset.diff, { confirmFirst: true });
}));
els.newBtn.addEventListener('click', () => {
  audio.play('uiClick');
  newPuzzle(daily ? storage.get('sudoku:diff', 'medium') : game.difficulty, { confirmFirst: true });
});
els.again.addEventListener('click', () => {
  if (daily) return;
  audio.play('uiClick');
  if (game.status === 'lost') {
    game = game.restart();
    hinted = new Set();
    selected = -1;
    revealWrong = false;
    saveProgress(true);
    startTimer();
    render();
    return;
  }
  newPuzzle(daily ? storage.get('sudoku:diff', 'medium') : game.difficulty);
});
els.undo.addEventListener('click', undo);
redo.onclick = () => undo(true);
els.erase.addEventListener('click', erase);
els.hint.addEventListener('click', hint);
els.auto.addEventListener('click', autoNotes);
els.notes.addEventListener('click', () => {
  notesMode = !notesMode;
  audio.play('toggle');
  render();
});

window.addEventListener('keydown', (e) => {
  if (!game || e.metaKey || e.altKey) return;
  if (isHelpOpen() || document.querySelector('.shell-modal-backdrop.is-open')) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (e.ctrlKey) {
    if (e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo(e.shiftKey);
    }
    return;
  }
  const digit = /^Digit([1-9])$/.exec(e.code);
  if (digit || /^[1-9]$/.test(e.key)) {
    e.preventDefault();
    const d = digit ? Number(digit[1]) : Number(e.key);
    pressDigit(d, notesMode !== e.shiftKey);
    return;
  }
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (moves[e.key]) {
    e.preventDefault();
    moveSelection(...moves[e.key]);
    return;
  }
  const k = e.key.toLowerCase();
  if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
    e.preventDefault();
    erase();
  } else if (k === 'n') {
    notesMode = !notesMode;
    audio.play('toggle');
    render();
  } else if (k === 'u') {
    undo();
  } else if (k === 'r') {
    undo(true);
  } else if (e.key === 'Escape' && advice) {
    dismiss();
    render();
  } else if (k === 'h' && !e.repeat) {
    hint();
  } else if (e.key === 'Escape' && selected >= 0) {
    selected = -1;
    highlightDigit = 0;
    render();
  }
});

// ---------- Options ----------
const practice = document.getElementById('sd-lessons');
const picker = practice.querySelector('select');
const lessonKey = 'sudoku:lessons';
const solved = { ...storage.get(lessonKey, {}) };
lessons.forEach((_,i) => picker.add(new Option('', i)));

function lessonProgress() {
  const count = lessons.filter((_,i) => solved[i]).length;
  practice.querySelector('h3').textContent = 'Practice deductions · ' + count + '/' + lessons.length;
  lessons.forEach(({name},i) => {
    picker.options[i].textContent = name + ' ' + (i%6+1) + (solved[i] ? ' ✓' : '');
  });
}

picker.onchange = () => {
  const index = picker.selectedIndex;
  const {prompt, cells, square, target, choices, answer, why} = lessons[index];
  practice.querySelector('#sd-question').textContent = prompt;
  const feedback = practice.querySelector('[role=status]');
  feedback.textContent = '';
  const candidates = practice.querySelector('#sd-candidates');
  candidates.classList.toggle('box', Boolean(square));
  candidates.replaceChildren(...(cells || square).map((digits,i) => {
    const cell = document.createElement('span');
    cell.textContent = digits || '·';
    if (square) {
      cell.setAttribute('aria-label', 'Position ' + (Math.floor(i/3)+1) + ', ' + (i%3+1) + ', ' + (digits || 'empty'));
    }
    if (target === i) {
      cell.className = 'target';
      cell.setAttribute('aria-label', 'Target ' + digits.split('').join(' '));
    }
    return cell;
  }));
  practice.querySelector('#sd-answers').replaceChildren(...choices.map(value => {
    const b = document.createElement('button');
    b.textContent = value;
    b.onclick = () => {
      if (answer !== value) {
        feedback.textContent = 'Try again. Each digit must appear exactly once.';
        return;
      }
      feedback.textContent = 'Correct! ' + why;
      audio.play('uiClick');
      solved[index] = true;
      storage.set(lessonKey, solved);
      lessonProgress();
    };
    return b;
  }));
};
practice.querySelector('#sd-next-lesson').onclick = () => {
  picker.selectedIndex = (picker.selectedIndex + 1) % lessons.length;
  picker.onchange();
};
lessonProgress();
picker.selectedIndex = Math.max(0, lessons.findIndex((_,i) => !solved[i]));
picker.onchange();

function renderOptions() {
  els.showMistakes.checked = prefs.showMistakes;
  els.limitSegs.forEach((b) => {
    const on = Number(b.dataset.limit) === prefs.mistakeLimit;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
    b.disabled = !prefs.showMistakes;
  });
}

function closeOptions() {
  if (els.options.hidden) return;
  els.options.classList.remove('is-open');
  window.setTimeout(() => {
    if (!els.options.classList.contains('is-open')) els.options.hidden = true;
  }, 170);
  els.optionsBtn.focus();
}

els.optionsBtn.addEventListener('click', () => {
  audio.play('uiClick');
  renderOptions();
  els.options.hidden = false;
  requestAnimationFrame(() => {
    els.options.classList.add('is-open');
    els.optionsClose.focus();
  });
});
els.optionsClose.addEventListener('click', closeOptions);
els.options.addEventListener('click', (e) => {
  if (e.target === els.options) closeOptions();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.options.hidden) {
    e.preventDefault();
    e.stopPropagation();
    closeOptions();
  }
}, true);
els.showMistakes.addEventListener('change', () => {
  prefs.showMistakes = els.showMistakes.checked;
  if (game && !prefs.showMistakes) {
    game.mistakeLimit = 0;
    revealWrong = false;
    saveProgress(true);
  }
  audio.play('toggle');
  renderOptions();
  render();
});
els.limitSegs.forEach((b) => b.addEventListener('click', () => {
  prefs.mistakeLimit = Number(b.dataset.limit);
  audio.play('toggle');
  renderOptions();
}));

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveProgress(true);
});
window.addEventListener('pagehide', () => saveProgress(true));

let fitTimer = 0;
window.addEventListener('layoutchange', () => {
  window.clearTimeout(fitTimer);
  fitTimer = window.setTimeout(fit, 60);
});
window.addEventListener('classic5in1:settings', () => requestAnimationFrame(fit));

// ---------- Boot ----------
buildBoard();
buildPad();
if (daily && !daily.existing) {
  startDaily();
} else if (daily) {
  const session = daily;
  daily = null;
  leaveDailyUrl();
  resumeOrNew();
  showDailyDialog(session, { onFreePlay: () => {} });
} else {
  resumeOrNew();
}
fit();
requestAnimationFrame(fit);
