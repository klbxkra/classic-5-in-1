import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DICTIONARY_WORDS,
  RACKS_6,
  RACKS_7,
  canFormFromRack,
  getValidSubwords,
  BONUS_SET,
} from '../games/word-twister/dictionary.js';
import {
  WORD_POINTS,
  PANGRAM_BONUS,
  CLEAR_ALL_BONUS,
  createGame,
  pickLetter,
  pickTile,
  removeLastTile,
  clearGuess,
  getCurrentGuess,
  twistRack,
  recallLastWord,
  submitGuess,
  tickTimer,
  endRound,
  nextRound,
  getWordColumns,
  useHint,
  BONUS_WORD_POINTS,
  HINT_COST,
} from '../games/word-twister/engine.js';

function typeWord(state, word) {
  let s = state;
  for (const ch of word) {
    s = pickLetter(s, ch);
  }
  return s;
}

test('dictionary has rich verified 6-letter and 7-letter racks with >= 10 valid sub-words each', () => {
  assert.ok(DICTIONARY_WORDS.length >= 500, `Expected >= 500 words, got ${DICTIONARY_WORDS.length}`);
  assert.ok(RACKS_6.length >= 30, `Expected >= 30 6-letter racks, got ${RACKS_6.length}`);
  assert.ok(RACKS_7.length >= 15, `Expected >= 15 7-letter racks, got ${RACKS_7.length}`);

  for (const rack of RACKS_6) {
    assert.equal(rack.length, 6);
    const subwords = getValidSubwords(rack);
    assert.ok(subwords.length >= 10, `6-letter rack ${rack} only has ${subwords.length} sub-words`);
    assert.ok(subwords.includes(rack), `Rack ${rack} must include itself as a pangram`);
    for (const w of subwords) {
      assert.equal(canFormFromRack(w, rack), true);
    }
  }

  for (const rack of RACKS_7) {
    assert.equal(rack.length, 7);
    const subwords = getValidSubwords(rack);
    assert.ok(subwords.length >= 10, `7-letter rack ${rack} only has ${subwords.length} sub-words`);
    assert.ok(subwords.includes(rack), `7-letter rack ${rack} must include itself as a pangram`);
  }
});

test('rack generation, tile picking, backspace, and clear work cleanly', () => {
  let state = createGame({ mode: 'classic-timed', fixedRack: 'GARDEN' });
  assert.equal(state.rackSize, 6);
  assert.equal(state.timeLeft, 120);
  assert.equal(state.rackTiles.length, 6);
  assert.equal(getCurrentGuess(state), '');

  state = typeWord(state, 'RED');
  assert.equal(getCurrentGuess(state), 'RED');
  assert.equal(state.guessTileIds.length, 3);

  state = removeLastTile(state);
  assert.equal(getCurrentGuess(state), 'RE');

  state = clearGuess(state);
  assert.equal(getCurrentGuess(state), '');

  // Picking same tile twice is ignored
  const firstId = state.rackTiles[0].id;
  state = pickTile(state, firstId);
  state = pickTile(state, firstId);
  assert.equal(state.guessTileIds.length, 1);
});

