import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell } from '../../shared/shell.js';
import { CATEGORIES, pickDailyWord } from './words.js';
import { HangmanEngine, MAX_STRIKES, STRIKE_PARTS, RESCUE_COUNT, rescueProgress } from './engine.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';
import { blocks } from '../../shared/share.js';

const GAME_ID = 'hangman';

const QWERTY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const HELP_HTML = `
  <h3>How to Play</h3>
  <p>Guess the hidden word one letter at a time before all <strong>6 strikes</strong> are drawn on the chalkboard.</p>
  <ul>
    <li><strong>6 Strikes:</strong> Head → Torso → Left Arm → Right Arm → Left Leg → Right Leg.</li>
    <li><strong>Hints:</strong> Tap <strong>Hint</strong> to reveal one unguessed letter (up to 2 per word, -25 pts each).</li>
    <li><strong>Rescue:</strong> Clear four words in each location with six shared lives and no hints. Each solve restores one life. Lose the last life and retry that location. Progress saves automatically.</li>
    <li>Choose Category ladder to clear a word from each category in order. Completed stages are saved. A loss resets the climb. Solve risks two strikes on a wrong word. Two players alternate setting words, with the first to three taking the match.</li>
    <li><strong>Daily:</strong> Open <em>Daily</em> from the menu for one shared word a day (medium difficulty). Share your result and keep your streak going.</li>
    <li><strong>2-Player Pass &amp; Play:</strong> Switch to <em>2-Player</em>, enter a secret word (masked by default) and an optional clue, then hand the device to Player 2.</li>
  </ul>
  <h3>Keyboard Shortcuts</h3>
  <ul>
    <li><kbd>A</kbd>–<kbd>Z</kbd> Guess a letter</li>
    <li><kbd>?</kbd> Use a hint</li>
    <li><kbd>Enter</kbd> Start next word after a round ends</li>
  </ul>
`;

// Initialize shared shell HUD
const shell = initGameShell({
  id: GAME_ID,
  title: 'Hangman',
  subtitle: 'Classic Word Guess',
  accent: '#38bdf8',
  helpHtml: HELP_HTML,
});

// Opened as ?daily: today's shared word
let daily = createDailySession(GAME_ID, 'Hangman');

// Hydrate saved stats
const savedStats = storage.getGameStats(GAME_ID);
const soloEngine = new HangmanEngine({
  bestStreak: savedStats.bestStreak || 0,
  highScore: savedStats.highScore || 0,
});

let engine = soloEngine;
const rescueEngine = new HangmanEngine();
const rescueKey = 'hangman:rescue';
const rescueOption = new Option('Rescue', 'rescue');
let rescueStage = 0;
function readRescue() {
  const p = storage.get(rescueKey);
  return Number.isInteger(p?.stage) && p.stage >= 0 && p.stage <= RESCUE_COUNT
    && Number.isInteger(p.strikes) && p.strikes >= 0 && p.strikes < MAX_STRIKES
    ? p : {stage: 0, strikes: 0};
}
function labelRescue({stage}) {
  rescueOption.textContent = `Rescue · ${stage}/${RESCUE_COUNT}`;
}
function saveRescue() {
  const progress = rescueProgress(rescueStage, engine.strikes, engine.status);
  if (engine.status === 'playing') {
    progress.letters = [...engine.guessedLetters].join('');
    progress.bets = [...engine.bets];
  }
  storage.set(rescueKey, progress);
  labelRescue(progress);
}
const pass = document.getElementById('hm-pass');
const bet = document.getElementById('hm-bet');
let scores=[0,0], setter=0, step=0;
const ladder = CATEGORIES.filter(c=>c.id!=='all');
function savedStep() {
  const count = storage.getGameStats(GAME_ID).extra.ladderStep;
  return Number.isInteger(count) && count > 0 && count < ladder.length ? count : 0;
}
function ladderLabel() {
  const count = savedStep();
  return count ? `Resume ladder · ${count}/${ladder.length} cleared` : `Category ladder · ${ladder.length} stages`;
}
const matchOver = () => scores.includes(3);
function handoff(text) {
  pass.querySelector('h2').textContent=text;
  pass.showModal();
}
pass.oncancel=e=>e.preventDefault();
bet.onclick=()=>{
  const value=window.prompt('Guess the whole word. A miss costs two strikes.');
  const result=engine.bet(value);
  if (!result.accepted) return;
  if (engine.status!=='playing') persistRoundResult(result.correct);
  else if (engine === rescueEngine) saveRescue();
  audio.play(result.correct ? 'win' : engine.status === 'lost' ? 'lose' : 'chalkWrong');
  if (!result.correct) triggerBoardShake();
  render();
};

