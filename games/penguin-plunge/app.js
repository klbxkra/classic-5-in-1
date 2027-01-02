import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { CATEGORIES, CATEGORY_ICONS, PHRASES, QUIPS, dailyPhrase } from './phrases.js';
import {
  createGame,
  guessLetter,
  nextRound,
  getBoardWords,
  normalizeLetter,
  solvePhrase, episodes, episodePhrase, finale, isMarket, vowelCost, VOWEL_COST,
  sanitizeCustomPhrase,
  sanitizeCustomClue,
  SOLVE_BONUS,
} from './engine.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';
import { blocks } from '../../shared/share.js';

const HELP_HTML = `
  <p><strong>Keep the penguin dry</strong> by guessing the hidden phrase before you make <strong>4 misses</strong>!</p>
  <ul>
    <li><strong>4-Miss Rule:</strong> Each wrong letter cracks the ice floe. On the 4th miss the ice breaks and the round ends.</li>
    <li><strong>Auto-Revealed Punctuation:</strong> Spaces, apostrophes, hyphens, and punctuation are shown automatically — only guess letters <strong>A–Z</strong>.</li>
    <li><strong>10-Round Arcade:</strong> Clear 10 progressively trickier rounds to win the <strong>Penguin Champion Trophy</strong> (+1,000 bonus).</li>
    <li><strong>Market episodes:</strong> Earn points with consonants. Buy a vowel for ${VOWEL_COST} points, hit or miss. It reveals every copy but earns no letter points. Solve at any time. In the finale all three picks are free.</li>
    <li>Choose a five-stage episode in Categories. A check marks each finished story. After four phrases, pick up to three letters before solving the finale. Classic still has ten rounds. Change the category between rounds to choose the next stop. An incorrect solve costs one crack.</li>
    <li><strong>Endless Streak:</strong> Keep solving phrases as long as you can to push your high score and streak multiplier.</li>
    <li><strong>Solve it:</strong> Know the answer? Tap <strong>Solve it</strong> and type the whole phrase. Right = every hidden letter scores plus <strong>+${SOLVE_BONUS}</strong>; wrong = one miss.</li>
    <li><strong>Daily:</strong> Open <em>Daily</em> from the menu for one shared phrase a day. Share your result and keep your streak going.</li>
    <li><strong>2 Players:</strong> One player types a secret phrase (and an optional clue), then hands the device over to guess.</li>
    <li><strong>Scoring:</strong> Earn points per revealed letter × streak multiplier, plus a <strong>+250</strong> round bonus and <strong>+300</strong> flawless bonus for clears with no misses!</li>
  </ul>
`;

// Initialize shared top HUD shell
const shell = initGameShell({
  id: 'penguin-plunge',
  title: 'Penguin Plunge',
  subtitle: '4-Miss Phrase Puzzle',
  accent: '#0ea5e9',
  helpHtml: HELP_HTML,
});

// DOM references
const modeClassicBtn = document.getElementById('modeClassicBtn');
const modeEndlessBtn = document.getElementById('modeEndlessBtn');
const modeDuoBtn = document.getElementById('modeDuoBtn');
const appEl = document.getElementById('ppApp');
const duoSetupEl = document.getElementById('duoSetup');
const duoFormEl = document.getElementById('duoForm');
const duoPhraseEl = document.getElementById('duoPhrase');
const duoToggleEl = document.getElementById('duoToggle');
const duoClueEl = document.getElementById('duoClue');
const duoErrorEl = document.getElementById('duoError');
const duoCancelEl = document.getElementById('duoCancel');
const solveBtn = document.getElementById('solveBtn');
const solveFormEl = document.getElementById('solveForm');
const solveInputEl = document.getElementById('solveInput');
const solveCancelEl = document.getElementById('solveCancel');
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

