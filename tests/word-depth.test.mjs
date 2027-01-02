import test from 'node:test';
import assert from 'node:assert/strict';
import { RESCUE_COUNT, HangmanEngine, rescueProgress } from '../games/hangman/engine.js';
import { ENDGAMES, startEndgame, ANSWER_LIST, scoreGuess } from '../games/five-guess/engine.js';
import { GUESSES } from '../games/five-guess/words.js';
import { TRAIL, startTrail, trailGoals, pickLetter, submitGuess, useHint } from '../games/word-twister/engine.js';
import { episodes, episodePhrase, createGame, guessLetter, isMarket } from '../games/penguin-plunge/engine.js';

test('All 36 endgames have one unique legal solution after four rows', () => {
  const valid = new Set([...ANSWER_LIST, ...GUESSES.join(' ').toUpperCase().trim().split(/\s+/)]);
  assert.equal(ENDGAMES.length, 36);
  for (const i of ENDGAMES.keys()) {
    const game = startEndgame(i);
    assert.equal(game.guesses.length, 4);
    assert.equal(game.status, 'playing');
    const possible = [...valid].filter(w => game.guesses.every(({word, marks}) =>
      scoreGuess(word, w).every((mark,j) => marks[j] === mark)));
    assert.deepEqual(possible, [game.answer]);
    assert.equal(game.guess(game.answer).status, 'won');
  }
});

test('Trail quotas require subwords, accept only board entries and can all be met', () => {
  assert.equal(TRAIL.length, 24);
  for (const index of TRAIL.keys()) {
    let state = startTrail(index);
    assert.equal(state.timeLeft, null);
    const submit = word => { state = submitGuess([...word].reduce(pickLetter, state)).state; };
    submit(state.rackWord);
    assert.equal(state.status, 'playing');
    assert.equal(state.qualified, false);
    const goals = trailGoals(state).filter(g => g.found < g.target);
    assert.ok(goals.some(g => useHint(state).result.word?.length === g.length));
    for (const {length, target} of goals) {
      const words = state.validWords.filter(w => w.length === length);
      assert.ok(words.length >= target, state.rackWord + ' / ' + length);
      words.slice(0,target).forEach(submit);
    }
    assert.equal(state.status, 'round_over');
    assert.equal(state.roundsCleared, 1);
  }
});

test('Market purchases charge once, including misses, with free picks in the finale', () => {
  assert.equal(Object.keys(episodes).filter(isMarket).length, 8);
  let s = {...createGame({fixedPhrase: episodePhrase('Bazaar',1)}), episode: 'Bazaar', totalRounds: 5};
  assert.equal(guessLetter(s,'a').result.reason,'funds');
  assert.equal(guessLetter(s,'A').state, s);
  s = guessLetter(s,'s').state;
  assert.equal(s.score, 100);
  const bought = guessLetter(s,'a').state;
  assert.equal(bought.score, 0);
  assert.ok(bought.correctLetters.includes('A'));
  assert.equal(guessLetter(bought,'a').result.reason, 'duplicate');
  const missed = guessLetter(s,'u').state;
  assert.equal(missed.score, 0);
  assert.equal(missed.strikes, 1);
  assert.ok(guessLetter({...s,round:5,score:0},'A').result.valid);
  assert.ok(guessLetter({...s,episode:'Harbor',score:0},'A').result.valid);
});

test('Rescue restores one life, resets every four words and retries the last location on loss', () => {
  const engine = new HangmanEngine();
  const words = new Set();
  let p = {stage: 0, strikes: 0};
  for (let i = 0; i < RESCUE_COUNT; ++i) {
    const s = engine.startRescue(p);
    assert.equal(s.strikes, i % 4);
    assert.equal(engine.useHint().ok,false);
    words.add(engine.word);
    engine.bet('NOPE');
    assert.equal(engine.bet(engine.word).status, 'won');
    p = rescueProgress(i, engine.strikes, engine.status);
  }
  assert.equal(words.size, 32);
  assert.equal(p.stage, RESCUE_COUNT);
  assert.deepEqual(rescueProgress(15,6,'lost'),{stage:12,strikes:0});
});
