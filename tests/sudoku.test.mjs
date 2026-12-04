import test from 'node:test';
import assert from 'node:assert/strict';

import {
  generatePuzzle,
  generateSolved,
  countSolutions,
  solve,
  gradePuzzle,
  dailyDifficulty,
  SudokuGame,
  UNITS,
  PEERS,
  DIFFICULTY_IDS,
} from '../games/sudoku/engine.js';
import { mulberry32, dailyRng } from '../shared/daily.js';

function isValidSolution(grid) {
  return UNITS.every((u) => new Set(u.map((i) => grid[i])).size === 9) && grid.every((v) => v >= 1 && v <= 9);
}

test('the board geometry is right', () => {
  assert.equal(UNITS.length, 27);
  assert.ok(PEERS.every((p) => p.length === 20));
});

test('solved grids are valid sudoku', () => {
  for (let s = 1; s <= 5; s++) assert.ok(isValidSolution(generateSolved(mulberry32(s))));
});

test('every difficulty makes a puzzle with exactly one solution, at its grade', () => {
  for (const diff of DIFFICULTY_IDS) {
    for (let s = 1; s <= 4; s++) {
      const p = generatePuzzle(diff, mulberry32(s * 97));
      assert.equal(countSolutions(p.puzzle, 2), 1, `${diff} #${s} is unique`);
      assert.deepEqual(solve(p.puzzle), p.solution);
      assert.ok(p.puzzle.every((v, i) => v === 0 || v === p.solution[i]), 'clues match the solution');
      const { level } = gradePuzzle(p.puzzle);
      assert.equal(level, p.level);
    }
  }
  const easy = generatePuzzle('easy', mulberry32(5));
  const expert = generatePuzzle('expert', mulberry32(5));
  assert.equal(easy.level, 1, 'easy needs only singles');
  assert.equal(gradePuzzle(easy.puzzle).solved, true);
  assert.equal(expert.level, 4);
  assert.ok(easy.clues > expert.clues);
});

test('the daily puzzle is the same for everyone that day', () => {
  const a = generatePuzzle('hard', dailyRng('sudoku', '2026-12-04'));
  const b = generatePuzzle('hard', dailyRng('sudoku', '2026-12-04'));
  const c = generatePuzzle('hard', dailyRng('sudoku', '2026-12-05'));
  assert.deepEqual(a.puzzle, b.puzzle);
  assert.notDeepEqual(a.puzzle, c.puzzle);
});

test('daily difficulty follows the weekday', () => {
  assert.equal(dailyDifficulty('2026-12-07'), 'easy'); // Monday
  assert.equal(dailyDifficulty('2026-12-09'), 'medium'); // Wednesday
  assert.equal(dailyDifficulty('2026-12-04'), 'hard'); // Friday
  assert.equal(dailyDifficulty('2026-12-06'), 'expert'); // Sunday
});

test('playing: right numbers clear notes, wrong ones count as mistakes, undo restores', () => {
  const p = generatePuzzle('easy', mulberry32(11));
  const g = new SudokuGame(p);
  const open = p.puzzle.findIndex((v) => v === 0);
  const answer = p.solution[open];
  const peer = PEERS[open].find((j) => p.puzzle[j] === 0);

  assert.equal(g.setValue(p.puzzle.findIndex(Boolean), 5).ok, false, 'givens are locked');

  g.toggleNote(peer, answer);
  assert.ok(g.noteDigits(peer).includes(answer));
  const wrong = answer === 9 ? 1 : answer + 1;
  const res = g.setValue(open, wrong);
  assert.equal(res.correct, false);
  assert.equal(g.mistakes, 1);
  assert.ok(g.isWrong(open));

  g.setValue(open, answer);
  assert.ok(!g.isWrong(open));
  assert.ok(!g.noteDigits(peer).includes(answer), 'placing a number clears it from peer notes');

  g.undo();
  assert.equal(g.values[open], wrong);
  assert.ok(g.noteDigits(peer).includes(answer), 'undo brings the note back');
});

