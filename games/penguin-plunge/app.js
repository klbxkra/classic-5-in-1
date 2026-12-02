import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { CATEGORIES, CATEGORY_ICONS, PHRASES, QUIPS } from './phrases.js';
import {
  createGame,
  guessLetter,
  nextRound,
  getBoardWords,
  normalizeLetter,
} from './engine.js';

const HELP_HTML = `
  <p><strong>Keep the penguin dry</strong> by guessing the hidden phrase before you make <strong>4 misses</strong>!</p>
  <ul>
    <li><strong>4-Miss Rule:</strong> Each wrong letter cracks the ice floe. On the 4th miss the ice breaks and the round ends.</li>
    <li><strong>Auto-Revealed Punctuation:</strong> Spaces, apostrophes, hyphens, and punctuation are shown automatically — only guess letters <strong>A–Z</strong>.</li>
    <li><strong>10-Round Arcade:</strong> Clear 10 progressively trickier rounds to win the <strong>Penguin Champion Trophy</strong> (+1,000 bonus).</li>
    <li><strong>Endless Streak:</strong> Keep solving phrases as long as you can to push your high score and streak multiplier.</li>
    <li><strong>Scoring:</strong> Earn points per revealed letter × streak multiplier, plus a <strong>+250</strong> round bonus and <strong>+300</strong> flawless bonus for clears with no misses!</li>
  </ul>
`;

// Initialize shared top HUD shell
initGameShell({
  id: 'penguin-plunge',
  title: 'Penguin Plunge',
  subtitle: '4-Miss Phrase Puzzle',
  accent: '#22c55e',
  helpHtml: HELP_HTML,
});

// DOM references
const modeClassicBtn = document.getElementById('modeClassicBtn');
const modeEndlessBtn = document.getElementById('modeEndlessBtn');
const roundValueEl = document.getElementById('roundValue');
const scoreValueEl = document.getElementById('scoreValue');
const streakValueEl = document.getElementById('streakValue');
const bestValueEl = document.getElementById('bestValue');
const categoryIconEl = document.getElementById('categoryIcon');
const categoryNameEl = document.getElementById('categoryName');
const categorySelectEl = document.getElementById('categorySelect');
const mascotSvgEl = document.getElementById('mascotSvg');
const speechBubbleEl = document.getElementById('speechBubble');
const speechTextEl = document.getElementById('speechText');
const strikesCountEl = document.getElementById('strikesCount');
const strikeBoxEls = Array.from(document.querySelectorAll('.strike-box'));
const phraseBoardEl = document.getElementById('phraseBoard');
const resultBannerEl = document.getElementById('resultBanner');
const resultBadgeEl = document.getElementById('resultBadge');
const resultDetailEl = document.getElementById('resultDetail');
const resultActionBtn = document.getElementById('resultActionBtn');
const keyboardEl = document.getElementById('keyboard');
const keyButtons = new Map(
  Array.from(keyboardEl.querySelectorAll('.kb-key')).map((btn) => [btn.dataset.key, btn])
);

// Populate category filter select
for (const cat of CATEGORIES) {
  const opt = document.createElement('option');
  opt.value = cat;
  opt.textContent = cat;
  categorySelectEl.appendChild(opt);
}

// Persistent stats & local UI state
let savedStats = storage.getGameStats('penguin-plunge') || {
  highScore: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  bestStreak: 0,
};

let state = createGame({ mode: 'classic', phrases: PHRASES, category: 'All' });
let lastQuip = '';
let lastRevealedLetter = null;
let hopTimer = null;

function pickQuip(bucket) {
  const list = QUIPS[bucket] || QUIPS.start;
  if (list.length === 1) return list[0];
  let choice = list[Math.floor(Math.random() * list.length)];
  if (choice === lastQuip) {
    choice = list[(list.indexOf(choice) + 1) % list.length];
  }
  lastQuip = choice;
  return choice;
}

function setSpeech(text) {
  speechTextEl.textContent = text;
  speechBubbleEl.classList.remove('is-pop');
  void speechBubbleEl.offsetWidth;
  speechBubbleEl.classList.add('is-pop');
}

function triggerMascotHop() {
  if (hopTimer) clearTimeout(hopTimer);
  mascotSvgEl.classList.remove('is-hopping');
  void mascotSvgEl.offsetWidth;
  mascotSvgEl.classList.add('is-hopping');
  hopTimer = setTimeout(() => {
    mascotSvgEl.classList.remove('is-hopping');
  }, 380);
}

