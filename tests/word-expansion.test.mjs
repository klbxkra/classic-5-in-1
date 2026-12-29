import test from 'node:test';
import assert from 'node:assert/strict';
import { RACKS_6, RACKS_7, BONUS_SET, getValidSubwords } from '../games/word-twister/dictionary.js';
import { pickRack, createGame, pickLetter, submitGuess } from '../games/word-twister/engine.js';
import { ANSWER_LIST, tourAnswer, tourProgress, isValidWord } from '../games/five-guess/engine.js';
import { GUESSES } from '../games/five-guess/words.js';
import { CATEGORIES, getWordPool, pickDailyWord } from '../games/hangman/words.js';
import { PHRASES, dailyPhrase } from '../games/penguin-plunge/phrases.js';
import { episodes, episodePhrase, createGame as plunge, solvePhrase, nextRound, finale } from '../games/penguin-plunge/engine.js';
import { BLOCKLIST } from '../tools/blocklist.mjs';

test('Every rack is distinct, fits its slot limit and has a playable qualifying answer', () => {
  assert.ok(BONUS_SET.size >= 22000);
  const keys = new Set();
  for (const rack of [...RACKS_6, ...RACKS_7]) {
    keys.add([...rack].sort().join(''));
    const words = getValidSubwords(rack);
    assert.equal(words.length, new Set(words).size, rack);
    const six = rack.length === 6;
    assert.ok(words.length >= (six ? 14 : 18) && words.length <= (six ? 45 : 60), rack);
    assert.ok(!BLOCKLIST.has(rack.toLowerCase()));
    if (!BONUS_SET.has(rack)) continue;
    const state = createGame({ mode: six ? 'classic-untimed' : 'master-7', fixedRack: rack });
    const result = submitGuess([...rack].reduce((s, ch) => pickLetter(s, ch), state));
    assert.ok(result.state.qualified && result.state.foundWords.includes(rack), rack);
  }
  assert.ok(keys.size >= 2300);
  assert.equal(keys.size, RACKS_6.length + RACKS_7.length);
});

test('December 2026 shared puzzles draw only from the original ordered pools', () => {
  const last = () => .999999;
  assert.equal(pickRack(6, [], last, '2026-12-31'), RACKS_6[513]);
  assert.equal(pickRack(6, [], last, '2027-01-01'), RACKS_6.at(-1));
  assert.equal(pickDailyWord('2026-12-31', last).category, 'phrases');
  assert.equal(pickDailyWord('2027-01-01', last).category, 'seaside');
  assert.equal(dailyPhrase('2026-12-31', last), PHRASES[414]);
  assert.equal(dailyPhrase('2027-01-01', last), PHRASES.at(-1));
});

test('Word tour deals only unsolved words and still works with a single remaining recent word', () => {
  assert.ok(ANSWER_LIST.length >= 1900);
  const words = [...ANSWER_LIST, ...GUESSES.join(' ').toUpperCase().split(' ')];
  assert.equal(words.length, new Set(words).size);
  for (const w of words) {
    assert.match(w, /^[A-Z]{5}$/);
    assert.ok(isValidWord(w) && !BLOCKLIST.has(w.toLowerCase()), w);
  }
  const collection = new Set();
  for (let i = 0; i < ANSWER_LIST.length; i++) {
    const progress = tourProgress(collection);
    assert.equal(progress.stage, Math.floor(i / 3) + 1);
    assert.equal(progress.filled, i % 3);
    const answer = tourAnswer(collection, [ANSWER_LIST.at(-1)], () => 0);
    assert.ok(!collection.has(answer));
    collection.add(answer);
  }
  const done = tourProgress(collection);
  assert.equal(done.filled, done.goal);
  assert.equal(done.stage, done.stages);
  assert.ok(isValidWord(tourAnswer(collection, [])));
});

test('All new Hangman stages use the intended lengths for every difficulty', () => {
  assert.ok(CATEGORIES.length >= 22);
  for (const { id } of CATEGORIES.slice(10)) {
    for (const [difficulty, min, max] of [['easy', 3, 5], ['medium', 6, 7], ['hard', 8, 15]]) {
      for (const { word } of getWordPool(id, difficulty)) {
        assert.ok(word.length >= min && word.length <= max && !BLOCKLIST.has(word.toLowerCase()), word);
      }
    }
  }
});

test('Every Penguin episode plays through five original stages and a single finale', () => {
  assert.ok(PHRASES.length >= 775 && Object.keys(episodes).length >= 18);
  const seen = new Set(PHRASES.map(p => p.phrase));
  for (const [name, answers] of Object.entries(episodes)) {
    assert.equal(answers.length, 5);
    let game = { ...plunge({ category: name, fixedPhrase: episodePhrase(name, 1) }), episode: name, totalRounds: 5 };
    for (const [i, phrase] of answers.entries()) {
      assert.ok(!seen.has(phrase) && phrase.length <= 40, phrase);
      seen.add(phrase);
      assert.equal(game.currentPhrase.phrase, phrase);
      assert.equal(finale(game), i === 4);
      game = solvePhrase(game, phrase).state;
      if (i < 4) game = nextRound(game);
    }
    assert.equal(game.status, 'arcade_won');
  }
});
