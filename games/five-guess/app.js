import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';
import { shareText } from '../../shared/share.js';
import { showToast } from '../../shared/toast.js';
import { FiveGuessGame, ENDGAMES, startEndgame, dailyAnswer, ANSWER_LIST, tourProgress, tourAnswer, WORD_LENGTH, MAX_GUESSES } from './engine.js';

const GAME_ID = 'five-guess';

const HELP_HTML = `
  <h3>How to Play</h3>
  <p>Find the hidden <strong>5-letter word</strong> in <strong>6 guesses</strong>. Every guess must be a real word.</p>
  <ul>
    <li><span class="fg-help-tile is-hit">B</span> <strong>Blue:</strong> right letter in the right spot.</li>
    <li><span class="fg-help-tile is-near">O</span> <strong>Orange with a dot:</strong> the word has this letter, in another spot.</li>
    <li><span class="fg-help-tile is-miss">X</span> <strong>Grey:</strong> the letter isn't in the word (or not that many times).</li>
    <li><strong>Endgames</strong> — In free play open Review to try 36 deduction stages. Read the first four rows and solve in two guesses. A miss lets you retry. New word becomes Back to return to free play.</li>
    <li><strong>Word tour</strong> — Solve three different free-play words per stage. Each win adds a word, even in Strict practice. Open Review to see your collection. Misses can turn up again.</li>
    <li><strong>Hard mode:</strong> letters you've found must be used in every later guess, and blue letters stay where they are. Switch it on before your first guess.</li>
    <li><strong>New word:</strong> starting a new word part-way through counts as a loss for your streak.</li>
    <li><strong>Daily:</strong> open <em>Daily</em> from the menu for one shared word a day. Your progress is saved, so reloading the page won't give you a fresh start.</li>
  </ul>
  <h3>Keyboard</h3>
  <ul>
    <li><kbd>A</kbd>–<kbd>Z</kbd> type, <kbd>Backspace</kbd> delete, <kbd>Enter</kbd> guess</li>
    <li><kbd>Enter</kbd> after a round starts the next word</li>
  </ul>
`;

const shell = initGameShell({
  id: GAME_ID,
  title: 'Five Guess',
  subtitle: 'Word Deduction',
  accent: '#a78bfa',
  helpHtml: HELP_HTML,
});

