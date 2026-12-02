import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MinesweeperEngine,
  GAME_STATUS,
  PRESETS,
  getPresetConfig,
  clampCustomConfig,
} from '../games/minesweeper/engine.js';

function createSeededRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('presets and custom config clamping work as expected', () => {
  assert.deepEqual(getPresetConfig('beginner'), {
    id: 'beginner',
    label: 'Beginner',
    rows: 9,
    cols: 9,
    mines: 10,
  });
  assert.deepEqual(getPresetConfig('intermediate'), {
    id: 'intermediate',
    label: 'Intermediate',
    rows: 16,
    cols: 16,
    mines: 40,
  });
  assert.deepEqual(getPresetConfig('expert', { portrait: false }), {
    id: 'expert',
    label: 'Expert',
    rows: 16,
    cols: 30,
    mines: 99,
  });
  assert.deepEqual(getPresetConfig('expert', { portrait: true }), {
    id: 'expert',
    label: 'Expert',
    rows: 30,
    cols: 16,
    mines: 99,
  });

  // Clamp bounds: rows/cols in [6, 30], mines in [1, rows*cols - 9]
  const low = clampCustomConfig({ rows: 2, cols: 3, mines: 0 });
  assert.equal(low.rows, 6);
  assert.equal(low.cols, 6);
  assert.equal(low.mines, 1);
  assert.equal(low.maxMines, 27);

  const high = clampCustomConfig({ rows: 50, cols: 40, mines: 9999 });
  assert.equal(high.rows, 30);
  assert.equal(high.cols, 30);
  assert.equal(high.maxMines, 891);
  assert.equal(high.mines, 891);
});

test('safe first-click guarantees clicked cell and 8 neighbors are mine-free with exact mine count', () => {
  const configs = [
    PRESETS.beginner,
    PRESETS.intermediate,
    getPresetConfig('expert', { portrait: false }),
    getPresetConfig('expert', { portrait: true }),
    { rows: 6, cols: 6, mines: 27 }, // max density
  ];

  for (let idx = 0; idx < configs.length; idx++) {
    const cfg = configs[idx];
    const engine = new MinesweeperEngine({
      ...cfg,
      rng: createSeededRng(100 + idx),
    });

    assert.equal(engine.minesPlaced, false);
    assert.equal(engine.status, GAME_STATUS.READY);

    const clickRow = Math.floor(cfg.rows / 2);
    const clickCol = Math.floor(cfg.cols / 2);
    const res = engine.reveal(clickRow, clickCol);

    assert.equal(engine.minesPlaced, true);
    assert.equal(res.changed, true);
    assert.notEqual(res.action, 'boom');

    // Clicked cell must be 0 and not a mine, and all 8 neighbors must be mine-free
    const clicked = engine.getCell(clickRow, clickCol);
    assert.equal(clicked.isMine, false);
    assert.equal(clicked.adjacentMines, 0);
    assert.equal(clicked.isRevealed, true);

    for (const neighbor of engine.getNeighbors(clickRow, clickCol)) {
      assert.equal(neighbor.isMine, false, `neighbor (${neighbor.row},${neighbor.col}) must be safe`);
      assert.equal(neighbor.isRevealed, true, '0-cascade must reveal all 8 neighbors');
    }

    // Verify exact mine count across grid
    let actualMines = 0;
    for (let r = 0; r < engine.rows; r++) {
      for (let c = 0; c < engine.cols; c++) {
        if (engine.getCell(r, c).isMine) actualMines++;
      }
    }
    assert.equal(actualMines, cfg.mines);
  }
});