const cleared = new Set(storage.getGameStats('penguin-plunge').extra?.episodes || []);
const stories = document.createElement('optgroup');
function renderStories() {
  stories.label = `Episodes · ${cleared.size}/${Object.keys(episodes).length} complete`;
  stories.replaceChildren(...Object.keys(episodes).map(name =>
    new Option((cleared.has(name) ? '✓ ' : '') + name + (isMarket(name) ? ' · Market' : ''), name)));
}
renderStories();
const categories = document.createElement('optgroup');
categories.label = 'Categories';
categorySelectEl.append(stories, categories);
for (const cat of CATEGORIES) {
  const opt = document.createElement('option');
  opt.value = cat;
  opt.textContent = cat;
  categories.appendChild(opt);
}

// Persistent stats & local UI state
let savedStats = storage.getGameStats('penguin-plunge') || {
  highScore: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  bestStreak: 0,
};

// Opened as ?daily: today's shared phrase
let daily = createDailySession('penguin-plunge', 'Penguin Plunge');
const progressKey='penguin-plunge:current';
function restoreRun() {
  const saved=storage.get(progressKey);
  return saved?.version===1 && ['playing','round_won'].includes(saved.status) && saved.mode!=='duo' ?
    saved : createGame({mode:'classic'});
}
function backToRun() {
  leaveDaily();
  state=restoreRun();
  closeSolveForm();
  renderAll();
}
let lastWasSolve = false;

let state = daily && !daily.existing
  ? createGame({ mode: 'endless', fixedPhrase: dailyPhrase(daily.key, daily.rng) })
  : restoreRun();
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
  // 2-player phrases are typed by a friend, so they don't count toward records
  if (state.mode === 'duo') return;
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

  const extra = storage.getGameStats('penguin-plunge').extra || {};
  if (state.episode && state.status === 'arcade_won') {
    cleared.add(state.episode);
    renderStories();
    categorySelectEl.value = state.episode;
  }
  storage.updateGameStats('penguin-plunge', {
    highScore,
    gamesPlayed,
    gamesWon,
    bestStreak,
    extra: {
      episodes: [...cleared],
      arcadeWins: (extra.arcadeWins || 0) + (state.status === 'arcade_won' && !state.episode ? 1 : 0),
      solves: (extra.solves || 0) + (wonRound && lastWasSolve ? 1 : 0),
    },
  });
}

function leaveDaily() {
  if (!daily) return;
  daily = null;
  leaveDailyUrl();
}

function endDailyIfOver() {
  if (!daily || daily.finished || daily.existing || state.status === 'playing') return;
  const won = state.status !== 'lost';
  // A daily is one phrase, so a win also ends the game (losses are counted already)
  if (won) persistStats({ finishedRun: true, wonRound: false });
  const misses = `${state.strikes}/${state.maxStrikes} misses`;
  finishDaily(daily, {
    won,
    score: state.score,
    headline: won ? 'Kept the penguin dry!' : 'The ice broke',
    summary: won && lastWasSolve ? `${misses} · solved it` : misses,
    grid: blocks(state.strikes, state.maxStrikes, '❌', '🧊'),
  }, { onFreePlay: backToRun });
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
  modeClassicBtn.textContent=state.episode ? 'Back to 10' : '10-Round Arcade';
  modeClassicBtn.classList.toggle('is-active', !daily && state.mode === 'classic');
  modeClassicBtn.setAttribute('aria-selected', String(!daily && state.mode === 'classic'));
  modeEndlessBtn.classList.toggle('is-active', !daily && state.mode === 'endless');
  modeEndlessBtn.setAttribute('aria-selected', String(!daily && state.mode === 'endless'));
  const duoActive = state.mode === 'duo' || isSetupOpen();
  modeDuoBtn.classList.toggle('is-active', duoActive);
  modeDuoBtn.setAttribute('aria-selected', String(duoActive));
  if (state.episode) {
    modeClassicBtn.classList.remove('is-active');
    modeClassicBtn.setAttribute('aria-selected','false');
  }
  if (duoActive) {
    modeClassicBtn.classList.remove('is-active');
    modeEndlessBtn.classList.remove('is-active');
  }
  categorySelectEl.disabled = state.mode === 'duo' || Boolean(state.episode && state.status==='round_won');
  categorySelectEl.value=state.categoryFilter;
  const journey=document.getElementById('journey');
  journey.textContent = state.totalRounds ? Array.from({length:state.totalRounds},(_,i)=>
    i<state.roundsWon ? '◆' : i===state.round-1 ? '●' : '·').join('') : 'CATEGORY';
  journey.setAttribute('aria-label',state.roundsWon+' rounds cleared');

  roundValueEl.textContent = daily
    ? 'Daily'
    : state.mode === 'classic' ? `${state.round} / ${state.totalRounds}` : `#${state.round}`;
  shell.setStatusText(daily ? dailyLabel(daily) : '');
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
  strikesCountEl.setAttribute('aria-label',['Ice intact','First crack','Two cracks','Last chance','Ice broken'][state.strikes]);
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
    const price = vowelCost(state, letter);
    btn.title = price ? `Buy ${letter} for ${price} points` : '';
    btn.disabled = price > state.score || !isPlaying || isHit || isMiss || (finale(state) && state.guessedLetters.length>=3);
  }
}

