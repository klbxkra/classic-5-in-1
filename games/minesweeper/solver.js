// Every strip has one solution using only its visible clues and mine total.
// A dash is a missing clue. Only the covered row can hold mines.
export const strips = [
  [2, '01121'],
  [2, '11211'],
  [2, '12210'],
  [3, '11122'],
  [3, '12121'],
  [3, '22111'],
  [2, '0111-1'],
  [2, '1111-1'],
  [3, '1221-1'],
  [2, '111-10'],
  [4, '121-22'],
  [4, '221-22'],
  [2, '-11211-'],
  [2, '1111-1-'],
  [4, '112-2-1'],
  [3, '1112-1-'],
  [4, '1-2-211'],
  [4, '-22111-'],
  [3, '--1221-1'],
  [4, '-1-2-121'],
  [4, '1-2-212-'],
  [3, '1-1-211-'],
  [5, '122--1-2'],
  [5, '-221-1-2'],
].map(([mines, clues]) => ({ mines, clues }));

export function checkStrip({ mines, clues }, flags) {
  if (flags.size !== mines) return 'Mark exactly ' + mines + ' mines.';
  for (let i = 0; i < clues.length; i++) {
    if (clues[i] === '-') continue;
    const count = [i-1, i, i+1].filter(index => flags.has(index)).length;
    if (count !== Number(clues[i])) {
      return 'Clue ' + (i+1) + ' needs ' + clues[i] + ' nearby. You marked ' + count + '.';
    }
  }
  return '';
}

/**
 * Minesweeper logic solver, used to deal "no-guess" boards.
 *
 * Starting from the first click, it repeatedly applies the deductions a careful
 * player makes, and reports whether the whole board can be cleared without guessing:
 *   1. A number whose mines are all flagged → its other hidden neighbours are safe.
 *      A number with exactly as many hidden neighbours as missing mines → all mines.
 *   2. Two overlapping numbers: if one's hidden cells are a subset of the other's,
 *      the difference holds exactly (need B - need A) mines → all safe or all mines.
 *   3. Global count: no mines left → every hidden cell is safe; as many mines left
 *      as hidden cells → all are mines.
 * Pure function: no DOM, no randomness.
 */

// Live coaching uses the same single-clue, subset and global rules. The only
// information read from a covered square is its location and flag state.
export function deduction(board) {
  const clues = [], hidden = [];
  let flags = 0;
  for (const row of board.grid) for (const c of row) {
    if (c.isFlagged) flags++;
    else if (!c.isRevealed) hidden.push(c);
    else {
      const near = board.getNeighbors(c.row, c.col);
      const cells = near.filter(n => !n.isRevealed && !n.isFlagged);
      const need = c.adjacentMines - near.filter(n => n.isFlagged).length;
      if (need < 0 || need > cells.length) return null;
      if (cells.length) clues.push({ c, cells, need });
    }
  }
  function infer(cells, need, sources, why) {
    if (!cells.length || need !== 0 && need !== cells.length) return null;
    return { target:cells[0], mine:need > 0, clues:sources, why };
  }
  for (const a of clues) {
    const result = infer(a.cells, a.need, [a.c], a.need
      ? 'All ' + a.need + ' unmarked neighbors must be mines.'
      : 'Flags already account for all mines around this clue.');
    if (result) return result;
  }
  for (const a of clues) for (const b of clues) {
    if (a.cells.length >= b.cells.length || !a.cells.every(c => b.cells.includes(c))) continue;
    const diff = b.cells.filter(c => !a.cells.includes(c));
    const result = infer(diff, b.need - a.need, [a.c,b.c],
      'One set of covered neighbors contains the other. Subtract remaining mines (' +
      b.need + ' − ' + a.need + ') across ' + diff.length + ' extra tiles.');
    if (result) return result;
  }
  return infer(hidden, board.mineCount-flags, [], 'Compare the remaining mine count with all unmarked tiles.');
}

/**
 * @param {number} rows
 * @param {number} cols
 * @param {Uint8Array|boolean[]} mines  rows*cols flags, row-major
 * @param {number} startRow  first click
 * @param {number} startCol
 * @returns {boolean} true when the board can be fully solved by logic alone
 */
