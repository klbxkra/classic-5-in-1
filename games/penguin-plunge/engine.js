import { PHRASES } from './phrases.js';

export const MAX_STRIKES = 4;
export const CLASSIC_ROUNDS = 10;

export const BASE_LETTER_POINTS = 50;
export const ROUND_CLEAR_BONUS = 250;
export const FLAWLESS_BONUS = 300;
export const ARCADE_TROPHY_BONUS = 1000;

const LETTER_RE = /^[A-Z]$/;

/**
 * Normalize raw input into a single uppercase A-Z letter, or null if invalid.
 */
export function normalizeLetter(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().toUpperCase();
  return LETTER_RE.test(trimmed) ? trimmed : null;
}

/**
 * Returns true if a single character is an A-Z guessable letter.
 */
export function isGuessableChar(ch) {
  return typeof ch === 'string' && ch.length === 1 && LETTER_RE.test(ch.toUpperCase());
}

/**
 * Returns sorted array of unique uppercase A-Z letters present in a phrase.
 */
export function getUniqueLetters(phrase) {
  const set = new Set();
  for (const ch of String(phrase).toUpperCase()) {
    if (LETTER_RE.test(ch)) {
      set.add(ch);
    }
  }
  return [...set].sort();
}

/**
 * Count occurrences of an uppercase A-Z letter in a phrase.
 */
export function countLetterOccurrences(phrase, letter) {
  const upperLetter = normalizeLetter(letter);
  if (!upperLetter) return 0;
  let count = 0;
  for (const ch of String(phrase).toUpperCase()) {
    if (ch === upperLetter) count++;
  }
  return count;
}

/**
 * Mask a phrase into a plain string where unguessed A-Z letters become '_',
 * while guessed letters and all punctuation/spaces/apostrophes/hyphens are visible.
 */