function renderResultBanner() {
  resultBannerEl.classList.remove('is-hidden', 'is-loss', 'is-trophy');

  if (state.status === 'playing') {
    resultBannerEl.classList.add('is-hidden');
    return;
  }

  const action = state.lastAction || {};

  if (daily) {
    const won = state.status !== 'lost';
    resultBannerEl.classList.toggle('is-loss', !won);
    resultBadgeEl.textContent = won ? '🎉 DAILY SOLVED!' : '💦 THE ICE BROKE!';
    resultDetailEl.textContent = `${state.strikes} miss${state.strikes === 1 ? '' : 'es'} • ${state.score.toLocaleString()} pts`;
    resultActionBtn.textContent = 'Free Play';
    return;
  }

  if (state.mode === 'duo') {
    const won = state.status !== 'lost';
    resultBannerEl.classList.toggle('is-loss', !won);
    resultBadgeEl.textContent = won ? '🎉 PLAYER 2 SOLVED IT!' : '💦 THE ICE BROKE!';
    resultDetailEl.textContent = won
      ? `Solved with ${state.strikes} miss${state.strikes === 1 ? '' : 'es'} • ${state.score.toLocaleString()} pts`
      : 'The phrase is shown above. Swap roles and go again!';
    resultActionBtn.textContent = 'New Phrase';
    return;
  }

  if (state.status === 'round_won') {
    const totalRoundBonus = (action.pointsEarned || 0) + (action.bonusEarned || 0);
    resultBadgeEl.textContent = action.flawless ? '✨ FLAWLESS ROUND!' : '🎉 ROUND CLEAR!';
    resultDetailEl.textContent = `+${totalRoundBonus.toLocaleString()} pts • Streak ${state.streak}`;
    resultActionBtn.textContent = 'Next Round →';
  } else if (state.status === 'arcade_won') {
    resultBannerEl.classList.add('is-trophy');
    resultBadgeEl.textContent = state.episode ? '🏆 EPISODE COMPLETE' : '🏆 10-ROUND CHAMPION!';
    resultDetailEl.textContent = `Final Score: ${state.score.toLocaleString()} pts (+1,000 Trophy Bonus!)`;
    const next = nextEpisode();
    resultActionBtn.textContent = next ? 'Next · ' + next : 'Play Again';
  } else if (state.status === 'lost') {
    resultBannerEl.classList.add('is-loss');
    resultBadgeEl.textContent = '💦 4 MISSES — THE ICE BROKE!';
    resultDetailEl.textContent = `Score: ${state.score.toLocaleString()} pts • Cleared ${state.roundsWon} round${state.roundsWon === 1 ? '' : 's'}`;
    resultActionBtn.textContent = 'Play Again';
  }
}

