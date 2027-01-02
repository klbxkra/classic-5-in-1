import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import {
  getModeConfig,
  createGame,
  pickTile,
  pickLetter,
  removeLastTile,
  removeGuessAt,
  clearGuess,
  twistRack,
  recallLastWord,
  submitGuess,
  tickTimer,
  endRound,
  nextRound,
  getWordColumns,
  useHint,
  HINT_COST,
  pickRack, TRAIL, startTrail, trailGoals,
} from './engine.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';

const HELP_HTML = `
  <p>Unscramble the letter rack to discover as many <strong>3- to 7-letter words</strong> as you can!</p>
  <ul>
    <li><strong>Word trail:</strong> Fill the quota for every word length shown. 3L means three letters. Only board words count. Stages 13–24 use seven tiles. Progress saves after each rack.</li>
    <li><strong>Classic (Timed &amp; Untimed):</strong> 6-letter racks. Find at least one 6-letter <strong>pangram</strong> to qualify for the next round.</li>
    <li><strong>Five racks</strong> gives you two minutes per rack. Qualify to bank your bonus or risk it on the next rack. A miss forfeits the unbanked bonus. Practice missed words from the mode screen.</li>
    <li><strong>Rush Mode:</strong> 3:00 continuous clock — every pangram awards <strong>+30s</strong> and immediately jumps to the next rack!</li>
    <li><strong>7-Letter Master:</strong> 7-letter racks with massive +1,500 pangram bonuses.</li>
    <li><strong>Scoring:</strong> 3-letter = 100 • 4-letter = 200 • 5-letter = 350 • 6-letter = 600 (+1,000 pangram) • 7-letter = 1,000 (+1,500 pangram) • Clear All = +500.</li>
    <li><strong>Daily:</strong> One shared 6-letter rack a day with a 2:00 clock. Share your result and keep your streak going.</li>
    <li><strong>Bonus words:</strong> Real but less common words aren't on the board, but they still score extra points.</li>
    <li><strong>Hint:</strong> Reveals the next letter of a word you haven't found (-${HINT_COST} pts). It aims at the qualifying word first.</li>
    <li><strong>Desktop Controls:</strong> Type <strong>A–Z</strong>, <strong>Backspace</strong>, <strong>Enter</strong> to submit, <strong>Space</strong> to Twist, <strong>Esc</strong> to Clear, <strong>?</strong> for a Hint.</li>
  </ul>
`;

const shell = initGameShell({
  id: 'word-twister',
  title: 'Word Twister',
  subtitle: 'Anagram Arcade',
  accent: '#f59e0b',
  helpHtml: HELP_HTML,
});

// DOM references
const launcherView = document.getElementById('launcherView');
const gameView = document.getElementById('gameView');
const launcherStatsEl = document.getElementById('launcherStats');
const modeButtons = Array.from(document.querySelectorAll('[data-start-mode]'));

const backToModesBtn = document.getElementById('backToModesBtn');
const modePillEl = document.getElementById('modePill');
const qualPillEl = document.getElementById('qualPill');
const roundValEl = document.getElementById('roundVal');
const scoreValEl = document.getElementById('scoreVal');
const timerBoxEl = document.getElementById('timerBox');
const timerValEl = document.getElementById('timerVal');

const foundCounterEl = document.getElementById('foundCounter');
const feedbackLineEl = document.getElementById('feedbackLine');
const wordColumnsEl = document.getElementById('wordColumns');

const roundBannerEl = document.getElementById('roundBanner');
const roundBannerTitleEl = document.getElementById('roundBannerTitle');
const roundBannerSubEl = document.getElementById('roundBannerSub');
const bannerPrimaryBtn = document.getElementById('bannerPrimaryBtn');
const bannerModesBtn = document.getElementById('bannerModesBtn');

const guessTrayEl = document.getElementById('guessTray');
const rackTrayEl = document.getElementById('rackTray');
const twistBtn = document.getElementById('twistBtn');
const enterBtn = document.getElementById('enterBtn');
const lastWordBtn = document.getElementById('lastWordBtn');
const clearBtn = document.getElementById('clearBtn');
const roundEndBtn = document.getElementById('roundEndBtn');
const hintBtn = document.getElementById('hintBtn');

let savedStats = storage.getGameStats('word-twister') || {
  highScore: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  bestStreak: 0,
};

