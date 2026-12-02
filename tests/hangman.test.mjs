import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WORD_BANK,
  CATEGORIES,
  DIFFICULTIES,
  getWordPool,
  pickRandomWord,
} from '../games/hangman/words.js';

import {
  HangmanEngine,
  MAX_STRIKES,
  MAX_HINTS,
  STRIKE_PARTS,
  sanitizeCustomWord,
  sanitizeCustomClue,
} from '../games/hangman/engine.js';

test('Word bank has 600+ unique clean uppercase words and phrases across all categories and difficulties', () => {
  const seen = new Set();
  let total = 0;

  const expectedCategories = CATEGORIES.filter((c) => c.id !== 'all').map(
    (c) => c.id
  );
  assert.deepEqual(Object.keys(WORD_BANK).sort(), expectedCategories.sort());

  for (const cat of expectedCategories) {
    for (const diff of DIFFICULTIES) {
      const list = WORD_BANK[cat][diff];
      assert.ok(
        Array.isArray(list) && list.length >= 10,
        `${cat}.${diff} should have at least 10 words`
      );
      for (const word of list) {
        const pattern = cat === 'phrases' ? /^[A-Z]+( [A-Z]+)+$/ : /^[A-Z]+$/;
        assert.match(word, pattern, `Word "${word}" must be uppercase A-Z (phrases: words separated by single spaces)`);
        assert.ok(!seen.has(word), `Duplicate word found: ${word}`);
        seen.add(word);
        total += 1;
      }
    }
  }

  assert.ok(total >= 600, `Expected at least 600 words, got ${total}`);
  assert.ok(getWordPool('all', 'easy').length >= 50);
  const picked = pickRandomWord('animals', 'hard', new Set(), () => 0);
  assert.equal(picked.category, 'animals');
  assert.equal(picked.difficulty, 'hard');
});

test('6-strike progression draws each body part in order and triggers loss on 6th strike', () => {
  const engine = new HangmanEngine();
  engine.startSoloRound({
    wordEntry: { word: 'TIGER', category: 'animals', categoryLabel: 'Animals' },
  });

  const wrongGuesses = ['A', 'B', 'C', 'D', 'F', 'H'];
  wrongGuesses.forEach((letter, idx) => {
    const res = engine.guessLetter(letter);
    assert.equal(res.accepted, true);
    assert.equal(res.correct, false);
    assert.equal(res.strikes, idx + 1);
    assert.equal(res.remainingLives, MAX_STRIKES - (idx + 1));
    assert.equal(res.revealedPart, STRIKE_PARTS[idx]);
    assert.deepEqual(engine.getActiveParts(), STRIKE_PARTS.slice(0, idx + 1));

    if (idx < MAX_STRIKES - 1) {
      assert.equal(res.status, 'playing');
    } else {
      assert.equal(res.status, 'lost');
    }
  });

  // Unrevealed letters should be marked missed on loss and reveal their char
  const masked = engine.getMaskedWord();
  assert.equal(masked.length, 5);
  assert.ok(masked.every((slot) => slot.isMissed && slot.char.length === 1));

  // Guessing after game over should be rejected
  const afterLoss = engine.guessLetter('T');
  assert.equal(afterLoss.accepted, false);
  assert.equal(afterLoss.reason, 'not-playing');
});

test('Duplicate and invalid guesses do not penalize or corrupt state', () => {
  const engine = new HangmanEngine();
  engine.startSoloRound({
    wordEntry: { word: 'PANDA', category: 'animals', categoryLabel: 'Animals' },
  });

  const firstWrong = engine.guessLetter('z');
  assert.equal(firstWrong.accepted, true);
  assert.equal(firstWrong.correct, false);
  assert.equal(firstWrong.strikes, 1);

  // Duplicate wrong guess
  const dupWrong = engine.guessLetter('Z');
  assert.equal(dupWrong.accepted, false);
  assert.equal(dupWrong.reason, 'duplicate');
  assert.equal(engine.strikes, 1);

  // Duplicate correct guess
  const firstRight = engine.guessLetter('a');
  assert.equal(firstRight.accepted, true);
  assert.equal(firstRight.correct, true);

  const dupRight = engine.guessLetter('A');
  assert.equal(dupRight.accepted, false);
  assert.equal(dupRight.reason, 'duplicate');

  // Invalid inputs
  assert.equal(engine.guessLetter('1').reason, 'invalid');
  assert.equal(engine.guessLetter('AB').reason, 'invalid');
  assert.equal(engine.guessLetter('').reason, 'invalid');
  assert.equal(engine.strikes, 1);
});

