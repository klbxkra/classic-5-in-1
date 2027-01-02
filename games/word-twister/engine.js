import { RACKS_6, RACKS_7, getValidSubwords, isBonusWord } from './dictionary.js';

export const TRAIL = [
  'ARCADE', 'BASKET', 'CASTLE', 'CARPET', 'FRIEND', 'DREAMS',
  'DANGER', 'LISTEN', 'ANSWER', 'ISLAND', 'LADDER', 'GENIUS',
  'AIRPORT', 'ALGEBRA', 'ARCHIVE', 'BLANKET', 'CARTOON', 'CHAMBER',
  'BRIDGES', 'CLIMATE', 'CAPTURE', 'CHAPTER', 'CENTRAL', 'CONTEST',
];

export function startTrail(index) {
  return {
    ...createGame({mode: 'classic-untimed', fixedRack: TRAIL[index]}),
    trail: true,
    round: index + 1,
  };
}

export function trailGoals(state) {
  const n = (state.round - 1) % 12;
  const quotas = [1 + Math.floor(n/3), 1 + Math.floor((n+1)/3), Math.floor(n/5), 1];
  return [3, 4, 5, state.rackSize].map((length, i) => ({
    length, target: quotas[i],
    found: state.foundWords.filter(w => w.length === length).length,
  })).filter(goal => goal.target);
}

export const MODES = {
  'classic-timed': {
    id: 'classic-timed',
    series: 1,
    name: 'Classic Timed',
    rackSize: 6,
    durationSec: 120,
    continuousClock: false,
    pangramTimeBonus: 0,
    autoAdvanceOnPangram: false,
  },
  'classic-untimed': {
    id: 'classic-untimed',
    series: 1,
    name: 'Classic Untimed',
    rackSize: 6,
    durationSec: null,
    continuousClock: false,
    pangramTimeBonus: 0,
    autoAdvanceOnPangram: false,
  },
  'lightning': {
    id: 'lightning',
    series: 2,
    name: 'Rush Mode',
    rackSize: 6,
    durationSec: 180,
    continuousClock: true,
    pangramTimeBonus: 30,
    autoAdvanceOnPangram: true,
  },
  'master-7': {
    id: 'master-7',
    series: 2,
    name: '7-Letter Master',
    rackSize: 7,
    durationSec: 150,
    continuousClock: false,
    pangramTimeBonus: 0,
    autoAdvanceOnPangram: false,
  },
};

export const WORD_POINTS = {
  3: 100,
  4: 200,
  5: 350,
  6: 600,
  7: 1000,
};

export const PANGRAM_BONUS = {
  6: 1000,
  7: 1500,
};

export const CLEAR_ALL_BONUS = 500;

/** Real but less common words: accepted for these points, never required. */
export const BONUS_WORD_POINTS = {
  3: 50,
  4: 100,
  5: 175,
  6: 300,
  7: 500,
};

/** Score cost of revealing one letter with the Hint button. */
export const HINT_COST = 50;

export function getModeConfig(mode) {
  return MODES[mode] || MODES['classic-timed'];
}

export function scoreWord(word, rackSize) {
  const len = word.length;
  const base = WORD_POINTS[len] || 100;
  const isPangram = len === rackSize;
  const pangramBonus = isPangram ? (PANGRAM_BONUS[rackSize] || 1000) : 0;
  return { base, pangramBonus, total: base + pangramBonus, isPangram };
}

/**
 * Fisher-Yates shuffle returning a new array.
 * If ensureDifferent is true and there are >= 2 distinct letters, retries up to 8 times
 * so the player always sees a visible twist!
 */
export function shuffleLetters(letters, rng = Math.random, ensureDifferent = true) {
  const original = [...letters];
  if (original.length <= 1) return original;

  const hasDistinct = new Set(original).size > 1;
  const maxAttempts = ensureDifferent && hasDistinct ? 8 : 1;

  let arr = [...original];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    arr = [...original];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    if (!ensureDifferent || !hasDistinct || arr.some((ch, idx) => ch !== original[idx])) {
      return arr;
    }
  }

  // Deterministic fallback rotation if RNG kept returning identical order
  if (ensureDifferent && hasDistinct && arr.every((ch, idx) => ch === original[idx])) {
    arr.push(arr.shift());
  }
  return arr;
}

