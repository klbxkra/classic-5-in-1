/**
 * SUDOKU DAILY — pure game logic (no DOM).
 *
 * Puzzles are generated on the device: fill a random solved grid, then take clues
 * away (in symmetric pairs) while the puzzle still has exactly one solution. A small
 * logic solver grades each puzzle by the hardest technique it needs:
 *   1 singles (a cell with one option, or a number with one place in a row/column/box)
 *   2 locked candidates (a number confined to one line inside a box, or vice versa)
 *   3 pairs and triples (cells that share the same two or three options)
 *   4 beyond that (still one solution, but needs longer chains of reasoning)
 */

export const DIFFICULTIES = Object.freeze({
  easy: { label: 'Easy', minLevel: 1, maxLevel: 1, minClues: 36 },
  medium: { label: 'Medium', minLevel: 1, maxLevel: 1, minClues: 28 },
  hard: { label: 'Hard', minLevel: 2, maxLevel: 3, minClues: 25 },
  expert: { label: 'Expert', minLevel: 4, maxLevel: 4, minClues: 22 },
});

export const DIFFICULTY_IDS = Object.freeze(Object.keys(DIFFICULTIES));

const ALL = 0x1ff; // bits 0..8 = digits 1..9
const bit = (d) => 1 << (d - 1);
const popcount = (m) => {
  let n = 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
};
const lowestDigit = (m) => 31 - Math.clz32(m & -m) + 1;
const digitsOf = (m) => {
  const out = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
};

export const rowOf = (i) => Math.floor(i / 9);
export const colOf = (i) => i % 9;
export const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** The 27 units (9 rows, 9 columns, 9 boxes), each a list of 9 cell indexes. */
export const UNITS = (() => {
  const units = [];
  for (let r = 0; r < 9; r++) units.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) units.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const r0 = Math.floor(b / 3) * 3;
    const c0 = (b % 3) * 3;
    const cells = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push((r0 + r) * 9 + c0 + c);
    units.push(cells);
  }
  return units;
})();

/** For each cell, the 20 other cells that share its row, column or box. */
export const PEERS = Array.from({ length: 81 }, (_, i) => {
  const set = new Set();
  for (const u of UNITS) if (u.includes(i)) u.forEach((j) => j !== i && set.add(j));
  return [...set];
});

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ------------------------------------------------------------------ */
/* Brute-force search (bitmasks, fewest-options cell first)            */
/* ------------------------------------------------------------------ */

function search(grid, limit, rng, found) {
  // Build options for every empty cell
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (grid[i]) continue;
    let used = 0;
    for (const p of PEERS[i]) if (grid[p]) used |= bit(grid[p]);
    const mask = ALL & ~used;
    const n = popcount(mask);
    if (n === 0) return 0;
    if (n < bestCount) {
      best = i;
      bestMask = mask;
      bestCount = n;
      if (n === 1) break;
    }
  }
  if (best === -1) {
    if (found) found.push(grid.slice());
    return 1;
  }
  let digits = digitsOf(bestMask);
  if (rng) digits = shuffle(digits, rng);
  let total = 0;
  for (const d of digits) {
    grid[best] = d;
    total += search(grid, limit - total, rng, found);
    if (total >= limit) break;
  }
  grid[best] = 0;
  return total;
}

/** Number of solutions, counting no further than `limit`. */
export function countSolutions(puzzle, limit = 2) {
  return search(Array.from(puzzle), limit, null, null);
}

export function solve(puzzle) {
  const found = [];
  search(Array.from(puzzle), 1, null, found);
  return found[0] || null;
}

/** A random completely filled valid grid. */
export function generateSolved(rng = Math.random) {
  const found = [];
  search(new Array(81).fill(0), 1, rng, found);
  return found[0];
}

/* ------------------------------------------------------------------ */
/* Logic solver used for grading                                       */
/* ------------------------------------------------------------------ */

function candidatesFor(grid) {
  const cand = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (grid[i]) continue;
    let used = 0;
    for (const p of PEERS[i]) if (grid[p]) used |= bit(grid[p]);
    cand[i] = ALL & ~used;
  }
  return cand;
}