export function isSolvableWithoutGuessing(rows, cols, mines, startRow, startCol) {
  const n = rows * cols;
  const idx = (r, c) => r * cols + c;

  // Neighbour lists and numbers
  const neighbours = new Array(n);
  const number = new Int8Array(n);
  let mineTotal = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const list = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) list.push(idx(rr, cc));
        }
      }
      const i = idx(r, c);
      neighbours[i] = list;
      if (mines[i]) mineTotal++;
      let count = 0;
      for (const j of list) if (mines[j]) count++;
      number[i] = count;
    }
  }

  const UNKNOWN = 0;
  const OPEN = 1;
  const FLAG = 2;
  const known = new Uint8Array(n);
  let openCount = 0;
  let flagCount = 0;
  const safeTotal = n - mineTotal;

  const start = idx(startRow, startCol);
  if (mines[start]) return false;

  // Opening a cell floods through zeros, like the game does
  const open = (i) => {
    if (known[i] !== UNKNOWN) return;
    if (mines[i]) throw new Error('solver opened a mine');
    const stack = [i];
    while (stack.length) {
      const k = stack.pop();
      if (known[k] !== UNKNOWN) continue;
      known[k] = OPEN;
      openCount++;
      if (number[k] === 0) {
        for (const j of neighbours[k]) if (known[j] === UNKNOWN) stack.push(j);
      }
    }
  };
  const flag = (i) => {
    if (known[i] !== UNKNOWN) return;
    known[i] = FLAG;
    flagCount++;
  };

  open(start);

  const hiddenOf = (i) => neighbours[i].filter((j) => known[j] === UNKNOWN);
  const needOf = (i) => {
    let flagged = 0;
    for (const j of neighbours[i]) if (known[j] === FLAG) flagged++;
    return number[i] - flagged;
  };

  let progress = true;
  while (progress && openCount < safeTotal) {
    progress = false;

    // Frontier: open numbers that still touch hidden cells
    const frontier = [];
    for (let i = 0; i < n; i++) {
      if (known[i] === OPEN && number[i] > 0) {
        const hidden = hiddenOf(i);
        if (hidden.length > 0) frontier.push({ i, hidden, need: needOf(i) });
      }
    }

    // Rule 1: single-number deductions
    for (const { hidden, need } of frontier) {
      if (need === 0) {
        for (const j of hidden) if (known[j] === UNKNOWN) { open(j); progress = true; }
      } else if (need === hidden.length) {
        for (const j of hidden) if (known[j] === UNKNOWN) { flag(j); progress = true; }
      }
    }
    if (progress) continue;

    // Rule 2: overlapping pairs (subset rule)
    const byCell = new Map(frontier.map((f) => [f.i, f]));
    for (const a of frontier) {
      const aSet = new Set(a.hidden);
      // Candidates: numbers within two cells that share a hidden neighbour
      const candidates = new Set();
      for (const h of a.hidden) for (const j of neighbours[h]) if (j !== a.i && byCell.has(j)) candidates.add(j);
      for (const bi of candidates) {
        const b = byCell.get(bi);
        if (b.hidden.length <= a.hidden.length) continue;
        if (!a.hidden.every((h) => b.hidden.includes(h))) continue;
        const diff = b.hidden.filter((h) => !aSet.has(h));
        const diffNeed = b.need - a.need;
        if (diffNeed === 0) {
          for (const j of diff) if (known[j] === UNKNOWN) { open(j); progress = true; }
        } else if (diffNeed === diff.length) {
          for (const j of diff) if (known[j] === UNKNOWN) { flag(j); progress = true; }
        }
      }
      if (progress) break;
    }
    if (progress) continue;

    // Rule 3: global mine count
    const minesLeft = mineTotal - flagCount;
    let unknownLeft = 0;
    for (let i = 0; i < n; i++) if (known[i] === UNKNOWN) unknownLeft++;
    if (minesLeft === 0 && unknownLeft > 0) {
      for (let i = 0; i < n; i++) if (known[i] === UNKNOWN) open(i);
      progress = true;
    } else if (minesLeft === unknownLeft && unknownLeft > 0) {
      for (let i = 0; i < n; i++) if (known[i] === UNKNOWN) flag(i);
      progress = true;
    }
  }

  return openCount === safeTotal;
}
