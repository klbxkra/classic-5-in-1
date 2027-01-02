import test from 'node:test';
import assert from 'node:assert/strict';
import { gallery, lineHint, dailyPicture } from '../games/pixel-picnic/engine.js';
import { strips, checkStrip } from '../games/minesweeper/solver.js';
import { lessons } from '../games/sudoku/engine.js';

test('Pixel Picnic coach finishes every puzzle using clues and marks alone', () => {
  for (const { name, size, rows, cols, picture } of gallery) {
    const board = Array(size*size).fill(0);
    for (let i=0; i<board.length; i++) {
      const hint = lineHint({ size, rows, cols }, board);
      assert.ok(hint && !hint.line, name);
      assert.equal(board[hint.index], 0);
      assert.equal(hint.value, picture[hint.index]==='1' ? 1 : 2, name);
      board[hint.index] = hint.value;
    }
    assert.equal(lineHint({ size, rows, cols }, board), undefined);
    board[0] = 3-board[0];
    assert.ok(lineHint({ size, rows, cols }, board).line);
  }
});

test('three original Pixel Picnic laps stay stable, then every picture appears', () => {
  for (let day=1; day<=36; day++) assert.equal(dailyPicture(day), (day-1)%12);
  assert.equal(dailyPicture(37), 12);
  const lap = Array.from({ length:30 }, (_,i) => dailyPicture(37+i));
  assert.deepEqual(lap.slice().sort((a,b)=>a-b), gallery.map(p => p.id));
  lap.forEach((picture,i) => assert.equal(picture, dailyPicture(67+i)));
});

test('all 24 Minesweeper strips have a unique solution from visible clues and total', () => {
  assert.equal(new Set(strips.map(s=>s.clues)).size,24);
  for (const strip of strips) {
    const { clues, mines } = strip;
    let solutions = 0;
    for (let mask=0; mask<2**clues.length; mask++) {
      const cells = [...clues].map((_,i) => Number(Boolean(mask & (1<<i))));
      const flags = new Set(cells.flatMap((v,i)=>v ? [i] : []));
      const fits = flags.size===mines && [...clues].every((v,i) =>
        v==='-' || (cells[i-1]||0)+cells[i]+(cells[i+1]||0)===Number(v));
      assert.equal(checkStrip(strip, flags)==='', fits);
      if (fits) solutions++;
    }
    assert.equal(solutions, 1, clues);
  }
});

test('Sudoku practice answers are forced across all legal candidate assignments', () => {
  assert.equal(lessons.length, 36);
  for (const { cells, square, target, choices, answer, remove } of lessons) {
    assert.ok(choices.includes(answer));
    if (!cells) {
      const marked = square.flatMap((value,i) => value ? [i] : []);
      assert.equal(marked.length, 2);
      const row = choices[0].startsWith('Row');
      for (const i of marked) assert.equal(choices[row ? Math.floor(i/3) : i%3], answer);
      continue;
    }
    const legal = new Set();
    function visit(digits) {
      if (digits.length===cells.length) return legal.add(digits[target]);
      for (const digit of cells[digits.length]) {
        if (!digits.includes(digit)) visit(digits+digit);
      }
    }
    visit('');
    assert.deepEqual(choices.filter(digit => legal.has(digit) !== remove), [answer]);
  }
});