test('flood-fill cascade opens connected 0-cells and numbered borders without crossing mines or flags', () => {
  // 6x6 board with a vertical wall of mines at col 3 (rows 0..5)
  const engine = new MinesweeperEngine({ rows: 6, cols: 6, mines: 6 });
  engine.setMines([
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
    [4, 3],
    [5, 3],
  ]);

  // Flag a safe cell inside the left region to verify flood-fill respects flags
  engine.toggleFlag(0, 1);

  const res = engine.reveal(0, 0);
  assert.equal(res.changed, true);
  assert.equal(res.action, 'cascade');
  assert.equal(engine.status, GAME_STATUS.PLAYING);

  // Left region is cols 0, 1, 2 across 6 rows = 18 cells minus 1 flagged cell = 17 revealed
  assert.equal(res.revealedCells.length, 17);
  assert.equal(engine.getCell(0, 1).isRevealed, false);
  assert.equal(engine.getCell(0, 1).isFlagged, true);

  // Col 2 cells should be numbered border (adjacent to col 3 mines)
  assert.equal(engine.getCell(0, 2).adjacentMines, 2);
  assert.equal(engine.getCell(2, 2).adjacentMines, 3);

  // Col 3 (mines) and cols 4..5 (other side of wall) must remain hidden
  for (let r = 0; r < 6; r++) {
    assert.equal(engine.getCell(r, 3).isRevealed, false);
    assert.equal(engine.getCell(r, 4).isRevealed, false);
    assert.equal(engine.getCell(r, 5).isRevealed, false);
  }
});

test('flag toggling updates counts, blocks reveal, and ignores revealed cells', () => {
  const engine = new MinesweeperEngine({ rows: 6, cols: 6, mines: 2 });
  engine.setMines([
    [5, 5],
    [5, 4],
  ]);

  assert.equal(engine.getRemainingMines(), 2);

  // Flag hidden cell
  const f1 = engine.toggleFlag(0, 0);
  assert.equal(f1.changed, true);
  assert.equal(f1.flagged, true);
  assert.equal(f1.flagCount, 1);
  assert.equal(f1.remainingMines, 1);

  // Cannot reveal flagged cell
  const revBlocked = engine.reveal(0, 0);
  assert.equal(revBlocked.changed, false);
  assert.equal(engine.getCell(0, 0).isRevealed, false);

  // Over-flagging allows negative remainingMines like classic Minesweeper
  engine.toggleFlag(0, 1);
  const f3 = engine.toggleFlag(0, 2);
  assert.equal(f3.flagCount, 3);
  assert.equal(f3.remainingMines, -1);

  // Unflag (0,0) and reveal it
  const unf = engine.toggleFlag(0, 0);
  assert.equal(unf.changed, true);
  assert.equal(unf.flagged, false);

  engine.reveal(0, 0);
  assert.equal(engine.getCell(0, 0).isRevealed, true);

  // Flagging a revealed cell is a no-op
  const flagRevealed = engine.toggleFlag(0, 0);
  assert.equal(flagRevealed.changed, false);
});

test('chording safely reveals unflagged neighbors and cascades when flags match number', () => {
  // 6x6 board, single mine at (0, 0)
  const engine = new MinesweeperEngine({ rows: 6, cols: 6, mines: 1 });
  engine.setMines([[0, 0]]);

  // Reveal (1, 1) which has adjacentMines === 1
  const r1 = engine.reveal(1, 1);
  assert.equal(r1.action, 'reveal');
  assert.equal(engine.getCell(1, 1).adjacentMines, 1);

  // Chording before flagging does nothing
  const noOp = engine.chord(1, 1);
  assert.equal(noOp.changed, false);
  assert.equal(noOp.action, 'none');

  // Flag the mine at (0, 0) and chord (1, 1) -> reveals all remaining safe cells and wins!
  engine.toggleFlag(0, 0);
  const chordRes = engine.chord(1, 1);
  assert.equal(chordRes.changed, true);
  assert.equal(chordRes.action, 'win');
  assert.equal(engine.status, GAME_STATUS.WON);
  assert.equal(engine.revealedCount, 35);
});

test('chording with a misplaced flag triggers loss, explodes mine, and marks wrong flag', () => {
  const engine = new MinesweeperEngine({ rows: 6, cols: 6, mines: 2 });
  engine.setMines([
    [0, 0],
    [5, 5],
  ]);

  // Reveal (1, 1) which sees 1 mine at (0, 0)
  engine.reveal(1, 1);
  assert.equal(engine.getCell(1, 1).adjacentMines, 1);

  // Misplace flag at (0, 1) instead of (0, 0)
  engine.toggleFlag(0, 1);

  // Chord (1, 1) -> hits mine at (0, 0)
  const res = engine.chord(1, 1);
  assert.equal(res.changed, true);
  assert.equal(res.action, 'boom');
  assert.equal(engine.status, GAME_STATUS.LOST);

  // Triggered mine exploded, other mine revealed, wrong flag marked
  assert.equal(engine.getCell(0, 0).exploded, true);
  assert.equal(engine.getCell(0, 0).isRevealed, true);
  assert.equal(engine.getCell(5, 5).isRevealed, true);
  assert.equal(engine.getCell(5, 5).exploded, false);
  assert.equal(engine.getCell(0, 1).wrongFlag, true);
});

