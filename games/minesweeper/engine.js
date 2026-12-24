/**
 * Pure Minesweeper game engine (zero DOM dependencies).
 */
import { isSolvableWithoutGuessing } from './solver.js';

/** No-guess dealing: stop re-dealing after this long or this many boards. */
export const NO_GUESS_TIME_BUDGET_MS = 400;
export const NO_GUESS_MAX_ATTEMPTS = 5000;

export const GAME_STATUS = Object.freeze({
  READY: 'ready',
  PLAYING: 'playing',
  WON: 'won',
  LOST: 'lost',
});

export const PRESETS = Object.freeze({
  beginner: Object.freeze({ id: 'beginner', label: 'Beginner', rows: 9, cols: 9, mines: 10 }),
  intermediate: Object.freeze({ id: 'intermediate', label: 'Intermediate', rows: 16, cols: 16, mines: 40 }),
  expert: Object.freeze({ id: 'expert', label: 'Expert', rows: 16, cols: 30, mines: 99 }),
});

export const MIN_DIM = 6;
export const MAX_DIM = 30;

/**
 * Returns preset dimensions, adapting Expert to 30x16 (16 cols x 30 rows) on portrait mobile
 * or 16x30 (30 cols x 16 rows) on wide desktop.
 */
export function getPresetConfig(presetId, { portrait = false } = {}) {
  if (presetId === 'expert') {
    return portrait
      ? { id: 'expert', label: 'Expert', rows: 30, cols: 16, mines: 99 }
      : { id: 'expert', label: 'Expert', rows: 16, cols: 30, mines: 99 };
  }
  const preset = PRESETS[presetId] || PRESETS.beginner;
  return { ...preset };
}

/**
 * Clamps custom board parameters to safe bounds.
 * Ensures at least 9 cells remain mine-free for a guaranteed 0-cascade safe first click.
 */
export function clampCustomConfig({ rows = 9, cols = 9, mines = 10 } = {}) {
  const safeRows = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.floor(Number(rows) || MIN_DIM)));
  const safeCols = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.floor(Number(cols) || MIN_DIM)));
  const maxMines = Math.max(1, safeRows * safeCols - 9);
  const safeMines = Math.max(1, Math.min(maxMines, Math.floor(Number(mines) || 1)));
  return {
    rows: safeRows,
    cols: safeCols,
    mines: safeMines,
    maxMines,
  };
}

function createCell(row, col) {
  return {
    row,
    col,
    isMine: false,
    isRevealed: false,
    isFlagged: false,
    adjacentMines: 0,
    exploded: false,
    wrongFlag: false,
  };
}

export class MinesweeperEngine {
  constructor({ rows = 9, cols = 9, mines = 10, rng = Math.random, noGuess = false, deterministic = false } = {}) {
    this.rng = rng;
    // Deterministic deals (daily boards) skip the time budget so every device gets the same board
    this.deterministic = Boolean(deterministic);
    this.noGuess = Boolean(noGuess);
    this.lastDealNoGuess = false;
    this.reset({ rows, cols, mines });
  }

  reset({ rows = this.rows, cols = this.cols, mines = this.mineCount, noGuess = this.noGuess } = {}) {
    this.noGuess = Boolean(noGuess);
    this.lastDealNoGuess = false;
    const clamped = clampCustomConfig({ rows, cols, mines });
    this.rows = clamped.rows;
    this.cols = clamped.cols;
    this.mineCount = clamped.mines;
    this.safeCellsTotal = this.rows * this.cols - this.mineCount;
    this.status = GAME_STATUS.READY;
    this.minesPlaced = false;
    this.revealedCount = 0;
    this.flagCount = 0;
    this.explodedCell = null;

    this.grid = Array.from({ length: this.rows }, (_, r) =>
      Array.from({ length: this.cols }, (_, c) => createCell(r, c))
    );
    return this.getSnapshot();
  }

  inBounds(row, col) {
    return row >= 0 && row < this.rows && col >= 0 && col < this.cols;
  }

  getCell(row, col) {
    if (!this.inBounds(row, col)) return null;
    return this.grid[row][col];
  }

