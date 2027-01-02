/**
 * Pure Hangman Game Engine (No DOM / Browser dependencies)
 */

import { CATEGORY_LABELS, DIFFICULTIES, pickRandomWord } from './words.js';

export const MAX_STRIKES = 6;
export const RESCUE = [
  ['Ski lodge', 'SLED', 'MITTENS', 'GOGGLES', 'AVALANCHE'],
  ['Shipwreck', 'MAST', 'ANCHOR', 'DRIFTWOOD', 'LIGHTHOUSE'],
  ['Rainforest', 'VINE', 'TOUCAN', 'CANOPY', 'CHAMELEON'],
  ['Deep mine', 'COAL', 'LANTERN', 'PICKAXE', 'GEMSTONE'],
  ['Desert camp', 'TENT', 'OASIS', 'COMPASS', 'SANDSTORM'],
  ['Spacewalk', 'MOON', 'ROCKET', 'SATELLITE', 'ASTRONAUT'],
  ['Reef dive', 'FIN', 'CORAL', 'SNORKEL', 'BARRACUDA'],
  ['Mountain pass', 'PEAK', 'ROPE', 'GLACIER', 'HELICOPTER'],
];
export const RESCUE_COUNT = RESCUE.length * 4;

export function rescueProgress(stage, strikes, status) {
  if (status === 'lost') return {stage: stage - stage % 4, strikes: 0};
  if (status === 'playing') return {stage, strikes};
  const next = stage + 1;
  return {stage: next, strikes: next % 4 ? Math.max(0, strikes - 1) : 0};
}

export const MAX_HINTS = 2;
export const HINT_SCORE_PENALTY = 25;

export const STRIKE_PARTS = [
  'head',
  'torso',
  'leftArm',
  'rightArm',
  'leftLeg',
  'rightLeg',
];

export const DIFFICULTY_MULTIPLIER = {
  easy: 1,
  medium: 1.5,
  hard: 2,
};

/**
 * Sanitizes a custom 2-player secret word or short phrase.
 * Keeps uppercase A-Z and single spaces between words.
 */