export function pickRack(rackSize, usedRacks = [], rng = Math.random, dailyKey = '') {
  const legacy = dailyKey && dailyKey < '2027-01-01';
  const pool = rackSize === 7 ? RACKS_7 : legacy ? RACKS_6.slice(0, 514) : RACKS_6;
  let candidates = pool;
  if (usedRacks.length) {
    const usedSet = new Set(usedRacks.map((r) => r.toUpperCase()));
    const remaining = pool.filter(r => !usedSet.has(r));
    if (remaining.length) candidates = remaining;
  }
  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  return candidates[idx];
}

function buildRoundFields({ rack, rng = Math.random }) {
  const upperRack = rack.toUpperCase();
  const validWords = getValidSubwords(upperRack);
  const shuffled = shuffleLetters(Array.from(upperRack), rng, true);
  const rackTiles = shuffled.map((letter, id) => ({ id, letter }));

  return {
    rackWord: upperRack,
    rackTiles,
    guessTileIds: [],
    validWords,
    foundWords: [],
    qualified: false,
    lastSubmittedWord: '',
    bonusFound: [],
    hints: {},
  };
}

/**
 * Create a new Word Twister game state.
 */
export function createGame({ mode = 'classic-timed', rng = Math.random, fixedRack = null } = {}) {
  const cfg = getModeConfig(mode);
  const rack = fixedRack ? fixedRack.toUpperCase() : pickRack(cfg.rackSize, [], rng);
  const roundFields = buildRoundFields({ rack, rng });

  return {
    mode: cfg.id,
    series: cfg.series,
    rackSize: rack.length,
    round: 1,
    score: 0,
    streak: 0,
    bestStreak: 0,
    roundsCleared: 0,
    timeLeft: cfg.durationSec,
    status: 'playing', // 'playing' | 'round_over' | 'game_over'
    usedRacks: [rack],
    ...roundFields,
    lastFeedback: null,
  };
}

/**
 * Pick an available rack tile by tile ID and append it to the guess tray.
 */
export function pickTile(state, tileId) {
  if (state.status !== 'playing') return state;
  const exists = state.rackTiles.some((t) => t.id === tileId);
  if (!exists || state.guessTileIds.includes(tileId)) return state;
  return {
    ...state,
    guessTileIds: [...state.guessTileIds, tileId],
  };
}

/**
 * Pick the first unused rack tile matching a letter (for physical keyboard typing).
 */
export function pickLetter(state, rawLetter) {
  if (state.status !== 'playing') return state;
  const letter = String(rawLetter || '').trim().toUpperCase();
  if (!/^[A-Z]$/.test(letter)) return state;

  const tile = state.rackTiles.find(
    (t) => t.letter === letter && !state.guessTileIds.includes(t.id)
  );
  if (!tile) return state;
  return pickTile(state, tile.id);
}

/**
 * Remove the last placed tile from the guess tray (Backspace).
 */
export function removeLastTile(state) {
  if (state.status !== 'playing' || state.guessTileIds.length === 0) return state;
  return {
    ...state,
    guessTileIds: state.guessTileIds.slice(0, -1),
  };
}

/**
 * Remove a tile at a specific position in the guess tray.
 */
export function removeGuessAt(state, guessIndex) {
  if (state.status !== 'playing') return state;
  if (guessIndex < 0 || guessIndex >= state.guessTileIds.length) return state;
  const next = state.guessTileIds.slice();
  next.splice(guessIndex, 1);
  return {
    ...state,
    guessTileIds: next,
  };
}

/**
 * Clear all tiles from the guess tray back to the rack.
 */
export function clearGuess(state) {
  if (state.status !== 'playing' || state.guessTileIds.length === 0) return state;
  return {
    ...state,
    guessTileIds: [],
  };
}

/**
 * Get the current word string formed in the guess tray.
 */
export function getCurrentGuess(state) {
  const byId = new Map(state.rackTiles.map((t) => [t.id, t.letter]));
  return state.guessTileIds.map((id) => byId.get(id) || '').join('');
}