  getNeighbors(row, col) {
    const neighbors = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (this.inBounds(nr, nc)) {
          neighbors.push(this.grid[nr][nc]);
        }
      }
    }
    return neighbors;
  }

  getRemainingMines() {
    return this.mineCount - this.flagCount;
  }

  getSnapshot() {
    return {
      rows: this.rows,
      cols: this.cols,
      mineCount: this.mineCount,
      flagCount: this.flagCount,
      remainingMines: this.getRemainingMines(),
      revealedCount: this.revealedCount,
      safeCellsTotal: this.safeCellsTotal,
      status: this.status,
      minesPlaced: this.minesPlaced,
      explodedCell: this.explodedCell ? { ...this.explodedCell } : null,
    };
  }

  /**
   * Generates mines randomly AFTER the first click, keeping (safeRow, safeCol)
   * and all of its 8 neighbors mine-free.
   */
  placeMines(safeRow, safeCol) {
    const candidates = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const inSafeZone = Math.abs(r - safeRow) <= 1 && Math.abs(c - safeCol) <= 1;
        if (!inSafeZone) {
          candidates.push(r * this.cols + c);
        }
      }
    }
    const toPlace = Math.min(this.mineCount, candidates.length);

    // Fisher-Yates shuffle using injected rng; returns a row-major mine map
    const deal = () => {
      const order = candidates.slice();
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
      const map = new Uint8Array(this.rows * this.cols);
      for (let i = 0; i < toPlace; i++) map[order[i]] = 1;
      return map;
    };

    // No-guess mode: re-deal until logic alone can clear the board. Dense custom
    // boards may have no such layout, so give up after a short time budget.
    let map = deal();
    this.lastDealNoGuess = false;
    if (this.noGuess) {
      const deadline = Date.now() + NO_GUESS_TIME_BUDGET_MS;
      for (let attempt = 0; attempt < NO_GUESS_MAX_ATTEMPTS; attempt++) {
        if (isSolvableWithoutGuessing(this.rows, this.cols, map, safeRow, safeCol)) {
          this.lastDealNoGuess = true;
          break;
        }
        if (!this.deterministic && Date.now() > deadline) break;
        map = deal();
      }
      if (!this.lastDealNoGuess) return false;
    }

    for (let i = 0; i < map.length; i++) {
      if (map[i]) this.grid[Math.floor(i / this.cols)][i % this.cols].isMine = true;
    }

    this.mineCount = toPlace;
    this.safeCellsTotal = this.rows * this.cols - this.mineCount;
    this.computeAdjacentCounts();
    this.minesPlaced = true;
    return true;
  }

  /**
   * Deterministically sets mine coordinates (primarily for tests or fixed puzzles).
   */
  setMines(coords) {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.grid[r][c].isMine = false;
      }
    }
    let placed = 0;
    for (const [r, c] of coords) {
      if (this.inBounds(r, c) && !this.grid[r][c].isMine) {
        this.grid[r][c].isMine = true;
        placed++;
      }
    }
    this.mineCount = placed;
    this.safeCellsTotal = this.rows * this.cols - this.mineCount;
    this.computeAdjacentCounts();
    this.minesPlaced = true;
  }

  computeAdjacentCounts() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.grid[r][c];
        if (cell.isMine) {
          cell.adjacentMines = 0;
          continue;
        }
        let count = 0;
        for (const n of this.getNeighbors(r, c)) {
          if (n.isMine) count++;
        }
        cell.adjacentMines = count;
      }
    }
  }

  toggleFlag(row, col) {
    if (
      !this.inBounds(row, col) ||
      this.status === GAME_STATUS.WON ||
      this.status === GAME_STATUS.LOST
    ) {
      return {
        changed: false,
        flagged: false,
        flagCount: this.flagCount,
        remainingMines: this.getRemainingMines(),
      };
    }

    const cell = this.grid[row][col];
    if (cell.isRevealed) {
      return {
        changed: false,
        flagged: false,
        flagCount: this.flagCount,
        remainingMines: this.getRemainingMines(),
      };
    }

    cell.isFlagged = !cell.isFlagged;
    this.flagCount += cell.isFlagged ? 1 : -1;

    return {
      changed: true,
      flagged: cell.isFlagged,
      flagCount: this.flagCount,
      remainingMines: this.getRemainingMines(),
    };
  }

  reveal(row, col) {
    if (
      !this.inBounds(row, col) ||
      this.status === GAME_STATUS.WON ||
      this.status === GAME_STATUS.LOST
    ) {
      return {
        changed: false,
        action: 'none',
        revealedCells: [],
        autoFlagged: [],
        status: this.status,
      };
    }

    const cell = this.grid[row][col];
    if (cell.isRevealed || cell.isFlagged) {
      return {
        changed: false,
        action: 'none',
        revealedCells: [],
        autoFlagged: [],
        status: this.status,
      };
    }

    if (!this.minesPlaced) {
      if (!this.placeMines(row, col)) {
        return { changed: false, action: 'unverified', revealedCells: [], autoFlagged: [], status: this.status };
      }
    }

    if (this.status === GAME_STATUS.READY) {
      this.status = GAME_STATUS.PLAYING;
    }

    if (cell.isMine) {
      return this._triggerLoss([cell]);
    }

    const revealedCells = this._floodReveal([cell]);
    return this._finalizeSafeReveal(revealedCells);
  }

  /**
   * Chording: when clicking a revealed number cell whose adjacent flag count
   * equals its number, automatically reveals all remaining unflagged neighbors.
   */
  chord(row, col) {
    if (this.status !== GAME_STATUS.PLAYING || !this.inBounds(row, col)) {
      return {
        changed: false,
        action: 'none',
        revealedCells: [],
        autoFlagged: [],
        status: this.status,
      };
    }

    const cell = this.grid[row][col];
    if (!cell.isRevealed || cell.adjacentMines <= 0) {
      return {
        changed: false,
        action: 'none',
        revealedCells: [],
        autoFlagged: [],
        status: this.status,
      };
    }

    const neighbors = this.getNeighbors(row, col);
    let flaggedCount = 0;
    const unflaggedHidden = [];

    for (const n of neighbors) {
      if (n.isFlagged) {
        flaggedCount++;
      } else if (!n.isRevealed) {
        unflaggedHidden.push(n);
      }
    }

    if (flaggedCount !== cell.adjacentMines || unflaggedHidden.length === 0) {
      return {
        changed: false,
        action: 'none',
        revealedCells: [],
        autoFlagged: [],
        status: this.status,
      };
    }

    const triggeredMines = unflaggedHidden.filter((n) => n.isMine);
    if (triggeredMines.length > 0) {
      return this._triggerLoss(triggeredMines);
    }

    const revealedCells = this._floodReveal(unflaggedHidden);
    return this._finalizeSafeReveal(revealedCells);
  }

  _floodReveal(startCells) {
    const revealedCells = [];
    const queue = [...startCells];

    while (queue.length > 0) {
      const current = queue.shift();
      if (current.isRevealed || current.isFlagged || current.isMine) {
        continue;
      }
      current.isRevealed = true;
      this.revealedCount++;
      revealedCells.push({ row: current.row, col: current.col });

      if (current.adjacentMines === 0) {
        for (const neighbor of this.getNeighbors(current.row, current.col)) {
          if (!neighbor.isRevealed && !neighbor.isFlagged && !neighbor.isMine) {
            queue.push(neighbor);
          }
        }
      }
    }

    return revealedCells;
  }

  _finalizeSafeReveal(revealedCells) {
    if (revealedCells.length === 0) {
      return {
        changed: false,
        action: 'none',
        revealedCells: [],
        autoFlagged: [],
        status: this.status,
      };
    }

    if (this.revealedCount >= this.safeCellsTotal) {
      this.status = GAME_STATUS.WON;
      const autoFlagged = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (cell.isMine && !cell.isFlagged) {
            cell.isFlagged = true;
            this.flagCount++;
            autoFlagged.push({ row: r, col: c });
          }
        }
      }
      return {
        changed: true,
        action: 'win',
        revealedCells,
        autoFlagged,
        status: this.status,
      };
    }

    return {
      changed: true,
      action: revealedCells.length > 1 ? 'cascade' : 'reveal',
      revealedCells,
      autoFlagged: [],
      status: this.status,
    };
  }

  _triggerLoss(triggeredMines) {
    this.status = GAME_STATUS.LOST;
    const primary = triggeredMines[0];
    this.explodedCell = { row: primary.row, col: primary.col };

    for (const m of triggeredMines) {
      m.exploded = true;
      m.isRevealed = true;
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.grid[r][c];
        if (cell.isMine && !cell.isFlagged) {
          cell.isRevealed = true;
        } else if (!cell.isMine && cell.isFlagged) {
          cell.wrongFlag = true;
        }
      }
    }

    return {
      changed: true,
      action: 'boom',
      revealedCells: triggeredMines.map((m) => ({ row: m.row, col: m.col })),
      autoFlagged: [],
      status: this.status,
    };
  }
}

export function createGame(config) {
  return new MinesweeperEngine(config);
}