test('hints and filling every square win the game; saved games restore', () => {
  const p = generatePuzzle('medium', mulberry32(3));
  const g = new SudokuGame(p);
  const h = g.hint();
  assert.equal(h.ok, true);
  assert.equal(g.values[h.index], p.solution[h.index]);
  assert.equal(g.hintsUsed, 1);

  g.autoNotes();
  const empty = g.values.findIndex((v) => v === 0);
  assert.ok(g.noteDigits(empty).includes(p.solution[empty]), 'auto notes include the answer');

  const copy = SudokuGame.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(copy.values, g.values);
  assert.deepEqual(copy.notes, g.notes);
  assert.equal(copy.hintsUsed, 1);

  let last;
  for (let i = 0; i < 81; i++) if (!g.values[i]) last = g.setValue(i, p.solution[i]);
  assert.equal(last.status, 'won');
  assert.equal(g.setValue(0, 1).ok, false, 'no moves after winning');
});

test('undoing auto notes only restores notes; repeated numbers are reported as conflicts', () => {
  const p = generatePuzzle('easy', mulberry32(21));
  const g = new SudokuGame(p);
  const open = g.values.findIndex((v) => v === 0);
  g.autoNotes();
  assert.ok(g.notes[open] !== 0);
  assert.ok(g.undo().ok);
  assert.equal(g.notes[open], 0);
  assert.equal(Object.keys(g.values).length, 81, 'no stray entries on the board');
  assert.equal(g.conflicts().size, 0);
  // Put a given's number into an open square in the same row
  const row = Math.floor(open / 9);
  const given = Array.from({ length: 9 }, (_, c) => row * 9 + c).find((i) => g.isGiven(i));
  g.setValue(open, g.values[given]);
  const clashes = g.conflicts();
  assert.ok(clashes.has(open) && clashes.has(given));
});

test('a mistake limit ends the puzzle; restart gives the same puzzle back', () => {
  const p = generatePuzzle('easy', mulberry32(21));
  const g = new SudokuGame({ ...p, mistakeLimit: 3 });
  const open = p.puzzle.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  for (let k = 0; k < 3; k++) {
    const i = open[k];
    const wrong = p.solution[i] === 9 ? 1 : p.solution[i] + 1;
    g.setValue(i, wrong);
    assert.equal(g.status, k < 2 ? 'playing' : 'lost');
  }
  assert.equal(g.setValue(open[3], p.solution[open[3]]).ok, false, 'no more moves once lost');
  const saved = SudokuGame.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.equal(saved.status, 'lost');
  assert.equal(saved.mistakeLimit, 3);
  const again = g.restart();
  assert.equal(again.status, 'playing');
  assert.equal(again.mistakes, 0);
  assert.equal(again.mistakeLimit, 3);
  assert.deepEqual(again.values, p.puzzle);

  const free = new SudokuGame(p);
  for (let k = 0; k < 5; k++) free.setValue(open[k], p.solution[open[k]] === 9 ? 1 : p.solution[open[k]] + 1);
  assert.equal(free.status, 'playing', 'no limit by default');
});

test('a full grid with a wrong number is spotted; finished units are counted', () => {
  const p = generatePuzzle('easy', mulberry32(22));
  const g = new SudokuGame(p);
  const start = g.completedUnitCount();
  assert.ok(start < 27);
  const open = p.puzzle.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  const last = open.pop();
  for (const i of open) g.setValue(i, p.solution[i]);
  assert.equal(g.isFullButWrong(), false);
  g.setValue(last, p.solution[last] === 9 ? 1 : p.solution[last] + 1);
  assert.equal(g.isFullButWrong(), true);
  assert.ok(g.completedUnitCount() < 27 && g.completedUnitCount() >= 24);
  g.setValue(last, p.solution[last]);
  assert.equal(g.status, 'won');
  assert.equal(g.completedUnitCount(), 27);
});