export function getMaskedString(phrase, guessedLetters = []) {
  const guessedSet = new Set(Array.from(guessedLetters, (l) => String(l).toUpperCase()));
  let out = '';
  for (const ch of String(phrase)) {
    const upper = ch.toUpperCase();
    if (LETTER_RE.test(upper)) {
      out += guessedSet.has(upper) ? upper : '_';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Group phrase into words for responsive rendering without mid-word splits.
 * Each word is an array of cell objects:
 * { char, isLetter, revealed, missed }
 */
export function getBoardWords(phrase, guessedLetters = [], revealAll = false) {
  const guessedSet = new Set(Array.from(guessedLetters, (l) => String(l).toUpperCase()));
  const rawWords = String(phrase).trim().split(/\s+/).filter(Boolean);
  return rawWords.map((word) =>
    Array.from(word).map((ch) => {
      const upper = ch.toUpperCase();
      const isLetter = LETTER_RE.test(upper);
      if (!isLetter) {
        return { char: ch, isLetter: false, revealed: true, missed: false };
      }
      const wasGuessed = guessedSet.has(upper);
      return {
        char: upper,
        isLetter: true,
        revealed: wasGuessed || revealAll,
        missed: !wasGuessed && revealAll,
      };
    })
  );
}

/**
 * Streak multiplier: starts at 1.0x at streak 0, +0.25x per consecutive round won, capped at 3.5x.
 */
export function getStreakMultiplier(streak) {
  const safeStreak = Math.max(0, Math.floor(Number(streak) || 0));
  return 1 + Math.min(safeStreak, 10) * 0.25;
}

/**
 * Target difficulty for progressive 10-round Classic Arcade mode.
 */
export function getTargetDifficulty(round) {
  if (round <= 3) return 1;
  if (round <= 7) return 2;
  return 3;
}

/**
 * Pick an unused phrase from the pool, respecting category filter and progressive difficulty.
 */
export function pickPhraseForRound(
  phrases = PHRASES,
  { usedPhrases = [], round = 1, mode = 'classic', category = 'All', rng = Math.random } = {}
) {
  const usedSet = new Set(usedPhrases.map((p) => String(p).toUpperCase()));
  let pool = category && category !== 'All'
    ? phrases.filter((item) => item.category === category)
    : phrases;

  if (pool.length === 0) {
    pool = phrases;
  }

  let unused = pool.filter((item) => !usedSet.has(item.phrase.toUpperCase()));
  if (unused.length === 0) {
    // All phrases in this filter have been used; recycle pool cleanly
    unused = pool;
  }

  let candidates = unused;
  if (mode === 'classic') {
    const targetDiff = getTargetDifficulty(round);
    const matchingDiff = unused.filter((item) => item.difficulty === targetDiff);
    if (matchingDiff.length > 0) {
      candidates = matchingDiff;
    }
  }

  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  return candidates[idx];
}

/**
 * Create a fresh Penguin Plunge game state.
 */
export function createGame({
  mode = 'classic',
  phrases = PHRASES,
  category = 'All',
  rng = Math.random,
  fixedPhrase = null,
} = {}) {
  const normalizedMode = mode === 'endless' ? 'endless' : 'classic';
  const currentPhrase = fixedPhrase
    ? { difficulty: 1, category: 'General', ...fixedPhrase }
    : pickPhraseForRound(phrases, { usedPhrases: [], round: 1, mode: normalizedMode, category, rng });

  return {
    mode: normalizedMode,
    categoryFilter: category || 'All',
    round: 1,
    totalRounds: normalizedMode === 'classic' ? CLASSIC_ROUNDS : null,
    score: 0,
    streak: 0,
    bestStreak: 0,
    roundsWon: 0,
    status: 'playing', // 'playing' | 'round_won' | 'arcade_won' | 'lost'
    currentPhrase,
    guessedLetters: [],
    correctLetters: [],
    wrongLetters: [],
    strikes: 0,
    maxStrikes: MAX_STRIKES,
    usedPhrases: [currentPhrase.phrase],
    lastAction: null,
  };
}

/**
 * Process a letter guess immutably.
 * Returns { state, result }.
 */
export function guessLetter(state, rawLetter) {
  if (state.status !== 'playing') {
    return {
      state,
      result: {
        valid: false,
        reason: 'not_playing',
        duplicate: false,
        hit: false,
        letter: null,
        occurrences: 0,
        pointsEarned: 0,
        bonusEarned: 0,
        flawless: false,
        strikes: state.strikes,
        status: state.status,
      },
    };
  }

  const letter = normalizeLetter(rawLetter);
  if (!letter) {
    return {
      state,
      result: {
        valid: false,
        reason: 'invalid_letter',
        duplicate: false,
        hit: false,
        letter: null,
        occurrences: 0,
        pointsEarned: 0,
        bonusEarned: 0,
        flawless: false,
        strikes: state.strikes,
        status: state.status,
      },
    };
  }

  if (state.guessedLetters.includes(letter)) {
    return {
      state,
      result: {
        valid: false,
        reason: 'duplicate',
        duplicate: true,
        hit: state.correctLetters.includes(letter),
        letter,
        occurrences: 0,
        pointsEarned: 0,
        bonusEarned: 0,
        flawless: false,
        strikes: state.strikes,
        status: state.status,
      },
    };
  }

  const guessedLetters = [...state.guessedLetters, letter];
  const occurrences = countLetterOccurrences(state.currentPhrase.phrase, letter);

  if (occurrences > 0) {
    const correctLetters = [...state.correctLetters, letter];
    const multiplier = getStreakMultiplier(state.streak);
    const pointsEarned = Math.round(occurrences * BASE_LETTER_POINTS * multiplier);

    const uniqueLetters = getUniqueLetters(state.currentPhrase.phrase);
    const allSolved = uniqueLetters.every((ch) => correctLetters.includes(ch));

    let status = 'playing';
    let bonusEarned = 0;
    let streak = state.streak;
    let bestStreak = state.bestStreak;
    let roundsWon = state.roundsWon;
    let flawless = false;

    if (allSolved) {
      flawless = state.strikes === 0;
      streak = state.streak + 1;
      bestStreak = Math.max(state.bestStreak, streak);
      roundsWon = state.roundsWon + 1;

      bonusEarned = ROUND_CLEAR_BONUS + (flawless ? FLAWLESS_BONUS : 0);
      if (state.mode === 'classic' && state.round >= CLASSIC_ROUNDS) {
        status = 'arcade_won';
        bonusEarned += ARCADE_TROPHY_BONUS;
      } else {
        status = 'round_won';
      }
    }

    const totalEarned = pointsEarned + bonusEarned;
    const action = {
      type: allSolved ? status : 'hit',
      letter,
      occurrences,
      pointsEarned,
      bonusEarned,
      flawless,
      multiplier,
    };

    const nextState = {
      ...state,
      score: state.score + totalEarned,
      streak,
      bestStreak,
      roundsWon,
      status,
      guessedLetters,
      correctLetters,
      lastAction: action,
    };

    return {
      state: nextState,
      result: {
        valid: true,
        reason: null,
        duplicate: false,
        hit: true,
        letter,
        occurrences,
        pointsEarned,
        bonusEarned,
        flawless,
        strikes: nextState.strikes,
        status: nextState.status,
      },
    };
  }

  // Wrong guess -> strike!
  const wrongLetters = [...state.wrongLetters, letter];
  const strikes = state.strikes + 1;
  const lost = strikes >= state.maxStrikes;
  const status = lost ? 'lost' : 'playing';

  const action = {
    type: lost ? 'lost' : 'miss',
    letter,
    strikes,
  };

  const nextState = {
    ...state,
    status,
    streak: lost ? 0 : state.streak,
    guessedLetters,
    wrongLetters,
    strikes,
    lastAction: action,
  };

  return {
    state: nextState,
    result: {
      valid: true,
      reason: null,
      duplicate: false,
      hit: false,
      letter,
      occurrences: 0,
      pointsEarned: 0,
      bonusEarned: 0,
      flawless: false,
      strikes,
      status,
    },
  };
}

/**
 * Advance to the next round after a 'round_won' state.
 */
export function nextRound(
  state,
  { phrases = PHRASES, rng = Math.random, fixedPhrase = null } = {}
) {
  if (state.status !== 'round_won') {
    return state;
  }

  const nextRoundNum = state.round + 1;
  const currentPhrase = fixedPhrase
    ? { difficulty: 1, category: 'General', ...fixedPhrase }
    : pickPhraseForRound(phrases, {
        usedPhrases: state.usedPhrases,
        round: nextRoundNum,
        mode: state.mode,
        category: state.categoryFilter,
        rng,
      });

  const usedPhrases = state.usedPhrases.includes(currentPhrase.phrase)
    ? [currentPhrase.phrase]
    : [...state.usedPhrases, currentPhrase.phrase];

  return {
    ...state,
    round: nextRoundNum,
    status: 'playing',
    currentPhrase,
    guessedLetters: [],
    correctLetters: [],
    wrongLetters: [],
    strikes: 0,
    usedPhrases,
    lastAction: { type: 'next_round', round: nextRoundNum },
  };
}
