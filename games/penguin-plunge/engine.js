import { PHRASES } from './phrases.js';

export const MAX_STRIKES = 4;
export const CLASSIC_ROUNDS = 10;

export const BASE_LETTER_POINTS = 50;
export const ROUND_CLEAR_BONUS = 250;
export const FLAWLESS_BONUS = 300;
export const ARCADE_TROPHY_BONUS = 1000;
export const SOLVE_BONUS = 200;
export const MAX_CUSTOM_PHRASE_LENGTH = 40;

// These stories use a shared score as a purse until the three-pick finale.
const marketStories = {
  Bazaar: ['BRASS BELL', 'SILK AND SPICE', 'A RUG THAT HOVERS', 'HOLD ON TO THE TASSELS', 'A VIEW ABOVE THE MARKET'],
  Cinema: ['FILM REEL', 'THE HOUSE LIGHTS DIM', 'A SHADOW ON THE SCREEN', 'THE HERO TAKES A BOW', 'A MYSTERY AFTER THE CREDITS'],
  Quarry: ['PICK AXE', 'A GLINT OF GOLD', 'A SUDDEN RUMBLE', 'A RIDE IN A MINE CART', 'A POCKET FULL OF PEBBLES'],
  Fairground: ['STRIPED BOOTH', 'THREE RINGS TO THROW', 'A BOTTLE STARTS TO TIP', 'ONE LAST CHANCE', 'A BEAR BIGGER THAN THE CAR'],
  Regatta: ['SAIL CLOTH', 'THE STARTING HORN', 'A TANGLE OF ROPES', 'A BREEZE FROM THE EAST', 'THE LITTLE BOAT TAKES THE LEAD'],
  Carnival: ['MASK SHOP', 'FEATHERS AND BELLS', 'A TAILOR WITH A SECRET', 'THE MIRROR WINKS BACK', 'A FOX IN A VELVET SUIT'],
  Balloon: ['GAS BURNER', 'A WICKER BASKET', 'UP THROUGH THE MIST', 'A FLOCK OF WILD GEESE', 'A LANDING IN A HAYSTACK'],
  Orchard: ['FRUIT STALL', 'A BUSHEL OF APPLES', 'THE CART ROLLS AWAY', 'A CHASE DOWN THE HILL', 'FRESH CIDER FOR THE VILLAGE'],
};
export const VOWEL_COST = 100;
export const isMarket = name => Object.hasOwn(marketStories, name);
export function vowelCost(state, letter) {
  return isMarket(state.episode) && !finale(state) && /^[AEIOU]$/.test(letter) ? VOWEL_COST : 0;
}

