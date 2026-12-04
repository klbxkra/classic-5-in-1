import test from 'node:test';
import assert from 'node:assert/strict';

import { FiveGuessGame, scoreGuess, isValidWord, dailyAnswer, ANSWER_LIST, MAX_GUESSES } from '../games/five-guess/engine.js';

test('marks right, misplaced and absent letters', () => {
  assert.deepEqual(scoreGuess('CRANE', 'CRANE'), ['hit', 'hit', 'hit', 'hit', 'hit']);
  assert.deepEqual(scoreGuess('REACT', 'CRANE'), ['near', 'near', 'hit', 'near', 'miss']);
  assert.deepEqual(scoreGuess('JUMPY', 'CRANE'), ['miss', 'miss', 'miss', 'miss', 'miss']);
});

test('repeated letters only count as often as the answer has them', () => {
  // One E in the answer: the E in the right spot is blue, the other two are grey
  assert.deepEqual(scoreGuess('GEESE', 'THEMS'), ['miss', 'miss', 'hit', 'near', 'miss']);
  // The exact-spot copy wins over an earlier misplaced copy
  assert.deepEqual(scoreGuess('LEVEL', 'HOTEL'), ['miss', 'miss', 'miss', 'hit', 'hit']);
  assert.deepEqual(scoreGuess('ALLOY', 'LLAMA'), ['near', 'hit', 'near', 'miss', 'miss']);
});

test('only real words are accepted, and the answer list is clean', () => {
  assert.ok(isValidWord('house'));
  assert.ok(isValidWord('HOUSE'));
  assert.ok(!isValidWord('XQZVW'));
  assert.ok(ANSWER_LIST.length > 800);
  assert.equal(new Set(ANSWER_LIST).size, ANSWER_LIST.length, 'no duplicate answers');
  for (const w of ANSWER_LIST) {
    assert.match(w, /^[A-Z]{5}$/);
    assert.ok(isValidWord(w));
  }
});

test('daily answers follow the fixed list: same word for everyone, no repeats for years', () => {
  assert.equal(dailyAnswer(1), ANSWER_LIST[0]);
  assert.equal(dailyAnswer(7), dailyAnswer(7));
  const twoYears = new Set(Array.from({ length: 730 }, (_, i) => dailyAnswer(i + 1)));
  assert.equal(twoYears.size, 730);
});

test('a round is won on the answer and lost after six misses', () => {
  const win = new FiveGuessGame({ answer: 'HOUSE' });
  assert.equal(win.guess('CRANE').ok, true);
  assert.equal(win.guess('HOUSE').status, 'won');
  assert.equal(win.guess('PLANT').ok, false, 'no guesses after the end');
  assert.match(win.shareGrid(), /^[🟦🟧⬛]{5}\n🟦🟦🟦🟦🟦$/u);

  const lose = new FiveGuessGame({ answer: 'HOUSE' });
  for (const w of ['CRANE', 'PLANT', 'BRICK', 'JUMPY', 'FIGHT', 'WORLD']) lose.guess(w);
  assert.equal(lose.status, 'lost');
  assert.equal(lose.guesses.length, MAX_GUESSES);
});

test('bad guesses are refused without using a turn', () => {
  const g = new FiveGuessGame({ answer: 'HOUSE' });
  assert.equal(g.guess('CAT').error, 'Not enough letters');
  assert.equal(g.guess('XQZVW').error, 'Not in word list');
  assert.equal(g.guesses.length, 0);
});

test('hard mode keeps found letters in play', () => {
  const g = new FiveGuessGame({ answer: 'HOUSE', hardMode: true });
  g.guess('HORSE'); // H O _ S E hits, R miss
  assert.match(g.guess('CRANE').error, /Letter 1 must be H/);
  assert.equal(g.guess('HOUSE').status, 'won');

  const n = new FiveGuessGame({ answer: 'CRANE', hardMode: true });
  n.guess('REACT'); // R E A C near/hit
  assert.match(n.guess('PLANT').error, /must contain/);
});

test('a saved round restores exactly', () => {
  const g = new FiveGuessGame({ answer: 'HOUSE', hardMode: true });
  g.guess('CRANE');
  g.guess('MOUSE');
  const back = FiveGuessGame.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(back.answer, 'HOUSE');
  assert.equal(back.hardMode, true);
  assert.deepEqual(back.guesses, g.guesses);
  assert.deepEqual(back.letterStates(), g.letterStates());
});

test('common openers and everyday words are accepted as guesses', () => {
  for (const w of ['ADIEU', 'AUDIO', 'CRANE', 'SLATE', 'SALET', 'NINJA', 'VAPID', 'JAZZY', 'OUIJA', 'FJORD']) {
    assert.ok(isValidWord(w), w);
  }
  assert.ok(!isValidWord('QWERT'));
});