function place(grid, cand, i, d) {
  grid[i] = d;
  cand[i] = 0;
  for (const p of PEERS[i]) cand[p] &= ~bit(d);
}

function applySingles(grid, cand) {
  let progress = false;
  // Naked singles
  for (let i = 0; i < 81; i++) {
    if (!grid[i] && popcount(cand[i]) === 1) {
      place(grid, cand, i, lowestDigit(cand[i]));
      progress = true;
    }
  }
  // Hidden singles
  for (const unit of UNITS) {
    for (let d = 1; d <= 9; d++) {
      const b = bit(d);
      let spot = -1;
      let count = 0;
      let placed = false;
      for (const i of unit) {
        if (grid[i] === d) {
          placed = true;
          break;
        }
        if (cand[i] & b) {
          count++;
          spot = i;
        }
      }
      if (!placed && count === 1) {
        place(grid, cand, spot, d);
        progress = true;
      }
    }
  }
  return progress;
}

// Only intersecting units can lock candidates. Build this once for the grader and coach.
const intersections = [];
for (const box of UNITS.slice(18)) for (const line of UNITS.slice(0,18)) {
  const shared = box.filter(i => line.includes(i));
  if (shared.length) intersections.push([box,line,shared],[line,box,shared]);
}

function applyLocked(cand, grid, explain) {
  let progress = false;
  for (const [a, b, shared] of intersections) {
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const inA = a.filter((i) => !grid[i] && cand[i] & m);
      if (inA.length < 2 || !inA.every((i) => shared.includes(i))) continue;
      for (const i of b) {
        if (!shared.includes(i) && !grid[i] && cand[i] & m) {
          explain?.('Locked candidates', inA, i, m, a);
          cand[i] &= ~m;
          progress = true;
        }
      }
    }
  }
  return progress;
}

function combos(list, k, start = 0, acc = [], out = []) {
  if (acc.length === k) {
    out.push(acc.slice());
    return out;
  }
  for (let i = start; i < list.length; i++) {
    acc.push(list[i]);
    combos(list, k, i + 1, acc, out);
    acc.pop();
  }
  return out;
}

function applySubsets(cand, grid, explain) {
  let progress = false;
  for (const unit of UNITS) {
    const empty = unit.filter((i) => !grid[i]);
    for (const k of [2, 3]) {
      if (empty.length <= k) continue;
      // Naked: k cells whose options together are only k digits
      for (const group of combos(empty, k)) {
        let union = 0;
        for (const i of group) union |= cand[i];
        if (popcount(union) !== k) continue;
        for (const i of empty) {
          if (!group.includes(i) && cand[i] & union) {
            explain?.(k === 2 ? 'Naked pair' : 'Naked triple', group, i, cand[i] & union, unit);
            cand[i] &= ~union;
            progress = true;
          }
        }
      }
      // Hidden: k digits that only fit in the same k cells
      const digits = [];
      for (let d = 1; d <= 9; d++) if (empty.some((i) => cand[i] & bit(d))) digits.push(d);
      for (const group of combos(digits, k)) {
        let mask = 0;
        for (const d of group) mask |= bit(d);
        const cells = empty.filter((i) => cand[i] & mask);
        if (cells.length !== k) continue;
        for (const i of cells) {
          if (cand[i] & ~mask) {
            explain?.(k === 2 ? 'Hidden pair' : 'Hidden triple', cells, i, cand[i] & ~mask, unit);
            cand[i] &= mask;
            progress = true;
          }
        }
      }
    }
  }
  return progress;
}

/**
 * Solve with human techniques only.
 * @returns {{solved:boolean, level:number}} level = hardest technique used (4 = stuck)
 */
export function gradePuzzle(puzzle) {
  const grid = Array.from(puzzle);
  const cand = candidatesFor(grid);
  let level = 1;
  for (let guard = 0; guard < 500; guard++) {
    if (grid.every(Boolean)) return { solved: true, level };
    if (applySingles(grid, cand)) continue;
    if (applyLocked(cand, grid)) {
      level = Math.max(level, 2);
      continue;
    }
    if (applySubsets(cand, grid)) {
      level = Math.max(level, 3);
      continue;
    }
    return { solved: false, level: 4 };
  }
  return { solved: false, level: 4 };
}