// DOM references
const els = {
  modeSolo: document.getElementById('hm-mode-solo'),
  mode2p: document.getElementById('hm-mode-2p'),
  soloControls: document.getElementById('hm-solo-controls'),
  categorySelect: document.getElementById('hm-category'),
  diffButtons: [...document.querySelectorAll('.hm-diff-btn')],
  newWordBtn: document.getElementById('hm-new-word-btn'),

  score: document.getElementById('hm-score'),
  streak: document.getElementById('hm-streak'),
  bestStreak: document.getElementById('hm-best-streak'),

  twoPlayerPanel: document.getElementById('hm-two-player-panel'),
  p1Form: document.getElementById('hm-p1-form'),
  p1Word: document.getElementById('hm-p1-word'),
  p1ToggleVis: document.getElementById('hm-p1-toggle-vis'),
  p1Clue: document.getElementById('hm-p1-clue'),
  p1Error: document.getElementById('hm-p1-error'),
  p1Cancel: document.getElementById('hm-p1-cancel'),

  playArea: document.getElementById('hm-play-area'),
  stage: document.getElementById('hm-stage'),
  displayCategory: document.getElementById('hm-display-category'),
  displayDiff: document.getElementById('hm-display-diff'),
  livesText: document.getElementById('hm-lives-text'),
  livesDots: document.getElementById('hm-lives-dots'),
  word: document.getElementById('hm-word'),
  wrongLetters: document.getElementById('hm-wrong-letters'),

  actionRow: document.getElementById('hm-action-row'),
  hintBtn: document.getElementById('hm-hint-btn'),
  hintLabel: document.getElementById('hm-hint-label'),
  new2pBtn: document.getElementById('hm-2p-new-btn'),

  resultBanner: document.getElementById('hm-result-banner'),
  resultTitle: document.getElementById('hm-result-title'),
  resultSub: document.getElementById('hm-result-sub'),
  nextBtn: document.getElementById('hm-next-btn'),

  keyboard: document.getElementById('hm-keyboard'),
  svgParts: new Map(
    STRIKE_PARTS.map((part) => [
      part,
      document.querySelector(`.hm-part[data-part="${part}"]`),
    ])
  ),
};

const keyButtons = new Map();

function initUI() {
  // Populate categories
  els.categorySelect.innerHTML = '';
  for (const cat of CATEGORIES) {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.label;
    els.categorySelect.appendChild(opt);
  }

  els.categorySelect.add(new Option(ladderLabel(),'ladder'));
  labelRescue(readRescue());
  els.categorySelect.add(rescueOption);

  // Build 6 life indicator dots
  els.livesDots.innerHTML = '';
  for (let i = 0; i < MAX_STRIKES; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'hm-life-dot';
    els.livesDots.appendChild(dot);
  }

  // Build QWERTY keyboard
  els.keyboard.innerHTML = '';
  for (const row of QWERTY_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'hm-kb-row';
    for (const letter of row) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hm-key';
      btn.textContent = letter;
      btn.dataset.letter = letter;
      btn.setAttribute('aria-label', `Guess letter ${letter}`);
      btn.addEventListener('click', () => handleGuess(letter));
      rowEl.appendChild(btn);
      keyButtons.set(letter, btn);
    }
    els.keyboard.appendChild(rowEl);
  }
}