test('Hint button reveals unguessed letters up to MAX_HINTS (2) with score penalty and can complete word', () => {
  const engineNoHint = new HangmanEngine();
  engineNoHint.startSoloRound({
    difficulty: 'medium',
    wordEntry: { word: 'CAT', category: 'animals', categoryLabel: 'Animals' },
  });
  engineNoHint.guessLetter('C');
  engineNoHint.guessLetter('A');
  const winNoHint = engineNoHint.guessLetter('T');
  assert.equal(winNoHint.status, 'won');

  const engineWithHint = new HangmanEngine();
  engineWithHint.startSoloRound({
    difficulty: 'medium',
    wordEntry: { word: 'CAT', category: 'animals', categoryLabel: 'Animals' },
  });

  // 1st hint
  const h1 = engineWithHint.useHint(() => 0);
  assert.equal(h1.ok, true);
  assert.equal(h1.letter, 'C');
  assert.equal(h1.hintsRemaining, MAX_HINTS - 1);
  assert.equal(h1.status, 'playing');

  // 2nd hint
  const h2 = engineWithHint.useHint(() => 0);
  assert.equal(h2.ok, true);
  assert.equal(h2.letter, 'A');
  assert.equal(h2.hintsRemaining, 0);
  assert.equal(h2.status, 'playing');

  // 3rd hint blocked
  const h3 = engineWithHint.useHint(() => 0);
  assert.equal(h3.ok, false);
  assert.equal(h3.reason, 'no-hints-left');

  // Complete word manually
  const winWithHint = engineWithHint.guessLetter('T');
  assert.equal(winWithHint.status, 'won');
  assert.ok(
    winWithHint.roundScore < winNoHint.roundScore,
    'Using hints should reduce round score'
  );

  // Verify hint can win if it reveals the final letter
  const engineLastHint = new HangmanEngine();
  engineLastHint.startSoloRound({
    wordEntry: { word: 'GO', category: 'tech', categoryLabel: 'Tech & Gaming' },
  });
  engineLastHint.guessLetter('G');
  const winHint = engineLastHint.useHint(() => 0);
  assert.equal(winHint.ok, true);
  assert.equal(winHint.letter, 'O');
  assert.equal(winHint.status, 'won');
});

test('Win/loss detection and streak / bestStreak updates across multiple rounds', () => {
  const engine = new HangmanEngine({ bestStreak: 1, highScore: 50 });

  // Win round 1
  engine.startSoloRound({
    difficulty: 'easy',
    wordEntry: { word: 'HI', category: 'tech', categoryLabel: 'Tech & Gaming' },
  });
  engine.guessLetter('H');
  const r1 = engine.guessLetter('I');
  assert.equal(r1.status, 'won');
  assert.equal(engine.streak, 1);
  assert.equal(engine.bestStreak, 1);
  assert.ok(engine.score > 0);

  // Win round 2 -> streak becomes 2, bestStreak becomes 2
  engine.startSoloRound({
    difficulty: 'hard',
    wordEntry: { word: 'NO', category: 'tech', categoryLabel: 'Tech & Gaming' },
  });
  engine.guessLetter('N');
  const r2 = engine.guessLetter('O');
  assert.equal(r2.status, 'won');
  assert.equal(engine.streak, 2);
  assert.equal(engine.bestStreak, 2);

  // Lose round 3 -> streak resets to 0, bestStreak remains 2
  engine.startSoloRound({
    wordEntry: { word: 'UP', category: 'tech', categoryLabel: 'Tech & Gaming' },
  });
  for (const ch of ['A', 'B', 'C', 'D', 'E', 'F']) {
    engine.guessLetter(ch);
  }
  assert.equal(engine.status, 'lost');
  assert.equal(engine.streak, 0);
  assert.equal(engine.bestStreak, 2);
});

test('2-player custom word and clue sanitization', () => {
  // Strips numbers/punctuation, trims, uppercases, collapses spaces
  const good = sanitizeCustomWord('  ice-cream!! 123  cone  ');
  assert.equal(good.valid, true);
  assert.equal(good.word, 'ICECREAM CONE');

  // Rejects empty / too few letters
  const tooShort = sanitizeCustomWord('A! 123');
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.error);

  // Rejects overly long input
  const tooLong = sanitizeCustomWord('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  assert.equal(tooLong.valid, false);

  // Clue defaults cleanly
  assert.equal(sanitizeCustomClue('   '), '2-Player Custom');
  assert.equal(sanitizeCustomClue('  Movie   Title  '), 'Movie Title');

  // Start 2-player round with multi-word phrase
  const engine = new HangmanEngine();
  const start = engine.startTwoPlayerRound('  ice   tea! ', 'Drink');
  assert.equal(start.ok, true);
  assert.equal(start.word, 'ICE TEA');
  assert.equal(start.clue, 'Drink');

  // Space slot should already be revealed and not required to guess
  const masked = engine.getMaskedWord();
  assert.equal(masked[3].isLetter, false);
  assert.equal(masked[3].revealed, true);

  // Guessing only the letters wins the round
  for (const ch of ['I', 'C', 'E', 'T', 'A']) {
    engine.guessLetter(ch);
  }
  assert.equal(engine.status, 'won');
});

test('Phrase mode: multi-word answers keep spaces revealed and only count letters', () => {
  const engine = new HangmanEngine();
  const entry = pickRandomWord('phrases', 'easy', new Set(), () => 0);
  assert.ok(entry.word.includes(' '));
  engine.startSoloRound({ category: 'phrases', difficulty: 'easy', wordEntry: entry });
  const masked = engine.getMaskedWord();
  assert.ok(masked.some((s) => !s.isLetter && s.char === ' ' && s.revealed));
  for (const ch of new Set(entry.word.replace(/ /g, ''))) engine.guessLetter(ch);
  assert.equal(engine.status, 'won');
});