/* ------------------------------------------------------------------ */
/* Puzzle generation                                                   */
/* ------------------------------------------------------------------ */

function digPuzzle(solution, spec, rng) {
  const puzzle = solution.slice();
  // Symmetric pairs (cell and its 180° twin) look tidier on the board
  const order = shuffle(Array.from({ length: 41 }, (_, i) => i), rng);
  let clues = 81;
  for (const i of order) {
    if (clues <= spec.minClues) break;
    const twin = 80 - i;
    const saved = [puzzle[i], puzzle[twin]];
    puzzle[i] = 0;
    puzzle[twin] = 0;
    const removed = i === twin ? 1 : 2;
    let ok = countSolutions(puzzle, 2) === 1;
    if (ok && spec.maxLevel < 4) ok = gradePuzzle(puzzle).level <= spec.maxLevel;
    if (ok) {
      clues -= removed;
    } else {
      puzzle[i] = saved[0];
      puzzle[twin] = saved[1];
    }
  }
  return puzzle;
}

/**
 * Make a puzzle of the given difficulty.
 * @returns {{puzzle:number[], solution:number[], difficulty:string, level:number, clues:number}}
 */
export function generatePuzzle(difficulty = 'medium', rng = Math.random, { maxAttempts = 12 } = {}) {
  const id = DIFFICULTIES[difficulty] ? difficulty : 'medium';
  const spec = DIFFICULTIES[id];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = generateSolved(rng);
    const puzzle = digPuzzle(solution, spec, rng);
    const { level } = gradePuzzle(puzzle);
    const clues = puzzle.filter(Boolean).length;
    const candidate = { puzzle, solution, difficulty: id, level, clues };
    if (level >= spec.minLevel && level <= spec.maxLevel) return candidate;
  }
  // Relabelling digits preserves uniqueness and the required techniques.
  const templates = {
    easy: '804000109960000000070290860000050916590607043621030000039026070000000031705000602',
    medium: '000000109960000000070200860000050916090607040621030000039006070000000031705000000',
    hard: '090004000400190000107200009010070598900050006785040020800009104000028003000400080',
    expert: '040900085000750000290000600050000748000205000983000050004000063000012000860003090',
  };
  const digits = [0, ...shuffle([1,2,3,4,5,6,7,8,9], rng)];
  const puzzle = [...templates[id]].map((n) => digits[n]);
  const { level } = gradePuzzle(puzzle);
  return { puzzle, solution: solve(puzzle), difficulty: id, level, clues: puzzle.filter(Boolean).length };
}

/** Daily difficulty by weekday: Mon–Tue Easy, Wed–Thu Medium, Fri–Sat Hard, Sun Expert. */
export function dailyDifficulty(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const dow = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay(); // 0 = Sunday
  return ['expert', 'easy', 'easy', 'medium', 'medium', 'hard', 'hard'][dow];
}

/* ------------------------------------------------------------------ */
/* A game in progress                                                  */
/* ------------------------------------------------------------------ */

const square = i => 'R' + (rowOf(i)+1) + 'C' + (colOf(i)+1);
const unitName = unit => {
  const n = UNITS.indexOf(unit);
  return ['row','column','box'][Math.floor(n/9)] + ' ' + (n%9+1);
};