export function sanitizeCustomWord(rawWord) {
  if (typeof rawWord !== 'string') {
    return { valid: false, word: '', error: 'Please enter a secret word.' };
  }

  const cleaned = rawWord
    .toUpperCase()
    .replace(/[^A-Z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const letterCount = (cleaned.match(/[A-Z]/g) || []).length;

  if (letterCount < 2) {
    return {
      valid: false,
      word: cleaned,
      error: 'Word must contain at least 2 letters (A–Z).',
    };
  }

  if (cleaned.length > 24) {
    return {
      valid: false,
      word: cleaned.slice(0, 24).trim(),
      error: 'Word must be 24 characters or fewer.',
    };
  }

  return { valid: true, word: cleaned, error: null };
}

/**
 * Sanitizes an optional 2-player category clue.
 */
export function sanitizeCustomClue(rawClue) {
  if (typeof rawClue !== 'string') return '2-Player Custom';
  const cleaned = rawClue.replace(/\s+/g, ' ').trim().slice(0, 32);
  return cleaned || '2-Player Custom';
}

export class HangmanEngine {
  constructor(initialStats = {}) {
    this.mode = 'solo';
    this.difficulty = 'medium';
    this.category = 'all';

    this.word = '';
    this.wordCategory = 'all';
    this.displayCategory = '';

    this.guessedLetters = new Set();
    this.wrongLetters = [];
    this.hintedLetters = new Set();

    this.strikes = 0;
    this.hintsUsed = 0;
    this.status = 'idle'; // 'idle' | 'playing' | 'won' | 'lost'

    this.score = 0;
    this.roundScore = 0;
    this.streak = 0;
    this.bestStreak = Number(initialStats.bestStreak) || 0;
    this.highScore = Number(initialStats.highScore) || 0;

    this.usedWords = new Set();
  }

  /**
   * Starts a new Solo round.
   * Accepts optional `wordEntry` ({ word, category, categoryLabel, difficulty }) for deterministic tests.
   */
  startSoloRound({
    category = this.category,
    difficulty = this.difficulty,
    wordEntry = null,
    rng = Math.random,
  } = {}) {
    this.mode = 'solo';
    this.category = category;
    this.difficulty = DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';

    const picked =
      wordEntry ||
      pickRandomWord(this.category, this.difficulty, this.usedWords, rng);

    const normalizedWord = picked.word.toUpperCase().trim();
    this.word = normalizedWord;
    this.wordCategory = picked.category || this.category;
    this.displayCategory =
      picked.categoryLabel ||
      CATEGORY_LABELS[this.wordCategory] ||
      'Classic Word';

    this.usedWords.add(normalizedWord);
    if (this.usedWords.size > 150) {
      this.usedWords.clear();
      this.usedWords.add(normalizedWord);
    }

    this._resetRoundState();
    return this.getState();
  }

  /**
   * Starts a 2-Player pass-and-play round with a custom secret word and optional clue.
   */
  startTwoPlayerRound(rawWord, rawClue = '') {
    const check = sanitizeCustomWord(rawWord);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    this.mode = 'two-player';
    this.word = check.word;
    this.wordCategory = 'custom';
    this.displayCategory = sanitizeCustomClue(rawClue);

    this._resetRoundState();
    return {
      ok: true,
      word: this.word,
      clue: this.displayCategory,
      state: this.getState(),
    };
  }

  startRescue({stage, strikes, letters, bets}) {
    const [categoryLabel, ...words] = RESCUE[Math.floor(stage / 4)];
    this.startSoloRound({
      category: 'rescue',
      wordEntry: {word: words[stage % 4], categoryLabel},
    });
    this.strikes = strikes;
    // Strikes already include misses and whole-word wagers on this word.
    if (typeof letters === 'string' && /^[A-Z]{1,26}$/.test(letters)) {
      this.guessedLetters = new Set(letters);
      this.wrongLetters = [...this.guessedLetters].filter(c => !this.word.includes(c));
      if (this.isWordSolved()) {
        this.guessedLetters.clear();
        this.wrongLetters = [];
      }
    }
    if (Array.isArray(bets)) this.bets = new Set(bets.filter(w => typeof w === 'string'));
    return this.getState();
  }

  _resetRoundState() {
    this.bets = new Set();
    this.guessedLetters = new Set();
    this.wrongLetters = [];
    this.hintedLetters = new Set();
    this.strikes = 0;
    this.hintsUsed = 0;
    this.roundScore = 0;
    this.status = 'playing';
  }

  /**
   * Returns all distinct uppercase A-Z letters in the current secret word.
   */
  getTargetLetters() {
    const set = new Set();
    for (const ch of this.word) {
      if (ch >= 'A' && ch <= 'Z') {
        set.add(ch);
      }
    }
    return set;
  }

  /**
   * Returns true if every letter in the target word has been guessed.
   */
  isWordSolved() {
    const target = this.getTargetLetters();
    if (target.size === 0) return false;
    for (const ch of target) {
      if (!this.guessedLetters.has(ch)) return false;
    }
    return true;
  }

  /**
   * Calculates round score upon winning.
   */
  calculateRoundScore() {
    const targetCount = this.getTargetLetters().size;
    const mult =
      this.mode === 'solo'
        ? DIFFICULTY_MULTIPLIER[this.difficulty] || 1
        : 1.25;
    const basePoints = targetCount * 20;
    const livesBonus = (MAX_STRIKES - this.strikes) * 15;
    const hintPenalty = this.hintsUsed * HINT_SCORE_PENALTY;
    const raw = Math.round((basePoints + livesBonus) * mult) - hintPenalty;
    return Math.max(10, raw);
  }

  /**
   * Processes a single letter guess.
   */
  bet(raw) {
    if (this.status !== 'playing') return {accepted:false};
    const guess = String(raw || '').toUpperCase().replace(/[^A-Z]/g,'');
    if (!guess || this.bets.has(guess)) return {accepted:false};
    this.bets.add(guess);
    const correct = guess === this.word.replace(/[^A-Z]/g,'');
    if (correct) {
      this.getTargetLetters().forEach(c=>this.guessedLetters.add(c));
      this._handleWin();
    } else {
      this.strikes = Math.min(MAX_STRIKES,this.strikes+2);
      if (this.strikes===MAX_STRIKES) this._handleLoss();
    }
    return {accepted:true,correct,status:this.status};
  }

  guessLetter(rawLetter) {
    if (this.status !== 'playing') {
      return { accepted: false, reason: 'not-playing' };
    }

    if (typeof rawLetter !== 'string') {
      return { accepted: false, reason: 'invalid' };
    }

    const letter = rawLetter.trim().toUpperCase();
    if (!/^[A-Z]$/.test(letter)) {
      return { accepted: false, reason: 'invalid' };
    }

    if (this.guessedLetters.has(letter)) {
      return { accepted: false, reason: 'duplicate', letter };
    }

    this.guessedLetters.add(letter);

    if (this.word.includes(letter)) {
      if (this.isWordSolved()) {
        this._handleWin();
      }
      return {
        accepted: true,
        correct: true,
        letter,
        status: this.status,
        strikes: this.strikes,
        remainingLives: MAX_STRIKES - this.strikes,
        revealedPart: null,
        roundScore: this.roundScore,
        score: this.score,
        streak: this.streak,
        bestStreak: this.bestStreak,
      };
    }

    // Wrong guess
    this.strikes += 1;
    this.wrongLetters.push(letter);
    const revealedPart = STRIKE_PARTS[this.strikes - 1] || null;

    if (this.strikes >= MAX_STRIKES) {
      this._handleLoss();
    }

    return {
      accepted: true,
      correct: false,
      letter,
      status: this.status,
      strikes: this.strikes,
      remainingLives: MAX_STRIKES - this.strikes,
      revealedPart,
      roundScore: this.roundScore,
      score: this.score,
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
  }

  /**
   * Reveals one unguessed letter from the word (up to MAX_HINTS per round).
   */
  useHint(rng = Math.random) {
    if (this.status !== 'playing') {
      return { ok: false, reason: 'not-playing' };
    }

    if (this.category === 'rescue' || this.hintsUsed >= MAX_HINTS) {
      return { ok: false, reason: 'no-hints-left' };
    }

    const unguessed = [...this.getTargetLetters()].filter(
      (ch) => !this.guessedLetters.has(ch)
    );

    if (unguessed.length === 0) {
      return { ok: false, reason: 'no-letters-left' };
    }

    const index = Math.floor(rng() * unguessed.length);
    const letter = unguessed[Math.min(index, unguessed.length - 1)];

    this.hintsUsed += 1;
    this.hintedLetters.add(letter);
    this.guessedLetters.add(letter);

    if (this.isWordSolved()) {
      this._handleWin();
    }

    return {
      ok: true,
      letter,
      hintsUsed: this.hintsUsed,
      hintsRemaining: this.category === 'rescue' ? 0 : MAX_HINTS - this.hintsUsed,
      status: this.status,
      roundScore: this.roundScore,
      score: this.score,
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
  }

  _handleWin() {
    this.status = 'won';
    this.roundScore = this.calculateRoundScore();
    this.score += this.roundScore;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    this.streak += 1;
    if (this.streak > this.bestStreak) {
      this.bestStreak = this.streak;
    }
  }

  _handleLoss() {
    this.status = 'lost';
    this.roundScore = 0;
    this.streak = 0;
  }

  /**
   * Returns character slots for rendering the word.
   */
  getMaskedWord() {
    const isLost = this.status === 'lost';
    return [...this.word].map((char) => {
      const isLetter = char >= 'A' && char <= 'Z';
      if (!isLetter) {
        return {
          char,
          revealed: true,
          isLetter: false,
          isHinted: false,
          isMissed: false,
        };
      }
      const isGuessed = this.guessedLetters.has(char);
      return {
        char: isGuessed || isLost ? char : '',
        revealed: isGuessed,
        isLetter: true,
        isHinted: this.hintedLetters.has(char),
        isMissed: !isGuessed && isLost,
      };
    });
  }

  /**
   * Returns the list of hangman SVG part keys currently drawn.
   */
  getActiveParts() {
    return STRIKE_PARTS.slice(0, this.strikes);
  }

  /**
   * Returns a plain snapshot of current game state.
   */
  getState() {
    return {
      mode: this.mode,
      difficulty: this.difficulty,
      category: this.category,
      wordCategory: this.wordCategory,
      displayCategory: this.displayCategory,
      wordLength: [...this.word].filter((c) => c >= 'A' && c <= 'Z').length,
      maskedWord: this.getMaskedWord(),
      guessedLetters: [...this.guessedLetters],
      wrongLetters: [...this.wrongLetters],
      hintedLetters: [...this.hintedLetters],
      strikes: this.strikes,
      maxStrikes: MAX_STRIKES,
      remainingLives: MAX_STRIKES - this.strikes,
      activeParts: this.getActiveParts(),
      hintsUsed: this.hintsUsed,
      hintsRemaining: this.category === 'rescue' ? 0 : MAX_HINTS - this.hintsUsed,
      status: this.status,
      score: this.score,
      roundScore: this.roundScore,
      streak: this.streak,
      bestStreak: this.bestStreak,
      highScore: this.highScore,
    };
  }
}