function renderSolve() {
  const isPlaying = state.status === 'playing';
  solveBtn.disabled = !isPlaying;
  if (isPlaying) {
    const preview=solvePhrase(state,state.currentPhrase.phrase).result;
    solveBtn.textContent='Solve +'+(preview.pointsEarned+preview.bonusEarned);
    solveBtn.title='Wrong solve costs one crack';
    if (isMarket(state.episode) && !finale(state)) setSpeech(`Vowels cost ${VOWEL_COST}. Earn with consonants!`);
    if (finale(state)) setSpeech('Finale! '+(3-state.guessedLetters.length)+' letter picks left. Then solve the phrase.');
  }
  if (!isPlaying) closeSolveForm();
}

function renderAll() {
  if (!daily && state.mode!=='duo') {
    if (state.status==='lost' || state.status==='arcade_won') storage.set(progressKey,null);
    else if (state.episode || state.round>1 || state.guessedLetters.length || state.strikes || state.status==='round_won') {
      storage.set(progressKey,{...state,version:1,updated:Date.now()});
    }
  }
  renderHud();
  renderStage();
  renderBoard();
  renderKeyboard();
  renderResultBanner();
  renderSolve();
}

// ---------- Solve it ----------
function openSolveForm() {
  if (state.status !== 'playing') return;
  audio.play('uiClick');
  solveFormEl.hidden = false;
  appEl.classList.add('is-solving');
  solveInputEl.value = '';
  solveInputEl.focus();
}

function closeSolveForm() {
  solveFormEl.hidden = true;
  appEl.classList.remove('is-solving');
  if (document.activeElement === solveInputEl) solveInputEl.blur();
}

// ---------- 2-player setup ----------
function isSetupOpen() {
  return !duoSetupEl.hidden;
}

function setPhraseVisible(visible) {
  duoPhraseEl.type = visible ? 'text' : 'password';
  duoToggleEl.textContent = visible ? 'Hide' : 'Show';
  duoToggleEl.setAttribute('aria-pressed', String(visible));
}

function showDuoSetup() {
  closeSolveForm();
  duoSetupEl.hidden = false;
  appEl.classList.add('is-setup');
  duoPhraseEl.value = '';
  duoClueEl.value = '';
  duoErrorEl.textContent = '';
  setPhraseVisible(false);
  renderHud();
  duoPhraseEl.focus();
}

function hideDuoSetup() {
  duoSetupEl.hidden = true;
  appEl.classList.remove('is-setup');
}

function startNewGame(mode = state.mode, category = state.categoryFilter) {
  if (storage.get(progressKey) && !confirm('Replace your saved solo run?')) {
    categorySelectEl.value=state.categoryFilter;
    return;
  }
  leaveDaily();
  hideDuoSetup();
  closeSolveForm();
  lastRevealedLetter = null;
  if (mode === 'duo') mode = 'classic';
  storage.set(progressKey,null);
  if (episodes[category]) {
    state=createGame({mode:'classic',category,fixedPhrase:episodePhrase(category,1)});
    state.episode=category;
    state.totalRounds=episodes[category].length;
  } else state = createGame({ mode, phrases: PHRASES, category });
  setSpeech(pickQuip('start'));
  renderAll();
}

function handleGuess(rawLetter) {
  if (state.status !== 'playing') return;
  const normalized = normalizeLetter(rawLetter);
  if (!normalized) return;

  const { state: nextState, result } = guessLetter(state, normalized);
  if (result.reason === 'funds') setSpeech(`Need ${VOWEL_COST - state.score} more points for a vowel.`);
  if (!result.valid) return;

  state = nextState;
  lastWasSolve = false;
  reactToResult(result, result.hit ? result.letter : null);
}

function handleSolve(attempt) {
  const { state: nextState, result } = solvePhrase(state, attempt);
  if (!result.valid) return;
  state = nextState;
  closeSolveForm();
  lastWasSolve = true;
  reactToResult(result, null);
  lastWasSolve = state.status !== 'playing' && lastWasSolve;
}

