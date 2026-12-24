import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, dailyRng } from '../shared/daily.js';
import { createGame, pickLetter, submitGuess } from '../games/word-twister/engine.js';
import { MinesweeperEngine } from '../games/minesweeper/engine.js';
import { generatePuzzle, DIFFICULTIES, countSolutions, gradePuzzle } from '../games/sudoku/engine.js';

test('Rush accepts all full rack anagrams on equal terms', () => {
  for (const word of ['GREASE','AGREES']) {
    const initial = createGame({mode:'lightning', fixedRack:'AGREES'});
    const {result,state} = submitGuess([...word].reduce(pickLetter,initial), {fixedNextRack:'ADVISE'});
    assert.equal(result.pointsEarned,1600);
    assert.equal(state.timeLeft,210);
    assert.equal(state.round,2);
    assert.equal(state.rackWord,'ADVISE');
    assert.equal(state.qualified,false);
    assert.equal(result.autoAdvanced,true);
  }
});

test('an unverified opening never starts the clock or places mines', () => {
  const g = new MinesweeperEngine({rows:16,cols:16,mines:110,noGuess:true,deterministic:true,rng:mulberry32(1)});
  assert.equal(g.reveal(8,8).action,'unverified');
  assert.equal(g.minesPlaced,false);
  assert.equal(g.status,'ready');
  g.noGuess=false;
  g.reveal(8,8);
  assert.equal(g.getCell(8,8).adjacentMines,0);
  assert.equal(g.lastDealNoGuess,false);
  const daily = new MinesweeperEngine({rows:16,cols:16,mines:40,noGuess:true,deterministic:true,rng:dailyRng('minesweeper','2026-12-04')});
  daily.reveal(8,8);
  assert.ok(daily.lastDealNoGuess);
});

test('Sudoku grades and uniqueness survive generator exhaustion and all 400 sampled seeds', () => {
  for (const [id,spec] of Object.entries(DIFFICULTIES)) {
    for (let seed=0;seed<=100;seed++) {
      const board = generatePuzzle(id,mulberry32(seed),seed ? {} : {maxAttempts:0});
      const {level}=gradePuzzle(board.puzzle);
      assert.ok(level>=spec.minLevel && level<=spec.maxLevel, id+' seed '+seed);
      assert.equal(countSolutions(board.puzzle),1);
      assert.equal(board.solution.length,81);
    }
  }
});