// Derive advice only from the current entries. Do not use the answer key or incomplete pencil marks.
export function nextStep(grid) {
  const cand = candidatesFor(grid);
  const steps = [];
  const explain = (name, group, target, removed, unit) => {
    steps.push(name + ' in ' + unitName(unit) + ' (' + group.map(square).join(', ') +
      ') rules out ' + digitsOf(removed).join('/') + ' at ' + square(target) + '.');
  };
  for (;;) {
    for (let i=0; i<81; i++) if (!grid[i] && popcount(cand[i]) === 1) {
      const d = lowestDigit(cand[i]);
      return { i, d, unit: UNITS[rowOf(i)], name:'Naked single',
        why: [...steps, square(i) + ' has only ' + d + ' left after checking its row, column and box.'].join(' ') };
    }
    for (const unit of UNITS) for (let d=1; d<=9; d++) {
      const spots = unit.filter(i => cand[i] & bit(d));
      if (spots.length === 1) return { i:spots[0], d, unit, name:'Hidden single',
        why: [...steps, 'In ' + unitName(unit) + ', only ' + square(spots[0]) + ' can contain ' + d + '.'].join(' ') };
    }
    if (!applyLocked(cand, grid, explain) && !applySubsets(cand, grid, explain)) return null;
  }
}

// Each candidate list describes all remaining squares in a unit. The first
// list entry is the target before we rotate the squares and rename the digits.
const exercises = [
  ['Hidden single', ['124','12','23','13'], 4],
  ['Naked pair', ['123','12','12','345','345'], 3],
  ['Naked triple', ['1234','12','23','13','456','456'], 4],
  ['Hidden pair', ['123','124','34','45','35'], 3],
  ['Hidden triple', ['124','235','136','45','56','46'], 4],
];

export const lessons = exercises.flatMap(([name, pattern, result], technique) =>
  Array.from({length:6}, (_,round) => {
    const digit = n => String(1 + (Number(n)*[1,2,4,5,7,8][round] + technique + round) % 9);
    const cells = pattern.map(cell => [...cell].map(digit).sort().join(''));
    const focus = cells.shift();
    if (round%2) {
      const pair = [7,8].map(digit).sort().join('');
      cells.splice(round%cells.length, 0, pair);
      cells.unshift(pair);
    }
    if (round>=3) cells.reverse();
    const target = (round*3 + technique + Math.floor(round/2)) % (cells.length+1);
    cells.splice(target, 0, focus);
    const answer = digit(result);
    const remove = technique >= 3;
    const group = [1,2,3].slice(0, result-1).map(digit).sort().join(', ');
    const why = technique === 0 ? 'Only the outlined cell allows ' + answer + '.' :
      remove ? group + ' can occur only in the same ' + (result-1) + ' cells. Remove ' + answer + ' from the outlined cell.' :
      group + ' are reserved by the other ' + (result-1) + ' cells that allow only those digits. That leaves ' + answer + '.';
    const unit = ['row','column','box'][round%3];
    return { name, cells, target, answer, remove, why, choices:[...cells[target]],
      prompt:'All open cells in one ' + unit + ' are shown. Which digit ' +
        (remove ? 'can you eliminate from' : 'must go in') + ' the outlined cell?' };
  }));

for (let i=0; i<6; i++) {
  const row = i<3;
  const start = i%3*3 + 1;
  const line = row ? 'Row' : 'Column';
  const offset = (i*2+1)%3;
  const answer = line + ' ' + (start + offset);
  const number = [7,2,5,4,9,3][i];
  const box = row ? (start + i%3) : (i%3 + 1 + ((i+1)%3)*3);
  const square = Array.from({length:9}, (_,n) => {
    const r = Math.floor(n/3), c = n%3;
    return (row ? r : c) === offset && (row ? c : r) !== i%3 ? number : null;
  });
  lessons.push({ name:'Locked candidates', square, answer, choices:[0,1,2].map(n => line + ' ' + (start+n)),
    prompt:'Box ' + box + ' spans ' + line.toLowerCase() + 's ' + start + '–' + (start+2) +
      '. Only the marked cells can hold ' + number + '. Where outside the box can you cross it off?',
    why:answer + ' must use its ' + number + ' inside box ' + box + '.' });
}

