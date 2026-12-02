import test from 'node:test';
import assert from 'node:assert/strict';

import { CATEGORIES, PHRASES, QUIPS } from '../games/penguin-plunge/phrases.js';
import {
  MAX_STRIKES,
  CLASSIC_ROUNDS,
  BASE_LETTER_POINTS,
  ROUND_CLEAR_BONUS,
  FLAWLESS_BONUS,
  ARCADE_TROPHY_BONUS,
  normalizeLetter,
  isGuessableChar,
  getUniqueLetters,
  getMaskedString,
  getBoardWords,
  getStreakMultiplier,
  createGame,
  guessLetter,
  nextRound,
  solvePhrase,
  sanitizeCustomPhrase,
  SOLVE_BONUS,
} from '../games/penguin-plunge/engine.js';

test('phrase bank keeps the original 7 categories (plus newer ones) with 120+ unique phrases', () => {
  const requiredCategories = [
    'Movies',
    'Famous Idioms',
    'Geography',
    'Pop Culture',
    'Science & Nature',
    'Food & Drink',
    'Sports & Games',
  ];

  assert.deepEqual(CATEGORIES.slice(0, requiredCategories.length), requiredCategories);
  assert.ok(PHRASES.length >= 120, `Expected >= 120 phrases, got ${PHRASES.length}`);

  const seen = new Set();
  const byCategory = new Map();
  for (const item of PHRASES) {
    assert.ok(item.phrase && typeof item.phrase === 'string');
    assert.ok(CATEGORIES.includes(item.category), `Unknown category: ${item.category}`);
    assert.ok([1, 2, 3].includes(item.difficulty), `Invalid difficulty for ${item.phrase}`);
    const key = item.phrase.toUpperCase();
    assert.ok(!seen.has(key), `Duplicate phrase found: ${item.phrase}`);
    seen.add(key);
    assert.ok(getUniqueLetters(item.phrase).length >= 3, `Phrase too short: ${item.phrase}`);
    byCategory.set(item.category, (byCategory.get(item.category) || 0) + 1);
  }

  for (const cat of requiredCategories) {
    assert.ok((byCategory.get(cat) || 0) >= 15, `Category ${cat} should have plenty of phrases`);
  }

  // Ensure quips exist for every mood state
  for (const key of ['start', 'hit', 'miss1', 'miss2', 'miss3', 'lose', 'win', 'flawless', 'arcadeWin']) {
    assert.ok(Array.isArray(QUIPS[key]) && QUIPS[key].length > 0, `Missing quips for ${key}`);
  }
});

test('normalizeLetter and isGuessableChar accept only single A-Z letters', () => {
  assert.equal(normalizeLetter('a'), 'A');
  assert.equal(normalizeLetter(' Z '), 'Z');
  assert.equal(normalizeLetter(''), null);
  assert.equal(normalizeLetter('AB'), null);
  assert.equal(normalizeLetter('5'), null);
  assert.equal(normalizeLetter('-'), null);
  assert.equal(normalizeLetter("'"), null);
  assert.equal(normalizeLetter(null), null);

  assert.equal(isGuessableChar('q'), true);
  assert.equal(isGuessableChar('M'), true);
  assert.equal(isGuessableChar(' '), false);
  assert.equal(isGuessableChar("'"), false);
  assert.equal(isGuessableChar('-'), false);
});