let state = null;
let run=false;
const trailKey = 'word-twister:trail';
const trailBtn = document.getElementById('wt-trail');
const trailProgress = () => Math.min(TRAIL.length, Math.max(0, storage.get(trailKey, 0) | 0));
trailBtn.onclick = () => launchTrail(trailProgress() % TRAIL.length);
function launchTrail(index) {
  audio.play('uiClick');
  run = false;
  state = startTrail(index);
  launcherView.classList.add('is-hidden');
  gameView.classList.remove('is-hidden');
  renderGame();
}
const bank=document.getElementById('wt-bank');
const missedKey='word-twister:missed';
const recordsKey='word-twister:records';
const risk=()=>500*(2**state.round-1);
function storeMissed(rack) {
  if (daily) return;
  const missed=rack.validWords.filter(w=>!rack.foundWords.includes(w));
  storage.set(missedKey,[...new Set([...missed,...storage.get(missedKey,[])])].slice(0,100));
}
function saveBest() {
  if (daily) return;
  const key=run?'five':state.mode;
  const records=storage.get(recordsKey,{});
  if (state.score>(records[key]||0)) storage.set(recordsKey,{...records,[key]:state.score});
}
function cashOut() {
  if (!run || state?.status!=='round_over') return;
  state={...state,status:'banked',score:state.score+risk()};
  persistStats({finishedRun:true});
  renderGame();
}
bank.onclick=cashOut;
document.getElementById('wt-run').onclick=()=>startMode('classic-timed',true);
document.getElementById('wt-practice').onclick=()=>{
  const records=storage.get(recordsKey,{});
  const words=storage.get(missedKey,[]);
  const form=document.getElementById('wt-test');
  const input=form.querySelector('input');
  const note=document.getElementById('wt-note');
  document.getElementById('wt-records').replaceChildren(...[...modeButtons.map(b=>b.dataset.startMode),'five'].map(key=>{
    const row=document.createElement('p');
    row.textContent=(key==='five'?'Five racks':getModeConfig(key).name)+' · '+(records[key]||0)+' pts';
    return row;
  }));
  function show() {
    form.hidden=!words.length;
    document.getElementById('wt-missed').textContent=words.length ? [...words[0]].reverse().join('') : 'No missed words';
    input.value='';
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if (input.value.trim().toUpperCase()!==words[0]) {note.textContent='Try another spelling.';return;}
    note.textContent='Correct · '+words.shift();
    storage.set(missedKey,words);
    show();
  };
  document.getElementById('wt-answer').onclick=()=>{note.textContent=words[0];};
  note.textContent='Unscramble a missed word from a previous rack.';
  show();
  document.getElementById('wt-book').showModal();
};
// Opened as ?daily: today's shared rack
let daily = createDailySession('word-twister', 'Word Twister');
let timerInterval = null;
let twistAnimActive = false;