/**
 * TWIST: Shuffle the order of rack tiles.
 */
export function twistRack(state, rng = Math.random) {
  if (state.status !== 'playing') return state;
  const ids = state.rackTiles.map((t) => t.id);
  const byId = new Map(state.rackTiles.map((t) => [t.id, t]));
  const lettersBefore = state.rackTiles.map((t) => t.letter);

  // Shuffle tile objects while ensuring letter order changes if possible
  const hasDistinct = new Set(lettersBefore).size > 1;
  let shuffledIds = [...ids];
  for (let attempt = 0; attempt < (hasDistinct ? 8 : 1); attempt++) {
    shuffledIds = [...ids];
    for (let i = shuffledIds.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = shuffledIds[i];
      shuffledIds[i] = shuffledIds[j];
      shuffledIds[j] = tmp;
    }
    const changed = shuffledIds.some((id, idx) => byId.get(id).letter !== lettersBefore[idx]);
    if (!hasDistinct || changed) break;
  }

  if (hasDistinct && shuffledIds.every((id, idx) => byId.get(id).letter === lettersBefore[idx])) {
    shuffledIds.push(shuffledIds.shift());
  }

  return {
    ...state,
    rackTiles: shuffledIds.map((id) => byId.get(id)),
  };
}

/**
 * RECALL: Re-populate the guess tray with the last submitted word.
 */
export function recallLastWord(state) {
  if (state.status !== 'playing' || !state.lastSubmittedWord) return state;
  let next = clearGuess(state);
  for (const ch of state.lastSubmittedWord) {
    next = pickLetter(next, ch);
  }
  return next;
}

/**
 * Submit the current guess tray word.
 * Returns { state, result }.
 */