test('phrase masking auto-reveals punctuation, spaces, apostrophes, and hyphens', () => {
  const phrase = "SPIDER-MAN: DON'T STOP!";
  assert.equal(getMaskedString(phrase, []), "______-___: ___'_ ____!");
  assert.equal(getMaskedString(phrase, ['S', 'T', 'O']), "S_____-___: _O_'T STO_!");

  const words = getBoardWords("ROCK-PAPER-SCISSORS", ['R', 'O']);
  assert.equal(words.length, 1);
  // Check hyphen auto-revealed
  const hyphens = words[0].filter((c) => c.char === '-');
  assert.equal(hyphens.length, 2);
  for (const h of hyphens) {
    assert.equal(h.isLetter, false);
    assert.equal(h.revealed, true);
    assert.equal(h.missed, false);
  }
  // Check unguessed letter hidden until revealAll
  const cCell = words[0].find((c) => c.char === 'C');
  assert.equal(cCell.revealed, false);
  assert.equal(cCell.missed, false);

  // With revealAll=true (loss state), unguessed letters are flagged missed=true
  const revealedWords = getBoardWords("ROCK-PAPER-SCISSORS", ['R', 'O'], true);
  const revealedC = revealedWords[0].find((c) => c.char === 'C');
  assert.equal(revealedC.revealed, true);
  assert.equal(revealedC.missed, true);
  const revealedR = revealedWords[0].find((c) => c.char === 'R');
  assert.equal(revealedR.revealed, true);
  assert.equal(revealedR.missed, false);
});

test('duplicate and invalid guesses do not add strikes or award extra points', () => {
  let state = createGame({
    mode: 'classic',
    fixedPhrase: { phrase: 'CAT', category: 'Science & Nature', difficulty: 1 },
  });

  // Invalid guess
  const bad = guessLetter(state, '!');
  assert.equal(bad.result.valid, false);
  assert.equal(bad.result.reason, 'invalid_letter');
  assert.equal(bad.state.strikes, 0);

  // Correct guess 'C'
  const firstHit = guessLetter(state, 'c');
  assert.equal(firstHit.result.valid, true);
  assert.equal(firstHit.result.hit, true);
  assert.equal(firstHit.state.score, BASE_LETTER_POINTS);
  state = firstHit.state;

  // Duplicate correct guess 'C'
  const dupHit = guessLetter(state, 'C');
  assert.equal(dupHit.result.valid, false);
  assert.equal(dupHit.result.duplicate, true);
  assert.equal(dupHit.state.score, BASE_LETTER_POINTS);
  assert.equal(dupHit.state.strikes, 0);

  // Wrong guess 'Z'
  const miss = guessLetter(state, 'z');
  assert.equal(miss.result.valid, true);
  assert.equal(miss.result.hit, false);
  assert.equal(miss.state.strikes, 1);
  state = miss.state;

  // Duplicate wrong guess 'Z' -> no second strike
  const dupMiss = guessLetter(state, 'Z');
  assert.equal(dupMiss.result.valid, false);
  assert.equal(dupMiss.result.duplicate, true);
  assert.equal(dupMiss.state.strikes, 1);
});

test('strict 4-strike rule loses on the 4th wrong guess and blocks further guesses', () => {
  let state = createGame({
    mode: 'classic',
    fixedPhrase: { phrase: 'APPLE PIE', category: 'Food & Drink', difficulty: 1 },
  });

  assert.equal(state.maxStrikes, MAX_STRIKES);
  assert.equal(MAX_STRIKES, 4);

  const misses = ['Z', 'X', 'Q', 'W'];
  for (let i = 0; i < 3; i++) {
    const res = guessLetter(state, misses[i]);
    state = res.state;
    assert.equal(state.strikes, i + 1);
    assert.equal(state.status, 'playing');
  }

  // 4th wrong guess triggers loss
  const fourth = guessLetter(state, misses[3]);
  state = fourth.state;
  assert.equal(state.strikes, 4);
  assert.equal(state.status, 'lost');
  assert.equal(state.streak, 0);

  // Subsequent guesses are ignored once lost
  const afterLoss = guessLetter(state, 'A');
  assert.equal(afterLoss.result.valid, false);
  assert.equal(afterLoss.result.reason, 'not_playing');
  assert.equal(afterLoss.state.status, 'lost');
});