export const episodes = {
  Harbor: ['TIDAL POOLS','PUFFIN PATROL','LANTERNS ON THE PIER','A SEAL STOLE MY MAP','THE LAST FERRY HOME'],
  Orbit: ['MOON DUST','SATURN AT SUNRISE','A TELESCOPE ON ICE','COMET WITH A CURL','CONSTELLATIONS OVER THE BAY'],
  Summit: ['WOOL HAT', 'A TRAIL OF PAWS', 'THE WIND PICKS UP', 'ROPES ACROSS THE GAP', 'A FLAG ABOVE THE CLOUDS'],
  Lagoon: ['BLUE FIN', 'BUBBLES BELOW', 'A CRAB WITH A KEY', 'THE CORAL GATE OPENS', 'A GARDEN UNDER THE SEA'],
  Midnight: ['CLOCK CHIMES', 'AN EMPTY STREET', 'A LIGHT IN THE ATTIC', 'FOOTSTEPS OVERHEAD', 'A FAMILY OF DANCING MICE'],
  Bakery: ['FLOUR DUST', 'A HUNGRY GUEST', 'THE MISSING DONUT', 'CRUMBS ON THE FLOOR', 'A PENGUIN IN THE PANTRY'],
  Express: ['RAIL PASS', 'THE LAST SEAT', 'A BAG WITH NO NAME', 'A WHISTLE IN THE FOG', 'SPECIAL DELIVERY ON ICE'],
  Jungle: ['VINE SWING', 'PARROT TALK', 'A VERY TALL TREE', 'THE BRANCH STARTS TO BEND', 'A SOFT LANDING IN THE LEAVES'],
  Desert: ['HOT FEET', 'CAMEL TRACKS', 'A MIRAGE AT NOON', 'SHADE UNDER A PALM', 'A POOL OF COOL WATER'],
  Museum: ['OLD BONES', 'THE NIGHT GUARD', 'A SQUEAK IN THE HALL', 'THE TALLEST SKELETON', 'A MOUSE INSIDE THE SKULL'],
  Festival: ['PAPER STARS', 'FLOATING LIGHTS', 'A DRUM IN THE DISTANCE', 'THE PARADE BEGINS', 'FIREWORKS ABOVE THE ICE'],
  Castle: ['STONE STEPS', 'THE DRAWBRIDGE', 'A DRAGON AT THE DOOR', 'A CUP OF TEA FOR TWO', 'THE FRIENDLIEST GUARD IN TOWN'],
  Rescue: ['A RED FLARE', 'WAVES OF SNOW', 'A CALL ON THE RADIO', 'A TEAM OF SLED DOGS', 'EVERYONE IS SAFE AND WARM'],
  Garden: ['TINY SEEDS', 'A RAINY WEEK', 'THE FIRST GREEN SHOOT', 'A BEE COMES TO VISIT', 'A FIELD OF GOLDEN FLOWERS'],
  Circus: ['RED NOSE', 'THE HIGH WIRE', 'A WOBBLE IN THE AIR', 'A LEAP INTO THE NET', 'A BOW AND A ROAR OF CHEERS'],
  River: ['WOODEN RAFT', 'A SLOW CURRENT', 'ROCKS IN THE RAPIDS', 'PADDLE FOR THE BANK', 'A PICNIC AROUND THE BEND'],
  Workshop: ['LOOSE BOLT', 'A WHEEL FALLS OFF', 'THE WRONG SIZE WRENCH', 'A LITTLE HELP FROM DAD', 'BACK ON THE ROAD AGAIN'],
  ...marketStories,
  Aurora: ['COLD NIGHT', 'A STREAK OF GREEN', 'CURTAINS OF LIGHT', 'THE WHOLE SKY GLOWS', 'DANCING UNDER THE NORTHERN LIGHTS'],
};
export function episodePhrase(name, round) {
  return {phrase:episodes[name][round-1],category:name,difficulty:round};
}
export const finale = s => Boolean(s.episode && s.round===s.totalRounds);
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
  // 'duo' = 2-player pass-and-play: one player types the phrase, the other guesses
  const normalizedMode = mode === 'endless' || mode === 'duo' ? mode : 'classic';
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

  if (finale(state) && state.guessedLetters.length>=3) {
    return { state, result:{ valid:false, reason:'solve_only' } };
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

  const cost = vowelCost(state, letter);
  if (cost > state.score) return {state, result: {valid: false, reason: 'funds', letter}};
  if (cost) state = {...state, score: state.score - cost};

  const guessedLetters = [...state.guessedLetters, letter];
  const occurrences = countLetterOccurrences(state.currentPhrase.phrase, letter);

  if (occurrences > 0) {
    const correctLetters = [...state.correctLetters, letter];
    const multiplier = getStreakMultiplier(state.streak);
    const pointsEarned = cost ? 0 : Math.round(occurrences * BASE_LETTER_POINTS * multiplier);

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
      if (state.mode === 'classic' && state.round >= state.totalRounds) {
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
  if (state.episode) fixedPhrase=episodePhrase(state.episode,nextRoundNum);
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

/** Letters only, uppercase: how a typed solve attempt is compared with the phrase. */
function lettersOnly(text) {
  return String(text || '').toUpperCase().replace(/[^A-Z]/g, '');
}

/**
 * "Solve it": guess the whole phrase at once.
 * Right → every hidden letter is revealed and scores as if guessed, plus SOLVE_BONUS,
 *         and the round is won exactly as with the last letter.
 * Wrong → costs one miss (a 4th miss loses the round), like a wrong letter.
 * Spaces and punctuation in the attempt are ignored. Returns { state, result }.
 */
export function solvePhrase(state, rawGuess) {
  if (state.status !== 'playing') {
    return { state, result: { valid: false, reason: 'not_playing' } };
  }
  const attempt = lettersOnly(rawGuess);
  if (attempt.length === 0) {
    return { state, result: { valid: false, reason: 'empty' } };
  }

  const phrase = state.currentPhrase.phrase;
  if (attempt !== lettersOnly(phrase)) {
    const strikes = state.strikes + 1;
    const lost = strikes >= state.maxStrikes;
    const status = lost ? 'lost' : 'playing';
    const nextState = {
      ...state,
      status,
      streak: lost ? 0 : state.streak,
      strikes,
      lastAction: { type: lost ? 'lost' : 'miss', solveAttempt: true, strikes },
    };
    return {
      state: nextState,
      result: { valid: true, solved: false, hit: false, strikes, status, pointsEarned: 0, bonusEarned: 0, flawless: false },
    };
  }

  const hidden = getUniqueLetters(phrase).filter((l) => !state.correctLetters.includes(l));
  const hiddenCount = hidden.reduce((n, l) => n + countLetterOccurrences(phrase, l), 0);
  const multiplier = getStreakMultiplier(state.streak);
  const pointsEarned = Math.round(hiddenCount * BASE_LETTER_POINTS * multiplier) + SOLVE_BONUS;

  const flawless = state.strikes === 0;
  const streak = state.streak + 1;
  let bonusEarned = ROUND_CLEAR_BONUS + (flawless ? FLAWLESS_BONUS : 0);
  let status = 'round_won';
  if (state.mode === 'classic' && state.round >= state.totalRounds) {
    status = 'arcade_won';
    bonusEarned += ARCADE_TROPHY_BONUS;
  }

  const nextState = {
    ...state,
    score: state.score + pointsEarned + bonusEarned,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    roundsWon: state.roundsWon + 1,
    status,
    guessedLetters: [...state.guessedLetters, ...hidden],
    correctLetters: [...state.correctLetters, ...hidden],
    lastAction: { type: status, solved: true, pointsEarned, bonusEarned, flawless, multiplier },
  };
  return {
    state: nextState,
    result: { valid: true, solved: true, hit: true, strikes: state.strikes, status, pointsEarned, bonusEarned, flawless },
  };
}

/**
 * Cleans a 2-player phrase: A–Z plus spaces and simple punctuation, at most
 * MAX_CUSTOM_PHRASE_LENGTH characters, and at least 2 letters to guess.
 */
export function sanitizeCustomPhrase(rawPhrase) {
  const cleaned = String(rawPhrase || '')
    .toUpperCase()
    .replace(/[^A-Z '\-,!?&:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (lettersOnly(cleaned).length < 2) {
    return { valid: false, phrase: cleaned, error: 'Type a phrase with at least 2 letters (A–Z).' };
  }
  if (cleaned.length > MAX_CUSTOM_PHRASE_LENGTH) {
    return { valid: false, phrase: cleaned, error: `Keep it to ${MAX_CUSTOM_PHRASE_LENGTH} characters or fewer.` };
  }
  return { valid: true, phrase: cleaned, error: null };
}

/** Cleans the optional clue shown as the category in 2-player rounds. */
export function sanitizeCustomClue(rawClue) {
  const cleaned = String(rawClue || '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return cleaned || 'Mystery Phrase';
}