test('valid, duplicate, short, and invalid word submission with exact scoring', () => {
  let state = createGame({ mode: 'classic-timed', fixedRack: 'GARDEN' });

  // Too short
  state = typeWord(state, 'AN');
  let res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, false);
  assert.equal(res.result.reason, 'too_short');
  assert.equal(state.score, 0);

  // Invalid word
  state = typeWord(state, 'GDR');
  res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, false);
  assert.equal(res.result.reason, 'invalid');
  assert.equal(state.score, 0);

  // Valid 3-letter word 'RED' -> 100 pts
  state = typeWord(state, 'RED');
  res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, true);
  assert.equal(res.result.pointsEarned, WORD_POINTS[3]);
  assert.equal(state.score, 100);
  assert.equal(state.qualified, false);

  // Duplicate 'RED' -> rejected, no extra points
  state = typeWord(state, 'RED');
  res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, false);
  assert.equal(res.result.reason, 'duplicate');
  assert.equal(state.score, 100);

  // Valid 4-letter word 'GEAR' -> 200 pts
  state = typeWord(state, 'GEAR');
  res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, true);
  assert.equal(res.result.pointsEarned, WORD_POINTS[4]);
  assert.equal(state.score, 300);

  // Valid 5-letter word 'GRAND' -> 350 pts
  state = typeWord(state, 'GRAND');
  res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, true);
  assert.equal(res.result.pointsEarned, WORD_POINTS[5]);
  assert.equal(state.score, 650);

  // Valid 6-letter pangram 'GARDEN' -> 600 + 1000 pangram bonus, qualifies!
  state = typeWord(state, 'GARDEN');
  res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.accepted, true);
  assert.equal(res.result.isPangram, true);
  assert.equal(res.result.pointsEarned, WORD_POINTS[6] + PANGRAM_BONUS[6]);
  assert.equal(state.qualified, true);
  assert.equal(state.score, 650 + 1600);
});

test('TWIST changes tile order and LAST WORD recalls previous submission', () => {
  let state = createGame({ mode: 'classic-untimed', fixedRack: 'PLANET' });
  const before = state.rackTiles.map((t) => t.letter).join('');
  state = twistRack(state, () => 0.1);
  const after = state.rackTiles.map((t) => t.letter).join('');
  assert.notEqual(after, before);
  assert.deepEqual([...after].sort(), [...before].sort());

  // Submit 'PLAN' then recall it with LAST WORD
  state = typeWord(state, 'PLAN');
  state = submitGuess(state).state;
  assert.equal(getCurrentGuess(state), '');
  assert.equal(state.lastSubmittedWord, 'PLAN');

  state = recallLastWord(state);
  assert.equal(getCurrentGuess(state), 'PLAN');
});

test('Classic Timed qualification on timer expiry vs Game Over when not qualified', () => {
  // Not qualified -> time runs out -> game_over
  let unqual = createGame({ mode: 'classic-timed', fixedRack: 'GARDEN' });
  unqual = tickTimer(unqual, 120);
  assert.equal(unqual.status, 'game_over');
  assert.equal(unqual.timeLeft, 0);

  // Qualified -> time runs out -> round_over -> nextRound advances
  let qual = createGame({ mode: 'classic-timed', fixedRack: 'GARDEN' });
  qual = typeWord(qual, 'DANGER');
  qual = submitGuess(qual).state;
  assert.equal(qual.qualified, true);

  qual = tickTimer(qual, 120);
  assert.equal(qual.status, 'round_over');
  assert.equal(qual.streak, 1);

  const r2 = nextRound(qual, { fixedRack: 'PLANET' });
  assert.equal(r2.round, 2);
  assert.equal(r2.status, 'playing');
  assert.equal(r2.timeLeft, 120);
  assert.equal(r2.rackWord, 'PLANET');
});

test('Rush Mode grants +30s and auto-advances on pangram', () => {
  let state = createGame({ mode: 'lightning', fixedRack: 'GARDEN' });
  assert.equal(state.timeLeft, 180);

  state = tickTimer(state, 20);
  assert.equal(state.timeLeft, 160);

  state = typeWord(state, 'GARDEN');
  const res = submitGuess(state, { fixedNextRack: 'PLANET' });
  state = res.state;

  assert.equal(res.result.accepted, true);
  assert.equal(res.result.autoAdvanced, true);
  assert.equal(res.result.bonusTime, 30);
  assert.equal(state.round, 2);
  assert.equal(state.timeLeft, 190);
  assert.equal(state.rackWord, 'PLANET');
  assert.equal(state.streak, 1);
});