function formatClock(sec) {
  if (sec === null || sec === undefined) return '∞';
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function renderLauncherStats() {
  trailBtn.textContent = `Word trail · ${trailProgress()}/${TRAIL.length}`;
  const hs = (savedStats.highScore || 0).toLocaleString();
  const bs = savedStats.bestStreak || 0;
  launcherStatsEl.textContent = `Best Score: ${hs} • Best Streak: ${bs}`;
}

function persistStats({ finishedRun = false, wonRound = false } = {}) {
  if (!state || state.trail) return;
  if (state.status==='round_over' || state.status==='game_over') storeMissed(state);
  if (!run || finishedRun) saveBest();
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

  storage.updateGameStats('word-twister', {
    highScore,
    gamesPlayed,
    gamesWon,
    bestStreak,
  });
  renderLauncherStats();
}

/** Lifetime counters for achievements (perfect racks, bonus words). */
function bumpExtra(field) {
  if (state.trail) return;
  const extra = storage.getGameStats('word-twister').extra || {};
  storage.updateGameStats('word-twister', { extra: { [field]: (extra[field] || 0) + 1 } });
}

function leaveDaily() {
  if (!daily) return;
  daily = null;
  leaveDailyUrl();
  shell.setStatusText('');
}

function endDailyIfOver() {
  if (!daily || daily.finished || daily.existing || !state || state.status === 'playing') return;
  // A daily is a single round, so a cleared round also ends the game (lost games are counted already)
  if (state.status === 'round_over') persistStats({ finishedRun: true, wonRound: false });
  const found = new Set(state.foundWords);
  const rows = getWordColumns(state).map((col) => `${col.length}: ${col.words.map((w) => (found.has(w.word) ? '🟩' : '⬜')).join('')}`);
  const bonus = (state.bonusFound || []).length;
  finishDaily(daily, {
    won: state.qualified,
    score: state.score,
    headline: state.qualified ? 'Qualified!' : 'No 6-letter word',
    summary: `${state.foundWords.length}/${state.validWords.length} words${bonus ? ` · +${bonus} bonus` : ''} · ${state.score.toLocaleString()} pts`,
    grid: rows.join('\n'),
  }, { onFreePlay: showLauncher });
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function startTimer() {
  stopTimer();
  if (!state || state.timeLeft === null || state.status !== 'playing') return;

  timerInterval = setInterval(() => {
    if (!state || state.status !== 'playing') {
      stopTimer();
      return;
    }
    // The clock holds while the How-to-Play dialog is open
    if (isHelpOpen() || document.hidden) return;
    const prevStatus = state.status;
    state = tickTimer(state, 1);

    if (state.status === 'playing' && state.timeLeft !== null && state.timeLeft > 0 && state.timeLeft <= 10) {
      audio.play('tick');
    }

    if (prevStatus === 'playing' && state.status !== 'playing') {
      stopTimer();
      if (state.status === 'round_over') {
        audio.play('win');
        persistStats({ finishedRun: false, wonRound: true });
      } else {
        audio.play('lose');
        persistStats({ finishedRun: true, wonRound: false });
      }
    }

    // A clock tick alone needs no rebuild of the word list or focused buttons.
    if (state.status==='playing') renderHud();
    else renderGame();
  }, 1000);
}

function showLauncher() {
  leaveDaily();
  stopTimer();
  state = null;
  gameView.classList.add('is-hidden');
  launcherView.classList.remove('is-hidden');
  renderLauncherStats();
}

function startMode(modeId, five=false) {
  run=five;
  audio.play('uiClick');
  leaveDaily();
  state = createGame({ mode: modeId });
  launcherView.classList.add('is-hidden');
  gameView.classList.remove('is-hidden');
  renderGame();
  startTimer();
}

function startDaily() {
  state = createGame({ mode: 'classic-timed', fixedRack: pickRack(6, [], daily.rng, daily.key) });
  launcherView.classList.add('is-hidden');
  gameView.classList.remove('is-hidden');
  shell.setStatusText(dailyLabel(daily));
  renderGame();
  startTimer();
}

function renderHud() {
  const cfg = getModeConfig(state.mode);
  modePillEl.textContent = state.trail ? `Trail ${state.round}/${TRAIL.length}` : run ? 'Five · '+state.round+'/5' : daily ? `Daily #${daily.number}` : cfg.name;
  qualPillEl.classList.toggle('is-hidden', !state.qualified);
  roundValEl.textContent = String(state.round);
  scoreValEl.textContent = state.score.toLocaleString();
  timerValEl.textContent = formatClock(state.timeLeft);
  timerBoxEl.classList.toggle(
    'is-urgent',
    state.status === 'playing' && state.timeLeft !== null && state.timeLeft <= 15
  );
}

function renderWordBoard() {
  const bonusCount = (state.bonusFound || []).length;
  foundCounterEl.classList.toggle('is-trail', !!state.trail);
  foundCounterEl.textContent = state.trail
    ? trailGoals(state).map(g => `${g.length}L ${g.found >= g.target ? '✓' : g.found+'/'+g.target}`).join(' · ')
    : `${state.foundWords.length} / ${state.validWords.length} words` +
    (bonusCount ? ` · +${bonusCount} bonus` : '');

  feedbackLineEl.className = 'feedback-line';
  if (state.lastFeedback) {
    feedbackLineEl.textContent = state.lastFeedback.message;
    if (state.lastFeedback.type === 'pangram' || state.lastFeedback.type === 'lightning_advance') {
      feedbackLineEl.classList.add('is-pangram');
    } else if (state.lastFeedback.type === 'correct' || state.lastFeedback.type === 'bonus') {
      feedbackLineEl.classList.add('is-good');
    } else if (state.lastFeedback.type === 'hint') {
      feedbackLineEl.classList.add('is-hint');
    } else {
      feedbackLineEl.classList.add('is-bad');
    }
  } else {
    feedbackLineEl.textContent =
      state.trail ? 'Fill each length · board words only' : state.mode === 'lightning'
        ? 'Find the 6-letter pangram for +30s!'
        : `Find a ${state.rackSize}-letter word to qualify`;
  }

  const columns = getWordColumns(state);
  const frag = document.createDocumentFragment();

  for (const col of columns) {
    const colEl = document.createElement('div');
    colEl.className = 'word-col';
    // The full-length column is the one that qualifies you; small layouts show it first
    if (col.length === state.rackSize) colEl.classList.add('is-target');

    const headEl = document.createElement('div');
    headEl.className = 'word-col-head';
    headEl.textContent = col.length + 'L · ' + col.words.filter(item=>item.found).length + '/'+col.words.length;
    colEl.appendChild(headEl);

    const listEl = document.createElement('div');
    listEl.className = 'word-list';

    for (const item of col.words) {
      const slotEl = document.createElement('div');
      slotEl.className = 'word-slot';
      if (item.found) slotEl.classList.add('is-found');
      if (item.missed) slotEl.classList.add('is-missed');
      if (item.length === state.rackSize) slotEl.classList.add('is-pangram');

      const showLetters = item.found || item.missed;
      [...item.word].forEach((ch, i) => {
        const cell = document.createElement('span');
        cell.className = 'slot-cell';
        const hinted = !showLetters && i < item.hintLetters;
        if (hinted) cell.classList.add('is-hint');
        cell.textContent = showLetters || hinted ? ch : '\u00A0';
        slotEl.appendChild(cell);
      });
      listEl.appendChild(slotEl);
    }

    colEl.appendChild(listEl);
    frag.appendChild(colEl);
  }

  // Bonus words: real words outside this round's list, shown in their own column
  const bonusWords = state.bonusFound || [];
  if (bonusWords.length > 0) {
    const colEl = document.createElement('div');
    colEl.className = 'word-col is-bonus-col';
    const headEl = document.createElement('div');
    headEl.className = 'word-col-head';
    headEl.textContent = 'Bonus';
    colEl.appendChild(headEl);
    const listEl = document.createElement('div');
    listEl.className = 'word-list';
    for (const word of bonusWords) {
      const slotEl = document.createElement('div');
      slotEl.className = 'word-slot is-found is-bonus';
      slotEl.setAttribute('aria-label', `Bonus word ${word}`);
      for (const ch of word) {
        const cell = document.createElement('span');
        cell.className = 'slot-cell';
        cell.textContent = ch;
        slotEl.appendChild(cell);
      }
      listEl.appendChild(slotEl);
    }
    colEl.appendChild(listEl);
    frag.appendChild(colEl);
  }

  wordColumnsEl.innerHTML = '';
  wordColumnsEl.appendChild(frag);
}

function renderBanner() {
  bank.hidden=true;
  roundBannerEl.classList.remove('is-hidden', 'is-gameover');
  if (state.status === 'playing') {
    roundBannerEl.classList.add('is-hidden');
    return;
  }

  const missedCount = state.validWords.length - state.foundWords.length;
  if (state.status === 'round_over') {
    roundBannerTitleEl.textContent = `🎉 Round ${state.round} Cleared!`;
    roundBannerSubEl.textContent =
      missedCount === 0
        ? `Perfect! All ${state.validWords.length} words found!`
        : `Found ${state.foundWords.length}/${state.validWords.length} — missed words shown in red.`;
    bannerPrimaryBtn.textContent = 'Next Round →';
  } else {
    roundBannerEl.classList.add('is-gameover');
    roundBannerTitleEl.textContent = `Game Over — Score: ${state.score.toLocaleString()}`;
    roundBannerSubEl.textContent = `Found ${state.foundWords.length}/${state.validWords.length} words • Missed words revealed in red.`;
    bannerPrimaryBtn.textContent = 'Play Again';
  }
  if (state.trail) {
    roundBannerTitleEl.textContent = state.qualified ? 'Trail stage clear!' : 'Stage unfinished';
    bannerPrimaryBtn.textContent = !state.qualified ? 'Retry' : state.round === TRAIL.length ? 'Finish trail' : 'Next stage →';
  }
  if (run && state.status==='round_over') {
    roundBannerTitleEl.textContent='Rack '+state.round+' cleared';
    roundBannerSubEl.textContent=state.round===5?'Bank the final bonus!':'Bank +'+risk()+' or risk it for +'+(risk()*2+500)+' next rack.';
    bank.hidden=state.round===5;
    bank.textContent='Bank +'+risk();
    bannerPrimaryBtn.textContent=state.round===5?'Bank +'+risk():'Push on';
  } else if (state.status==='banked') {
    roundBannerEl.classList.remove('is-gameover');
    roundBannerTitleEl.textContent='Banked · '+state.score+' pts';
    roundBannerSubEl.textContent=state.round+' of 5 racks cleared';
  }
  if (daily) {
    roundBannerEl.classList.toggle('is-gameover', !state.qualified);
    roundBannerTitleEl.textContent = state.qualified ? '🎉 Daily done!' : `Daily over — ${state.score.toLocaleString()} pts`;
    roundBannerSubEl.textContent = `Found ${state.foundWords.length}/${state.validWords.length} words • missed words shown in red.`;
    bannerPrimaryBtn.textContent = 'Free Play';
  }
}

function renderTraysAndControls() {
  const isPlaying = state.status === 'playing';
  const is7 = state.rackSize === 7;
  guessTrayEl.classList.toggle('is-7', is7);
  rackTrayEl.classList.toggle('is-7', is7);

  const byId = new Map(state.rackTiles.map((t) => [t.id, t]));

  // Render guess tray slots
  const guessFrag = document.createDocumentFragment();
  for (let i = 0; i < state.rackSize; i++) {
    const slot = document.createElement('div');
    slot.className = 'guess-slot';
    const tileId = state.guessTileIds[i];
    if (tileId !== undefined) {
      const tileObj = byId.get(tileId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wood-tile is-placed';
      btn.textContent = tileObj ? tileObj.letter : '';
      btn.disabled = !isPlaying;
      btn.dataset.guessIndex = String(i);
      slot.appendChild(btn);
    }
    guessFrag.appendChild(slot);
  }
  guessTrayEl.innerHTML = '';
  guessTrayEl.appendChild(guessFrag);

  // Render available rack tiles
  const usedSet = new Set(state.guessTileIds);
  const rackFrag = document.createDocumentFragment();
  for (const tile of state.rackTiles) {
    const used = usedSet.has(tile.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wood-tile';
    if (used) btn.classList.add('is-used');
    if (twistAnimActive && !used) btn.classList.add('is-twisting');
    btn.textContent = tile.letter;
    btn.disabled = !isPlaying || used;
    btn.dataset.tileId = String(tile.id);
    rackFrag.appendChild(btn);
  }
  rackTrayEl.innerHTML = '';
  rackTrayEl.appendChild(rackFrag);

  // Controls
  twistBtn.disabled = !isPlaying;
  enterBtn.disabled = !isPlaying || state.guessTileIds.length < 3;
  lastWordBtn.disabled = !isPlaying || !state.lastSubmittedWord;
  clearBtn.disabled = !isPlaying || state.guessTileIds.length === 0;
  hintBtn.disabled = !isPlaying;
  roundEndBtn.disabled = !isPlaying;
  roundEndBtn.classList.toggle('is-qualified', isPlaying && state.qualified);
  roundEndBtn.textContent = state.qualified && state.mode !== 'lightning' ? (daily ? 'FINISH' : 'NEXT RACK') : 'GIVE UP';
}

function renderGame() {
  if (!state) return;
  renderHud();
  renderWordBoard();
  renderBanner();
  renderTraysAndControls();
  endDailyIfOver();
}

function handleTwist() {
  if (!state || state.status !== 'playing') return;
  audio.play('twist');
  state = twistRack(state);
  twistAnimActive = true;
  renderTraysAndControls();
  setTimeout(() => {
    twistAnimActive = false;
  }, 260);
}

function handleHint() {
  if (!state || state.status !== 'playing') return;
  const { state: nextState, result } = useHint(state);
  state = nextState;
  if (!result.ok) {
    audio.play('wrong');
    renderWordBoard();
    return;
  }
  audio.play('hint');
  renderHud();
  renderWordBoard();
}

function handleSubmit() {
  if (!state || state.status !== 'playing') return;
  const previous=state;
  const { state: nextState, result } = submitGuess(state);
  if (result.autoAdvanced) storeMissed({...previous,foundWords:[...previous.foundWords,result.word]});
  state = nextState;

  if (result.accepted) {
    if (state.trail && state.qualified) storage.set(trailKey, Math.max(state.round, trailProgress()));
    if (result.bonus) bumpExtra('bonusWords');
    if (result.clearedAll) bumpExtra('perfectRacks');
    if (result.isPangram || result.autoAdvanced) {
      audio.play('pangram');
    } else {
      audio.play(result.bonus ? 'line' : 'correct');
    }

    if (result.autoAdvanced) {
      persistStats({ finishedRun: false, wonRound: true });
    } else if (state.status === 'round_over') {
      stopTimer();
      audio.play('win');
      persistStats({ finishedRun: false, wonRound: true });
    } else {
      persistStats({ finishedRun: false, wonRound: false });
    }
  } else {
    audio.play(result.reason === 'duplicate' ? 'undo' : 'wrong');
  }

  renderGame();
}

function handleRoundEndBtn() {
  if (!state || state.status !== 'playing') return;
  const isAdvancing = state.qualified && state.mode !== 'lightning';
  state = endRound(state, { giveUp: !isAdvancing });
  stopTimer();

  if (state.status === 'round_over') {
    audio.play('win');
    persistStats({ finishedRun: false, wonRound: true });
  } else {
    audio.play('lose');
    persistStats({ finishedRun: true, wonRound: false });
  }
  renderGame();
}

function handleBannerPrimary() {
  if (!state || state.status==='playing') return;
  if (state.trail) {
    const next = state.qualified ? state.round : state.round - 1;
    return next === TRAIL.length ? showLauncher() : launchTrail(next);
  }
  if (run && state.round===5 && state.status==='round_over') return cashOut();
  audio.play('uiClick');
  if (daily) {
    showLauncher();
    return;
  }
  if (state.status === 'round_over') {
    state = nextRound(state);
    renderGame();
    startTimer();
  } else {
    startMode(state.mode,run);
  }
}

// Event Listeners
for (const btn of modeButtons) {
  btn.addEventListener('click', () => startMode(btn.dataset.startMode));
}

backToModesBtn.addEventListener('click', () => {
  audio.play('uiClick');
  showLauncher();
});

bannerModesBtn.addEventListener('click', () => {
  audio.play('uiClick');
  showLauncher();
});

bannerPrimaryBtn.addEventListener('click', handleBannerPrimary);

rackTrayEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tile-id]');
  if (!btn || btn.disabled || !state) return;
  audio.play('tileTap');
  state = pickTile(state, Number(btn.dataset.tileId));
  renderTraysAndControls();
});

guessTrayEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-guess-index]');
  if (!btn || btn.disabled || !state) return;
  audio.play('tileTap');
  state = removeGuessAt(state, Number(btn.dataset.guessIndex));
  renderTraysAndControls();
});