function persistStats({ finishedRun = false, wonRound = false } = {}) {
  const highScore = Math.max(savedStats.highScore || 0, state.score);
  const bestStreak = Math.max(savedStats.bestStreak || 0, state.bestStreak);
  const gamesPlayed = (savedStats.gamesPlayed || 0) + (finishedRun ? 1 : 0);
  const gamesWon = (savedStats.gamesWon || 0) + (wonRound ? 1 : 0);

  savedStats = {
    ...savedStats,
    highScore,
    bestStreak,
    gamesPlayed,
    gamesWon,
  };

  storage.updateGameStats('penguin-plunge', {
    highScore,
    gamesPlayed,
    gamesWon,
    bestStreak,
  });
}

function getMascotMoodClass() {
  if (state.status === 'round_won' || state.status === 'arcade_won') {
    return 'mood-win';
  }
  if (state.status === 'lost' || state.strikes >= 4) {
    return 'mood-dizzy';
  }
  if (state.strikes === 3) return 'mood-panic';
  if (state.strikes === 2) return 'mood-sweat';
  if (state.strikes === 1) return 'mood-nervous';
  return 'mood-confident';
}

function renderHud() {
  modeClassicBtn.classList.toggle('is-active', state.mode === 'classic');
  modeClassicBtn.setAttribute('aria-selected', String(state.mode === 'classic'));
  modeEndlessBtn.classList.toggle('is-active', state.mode === 'endless');
  modeEndlessBtn.setAttribute('aria-selected', String(state.mode === 'endless'));

  roundValueEl.textContent =
    state.mode === 'classic' ? `${state.round} / ${state.totalRounds}` : `#${state.round}`;
  scoreValueEl.textContent = state.score.toLocaleString();
  streakValueEl.textContent = String(state.streak);
  bestValueEl.textContent = Math.max(savedStats.highScore || 0, state.score).toLocaleString();

  const cat = state.currentPhrase.category;
  categoryIconEl.textContent = CATEGORY_ICONS[cat] || '🎯';
  categoryNameEl.textContent = cat.toUpperCase();
}

function renderStage() {
  const mood = getMascotMoodClass();
  mascotSvgEl.classList.remove(
    'mood-confident',
    'mood-nervous',
    'mood-sweat',
    'mood-panic',
    'mood-dizzy',
    'mood-win'
  );
  mascotSvgEl.classList.add(mood);

  mascotSvgEl.dataset.strikes = String(state.strikes);
  strikesCountEl.textContent = `${state.strikes} / ${state.maxStrikes}`;
  strikesCountEl.classList.toggle('is-danger', state.strikes >= 3);

  strikeBoxEls.forEach((box, idx) => {
    box.classList.toggle('is-struck', idx < state.strikes);
  });
}

function renderBoard() {
  const revealAll = state.status === 'lost';
  const words = getBoardWords(state.currentPhrase.phrase, state.guessedLetters, revealAll);

  const frag = document.createDocumentFragment();
  for (const wordCells of words) {
    const wordEl = document.createElement('div');
    wordEl.className = 'phrase-word';
    if (wordCells.length >= 11) {
      wordEl.classList.add('is-compact');
    }

    for (const cell of wordCells) {
      const span = document.createElement('span');
      if (!cell.isLetter) {
        span.className = 'punct-tile';
        span.textContent = cell.char;
      } else {
        span.className = 'letter-tile';
        if (cell.revealed) {
          span.textContent = cell.char;
          if (cell.missed) {
            span.classList.add('is-missed');
          } else {
            span.classList.add('is-revealed');
            if (lastRevealedLetter && cell.char === lastRevealedLetter) {
              span.classList.add('is-just-revealed');
            }
          }
        } else {
          span.textContent = '\u00A0';
        }
      }
      wordEl.appendChild(span);
    }

    frag.appendChild(wordEl);
  }

  phraseBoardEl.innerHTML = '';
  phraseBoardEl.appendChild(frag);
}

function renderKeyboard() {
  const isPlaying = state.status === 'playing';
  const correctSet = new Set(state.correctLetters);
  const wrongSet = new Set(state.wrongLetters);

  for (const [letter, btn] of keyButtons.entries()) {
    const isHit = correctSet.has(letter);
    const isMiss = wrongSet.has(letter);
    btn.classList.toggle('is-hit', isHit);
    btn.classList.toggle('is-miss', isMiss);
    btn.disabled = !isPlaying || isHit || isMiss;
  }
}