export class SudokuGame {
  /** @param {{puzzle:number[], solution?:number[], difficulty?:string, mistakeLimit?:number}} opts mistakeLimit 0 = none */
  constructor({ puzzle, solution, difficulty = 'medium', mistakeLimit = 0 }) {
    this.mistakeLimit = Math.max(0, Math.floor(Number(mistakeLimit) || 0));
    this.puzzle = Array.from(puzzle);
    this.solution = Array.from(solution || solve(puzzle));
    this.difficulty = difficulty;
    this.values = Array.from(puzzle);
    this.notes = new Array(81).fill(0);
    this.mistakes = 0;
    this.hintsUsed = 0;
    this.history = [];
    this.future = [];
    this.status = 'playing';
    this.elapsed = 0; // seconds, kept by the app
  }

  isGiven(i) {
    return this.puzzle[i] !== 0;
  }

  isWrong(i) {
    return this.values[i] !== 0 && this.values[i] !== this.solution[i];
  }

  /** Notes are bitmasks; these are the digits in cell i's notes. */
  noteDigits(i) {
    return digitsOf(this.notes[i]);
  }

  remember(i) {
    this.future.length = 0;
    this.history.push(this.snapshot(i));
    if (this.history.length > 150) this.history.shift();
  }

  snapshot(i) {
    return { i, value: i < 0 ? 0 : this.values[i], notes: this.notes.slice() };
  }

  /** Place a number. Wrong numbers stay on the board in red and count as a mistake. */
  setValue(i, d, { useAllValues = false } = {}) {
    if (this.status !== 'playing' || this.isGiven(i)) return { ok: false };
    if (this.values[i] === d) return { ok: false };
    this.remember(i);
    this.values[i] = d;
    this.notes[i] = 0;
    const correct = d === this.solution[i];
    if (correct || useAllValues) {
      // Clear this number from notes it now rules out
      for (const p of PEERS[i]) this.notes[p] &= ~bit(d);
    }
    if (!correct) {
      this.mistakes += 1;
      if (this.mistakeLimit && this.mistakes >= this.mistakeLimit) this.status = 'lost';
    }
    if (this.status === 'playing') this.checkDone();
    return { ok: true, correct, status: this.status, completedUnits: correct ? this.completedUnitsAt(i) : [] };
  }

  toggleNote(i, d) {
    if (this.status !== 'playing' || this.isGiven(i) || this.values[i]) return { ok: false };
    this.remember(i);
    this.notes[i] ^= bit(d);
    return { ok: true };
  }

  erase(i) {
    if (this.status !== 'playing' || this.isGiven(i)) return { ok: false };
    if (!this.values[i] && !this.notes[i]) return { ok: false };
    this.remember(i);
    this.values[i] = 0;
    this.notes[i] = 0;
    return { ok: true };
  }

  /** Fill a cell with its answer: the chosen cell if it's open, otherwise the easiest open cell. */
  hint(preferred = -1) {
    if (this.status !== 'playing') return { ok: false };
    let i = preferred;
    if (i < 0 || this.isGiven(i) || this.values[i] === this.solution[i]) {
      // Pick the open cell with the fewest options, as a person would look for next
      const grid = this.values.map((v, j) => (v === this.solution[j] ? v : 0));
      const cand = candidatesFor(grid);
      let best = -1;
      let bestN = 10;
      for (let j = 0; j < 81; j++) {
        if (grid[j]) continue;
        const n = popcount(cand[j]);
        if (n < bestN) {
          best = j;
          bestN = n;
        }
      }
      i = best;
    }
    if (i < 0) return { ok: false };
    this.remember(i);
    const d = this.solution[i];
    this.values[i] = d;
    this.notes[i] = 0;
    for (const p of PEERS[i]) this.notes[p] &= ~bit(d);
    this.hintsUsed += 1;
    this.checkDone();
    return { ok: true, index: i, status: this.status, completedUnits: this.completedUnitsAt(i) };
  }

  undo() { return this.travel(this.history, this.future); }
  redo() { return this.travel(this.future, this.history); }

  travel(from, to) {
    if (this.status !== 'playing') return { ok: false };
    const last = from.pop();
    if (!last) return { ok: false };
    to.push(this.snapshot(last.i));
    // i = -1 marks an "Auto notes" step, which only changed notes
    if (last.i >= 0) this.values[last.i] = last.value;
    this.notes = last.notes;
    return { ok: true, index: last.i };
  }