test('win detection auto-flags remaining mines and blocks further actions', () => {
  const engine = new MinesweeperEngine({ rows: 6, cols: 6, mines: 2 });
  engine.setMines([
    [0, 0],
    [0, 1],
  ]);

  // Reveal bottom-right 0-cell: cascades across almost entire board
  const res = engine.reveal(5, 5);
  assert.equal(res.action, 'win');
  assert.equal(engine.status, GAME_STATUS.WON);
  assert.equal(res.autoFlagged.length, 2);
  assert.equal(engine.getCell(0, 0).isFlagged, true);
  assert.equal(engine.getCell(0, 1).isFlagged, true);
  assert.equal(engine.getRemainingMines(), 0);

  // Further actions are ignored after win
  assert.equal(engine.toggleFlag(0, 0).changed, false);
  assert.equal(engine.reveal(0, 0).changed, false);
});

test('direct mine reveal triggers loss, reveals all mines, marks wrong flags, and blocks further actions', () => {
  const engine = new MinesweeperEngine({ rows: 6, cols: 6, mines: 3 });
  engine.setMines([
    [0, 0],
    [0, 1],
    [5, 5],
  ]);

  // Correct flag on (0, 1) and wrong flag on (2, 2)
  engine.toggleFlag(0, 1);
  engine.toggleFlag(2, 2);

  // Click directly on mine (0, 0)
  const res = engine.reveal(0, 0);
  assert.equal(res.changed, true);
  assert.equal(res.action, 'boom');
  assert.equal(engine.status, GAME_STATUS.LOST);
  assert.deepEqual(engine.explodedCell, { row: 0, col: 0 });

  assert.equal(engine.getCell(0, 0).exploded, true);
  assert.equal(engine.getCell(0, 0).isRevealed, true);
  assert.equal(engine.getCell(5, 5).isRevealed, true);
  // Correctly flagged mine stays flagged (not marked wrongFlag)
  assert.equal(engine.getCell(0, 1).isFlagged, true);
  assert.equal(engine.getCell(0, 1).wrongFlag, false);
  // Misplaced flag is marked wrongFlag
  assert.equal(engine.getCell(2, 2).wrongFlag, true);

  // Further actions blocked after loss
  assert.equal(engine.reveal(3, 3).changed, false);
  assert.equal(engine.toggleFlag(3, 3).changed, false);
});

test('no-guess mode deals boards that logic alone can clear, from any first click', async () => {
  const { isSolvableWithoutGuessing } = await import('../games/minesweeper/solver.js');
  for (const [rows, cols, mines, seed] of [[9, 9, 10, 1], [16, 16, 40, 2], [16, 30, 99, 3]]) {
    const engine = new MinesweeperEngine({ rows, cols, mines, rng: createSeededRng(seed), noGuess: true });
    const sr = Math.floor(rows / 3);
    const sc = Math.floor(cols / 3);
    engine.reveal(sr, sc);
    assert.equal(engine.lastDealNoGuess, true, `${rows}x${cols} found a no-guess board`);
    const map = new Uint8Array(rows * cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) map[r * cols + c] = engine.getCell(r, c).isMine ? 1 : 0;
    assert.equal(isSolvableWithoutGuessing(rows, cols, map, sr, sc), true);
    assert.equal(map.reduce((a, b) => a + b, 0), mines);
  }
});

test('solver says no to a forced 50/50', async () => {
  const { isSolvableWithoutGuessing } = await import('../games/minesweeper/solver.js');
  // 2x6 strip, start on the left; one mine in the right-hand 2x2 block's top row = a coin flip
  //  . . . . M .
  //  . . . . . .
  const rows = 2;
  const cols = 6;
  const map = new Uint8Array(rows * cols);
  map[4] = 1;
  assert.equal(isSolvableWithoutGuessing(rows, cols, map, 0, 0), false);
  // Without mines everything opens at once
  assert.equal(isSolvableWithoutGuessing(rows, cols, new Uint8Array(rows * cols), 0, 0), true);
});