function renderResultBanner() {
  resultBannerEl.classList.remove('is-hidden', 'is-loss', 'is-trophy');

  if (state.status === 'playing') {
    resultBannerEl.classList.add('is-hidden');
    return;
  }

  const action = state.lastAction || {};

  if (state.status === 'round_won') {
    const totalRoundBonus = (action.pointsEarned || 0) + (action.bonusEarned || 0);
    resultBadgeEl.textContent = action.flawless ? '✨ FLAWLESS ROUND!' : '🎉 ROUND CLEAR!';
    resultDetailEl.textContent = `+${totalRoundBonus.toLocaleString()} pts • Streak ${state.streak}`;
    resultActionBtn.textContent = 'Next Round →';
  } else if (state.status === 'arcade_won') {
    resultBannerEl.classList.add('is-trophy');
    resultBadgeEl.textContent = '🏆 10-ROUND CHAMPION!';
    resultDetailEl.textContent = `Final Score: ${state.score.toLocaleString()} pts (+1,000 Trophy Bonus!)`;
    resultActionBtn.textContent = 'Play Again';
  } else if (state.status === 'lost') {
    resultBannerEl.classList.add('is-loss');
    resultBadgeEl.textContent = '💦 4 MISSES — THE ICE BROKE!';
    resultDetailEl.textContent = `Score: ${state.score.toLocaleString()} pts • Cleared ${state.roundsWon} round${state.roundsWon === 1 ? '' : 's'}`;
    resultActionBtn.textContent = 'Play Again';
  }
}

function renderAll() {
  renderHud();
  renderStage();
  renderBoard();
  renderKeyboard();
  renderResultBanner();
}

function startNewGame(mode = state.mode, category = state.categoryFilter) {
  lastRevealedLetter = null;
  state = createGame({ mode, phrases: PHRASES, category });
  setSpeech(pickQuip('start'));
  renderAll();
}

function handleGuess(rawLetter) {
  if (state.status !== 'playing') return;
  const normalized = normalizeLetter(rawLetter);
  if (!normalized) return;

  const { state: nextState, result } = guessLetter(state, normalized);
  if (!result.valid) return;

  state = nextState;

  if (result.hit) {
    lastRevealedLetter = result.letter;

    if (result.status === 'arcade_won') {
      audio.play('phraseWin');
      persistStats({ finishedRun: true, wonRound: true });
      setSpeech(pickQuip('arcadeWin'));
    } else if (result.status === 'round_won') {
      audio.play('phraseWin');
      persistStats({ finishedRun: false, wonRound: true });
      setSpeech(pickQuip(result.flawless ? 'flawless' : 'win'));
    } else {
      audio.play('phraseHit');
      triggerMascotHop();
      setSpeech(pickQuip('hit'));
    }
  } else {
    lastRevealedLetter = null;

    if (result.status === 'lost') {
      audio.play('phraseLose');
      persistStats({ finishedRun: true, wonRound: false });
      setSpeech(pickQuip('lose'));
    } else {
      audio.play('phraseMiss');
      const missBucket =
        result.strikes === 1 ? 'miss1' : result.strikes === 2 ? 'miss2' : 'miss3';
      setSpeech(pickQuip(missBucket));
    }
  }

  renderAll();
}

function handleResultAction() {
  audio.play('uiClick');
  if (state.status === 'round_won') {
    lastRevealedLetter = null;
    state = nextRound(state, { phrases: PHRASES });
    setSpeech(pickQuip('start'));
    renderAll();
  } else {
    startNewGame(state.mode, state.categoryFilter);
  }
}

// Event Listeners
keyboardEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.kb-key');
  if (!btn || btn.disabled) return;
  handleGuess(btn.dataset.key);
});

resultActionBtn.addEventListener('click', handleResultAction);

modeClassicBtn.addEventListener('click', () => {
  if (state.mode === 'classic') return;
  audio.play('uiClick');
  startNewGame('classic', state.categoryFilter);
});

modeEndlessBtn.addEventListener('click', () => {
  if (state.mode === 'endless') return;
  audio.play('uiClick');
  startNewGame('endless', state.categoryFilter);
});

categorySelectEl.addEventListener('change', () => {
  audio.play('uiClick');
  startNewGame(state.mode, categorySelectEl.value);
  // Hand focus back to the page so physical-keyboard guesses work right away
  categorySelectEl.blur();
});

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || isHelpOpen()) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'SELECT' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
    return;
  }

  if (state.status !== 'playing') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleResultAction();
    }
    return;
  }

  const letter = normalizeLetter(e.key);
  if (letter) {
    e.preventDefault();
    handleGuess(letter);
  }
});

// Initial render
setSpeech(pickQuip('start'));
renderAll();