test('scoring awards per-letter points, flawless bonus, and streak multiplier', () => {
  let state = createGame({
    mode: 'endless',
    fixedPhrase: { phrase: 'BANANA', category: 'Food & Drink', difficulty: 1 },
  });

  // Streak 0 -> multiplier 1.0x
  assert.equal(getStreakMultiplier(0), 1);

  // 'B' (1 occurrence) -> 50 pts
  let r = guessLetter(state, 'B');
  state = r.state;
  assert.equal(r.result.pointsEarned, 50);

  // 'A' (3 occurrences) -> 150 pts
  r = guessLetter(state, 'A');
  state = r.state;
  assert.equal(r.result.occurrences, 3);
  assert.equal(r.result.pointsEarned, 150);

  // 'N' (2 occurrences) -> 100 pts + ROUND_CLEAR_BONUS + FLAWLESS_BONUS (0 strikes)
  r = guessLetter(state, 'N');
  state = r.state;
  assert.equal(state.status, 'round_won');
  assert.equal(r.result.flawless, true);
  assert.equal(r.result.pointsEarned, 100);
  assert.equal(r.result.bonusEarned, ROUND_CLEAR_BONUS + FLAWLESS_BONUS);
  assert.equal(state.streak, 1);
  assert.equal(state.bestStreak, 1);
  assert.equal(state.score, 50 + 150 + 100 + ROUND_CLEAR_BONUS + FLAWLESS_BONUS);

  // Round 2 with 1 strike -> streak multiplier 1.25x, NO flawless bonus
  state = nextRound(state, { fixedPhrase: { phrase: 'GO!', category: 'Sports & Games', difficulty: 1 } });
  assert.equal(state.round, 2);
  assert.equal(state.strikes, 0);
  assert.equal(state.status, 'playing');

  const scoreBeforeR2 = state.score;
  state = guessLetter(state, 'Z').state; // 1 strike
  assert.equal(state.strikes, 1);

  r = guessLetter(state, 'G');
  state = r.state;
  assert.equal(r.result.pointsEarned, Math.round(BASE_LETTER_POINTS * 1.25));

  r = guessLetter(state, 'O');
  state = r.state;
  assert.equal(state.status, 'round_won');
  assert.equal(r.result.flawless, false);
  assert.equal(r.result.bonusEarned, ROUND_CLEAR_BONUS);
  assert.equal(state.streak, 2);
  assert.equal(
    state.score,
    scoreBeforeR2 + Math.round(BASE_LETTER_POINTS * 1.25) * 2 + ROUND_CLEAR_BONUS
  );
});

test('10-round Classic Arcade mode awards arcade_won and trophy bonus on round 10', () => {
  let state = createGame({
    mode: 'classic',
    fixedPhrase: { phrase: 'A-1', category: 'Movies', difficulty: 1 },
  });

  assert.equal(state.totalRounds, CLASSIC_ROUNDS);

  for (let round = 1; round <= CLASSIC_ROUNDS; round++) {
    assert.equal(state.round, round);
    const res = guessLetter(state, 'A');
    state = res.state;

    if (round < CLASSIC_ROUNDS) {
      assert.equal(state.status, 'round_won');
      state = nextRound(state, {
        fixedPhrase: { phrase: 'A-1', category: 'Movies', difficulty: 1 },
      });
    } else {
      assert.equal(state.status, 'arcade_won');
      assert.equal(
        res.result.bonusEarned,
        ROUND_CLEAR_BONUS + FLAWLESS_BONUS + ARCADE_TROPHY_BONUS
      );
      assert.equal(state.roundsWon, CLASSIC_ROUNDS);
      assert.equal(state.streak, CLASSIC_ROUNDS);
    }
  }

  // Calling nextRound on arcade_won is a no-op
  const afterArcadeWin = nextRound(state);
  assert.equal(afterArcadeWin.round, CLASSIC_ROUNDS);
  assert.equal(afterArcadeWin.status, 'arcade_won');
});