function persistRoundResult(won) {
  if (engine === rescueEngine) return saveRescue();
  if (engine.mode==='two-player') {
    scores[won ? 1-setter : setter]++;
    return;
  }
  const climbing = !daily && els.categorySelect.value==='ladder';
  if (climbing) step=won ? step+1 : 0;
  const prev = storage.getGameStats(GAME_ID);
  const nextHigh = Math.max(prev.highScore || 0, engine.highScore, engine.score);
  const nextBestStreak = Math.max(prev.bestStreak || 0, engine.bestStreak);

  const extra = prev.extra || {};
  const solo = engine.mode !== 'two-player';
  storage.updateGameStats(GAME_ID, {
    highScore: nextHigh,
    gamesPlayed: (prev.gamesPlayed || 0) + 1,
    gamesWon: (prev.gamesWon || 0) + (won ? 1 : 0),
    bestStreak: nextBestStreak,
    extra: {
      ...(climbing ? {
        ladderStep: step % ladder.length,
        laddersWon: (extra.laddersWon || 0) + Number(step === ladder.length),
      } : {}),
      flawlessWins: (extra.flawlessWins || 0) + (won && engine.strikes === 0 && engine.hintsUsed === 0 ? 1 : 0),
      hardWins: (extra.hardWins || 0) + (won && solo && engine.difficulty === 'hard' ? 1 : 0),
    },
  });
  if (climbing) els.categorySelect.querySelector('[value="ladder"]').textContent = ladderLabel();
  if (won || engine.status === 'lost') endDailyIfOver();
}

function endDailyIfOver() {
  if (!daily || daily.finished || daily.existing) return;
  const st = engine.getState();
  const won = st.status === 'won';
  const misses = `${st.strikes}/${MAX_STRIKES} wrong guesses`;
  const hints = st.hintsUsed ? ` · ${st.hintsUsed} hint${st.hintsUsed === 1 ? '' : 's'}` : '';
  finishDaily(daily, {
    won,
    score: won ? st.roundScore : 0,
    headline: won ? 'Solved!' : 'Out of lives',
    summary: misses + hints,
    grid: blocks(st.strikes, MAX_STRIKES, '❌', '⬜'),
  }, { onFreePlay: startSoloRound });
}

function triggerBoardShake() {
  els.stage.classList.remove('is-shake');
  // Force reflow so rapid wrong guesses replay the shake
  void els.stage.offsetWidth;
  els.stage.classList.add('is-shake');
}

function handleGuess(letter) {
  if (!els.twoPlayerPanel.hidden) return;
  const result = engine.guessLetter(letter);
  if (!result.accepted) return;

  if (result.correct) {
    audio.play('chalkWrite');
  } else {
    audio.play('chalkWrong');
    triggerBoardShake();
  }

  if (engine === rescueEngine && result.status === 'playing') saveRescue();
  if (result.status === 'won') {
    audio.play('win');
    persistRoundResult(true);
  } else if (result.status === 'lost') {
    audio.play('lose');
    persistRoundResult(false);
  }

  render();
}

function handleHint() {
  const result = engine.useHint();
  if (!result.ok) return;

  audio.play('hint');

  if (result.status === 'won') {
    audio.play('win');
    persistRoundResult(true);
  }

  render();
}

function startSoloRound() {
  // Any other new word leaves the daily
  if (daily) {
    daily = null;
    leaveDailyUrl();
  }
  els.p1Word.value = els.p1Clue.value = '';
  if (els.categorySelect.value === 'rescue') {
    engine = rescueEngine;
    const saved = readRescue();
    rescueStage = saved.stage % RESCUE_COUNT;
    engine.startRescue({...saved, stage: rescueStage});
    showPlayView('solo');
    render();
    return;
  }
  engine=soloEngine;
  if (step>=ladder.length) step=0;
  showPlayView('solo');
  engine.startSoloRound({
    category: els.categorySelect.value==='ladder' ? ladder[step].id : els.categorySelect.value,
    difficulty: engine.difficulty,
  });
  render();
}

function startDailyRound() {
  showPlayView('solo');
  engine.startSoloRound({ category: 'all', difficulty: 'medium', wordEntry: pickDailyWord(daily.key, daily.rng) });
  render();
}

function showTwoPlayerSetup() {
  if (engine.mode!=='two-player' || matchOver()) {
    scores=[0,0];
    setter=0;
    engine=new HangmanEngine();
  } else if (engine.status!=='playing') setter=1-setter;
  document.querySelector('.hm-setup-title').textContent='Player '+(setter+1)+' · Set a secret';
  document.querySelector('.hm-setup-desc').textContent='Best of five · '+scores.join(' – ')+' · Add a clue if you like. Pass to Player '+(2-setter)+' after submitting.';
  if (daily) {
    daily = null;
    leaveDailyUrl();
  }
  els.modeSolo.classList.remove('is-active');
  els.modeSolo.setAttribute('aria-selected', 'false');
  els.mode2p.classList.add('is-active');
  els.mode2p.setAttribute('aria-selected', 'true');

  els.soloControls.hidden = true;
  els.playArea.hidden = true;
  els.twoPlayerPanel.hidden = false;

  els.p1Word.value = '';
  els.p1Clue.value = '';
  els.p1Error.textContent = '';
  setPasswordVisibility(false);
  els.p1Word.focus();
}