twistBtn.addEventListener('click', handleTwist);
enterBtn.addEventListener('click', handleSubmit);

lastWordBtn.addEventListener('click', () => {
  if (!state || state.status !== 'playing' || !state.lastSubmittedWord) return;
  audio.play('tileTap');
  state = recallLastWord(state);
  renderTraysAndControls();
});

clearBtn.addEventListener('click', () => {
  if (!state || state.status !== 'playing') return;
  audio.play('uiClick');
  state = clearGuess(state);
  renderTraysAndControls();
});

roundEndBtn.addEventListener('click', handleRoundEndBtn);
hintBtn.addEventListener('click', handleHint);

// Desktop Physical Keyboard Support
window.addEventListener('keydown', (e) => {
  if (!state || e.ctrlKey || e.metaKey || e.altKey || isHelpOpen()) return;

  if (state.status !== 'playing') {
    if (e.target===bank || e.target===bannerModesBtn || e.repeat) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handleBannerPrimary();
    }
    return;
  }

  if (e.key === ' ') {
    e.preventDefault();
    handleTwist();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    handleSubmit();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    if (state.guessTileIds.length > 0) {
      audio.play('erase');
      state = removeLastTile(state);
      renderTraysAndControls();
    }
  } else if (e.key === '?') {
    e.preventDefault();
    handleHint();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    if (state.guessTileIds.length > 0) {
      audio.play('uiClick');
      state = clearGuess(state);
      renderTraysAndControls();
    }
  } else if (/^[a-zA-Z]$/.test(e.key)) {
    const beforeLen = state.guessTileIds.length;
    state = pickLetter(state, e.key);
    if (state.guessTileIds.length > beforeLen) {
      audio.play('tileTap');
      renderTraysAndControls();
    }
  }
});

// Initial render
renderLauncherStats();
document.getElementById('dailyBtn')?.addEventListener('click', () => {
  audio.play('uiClick');
  window.location.search = '?daily';
});
if (daily && !daily.existing) {
  startDaily();
} else if (daily) {
  const session = daily;
  leaveDaily();
  showDailyDialog(session);
}