export function submitGuess(state, { rng = Math.random, fixedNextRack = null } = {}) {
  if (state.status !== 'playing') {
    return { state, result: { accepted: false, reason: 'not_playing', word: '' } };
  }

  const word = getCurrentGuess(state);
  if (word.length < 3) {
    return {
      state: {
        ...state,
        guessTileIds: [],
        lastFeedback: { type: 'short', word, message: 'Words must be at least 3 letters.' },
      },
      result: { accepted: false, reason: 'too_short', word },
    };
  }

  // Record lastSubmittedWord for the RECALL button
  const baseNext = {
    ...state,
    guessTileIds: [],
    lastSubmittedWord: word,
  };

  if (state.foundWords.includes(word) || (state.bonusFound || []).includes(word)) {
    const wasBonus = !state.foundWords.includes(word);
    return {
      state: {
        ...baseNext,
        lastFeedback: {
          type: 'duplicate',
          word,
          message: wasBonus ? `Already found bonus word "${word}"!` : `Already found "${word}"!`,
        },
      },
      result: { accepted: false, reason: 'duplicate', word },
    };
  }

  // A real word that isn't one of this round's slots: extra points, nothing required
  const rushBonus = state.mode === 'lightning' && word.length === state.rackSize &&
    !state.validWords.includes(word) && isBonusWord(word);
  if (!rushBonus && !state.validWords.includes(word) && isBonusWord(word)) {
    const pointsEarned = BONUS_WORD_POINTS[word.length] || 50;
    const fullLength = word.length === state.rackSize;
    return {
      state: {
        ...baseNext,
        score: state.score + pointsEarned,
        bonusFound: [...(state.bonusFound || []), word],
        qualified: state.qualified || fullLength,
        lastFeedback: { type: 'bonus', word, pointsEarned, message: `Bonus word "${word}" +${pointsEarned} pts` },
      },
      result: {
        accepted: true,
        bonus: true,
        word,
        pointsEarned,
        isPangram: false,
        clearedAll: false,
        autoAdvanced: false,
        bonusTime: 0,
      },
    };
  }

  if (!rushBonus && !state.validWords.includes(word)) {
    return {
      state: {
        ...baseNext,
        lastFeedback: { type: 'invalid', word, message: `"${word}" is not in the word list.` },
      },
      result: { accepted: false, reason: 'invalid', word },
    };
  }

  // Valid new word!
  const cfg = getModeConfig(state.mode);
  const foundWords = rushBonus ? state.foundWords : [...state.foundWords, word];
  const { base, pangramBonus, total, isPangram } = scoreWord(word, state.rackSize);
  const clearedAll = foundWords.length === state.validWords.length;
  const clearAllBonus = clearedAll ? CLEAR_ALL_BONUS : 0;
  const pointsEarned = total + clearAllBonus;
  const qualified = state.qualified || isPangram;

  let nextState = {
    ...baseNext,
    score: state.score + pointsEarned,
    foundWords,
    qualified,
    lastFeedback: {
      type: isPangram ? 'pangram' : 'correct',
      word,
      pointsEarned,
      isPangram,
      clearedAll,
      message: isPangram
        ? `PANGRAM! "${word}" +${pointsEarned} pts!`
        : clearedAll
          ? `ALL WORDS CLEARED! "${word}" +${pointsEarned} pts!`
          : `"${word}" +${pointsEarned} pts`,
    },
  };

  // Lightning Mode: instant +30s and auto-advance on pangram (or clear-all)
  if (cfg.autoAdvanceOnPangram && (isPangram || clearedAll)) {
    const bonusTime = isPangram ? cfg.pangramTimeBonus : 0;
    const nextStreak = state.streak + 1;
    const nextBestStreak = Math.max(state.bestStreak, nextStreak);
    const nextRack = fixedNextRack
      ? fixedNextRack.toUpperCase()
      : pickRack(cfg.rackSize, state.usedRacks, rng);
    const nextRoundFields = buildRoundFields({ rack: nextRack, rng });
    const usedRacks = state.usedRacks.includes(nextRack)
      ? [nextRack]
      : [...state.usedRacks, nextRack];

    nextState = {
      ...nextState,
      round: state.round + 1,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      roundsCleared: state.roundsCleared + 1,
      timeLeft: state.timeLeft !== null ? state.timeLeft + bonusTime : null,
      usedRacks,
      ...nextRoundFields,
      lastFeedback: {
        type: 'lightning_advance',
        word,
        pointsEarned,
        bonusTime,
        message: `⚡ PANGRAM! "${word}" +${pointsEarned} pts & +${bonusTime}s!`,
      },
    };

    return {
      state: nextState,
      result: {
        accepted: true,
        word,
        pointsEarned,
        base,
        pangramBonus,
        clearAllBonus,
        isPangram,
        clearedAll,
        autoAdvanced: true,
        bonus: rushBonus,
        bonusTime,
      },
    };
  }

  if (state.trail) {
    nextState.qualified = trailGoals(nextState).every(g => g.found >= g.target);
    if (nextState.qualified) nextState = endRound(nextState);
  }

  // If all words cleared in non-lightning modes, finish round as qualified win!
  if (clearedAll) {
    const nextStreak = state.streak + 1;
    nextState = {
      ...nextState,
      status: 'round_over',
      streak: nextStreak,
      bestStreak: Math.max(state.bestStreak, nextStreak),
      roundsCleared: state.roundsCleared + 1,
    };
  }

  return {
    state: nextState,
    result: {
      accepted: true,
      word,
      pointsEarned,
      base,
      pangramBonus,
      clearAllBonus,
      isPangram,
      clearedAll,
      autoAdvanced: false,
      bonusTime: 0,
    },
  };
}

/**
 * Tick the countdown timer by `deltaSeconds` (default 1).
 */
export function tickTimer(state, deltaSeconds = 1) {
  if (state.status !== 'playing' || state.timeLeft === null) return state;
  const nextTime = Math.max(0, state.timeLeft - deltaSeconds);
  if (nextTime > 0) {
    return { ...state, timeLeft: nextTime };
  }
  return endRound({ ...state, timeLeft: 0 }, { giveUp: false });
}

/**
 * End the current round (time expired, Next Round pressed while qualified, or Give Up).
 */