function showPlayView(mode) {
  const isSolo = mode === 'solo';
  els.modeSolo.classList.toggle('is-active', isSolo);
  els.modeSolo.setAttribute('aria-selected', String(isSolo));
  els.mode2p.classList.toggle('is-active', !isSolo);
  els.mode2p.setAttribute('aria-selected', String(!isSolo));

  els.soloControls.hidden = !isSolo;
  els.twoPlayerPanel.hidden = true;
  els.playArea.hidden = false;
  els.new2pBtn.hidden = isSolo;
}

function setPasswordVisibility(visible) {
  els.p1Word.type = visible ? 'text' : 'password';
  els.p1ToggleVis.textContent = visible ? 'Hide' : 'Show';
  els.p1ToggleVis.setAttribute('aria-pressed', String(visible));
  els.p1ToggleVis.setAttribute(
    'aria-label',
    visible ? 'Hide secret word' : 'Show secret word'
  );
}

function renderWord(maskedWord) {
  els.word.innerHTML = '';

  // Split by spaces into word groups so multi-word 2P phrases never break mid-word
  const groups = [];
  let current = [];
  for (const slot of maskedWord) {
    if (!slot.isLetter && slot.char === ' ') {
      if (current.length > 0) {
        groups.push(current);
        current = [];
      }
    } else {
      current.push(slot);
    }
  }
  if (current.length > 0) groups.push(current);

  for (const group of groups) {
    const groupEl = document.createElement('div');
    groupEl.className = 'hm-word-group';
    for (const slot of group) {
      const span = document.createElement('span');
      span.className = 'hm-slot';
      if (slot.revealed) span.classList.add('is-revealed');
      if (slot.isHinted) span.classList.add('is-hinted');
      if (slot.isMissed) span.classList.add('is-missed');
      span.textContent = slot.char;
      groupEl.appendChild(span);
    }
    els.word.appendChild(groupEl);
  }
  fitWord();
}

/** Shrink the letter slots when the longest word is too wide for the board (e.g. 14 letters on a phone). */
function fitWord() {
  els.word.classList.remove('is-tight');
  els.word.style.removeProperty('--hm-slot-fit');
  const avail = els.word.clientWidth;
  if (!avail) return;
  let longest = null;
  for (const g of els.word.children) if (!longest || g.children.length > longest.children.length) longest = g;
  if (!longest || longest.scrollWidth <= avail) return;
  const n = longest.children.length;
  const gap = 2;
  const size = Math.max(11, Math.floor((avail - 4 - gap * (n - 1)) / n));
  els.word.classList.add('is-tight');
  els.word.style.setProperty('--hm-slot-fit', `${size}px`);
}

let fitTimer = 0;
const refit = () => {
  window.clearTimeout(fitTimer);
  fitTimer = window.setTimeout(fitWord, 60);
};
window.addEventListener('layoutchange', refit);
window.addEventListener('resize', refit);
window.addEventListener('classic5in1:settings', refit);