let daily = createDailySession(GAME_ID, 'Five Guess');

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['_', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', '_'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];
const MARK_WORDS = { hit: 'right spot', near: 'in the word, wrong spot', miss: 'not in the word' };

const els = {
  app: document.getElementById('fg-app'),
  hard: document.getElementById('fg-hard'),
  newBtn: document.getElementById('fg-new'),
  streak: document.getElementById('fg-streak'),
  best: document.getElementById('fg-best'),
  rate: document.getElementById('fg-rate'),
  boardWrap: document.getElementById('fg-board-wrap'),
  board: document.getElementById('fg-board'),
  message: document.getElementById('fg-message'),
  result: document.getElementById('fg-result'),
  resultTitle: document.getElementById('fg-result-title'),
  resultSub: document.getElementById('fg-result-sub'),
  next: document.getElementById('fg-next'),
  share: document.getElementById('fg-share'),
  dist: document.getElementById('fg-dist'),
  keyboard: document.getElementById('fg-keyboard'),
};

let game = null;
const savedTour = storage.get('five-guess:tour', []);
const collected = new Set(Array.isArray(savedTour) ? savedTour : []);
const answers = new Set(ANSWER_LIST);
for (const w of collected) if (!answers.has(w)) collected.delete(w);

const endgameKey = 'five-guess:endgames';
const endgameButton = document.getElementById('fg-endgame');
let exercise = null;
let parked = null;
function endgameCount() {
  const n = storage.get(endgameKey, 0);
  return Number.isInteger(n) && n >= 0 && n <= ENDGAMES.length ? n : 0;
}
function beginExercise(index) {
  if (daily || busy) return;
  if (!parked) parked = {game, typed};
  exercise = index;
  game = startEndgame(index);
  typed = '';
  review.close();
  renderAll();
  say(`Endgame ${index+1}/${ENDGAMES.length} · Two tries`, 0);
}
function exitExercise() {
  ({game, typed} = parked);
  parked = exercise = null;
  say('', 0);
  renderAll();
}
endgameButton.onclick = () => beginExercise(endgameCount() % ENDGAMES.length);

function showTour() {
  const { stage, stages, count, total, filled, goal } = tourProgress(collected);
  const label = count === total ? 'Tour complete' : `Stage ${stage} of ${stages}`;
  document.getElementById('fg-tour').textContent = `${label} · ${count} / ${total} words`;
  document.getElementById('fg-progress').max = goal;
  document.getElementById('fg-progress').value = filled;
}
const strict = document.getElementById('fg-strict');
const review = document.getElementById('fg-analysis');
document.getElementById('fg-review').onclick = () => {
  if (busy) return;
  showTour();
  document.getElementById('fg-endgame-panel').hidden = Boolean(daily || parked);
  const cleared = endgameCount();
  endgameButton.textContent = cleared === ENDGAMES.length ? 'All solved · Replay' :
    `Play endgame ${cleared + 1} / ${ENDGAMES.length}`;
  review.querySelector('div').replaceChildren(...game.review().map(text=>{
    const p=document.createElement('p'); p.textContent=text; return p;
  }));
  review.showModal();
};
strict.onclick = () => {
  if (daily || busy || game.guesses.length) return;
  game.strict=!game.strict;
  if (game.strict) game.hardMode=false;
  storage.set('five-guess:strict',game.strict);
  storage.set('five-guess:hard',game.hardMode);
  say(game.strict?'Every guess must fit all earlier marks':'Strict off');
  saveProgress();
  renderAll();
};
let typed = '';
let busy = false; // true while a guess is being revealed
let messageTimer = 0;
const keyButtons = new Map();
let rowEls = [];

const reduceMotion = () =>
  document.documentElement.hasAttribute('data-reduce-motion') ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------- Saved state ----------
function getStats() {
  return storage.getGameStats(GAME_ID);
}

function saveProgress() {
  if (parked) return;
  if (!game) return;
  if (daily) storage.set('five-guess:daily', { key: daily.key, game: game.toJSON() });
  else storage.set('five-guess:current', { ...game.toJSON(), updated:Date.now() });
}

function loadSaved(key) {
  const saved = storage.get(key, null);
  return saved && typeof saved === 'object' ? saved : null;
}

function recordRound(won) {
  const prev = getStats();
  if (game.strict) {
    const record=prev.extra.strict || {played:0,wins:0};
    storage.updateGameStats(GAME_ID,{extra:{strict:{played:record.played+1,wins:record.wins+Number(won)}}});
    return;
  }
  const dist = Array.isArray(prev.extra.dist) ? [...prev.extra.dist] : [0, 0, 0, 0, 0, 0];
  while (dist.length < MAX_GUESSES) dist.push(0);
  if (won) dist[game.guesses.length - 1] += 1;
  const streak = won ? (Number(prev.extra.streak) || 0) + 1 : 0;
  storage.updateGameStats(GAME_ID, {
    gamesPlayed: (prev.gamesPlayed || 0) + 1,
    gamesWon: (prev.gamesWon || 0) + (won ? 1 : 0),
    bestStreak: streak,
    highScore: won ? (MAX_GUESSES + 1 - game.guesses.length) * 100 : 0,
    extra: {
      dist,
      streak,
      hardWins: (Number(prev.extra.hardWins) || 0) + (won && game.hardMode ? 1 : 0),
    },
  });
}

// ---------- Building ----------
function buildBoard() {
  els.board.innerHTML = '';
  rowEls = [];
  for (let r = 0; r < MAX_GUESSES; r++) {
    const row = document.createElement('div');
    row.className = 'fg-row';
    row.setAttribute('role', 'row');
    const tiles = [];
    for (let c = 0; c < WORD_LENGTH; c++) {
      const tile = document.createElement('div');
      tile.className = 'fg-tile';
      tile.setAttribute('role', 'gridcell');
      row.appendChild(tile);
      tiles.push(tile);
    }
    els.board.appendChild(row);
    rowEls.push({ row, tiles });
  }
}

function buildKeyboard() {
  els.keyboard.innerHTML = '';
  for (const keys of KEY_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'fg-kb-row';
    for (const k of keys) {
      if (k === '_') {
        const spacer = document.createElement('span');
        spacer.className = 'fg-kb-spacer';
        rowEl.appendChild(spacer);
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fg-key';
      if (k === 'ENTER' || k === 'BACK') {
        btn.classList.add('is-wide');
        btn.textContent = k === 'ENTER' ? 'ENTER' : '⌫';
        btn.setAttribute('aria-label', k === 'ENTER' ? 'Enter guess' : 'Delete letter');
      } else {
        btn.textContent = k;
        btn.setAttribute('aria-label', k);
        keyButtons.set(k, btn);
      }
      btn.addEventListener('click', () => {
        if (k === 'ENTER') submit();
        else if (k === 'BACK') backspace();
        else typeLetter(k);
        btn.blur();
      });
      rowEl.appendChild(btn);
    }
    els.keyboard.appendChild(rowEl);
  }
}

// ---------- Sizing ----------
function fit() {
  const root = document.documentElement;
  const contentH = els.app.clientHeight;
  const landscape = root.dataset.layout === 'short-landscape';
  const keyH = landscape ? Math.max(34, Math.min(48, Math.floor((contentH - 70) / 5))) : contentH < 560 ? 42 : contentH < 680 ? 48 : 54;
  els.app.style.setProperty('--fg-key-h', `${keyH}px`);
  const wrap = els.boardWrap;
  const availH = wrap.clientHeight - (els.message.offsetHeight + 8);
  const availW = wrap.clientWidth;
  const tile = Math.floor(Math.max(26, Math.min(64, availH / 6.5, availW / 5.5)));
  els.app.style.setProperty('--fg-tile', `${tile}px`);
}

// ---------- Rendering ----------
function renderStats() {
  const s = getStats();
  if (game.strict) {
    const {played=0,wins=0}=s.extra.strict||{};
    els.streak.textContent='—';
    els.best.textContent='—';
    els.rate.textContent=played ? Math.round(100*wins/played)+'%' : '—';
    return;
  }
  els.streak.textContent = String(Number(s.extra.streak) || 0);
  els.best.textContent = String(s.bestStreak || 0);
  els.rate.textContent = s.gamesPlayed ? `${Math.round((s.gamesWon / s.gamesPlayed) * 100)}%` : '—';
}

function paintRow(r, word, marks, { animate = false } = {}) {
  const { tiles } = rowEls[r];
  for (let c = 0; c < WORD_LENGTH; c++) {
    const tile = tiles[c];
    const ch = word[c] || '';
    tile.textContent = ch;
    tile.className = 'fg-tile';
    if (ch) tile.classList.add('is-filled');
    if (marks) {
      tile.classList.add(`is-${marks[c]}`);
      if (!animate) tile.classList.add('no-anim');
      tile.style.setProperty('--fg-delay', animate ? `${c * 260}ms` : '0ms');
      tile.setAttribute('aria-label', `${ch}, ${MARK_WORDS[marks[c]]}`);
    } else {
      tile.setAttribute('aria-label', ch ? ch : 'empty');
    }
  }
}

function renderKeyboard() {
  const states = game.letterStates();
  for (const [letter, btn] of keyButtons) {
    btn.classList.remove('is-hit', 'is-near', 'is-miss');
    const st = states[letter];
    if (st) btn.classList.add(`is-${st}`);
    btn.setAttribute('aria-label', st ? `${letter}, ${MARK_WORDS[st]}` : letter);
  }
}

function renderResult() {
  const over = game.status !== 'playing';
  els.result.hidden = !over;
  els.newBtn.textContent = parked ? 'Back' : 'New word';
  els.newBtn.disabled = Boolean(daily) && !over;
  strict.hidden=Boolean(daily);
  strict.disabled=busy || game.guesses.length>0;
  strict.setAttribute('aria-pressed',String(game.strict));
  els.hard.disabled = game.guesses.length > 0 || busy;
  els.hard.setAttribute('aria-pressed', String(game.hardMode));
  if (!over) return;
  const won = game.status === 'won';
  els.result.classList.toggle('is-win', won);
  els.result.classList.toggle('is-loss', !won);
  const n = game.guesses.length;
  if (parked) {
    els.resultTitle.textContent = won ? 'Deduction complete!' : 'Try again';
    els.resultSub.textContent = won ? `Solved in ${n - 4} of 2` : 'Review all four clues.';
    els.dist.hidden = els.share.hidden = true;
    els.next.textContent = won ? (exercise+1 === ENDGAMES.length ? 'Finish' : 'Next stage') : 'Retry';
    return;
  }
  els.resultTitle.textContent = won
    ? ['Genius!', 'Brilliant!', 'Great!', 'Nice!', 'Solid!', 'Phew!'][n - 1]
    : `The word was ${game.answer}`;
  els.resultSub.textContent = won ? `Solved in ${n}/${MAX_GUESSES}${game.hardMode ? ' on hard mode' : ''}.` : 'Out of guesses. Try another word.';
  els.next.textContent = daily ? 'Free play' : 'Next word';
  // The daily has its own result dialog with sharing; free play shares here
  els.share.hidden = Boolean(daily);
  if (game.strict) {
    els.dist.hidden=true;
    els.resultSub.textContent+=' Strict practice · Separate record';
  } else renderDist(won ? n : 0);
}

/** Small column chart of how many guesses past wins took. */
function renderDist(now) {
  const dist = getStats().extra.dist;
  const counts = Array.from({ length: MAX_GUESSES }, (_, i) => Number(Array.isArray(dist) && dist[i]) || 0);
  const top = Math.max(...counts);
  els.dist.hidden = top === 0;
  els.dist.replaceChildren();
  if (!top) return;
  els.dist.setAttribute('aria-label', `Past wins by guesses: ${counts.map((c, i) => `${i + 1}: ${c}`).join(', ')}`);
  counts.forEach((c, i) => {
    const col = document.createElement('div');
    col.className = 'fg-dist-col';
    col.classList.toggle('is-now', i + 1 === now);
    col.title = `${c} win${c === 1 ? '' : 's'} in ${i + 1}`;
    const bar = document.createElement('div');
    bar.className = 'fg-dist-bar';
    bar.style.height = `${Math.round((c / top) * 30)}px`;
    bar.style.animationDelay = `${i * 40}ms`;
    const label = document.createElement('span');
    label.textContent = String(i + 1);
    col.append(bar, label);
    els.dist.appendChild(col);
  });
}

const SITE_URL = new URL('../../', import.meta.url).href;

async function shareFree() {
  const won = game.status === 'won';
  const text = [
    `Classic Arcade · Five Guess${game.hardMode ? ' (hard mode)' : ''}`,
    `${won ? '✅' : '❌'} ${won ? game.guesses.length : 'X'}/${MAX_GUESSES}`,
    game.shareGrid(),
    SITE_URL,
  ].join('\n');
  const how = await shareText(text);
  if (how === 'copied') showToast('Result copied', { icon: '📋', detail: 'Paste it anywhere to share.' });
  else if (how === 'failed') showToast('Could not copy', { icon: '⚠️', detail: 'Your browser blocked the clipboard.' });
}

function renderAll() {
  for (let r = 0; r < MAX_GUESSES; r++) {
    rowEls[r].row.classList.remove('is-win', 'is-shake');
    const g = game.guesses[r];
    if (g) paintRow(r, g.word, g.marks);
    else if (r === game.guesses.length && game.status === 'playing') paintRow(r, typed, null);
    else paintRow(r, '', null);
  }
  renderKeyboard();
  renderResult();
  renderStats();
  shell.setStatusText(parked ? 'Endgame ' + (exercise+1) : daily ? dailyLabel(daily) : game.strict ? 'Strict practice' : game.hardMode ? 'Hard mode' : '');
}

function say(text, ms = 1600) {
  window.clearTimeout(messageTimer);
  els.message.textContent = text;
  if (ms) messageTimer = window.setTimeout(() => { els.message.textContent = ''; }, ms);
}

function shake(r) {
  const row = rowEls[r].row;
  row.classList.remove('is-shake');
  void row.offsetWidth;
  row.classList.add('is-shake');
}

// ---------- Input ----------
function typeLetter(letter) {
  if (busy || game.status !== 'playing' || typed.length >= WORD_LENGTH) return;
  typed += letter;
  audio.play('tileTap');
  paintRow(game.guesses.length, typed, null);
}

function backspace() {
  if (busy || game.status !== 'playing' || !typed) return;
  audio.play('erase');
  typed = typed.slice(0, -1);
  paintRow(game.guesses.length, typed, null);
}

function submit() {
  if (busy) return;
  if (game.status !== 'playing') {
    nextRound();
    return;
  }
  const row = game.guesses.length;
  const res = game.guess(typed);
  if (!res.ok) {
    audio.play('wrong');
    say(res.error);
    shake(row);
    return;
  }
  typed = '';
  document.getElementById('fg-announce').textContent = 'Row '+(row+1)+' '+game.guesses[row].word.split('').map((c,i)=>c+' '+MARK_WORDS[res.marks[i]]).join(', ');
  saveProgress();
  const animate = !reduceMotion();
  paintRow(row, game.guesses[row].word, res.marks, { animate });
  busy = true;
  els.hard.disabled = strict.disabled = true;
  // A reload during the reveal must not discard a free-play win.
  if (parked && res.status === 'won') storage.set(endgameKey, Math.max(endgameCount(),exercise+1));
  const progress = !parked && !daily && res.status !== 'playing' ? recordFreeResult(res.status === 'won') : '';
  const delay = animate ? WORD_LENGTH * 260 + 200 : 0;
  if (animate) {
    for (let c = 0; c < WORD_LENGTH; c++) window.setTimeout(() => audio.play('fgFlip', { mark: res.marks[c] }), c * 260 + 180);
  }
  function finishReveal() {
    busy = false;
    renderKeyboard();
    if (res.status === 'won') {
      audio.play('fgWin');
      if (animate) {
        rowEls[row].row.classList.add('is-win');
        rowEls[row].tiles.forEach((t, c) => {
          t.classList.remove('is-hit');
          t.style.setProperty('--fg-delay', `${c * 90}ms`);
          void t.offsetWidth;
          t.classList.add('is-hit');
        });
      }
      endRound(true, progress);
    } else if (res.status === 'lost') {
      audio.play('lose');
      endRound(false);
    } else {
      // With motion off there were no tile flips, so give one summary sound
      if (!animate) audio.play(res.marks.some((m) => m !== 'miss') ? 'correct' : 'tileTap');
      paintRow(game.guesses.length, '', null);
    }
    if (parked) say(res.status === 'playing' ? 'One try left' : '', 0);
    renderResult();
  }
  if (animate) window.setTimeout(finishReveal, delay);
  else finishReveal();
}

function recordFreeResult(won) {
  recordRound(won);
  if (won && !collected.has(game.answer)) {
    collected.add(game.answer);
    storage.set('five-guess:tour', [...collected]);
    const { count, total, stage, filled, goal } = tourProgress(collected);
    if (count === total) return 'Word tour complete!';
    return filled ? `Stage ${stage} · ${filled}/${goal} solved` : `Stage ${stage - 1} complete!`;
  }
  return '';
}

function endRound(won, progress) {
  if (progress) say(progress, 0);
  if (daily) recordRound(won);
  renderStats();
  if (daily && !daily.finished && !daily.existing) {
    const n = game.guesses.length;
    finishDaily(daily, {
      won,
      score: won ? (MAX_GUESSES + 1 - n) * 100 : 0,
      headline: won ? `Solved in ${n}/${MAX_GUESSES}` : `The word was ${game.answer}`,
      summary: `${won ? n : 'X'}/${MAX_GUESSES}${game.hardMode ? ' · hard mode' : ''}`,
      grid: game.shareGrid(),
    }, { onFreePlay: () => startFree({ restore: true }) });
  }
}

// ---------- Rounds ----------
function startFree({ restore = false } = {}) {
  if (daily) {
    daily = null;
    leaveDailyUrl();
  }
  const hardMode = storage.get('five-guess:hard', false) === true;
  const saved = restore ? loadSaved('five-guess:current') : null;
  if (saved && saved.status === 'playing' && saved.answer) {
    game = FiveGuessGame.fromJSON(saved);
  } else {
    const recent = storage.get('five-guess:recent', []);
    const answer = tourAnswer(collected, Array.isArray(recent) ? recent : []);
    storage.set('five-guess:recent', [answer, ...(Array.isArray(recent) ? recent : [])].slice(0, 50));
    game = new FiveGuessGame({ answer, hardMode, strict:storage.get('five-guess:strict',false) });
    saveProgress();
  }
  typed = '';
  say('', 0);
  renderAll();
}

function startDaily() {
  const saved = loadSaved('five-guess:daily');
  if (saved && saved.key === daily.key && saved.game) {
    game = FiveGuessGame.fromJSON(saved.game);
  } else {
    game = new FiveGuessGame({ answer: dailyAnswer(daily.number), hardMode: storage.get('five-guess:hard', false) === true });
    saveProgress();
  }
  typed = '';
  renderAll();
  // Finished earlier today but the result never got recorded (e.g. tab closed mid-reveal)
  if (game.status !== 'playing' && !daily.existing) endRound(game.status === 'won');
}

function nextRound() {
  if (busy || daily?.finished) return;
  audio.play('uiClick');
  if (parked) {
    const next = exercise + Number(game.status === 'won');
    if (next === ENDGAMES.length) exitExercise();
    else beginExercise(next);
  } else startFree({ restore: Boolean(daily) });
}

els.next.addEventListener('click', nextRound);
els.share.addEventListener('click', () => {
  audio.play('uiClick');
  shareFree();
});
els.newBtn.addEventListener('click', () => {
  if (busy || daily?.finished || els.newBtn.disabled) return;
  if (parked) return exitExercise();
  if (game.status === 'playing' && game.guesses.length > 0 && !daily) {
    // Abandoning a started word counts as a loss so the streak stays honest
    recordRound(false);
  }
  nextRound();
});

els.hard.addEventListener('click', () => {
  if (els.hard.disabled) return;
  audio.play('toggle');
  const on = !game.hardMode;
  if (on) {game.strict=false;storage.set('five-guess:strict',false);}
  storage.set('five-guess:hard', on);
  if (game.status === 'playing' && game.guesses.length === 0) {
    game.hardMode = on;
    saveProgress();
  }
  say(on ? 'Hard mode on: reuse every letter you find' : 'Hard mode off');
  renderAll();
});

window.addEventListener('keydown', (e) => {
  if (review.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (isHelpOpen()) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (/^[a-zA-Z]$/.test(e.key)) {
    e.preventDefault();
    typeLetter(e.key.toUpperCase());
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    backspace();
  } else if (e.key === 'Enter') {
    // Let Enter activate a focused button normally (e.g. "Next word")
    if (!typed && t?.tagName === 'BUTTON' && !t.classList.contains('fg-key')) return;
    e.preventDefault();
    submit();
  }
});

let fitTimer = 0;
window.addEventListener('layoutchange', () => {
  window.clearTimeout(fitTimer);
  fitTimer = window.setTimeout(fit, 60);
});
window.addEventListener('classic5in1:settings', () => requestAnimationFrame(fit));

// ---------- Boot ----------
buildBoard();
buildKeyboard();
if (daily && !daily.existing) {
  startDaily();
} else if (daily) {
  const session = daily;
  startFree({ restore: true });
  showDailyDialog(session, { onFreePlay: () => {} });
} else {
  startFree({ restore: true });
}
fit();
requestAnimationFrame(fit);