  /** Fill every empty cell's notes with the numbers that could still go there. */
  autoNotes({ useAllValues = false } = {}) {
    if (this.status !== 'playing') return { ok: false };
    this.remember(-1);
    // useAllValues: count wrong numbers too, so the notes don't reveal which ones are wrong
    const grid = useAllValues ? this.values.slice() : this.values.map((v, j) => (v === this.solution[j] ? v : 0));
    const cand = candidatesFor(grid);
    for (let i = 0; i < 81; i++) if (!this.values[i]) this.notes[i] = cand[i];
    return { ok: true };
  }

  /** Cells whose number repeats in their row, column or box. */
  conflicts() {
    const out = new Set();
    for (const unit of UNITS) {
      const seen = new Map();
      for (const i of unit) {
        const v = this.values[i];
        if (!v) continue;
        if (seen.has(v)) {
          out.add(i);
          out.add(seen.get(v));
        } else {
          seen.set(v, i);
        }
      }
    }
    return out;
  }

  /** Units (row/column/box) through cell i that are now complete and correct. */
  completedUnitsAt(i) {
    const out = [];
    UNITS.forEach((u, idx) => {
      if (u.includes(i) && u.every((j) => this.values[j] === this.solution[j])) out.push(idx);
    });
    return out;
  }

  /** How many rows, columns and boxes are complete and correct (0..27). */
  completedUnitCount() {
    return UNITS.filter((u) => u.every((j) => this.values[j] === this.solution[j])).length;
  }

  /** How many of each digit are placed correctly (for the number pad). */
  digitCounts(useAllValues = false) {
    const counts = new Array(10).fill(0);
    for (let i = 0; i < 81; i++) if (this.values[i] && (useAllValues || this.values[i] === this.solution[i])) counts[this.values[i]]++;
    return counts;
  }

  checkDone() {
    if (this.values.every((v, i) => v === this.solution[i])) this.status = 'won';
    return this.status;
  }

  /** Every square filled, but not all correctly. */
  isFullButWrong() {
    return this.status === 'playing' && this.values.every(Boolean) && this.values.some((v, i) => v !== this.solution[i]);
  }

  /** The same puzzle from the start (after running out of mistakes). */
  restart() {
    return new SudokuGame({ puzzle: this.puzzle, solution: this.solution, difficulty: this.difficulty, mistakeLimit: this.mistakeLimit });
  }

  toJSON() {
    return {
      version: 2,
      history: this.history, future: this.future,
      puzzle: this.puzzle.join(''),
      solution: this.solution.join(''),
      difficulty: this.difficulty,
      values: this.values.join(''),
      notes: this.notes,
      mistakes: this.mistakes,
      mistakeLimit: this.mistakeLimit,
      hintsUsed: this.hintsUsed,
      elapsed: this.elapsed,
      status: this.status,
    };
  }

  static fromJSON(data) {
    const digits = (s) => String(s).split('').map(Number);
    const game = new SudokuGame({ puzzle: digits(data.puzzle), solution: digits(data.solution), difficulty: data.difficulty, mistakeLimit: data.mistakeLimit });
    const values = digits(data.values);
    if (values.length === 81) game.values = values;
    if (Array.isArray(data.notes) && data.notes.length === 81) game.notes = data.notes.map((n) => Number(n) & ALL);
    for (const key of ['history','future']) {
      if (Array.isArray(data[key])) game[key] = data[key].slice(-150).filter(s =>
        Number.isInteger(s?.i) && s.i >= -1 && s.i < 81 && (s.i < 0 || !game.isGiven(s.i)) &&
        Array.isArray(s.notes) && s.notes.length === 81 && Number.isInteger(s.value) && s.value >= 0 && s.value <= 9);
    }
    game.mistakes = Number(data.mistakes) || 0;
    game.hintsUsed = Number(data.hintsUsed) || 0;
    game.elapsed = Number(data.elapsed) || 0;
    game.checkDone();
    if (data.status === 'lost' && game.status === 'playing') game.status = 'lost';
    return game;
  }
}