function render() {
  const state = engine.getState();

  const rescue = engine === rescueEngine;
  els.newWordBtn.disabled = rescue;
  for (const btn of els.diffButtons) btn.disabled = rescue;

  // Stats
  els.score.textContent = String(state.score);
  els.streak.textContent = String(state.streak);
  els.bestStreak.textContent = String(state.bestStreak);

  // Shell status pill
  if (shell && typeof shell.setStatusText === 'function') {
    shell.setStatusText(
      daily
        ? dailyLabel(daily)
        : state.mode === 'two-player'
          ? '2-Player'
          : `Streak ${state.streak}`
    );
  }

  // Board badges & lives
  els.displayCategory.textContent = state.displayCategory;
  bet.hidden=Boolean(daily);
  els.new2pBtn.hidden=true;
  if (state.mode==='two-player') {
    els.displayCategory.textContent=state.displayCategory==='2-Player Custom' ? 'No clue' : state.displayCategory;
    els.score.textContent=scores.join('–');
  } else if (!daily && els.categorySelect.value==='ladder') {
    els.displayCategory.textContent=state.displayCategory+' · '+step+'/'+ladder.length+' cleared';
  }
  els.displayDiff.textContent =
    rescue ? `${rescueStage + 1}/${RESCUE_COUNT}` : daily ? 'Daily' : state.mode === 'two-player' ? 'P'+(2-setter)+' guesses' : state.difficulty;
  els.livesText.textContent = `${state.remainingLives}/${state.maxStrikes}`;

  const dots = els.livesDots.children;
  for (let i = 0; i < dots.length; i += 1) {
    dots[i].classList.toggle('is-lost', i >= state.remainingLives);
  }

  // Stage win/loss styling
  els.stage.classList.toggle('is-won', state.status === 'won');
  els.stage.classList.toggle('is-lost', state.status === 'lost');

  // 6-strike progressive SVG parts
  const activeSet = new Set(state.activeParts);
  for (const [part, node] of els.svgParts.entries()) {
    if (node) {
      node.classList.toggle('is-drawn', activeSet.has(part));
    }
  }

  // Word slots
  renderWord(state.maskedWord);

  // Wrong letters
  if (state.wrongLetters.length === 0) {
    els.wrongLetters.textContent = 'None yet';
  } else {
    els.wrongLetters.innerHTML = '';
    for (const ch of state.wrongLetters) {
      const chip = document.createElement('span');
      chip.className = 'hm-wrong-chip';
      chip.textContent = ch;
      els.wrongLetters.appendChild(chip);
    }
  }

  // Hint button
  els.hintLabel.textContent = rescue ? 'Shared lives · +1/win' : `Hint (${state.hintsRemaining})`;
  els.hintBtn.querySelector('.hm-hint-cost').hidden = rescue;
  els.hintBtn.disabled =
    state.status !== 'playing' || state.hintsRemaining <= 0;

  // Action row vs Result banner
  const isOver = state.status === 'won' || state.status === 'lost';
  els.actionRow.hidden = isOver;
  els.resultBanner.hidden = !isOver;

  if (isOver) {
    els.resultBanner.classList.toggle('is-win', state.status === 'won');
    els.resultBanner.classList.toggle('is-loss', state.status === 'lost');

    if (state.status === 'won') {
      els.resultTitle.textContent =
        state.mode === 'two-player'
          ? 'Player '+(2-setter)+' solved it!'
          : `Saved! +${state.roundScore} pts`;
      els.resultSub.textContent =
        state.strikes === 0
          ? 'Flawless solve with zero strikes!'
          : `Solved with ${state.remainingLives} ${
              state.remainingLives === 1 ? 'life' : 'lives'
            } remaining.`;
    } else {
      els.resultTitle.textContent = 'Out of Lives!';
      els.resultSub.textContent = `The word was ${engine.word}.`;
    }

    els.nextBtn.textContent = state.mode === 'two-player' ? matchOver() ? 'New match' : 'Swap roles' : daily ? 'Free Play' : 'Next Word';
    if (state.mode==='solo' && !daily && els.categorySelect.value==='ladder' && step===ladder.length) {
      els.resultTitle.textContent='Ladder complete!';
      els.resultSub.textContent='All '+step+' categories cleared.';
      els.nextBtn.textContent='Climb again';
    }
    if (rescue) {
      if (state.status === 'lost') {
        els.nextBtn.textContent = 'Retry location';
      } else if (rescueStage + 1 === RESCUE_COUNT) {
        els.resultTitle.textContent = 'All rescues complete!';
        els.nextBtn.textContent = 'Play again';
      } else if (rescueStage % 4 === 3) {
        els.resultSub.textContent = 'Location cleared! Lives fully restored.';
        els.nextBtn.textContent = 'Next location';
      } else {
        els.resultSub.textContent = `Next word starts with ${Math.min(state.remainingLives + 1, MAX_STRIKES)} lives.`;
      }
    }
    if (state.mode==='two-player' && matchOver()) {
      els.resultTitle.textContent='Player '+(scores.indexOf(3)+1)+' wins · '+scores.join(' – ');
    }
  }

  // Keyboard states
  const guessedSet = new Set(state.guessedLetters);
  const wrongSet = new Set(state.wrongLetters);
  const hintedSet = new Set(state.hintedLetters);

  for (const [letter, btn] of keyButtons.entries()) {
    const isGuessed = guessedSet.has(letter);
    const isWrong = wrongSet.has(letter);
    const isHinted = hintedSet.has(letter);

    btn.disabled = isGuessed || isOver;
    btn.classList.toggle('is-wrong', isWrong);
    btn.classList.toggle('is-hinted', isHinted);
    btn.classList.toggle('is-correct', isGuessed && !isWrong && !isHinted);
  }
}