export function endRound(state, { giveUp = false } = {}) {
  if (state.status !== 'playing') return state;
  const cfg = getModeConfig(state.mode);

  // In Lightning mode, running out of time or giving up ends the run
  if (cfg.continuousClock && (giveUp || (state.timeLeft !== null && state.timeLeft <= 0))) {
    return {
      ...state,
      status: 'game_over',
      guessTileIds: [],
    };
  }

  if (!giveUp && state.qualified) {
    const nextStreak = state.streak + 1;
    return {
      ...state,
      status: 'round_over',
      streak: nextStreak,
      bestStreak: Math.max(state.bestStreak, nextStreak),
      roundsCleared: state.roundsCleared + 1,
      guessTileIds: [],
    };
  }

  return {
    ...state,
    status: 'game_over',
    streak: 0,
    guessTileIds: [],
  };
}

/**
 * Advance to the next round after `'round_over'`.
 */
export function nextRound(state, { rng = Math.random, fixedRack = null } = {}) {
  if (state.status !== 'round_over') return state;
  const cfg = getModeConfig(state.mode);
  const rack = fixedRack ? fixedRack.toUpperCase() : pickRack(cfg.rackSize, state.usedRacks, rng);
  const roundFields = buildRoundFields({ rack, rng });
  const usedRacks = state.usedRacks.includes(rack) ? [rack] : [...state.usedRacks, rack];

  return {
    ...state,
    round: state.round + 1,
    timeLeft: cfg.continuousClock ? state.timeLeft : cfg.durationSec,
    status: 'playing',
    usedRacks,
    ...roundFields,
    lastFeedback: null,
  };
}

/**
 * Group valid words into columns sorted by length (3..rackSize) then alphabetically.
 */
export function getWordColumns(state) {
  const foundSet = new Set(state.foundWords);
  const revealMissed = state.status !== 'playing';
  const groups = new Map();

  for (const word of state.validWords) {
    const len = word.length;
    if (!groups.has(len)) groups.set(len, []);
    const found = foundSet.has(word);
    groups.get(len).push({
      word,
      length: len,
      found,
      missed: !found && revealMissed,
      hintLetters: found ? 0 : (state.hints && state.hints[word]) || 0,
    });
  }

  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([length, words]) => ({
      length,
      words: words.sort((a, b) => a.word.localeCompare(b.word)),
    }));
}

/**
 * HINT: reveal the next letter of a word the player hasn't found yet, for HINT_COST points.
 * Aims at the full-length (qualifying) word until the round is qualified, then the shortest
 * unfound word. A word is never revealed completely; the last letter is left to the player.
 */
export function useHint(state) {
  if (state.status !== 'playing') {
    return { state, result: { ok: false, reason: 'not_playing' } };
  }
  if (state.score < HINT_COST) {
    return {
      state: {
        ...state,
        lastFeedback: { type: 'hint', message: `Hints cost ${HINT_COST} pts: find a word first!` },
      },
      result: { ok: false, reason: 'not_enough_points' },
    };
  }
  const hints = state.hints || {};
  const found = new Set(state.foundWords);
  const needed = state.trail && trailGoals(state).filter(g => g.found < g.target).map(g => g.length);
  const open = state.validWords.filter((w) => !found.has(w) && (hints[w] || 0) < w.length - 1
    && (!needed || needed.includes(w.length)));
  if (open.length === 0) {
    return { state, result: { ok: false, reason: 'no_hints_left' } };
  }

  const fullLength = open.filter((w) => w.length === state.rackSize);
  const pool = !state.qualified && fullLength.length > 0 ? fullLength : open;
  // Keep revealing a word that already shows letters before starting a new one
  const started = pool.filter((w) => (hints[w] || 0) > 0);
  const choices = (started.length > 0 ? started : pool)
    .slice()
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
  const word = choices[0];
  const revealed = (hints[word] || 0) + 1;
  const cost = HINT_COST;

  return {
    state: {
      ...state,
      score: state.score - cost,
      hints: { ...hints, [word]: revealed },
      lastFeedback: {
        type: 'hint',
        word,
        message: `Hint: ${word.slice(0, revealed)}${'_'.repeat(word.length - revealed)}${cost ? ` (-${cost} pts)` : ''}`,
      },
    },
    result: { ok: true, word, revealed, cost },
  };
}