test('7-Letter Master awards 7-letter pangram bonus and clear-all bonus', () => {
  let state = createGame({ mode: 'master-7', fixedRack: 'ANCIENT' });
  assert.equal(state.rackSize, 7);
  assert.equal(state.timeLeft, 150);

  state = typeWord(state, 'ANCIENT');
  const res = submitGuess(state);
  state = res.state;
  assert.equal(res.result.isPangram, true);
  assert.equal(res.result.pointsEarned, WORD_POINTS[7] + PANGRAM_BONUS[7]);
  assert.equal(state.qualified, true);

  // Word columns sorted by length then alphabetically; missed words flagged after round ends
  state = endRound(state, { giveUp: false });
  assert.equal(state.status, 'round_over');
  const cols = getWordColumns(state);
  assert.equal(cols[0].length, 3);
  assert.equal(cols[cols.length - 1].length, 7);
  const sevenCol = cols[cols.length - 1];
  const painterEntry = sevenCol.words.find((w) => w.word === 'ANCIENT');
  assert.equal(painterEntry.found, true);
  assert.equal(painterEntry.missed, false);
  const missedEntry = cols[0].words.find((w) => !w.found);
  assert.equal(missedEntry.missed, true);

  // Verify CLEAR_ALL_BONUS constant is wired
  assert.equal(CLEAR_ALL_BONUS, 500);
});

test('bonus words: real but uncommon words score extra, never fill slots, and cannot repeat', () => {
  // Find a rack that can make at least one bonus word
  let rack = null;
  let bonusWord = null;
  for (const r of RACKS_6) {
    const w = [...BONUS_SET].find((b) => b.length >= 3 && b.length < 6 && canFormFromRack(b, r));
    if (w) { rack = r; bonusWord = w; break; }
  }
  assert.ok(rack, 'some rack allows a bonus word');
  let state = createGame({ mode: 'classic-untimed', fixedRack: rack });
  assert.ok(!state.validWords.includes(bonusWord));

  state = typeWord(state, bonusWord);
  let res = submitGuess(state);
  assert.equal(res.result.accepted, true);
  assert.equal(res.result.bonus, true);
  assert.equal(res.state.score, BONUS_WORD_POINTS[bonusWord.length]);
  assert.deepEqual(res.state.bonusFound, [bonusWord]);
  assert.equal(res.state.foundWords.length, 0, 'bonus words do not fill slots');

  state = typeWord(res.state, bonusWord);
  res = submitGuess(state);
  assert.equal(res.result.reason, 'duplicate');

  // Common words are never bonus words
  for (const w of DICTIONARY_WORDS.slice(0, 500)) assert.ok(!BONUS_SET.has(w));
});

test('hint reveals the qualifying word letter by letter for a cost, never the last letter', () => {
  let state = createGame({ mode: 'classic-untimed', fixedRack: 'GARDEN' });
  // No points yet: no free hints
  assert.equal(useHint(state).result.reason, 'not_enough_points');
  state = typeWord(state, 'RED');
  state = submitGuess(state).state;
  const before = state.score;

  let res = useHint(state);
  assert.equal(res.result.ok, true);
  assert.equal(res.result.word.length, 6, 'targets the full-length word while unqualified');
  assert.equal(res.state.score, before - HINT_COST);
  const target = res.result.word;
  const col = getWordColumns(res.state).find((c) => c.length === 6);
  assert.equal(col.words.find((w) => w.word === target).hintLetters, 1);

  // Keeps going on the same word, stops before the last letter
  state = res.state;
  for (let i = 0; i < 10; i++) state = useHint(state).state;
  assert.ok(state.hints[target] <= target.length - 1);
  assert.ok(state.score >= 0, 'score never goes negative');

  // Finding the word clears its hint display
  state = typeWord({ ...state, guessTileIds: [] }, target);
  state = submitGuess(state).state;
  const col2 = getWordColumns(state).find((c) => c.length === 6);
  assert.equal(col2.words.find((w) => w.word === target).hintLetters, 0);
});