test('Endless mode continues cleanly past round 10', () => {
  let state = createGame({
    mode: 'endless',
    fixedPhrase: { phrase: 'HI', category: 'Pop Culture', difficulty: 1 },
  });

  assert.equal(state.totalRounds, null);

  for (let round = 1; round <= 12; round++) {
    state = guessLetter(state, 'H').state;
    state = guessLetter(state, 'I').state;
    assert.equal(state.status, 'round_won');
    state = nextRound(state, {
      fixedPhrase: { phrase: 'HI', category: 'Pop Culture', difficulty: 1 },
    });
  }

  assert.equal(state.round, 13);
  assert.equal(state.roundsWon, 12);
  assert.equal(state.status, 'playing');
});

test('Solve it: a right guess wins and scores the hidden letters plus a bonus; a wrong one costs a miss', () => {
  const fixedPhrase = { phrase: "DON'T COUNT", category: 'Famous Idioms', difficulty: 1 };
  let state = createGame({ mode: 'classic', fixedPhrase });
  state = guessLetter(state, 'O').state; // 2 Os revealed
  const before = state.score;

  // Wrong attempt: one miss, still playing
  let res = solvePhrase(state, 'DONT COUNTS');
  assert.equal(res.result.solved, false);
  assert.equal(res.state.strikes, 1);
  assert.equal(res.state.status, 'playing');

  // Right attempt ignores case, spaces and punctuation
  res = solvePhrase(state, "dont  count");
  assert.equal(res.result.solved, true);
  assert.equal(res.state.status, 'round_won');
  // Hidden: D, N(2), T(2), C, U = 7 letters at 50 each (streak 0 = 1x) + solve bonus
  assert.equal(res.result.pointsEarned, 7 * BASE_LETTER_POINTS + SOLVE_BONUS);
  assert.equal(res.state.score, before + 7 * BASE_LETTER_POINTS + SOLVE_BONUS + ROUND_CLEAR_BONUS + FLAWLESS_BONUS);
  assert.equal(res.state.streak, 1);
  assert.ok(getBoardWords(fixedPhrase.phrase, res.state.guessedLetters).flat().every((c) => c.revealed));

  // Four wrong attempts lose the round
  let s2 = createGame({ mode: 'classic', fixedPhrase });
  for (let i = 0; i < MAX_STRIKES; i++) s2 = solvePhrase(s2, 'WRONG').state;
  assert.equal(s2.status, 'lost');
  assert.equal(solvePhrase(s2, "DON'T COUNT").result.reason, 'not_playing');
});

test('2-player mode: custom phrases are cleaned and played without a round limit', () => {
  assert.equal(sanitizeCustomPhrase('  hello,   world!! ').phrase, 'HELLO, WORLD!!');
  assert.equal(sanitizeCustomPhrase('a').valid, false);
  assert.equal(sanitizeCustomPhrase('x'.repeat(41)).valid, false);
  assert.equal(sanitizeCustomPhrase('ÉCLAIR #1').phrase, 'CLAIR');

  const state = createGame({ mode: 'duo', fixedPhrase: { phrase: 'HELLO WORLD', category: 'Greeting' } });
  assert.equal(state.mode, 'duo');
  assert.equal(state.totalRounds, null);
  assert.equal(state.currentPhrase.category, 'Greeting');
});

test('phrase bank: 400+ unique phrases, every category has enough of each difficulty for a 10-round arcade', () => {
  assert.ok(PHRASES.length >= 400, `got ${PHRASES.length}`);
  assert.equal(new Set(PHRASES.map((p) => p.phrase)).size, PHRASES.length, 'no duplicate phrases');
  for (const cat of CATEGORIES) {
    const ps = PHRASES.filter((p) => p.category === cat);
    assert.ok(ps.filter((p) => p.difficulty === 1).length >= 3, `${cat} easy`);
    assert.ok(ps.filter((p) => p.difficulty === 2).length >= 4, `${cat} medium`);
    assert.ok(ps.filter((p) => p.difficulty === 3).length >= 3, `${cat} hard`);
  }
});