// Event Listeners
els.modeSolo.addEventListener('click', () => {
  audio.play('uiClick');
  if (engine.mode==='two-player' && !matchOver() && !confirm('Leave this match? The score will reset.')) return;
  if (engine.mode !== 'solo' || !els.twoPlayerPanel.hidden) {
    startSoloRound();
  }
});

els.mode2p.addEventListener('click', () => {
  if (!els.twoPlayerPanel.hidden || engine.mode==='two-player') return;
  audio.play('uiClick');
  showTwoPlayerSetup();
});

els.categorySelect.addEventListener('change', () => {
  step=els.categorySelect.value==='ladder' ? savedStep() : 0;
  audio.play('uiClick');
  startSoloRound();
  // Return focus to the page so physical-keyboard guesses work immediately
  els.categorySelect.blur();
});

for (const btn of els.diffButtons) {
  btn.addEventListener('click', () => {
    audio.play('uiClick');
    const diff = btn.dataset.diff;
    engine.difficulty = diff;
    for (const b of els.diffButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    startSoloRound();
  });
}

els.newWordBtn.addEventListener('click', () => {
  audio.play('uiClick');
  startSoloRound();
});

els.hintBtn.addEventListener('click', handleHint);

els.new2pBtn.addEventListener('click', () => {
  audio.play('uiClick');
  showTwoPlayerSetup();
});

els.nextBtn.addEventListener('click', () => {
  audio.play('uiClick');
  if (engine.mode === 'two-player') {
    showTwoPlayerSetup();
  } else {
    startSoloRound();
  }
});

els.p1ToggleVis.addEventListener('click', () => {
  audio.play('uiClick');
  setPasswordVisibility(els.p1Word.type === 'password');
});

els.p1Cancel.addEventListener('click', () => {
  audio.play('uiClick');
  startSoloRound();
});

els.p1Form.addEventListener('submit', (event) => {
  event.preventDefault();
  const res = engine.startTwoPlayerRound(els.p1Word.value, els.p1Clue.value);
  if (!res.ok) {
    audio.play('chalkWrong');
    els.p1Error.textContent = res.error;
    els.p1Word.focus();
    return;
  }

  audio.play('uiClick');
  els.p1Error.textContent = '';
  els.p1Word.value = '';
  els.p1Clue.value = '';
  setPasswordVisibility(false);
  showPlayView('two-player');
  render();
  handoff('Pass to Player '+(2-setter));
});

// Physical keyboard support
window.addEventListener('keydown', (event) => {
  if (pass.open || event.ctrlKey || event.metaKey || event.altKey) return;

  const active = document.activeElement;
  if (
    active &&
    (active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT')
  ) {
    return;
  }

  // Ignore if shared help modal is open
  if (document.querySelector('.shell-modal-backdrop.is-open')) return;
  if (!els.twoPlayerPanel.hidden) return;

  if (/^[a-zA-Z]$/.test(event.key)) {
    event.preventDefault();
    handleGuess(event.key.toUpperCase());
  } else if (event.key === '?') {
    event.preventDefault();
    handleHint();
  } else if (
    event.key === 'Enter' &&
    (engine.status === 'won' || engine.status === 'lost')
  ) {
    event.preventDefault();
    audio.play('uiClick');
    if (engine.mode === 'two-player') {
      showTwoPlayerSetup();
    } else {
      startSoloRound();
    }
  }
});

// Boot
initUI();
if (daily && !daily.existing) {
  startDailyRound();
} else if (daily) {
  // Today's daily is already done: show the result over a normal game
  const session = daily;
  startSoloRound();
  showDailyDialog(session);
} else {
  startSoloRound();
}