/** Sound, speech and stats after a letter guess or a solve attempt. */
function reactToResult(result, revealedLetter) {
  if (result.hit) {
    lastRevealedLetter = revealedLetter;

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
      audio.play('phraseMiss', { strikes: state.strikes });
      const missBucket =
        result.strikes === 1 ? 'miss1' : result.strikes === 2 ? 'miss2' : 'miss3';
      setSpeech(pickQuip(missBucket));
    }
  }

  renderAll();
  endDailyIfOver();
}

function nextEpisode() {
  if (!state.episode || state.status !== 'arcade_won') return null;
  const names = Object.keys(episodes);
  const start = names.indexOf(state.episode) + 1;
  return [...names.slice(start), ...names.slice(0, start)].find(name => !cleared.has(name));
}

function handleResultAction() {
  audio.play('uiClick');
  if (daily) {
    if (!daily.finished) backToRun();
    return;
  }
  if (state.mode === 'duo') {
    showDuoSetup();
    return;
  }
  if (state.status === 'round_won') {
    lastRevealedLetter = null;
    state = nextRound(state, { phrases: PHRASES });
    setSpeech(pickQuip('start'));
    renderAll();
  } else {
    startNewGame(state.mode, nextEpisode() || state.categoryFilter);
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
  if (isSetupOpen()) { hideDuoSetup(); renderAll(); return; }
  if (state.mode==='duo' || daily) return backToRun();
  if (state.mode === 'classic' && !state.episode) return;
  audio.play('uiClick');
  startNewGame('classic', state.episode?'All':state.categoryFilter);
});

modeEndlessBtn.addEventListener('click', () => {
  if (state.mode === 'endless') return;
  audio.play('uiClick');
  startNewGame('endless', state.episode?'All':state.categoryFilter);
});

modeDuoBtn.addEventListener('click', () => {
  if (isSetupOpen()) return;
  audio.play('uiClick');
  showDuoSetup();
});

duoToggleEl.addEventListener('click', () => {
  setPhraseVisible(duoPhraseEl.type === 'password');
});

duoCancelEl.addEventListener('click', () => {
  audio.play('uiClick');
  hideDuoSetup();
  if (state.mode==='duo') backToRun(); else renderAll();
});

duoFormEl.addEventListener('submit', (e) => {
  e.preventDefault();
  const check = sanitizeCustomPhrase(duoPhraseEl.value);
  if (!check.valid) {
    audio.play('phraseMiss');
    duoErrorEl.textContent = check.error;
    duoPhraseEl.focus();
    return;
  }
  audio.play('uiClick');
  hideDuoSetup();
  lastRevealedLetter = null;
  leaveDaily();
  state = createGame({
    mode: 'duo',
    fixedPhrase: { phrase: check.phrase, category: sanitizeCustomClue(duoClueEl.value), difficulty: 1 },
  });
  duoPhraseEl.value = '';
  setSpeech('Player 2, your turn! Keep me dry!');
  renderAll();
});

solveBtn.addEventListener('click', openSolveForm);
solveCancelEl.addEventListener('click', () => {
  audio.play('uiClick');
  closeSolveForm();
});
solveFormEl.addEventListener('submit', (e) => {
  e.preventDefault();
  handleSolve(solveInputEl.value);
});
solveInputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSolveForm();
  }
});

categorySelectEl.addEventListener('change', () => {
  audio.play('uiClick');
  if (!daily && state.status==='round_won' && !state.episode && !episodes[categorySelectEl.value]) {
    state.categoryFilter=categorySelectEl.value;
    setSpeech('Next stop · '+state.categoryFilter);
    renderAll();
  } else startNewGame(state.mode, categorySelectEl.value);
  // Hand focus back to the page so physical-keyboard guesses work right away
  categorySelectEl.blur();
});

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || isHelpOpen() || isSetupOpen()) return;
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
if (daily && daily.existing) {
  const session = daily;
  leaveDaily();
  renderAll();
  showDailyDialog(session);
} else {
  renderAll();
}
