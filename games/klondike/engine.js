/**
 * KLONDIKE SOLITAIRE — pure game logic (no DOM).
 *
 * Cards are numbers 0..51: suit = floor(id / 13) (0 ♠, 1 ♥, 2 ♦, 3 ♣), rank = id % 13 + 1
 * (1 = Ace … 13 = King). Foundations are kept one per suit.
 *
 * Scoring (standard): waste→tableau +5, to a foundation +10, turning a tableau card +5,
 * foundation→tableau −15, going through the deck again −100 (Draw 1) or −20 (Draw 3).
 * A win adds a time bonus of 700,000 ÷ seconds for games of 30 seconds or more.
 *
 * Vegas scoring (optional): the deal costs 52 points, each card on a foundation earns 5
 * (taking one back costs 5), the score can go below zero, and the deck may be gone
 * through once in Draw 1 or three times in Draw 3.
 */

export const SUITS = ['♠', '♥', '♦', '♣'];
export const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const RANK_NAMES = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];

export const suitOf = (id) => Math.floor(id / 13);
export const rankOf = (id) => (id % 13) + 1;
export const isRed = (id) => suitOf(id) === 1 || suitOf(id) === 2;
export const cardName = (id) => `${RANK_NAMES[rankOf(id)]} of ${SUIT_NAMES[suitOf(id)]}`;
export const cardLabel = (id) => `${RANK_LABELS[rankOf(id)]}${SUITS[suitOf(id)]}`;

const MAX_UNDO = 300;

export function shuffledDeck(rng = Math.random) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Can `card` go on top of tableau column `col` (array of {id, up})? */
export function fitsTableau(card, col) {
  if (col.length === 0) return rankOf(card) === 13;
  const top = col[col.length - 1];
  return top.up && isRed(top.id) !== isRed(card) && rankOf(top.id) === rankOf(card) + 1;
}

/** Can `card` go on its suit's foundation (array of ids)? */
export function fitsFoundation(card, foundation) {
  return rankOf(card) === foundation.length + 1 && (foundation.length === 0 || suitOf(foundation[0]) === suitOf(card));
}

export class KlondikeGame {
  /**
   * @param {{deck?:number[], drawCount?:1|3, scoring?:'standard'|'vegas'}} opts deck order: the last 24 cards form the stock
   */
  constructor({ deck = shuffledDeck(), drawCount = 1, scoring = 'standard' } = {}) {
    this.drawCount = drawCount === 3 ? 3 : 1;
    this.scoring = scoring === 'vegas' ? 'vegas' : 'standard';
    this.deck = deck.slice();
    this.tableau = Array.from({ length: 7 }, () => []);
    this.foundations = [[], [], [], []];
    this.waste = [];
    this.stock = [];
    this.score = 0;
    this.moves = 0;
    this.passes = 0; // times the waste went back into the stock
    this.firstFlips = 0;
    this.challengeStats = { run: 0, home: 0, draws: 0 };
    this.fan = 0; // waste cards still showing from the last draw (Draw 3 fans these out)
    this.undos = 0;
    this.hints = 0;
    this.elapsed = 0; // seconds, kept by the app
    this.status = 'playing';
    this.history = [];
    this.future = [];
    if (this.scoring === 'vegas') this.score = -52;

    let k = 0;
    for (let c = 0; c < 7; c++) {
      for (let r = 0; r <= c; r++) this.tableau[c].push({ id: deck[k++], up: r === c });
    }
    // Stock top is the end of the array
    this.stock = deck.slice(k).reverse();
  }

  /* ---------------- History ---------------- */
  snapshot() {
    return JSON.stringify({
      // Negative numbers encode face-down cards, keeping saved history compact.
      t: this.tableau.map((col) => col.map(({ id, up }) => up ? id : ~id)),
      f: this.foundations,
      w: this.waste,
      s: this.stock,
      score: this.score,
      passes: this.passes,
      firstFlips: this.firstFlips,
      challengeStats: { ...this.challengeStats },
      fan: this.fan,
    });
  }

  remember(auto = false) {
    this.future.length = 0;
    if (auto && this.history.length) return;
    this.history.push(this.snapshot());
    if (this.history.length > MAX_UNDO) this.history.shift();
  }

  restore(from, to) {
    if (this.status !== 'playing' || !from.length) return { ok: false };
    const s = JSON.parse(from.pop());
    to.push(this.snapshot());
    this.tableau = s.t.map((col) => col.map((v) => ({ id: v < 0 ? ~v : v, up: v >= 0 })));
    this.foundations = s.f;
    this.waste = s.w;
    this.stock = s.s;
    this.score = s.score;
    this.moves += 1; // Rewinding never improves a move record.
    this.passes = s.passes;
    this.firstFlips = s.firstFlips || 0;
    this.challengeStats = s.challengeStats ?? { run: 0, home: 0, draws: 0 };
    this.fan = s.fan ?? Math.min(this.drawCount, this.waste.length);
    return { ok: true };
  }

  undo() {
    const result = this.restore(this.history, this.future);
    if (result.ok) this.undos++;
    return result;
  }

  redo() {
    return this.restore(this.future, this.history);
  }

  addScore(n) {
    this.score = this.scoring === 'vegas' ? this.score + n : Math.max(0, this.score + n);
  }

  /** How many times the waste may go back into the stock (Infinity outside Vegas). */
  get maxPasses() {
    if (this.scoring !== 'vegas') return Infinity;
    return this.drawCount === 3 ? 2 : 0;
  }

  /* ---------------- Stock ---------------- */
  canDraw() {
    if (this.stock.length > 0) return true;
    return this.waste.length > 0 && this.passes < this.maxPasses;
  }

  draw() {
    if (this.status !== 'playing' || !this.canDraw()) return { ok: false };
    this.remember();
    if (this.stock.length === 0) {
      if (!this.passes) this.challengeStats.home = this.foundationCount();
      this.stock = this.waste.slice().reverse();
      this.waste = [];
      this.fan = 0;
      this.passes += 1;
      if (this.scoring === 'standard') this.addScore(this.drawCount === 1 ? -100 : -20);
      this.moves += 1;
      return { ok: true, recycled: true };
    }
    this.challengeStats.draws++;
    const n = Math.min(this.drawCount, this.stock.length);
    for (let i = 0; i < n; i++) this.waste.push(this.stock.pop());
    this.fan = n;
    this.moves += 1;
    return { ok: true, drawn: n };
  }

  /* ---------------- Moving cards ---------------- */
  /**
   * The cards a source would pick up.
   * @param {{pile:'waste'|'tableau'|'foundation', index?:number, card?:number}} src
   *   for tableau, `card` is the position in the column (the run from there to the top moves)
   */
  cardsAt(src) {
    if (src.pile === 'waste') return this.waste.length ? [this.waste[this.waste.length - 1]] : [];
    if (src.pile === 'foundation') {
      const f = this.foundations[src.index];
      return f && f.length ? [f[f.length - 1]] : [];
    }
    if (src.pile === 'tableau') {
      const col = this.tableau[src.index];
      if (!col) return [];
      const from = src.card ?? col.length - 1;
      if (from < 0 || from >= col.length || !col[from].up) return [];
      const run = col.slice(from).map((c) => c.id);
      // A run must be in sequence: alternating colours, falling by one
      for (let i = 1; i < run.length; i++) {
        if (isRed(run[i]) === isRed(run[i - 1]) || rankOf(run[i]) !== rankOf(run[i - 1]) - 1) return [];
      }
      return run;
    }
    return [];
  }

  canMove(src, dest) {
    if (this.status !== 'playing') return false;
    const cards = this.cardsAt(src);
    if (!cards.length) return false;
    if (dest.pile === 'foundation') {
      if (cards.length !== 1 || src.pile === 'foundation') return false;
      if (dest.index != null && dest.index !== suitOf(cards[0])) return false;
      return fitsFoundation(cards[0], this.foundations[suitOf(cards[0])]);
    }
    if (dest.pile === 'tableau') {
      if (src.pile === 'tableau' && src.index === dest.index) return false;
      return fitsTableau(cards[0], this.tableau[dest.index]);
    }
    return false;
  }

  /**
   * @param {{auto?:boolean}} [opts] auto: made by the game (auto-move), undone with the move before it
   * @returns {{ok:boolean, flipped?:boolean, status?:string, to?:object}}
   */
  move(src, dest, { auto = false } = {}) {
    if (!this.canMove(src, dest)) return { ok: false };
    this.remember(auto);
    const cards = this.cardsAt(src);
    this.challengeStats.run = Math.max(this.challengeStats.run, cards.length);
    // Take the cards off the source
    if (src.pile === 'waste') {
      this.waste.pop();
      // Playing a fanned card reveals the one under it; once the fan is used up, one card shows
      this.fan = this.waste.length ? Math.max(1, this.fan - 1) : 0;
    }
    else if (src.pile === 'foundation') this.foundations[src.index].pop();
    else this.tableau[src.index].splice(this.tableau[src.index].length - cards.length);

    // Put them down
    const to = dest.pile === 'foundation' ? { pile: 'foundation', index: suitOf(cards[0]) } : dest;
    if (to.pile === 'foundation') this.foundations[to.index].push(cards[0]);
    else this.tableau[to.index].push(...cards.map((id) => ({ id, up: true })));

    const vegas = this.scoring === 'vegas';
    if (to.pile === 'foundation') this.addScore(vegas ? 5 : 10);
    else if (src.pile === 'waste') this.addScore(vegas ? 0 : 5);
    else if (src.pile === 'foundation') this.addScore(vegas ? -5 : -15);

    // Turn over the newly exposed tableau card
    let flipped = false;
    if (src.pile === 'tableau') {
      const col = this.tableau[src.index];
      if (col.length && !col[col.length - 1].up) {
        col[col.length - 1].up = true;
        if (!vegas) this.addScore(5);
        flipped = true;
        if (!this.passes) this.firstFlips++;
      }
    }
    this.moves += 1;
    this.checkWin();
    return { ok: true, flipped, status: this.status, to };
  }

  /** Where a tap on this card should send it: a foundation first, then the best column. */
  bestMove(src) {
    const cards = this.cardsAt(src);
    if (!cards.length) return null;
    if (cards.length === 1 && src.pile !== 'foundation') {
      const f = { pile: 'foundation', index: suitOf(cards[0]) };
      if (this.canMove(src, f)) return f;
    }
    const isWholeColumn = src.pile === 'tableau' && cards.length === this.tableau[src.index].length;
    let empty = null;
    for (let i = 0; i < 7; i++) {
      const dest = { pile: 'tableau', index: i };
      if (!this.canMove(src, dest)) continue;
      if (this.tableau[i].length) return dest;
      // Moving a King from the bottom of one column to another empty one does nothing useful
      if (!isWholeColumn && !empty) empty = dest;
    }
    return empty;
  }

  /** True when every card is face up and the stock is empty: the rest can play itself. */
  canAutoFinish() {
    return this.status === 'playing' && this.stock.length === 0 && this.waste.length === 0 && this.tableau.every((col) => col.every((c) => c.up));
  }

  /** One step of the automatic finish (lowest card first). */
  autoFinishStep() {
    let best = null;
    for (let i = 0; i < 7; i++) {
      const col = this.tableau[i];
      if (!col.length) continue;
      const src = { pile: 'tableau', index: i };
      if (this.canMove(src, { pile: 'foundation' })) {
        const r = rankOf(col[col.length - 1].id);
        if (!best || r < best.rank) best = { src, rank: r };
      }
    }
    if (!best) return { ok: false };
    return this.move(best.src, { pile: 'foundation' });
  }

  /** Cards that could go to a foundation right now without blocking anything (for "auto play"). */
  safeFoundationMove() {
    const minOther = (red) => {
      // Lowest foundation height among the opposite colour
      const idx = red ? [0, 3] : [1, 2];
      return Math.min(...idx.map((s) => this.foundations[s].length));
    };
    const sources = [{ pile: 'waste' }, ...this.tableau.map((_, i) => ({ pile: 'tableau', index: i }))];
    for (const src of sources) {
      const cards = this.cardsAt(src);
      if (cards.length !== 1) continue;
      const c = cards[0];
      if (!this.canMove(src, { pile: 'foundation' })) continue;
      if (rankOf(c) <= 2 || minOther(isRed(c)) >= rankOf(c) - 1) return src;
    }
    return null;
  }

  checkWin() {
    if (this.foundations.every((f) => f.length === 13)) {
      this.status = 'won';
      if (this.scoring === 'standard' && this.elapsed >= 30) this.score += Math.round(700000 / this.elapsed);
    }
    return this.status;
  }

  foundationCount() {
    return this.foundations.reduce((n, f) => n + f.length, 0);
  }

  /** Any useful move left? (Used to suggest a new deal when stuck.) */
  hasMoves() {
    if (this.status !== 'playing') return false;
    return Boolean(tacticalHint(this));
  }

  toJSON({ history = true } = {}) {
    return {
      v: 1,
      drawCount: this.drawCount,
      scoring: this.scoring,
      deck: this.deck,
      tableau: this.tableau,
      foundations: this.foundations,
      waste: this.waste,
      stock: this.stock,
      score: this.score,
      moves: this.moves,
      passes: this.passes,
      firstFlips: this.firstFlips,
      challengeStats: { ...this.challengeStats },
      fan: this.fan,
      undos: this.undos,
      hints: this.hints,
      ...(history ? { history: this.history.slice(), future: this.future.slice() } : {}),
      elapsed: this.elapsed,
      status: this.status,
    };
  }

  static fromJSON(data) {
    const g = new KlondikeGame({ deck: data.deck, drawCount: data.drawCount, scoring: data.scoring });
    g.tableau = data.tableau;
    g.foundations = data.foundations;
    g.waste = data.waste;
    g.stock = data.stock;
    g.score = Number(data.score) || 0;
    g.moves = Number(data.moves) || 0;
    g.passes = Number(data.passes) || 0;
    g.firstFlips = Number(data.firstFlips) || 0;
    Object.assign(g.challengeStats, data.challengeStats);
    g.fan = Number.isFinite(data.fan) ? data.fan : Math.min(g.drawCount, g.waste.length);
    g.undos = Number(data.undos) || 0;
    g.hints = Number(data.hints) || 0;
    if (Array.isArray(data.history)) g.history = data.history.slice(-MAX_UNDO);
    if (Array.isArray(data.future)) g.future = data.future.slice(-MAX_UNDO);
    g.elapsed = Number(data.elapsed) || 0;
    g.status = data.status === 'won' ? 'won' : 'playing';
    return g;
  }
}

/* ======================================================================
   Solver: proves a deal can be won (used for the daily and for
   "winnable deals only"). It knows where every card is, as the deal is
   generated on this device, and searches the moves a careful player
   would try, giving up after a node budget.
   ====================================================================== */

function solverStateFrom(game) {
  return {
    f: game.foundations.map((f) => f.length),
    cols: game.tableau.map((col) => ({ down: col.filter((c) => !c.up).map((c) => c.id), up: col.filter((c) => c.up).map((c) => c.id) })),
    stock: game.stock.slice(),
    waste: game.waste.slice(),
    p: game.passes,
    lim: Number.isFinite(game.maxPasses) ? game.maxPasses : null,
  };
}

const fitsF = (f, id) => f[suitOf(id)] === rankOf(id) - 1;
const fitsT = (col, id) => {
  if (!col.up.length) return col.down.length === 0 && rankOf(id) === 13;
  const top = col.up[col.up.length - 1];
  return isRed(top) !== isRed(id) && rankOf(top) === rankOf(id) + 1;
};

function cloneState(s) {
  return { f: s.f.slice(), cols: s.cols.map((c) => ({ down: c.down.slice(), up: c.up.slice() })), stock: s.stock.slice(), waste: s.waste.slice(), p: s.p, lim: s.lim };
}

function stateKey(s) {
  const cols = s.cols.map((c) => `${c.down.length}.${c.up.join(',')}`).sort().join('|');
  return `${s.f.join(',')}#${cols}#${s.stock.join(',')}/${s.waste.join(',')}${s.lim == null ? '' : `#${s.p}`}`;
}

function flipTop(col) {
  if (!col.up.length && col.down.length) col.up.push(col.down.pop());
}

/** Play every obviously safe foundation move (recorded in `acts` when given). */
function playSafe(s, acts = null) {
  let moved = true;
  while (moved) {
    moved = false;
    const minRed = Math.min(s.f[1], s.f[2]);
    const minBlack = Math.min(s.f[0], s.f[3]);
    const safe = (id) => rankOf(id) <= 2 || (isRed(id) ? minBlack : minRed) >= rankOf(id) - 1;
    s.cols.forEach((col, i) => {
      const top = col.up[col.up.length - 1];
      if (top !== undefined && fitsF(s.f, top) && safe(top)) {
        col.up.pop();
        s.f[suitOf(top)] += 1;
        flipTop(col);
        if (acts) acts.push({ t: 'cf', i });
        moved = true;
      }
    });
    const w = s.waste[s.waste.length - 1];
    if (w !== undefined && fitsF(s.f, w) && safe(w)) {
      s.waste.pop();
      s.f[suitOf(w)] += 1;
      if (acts) acts.push({ t: 'wf' });
      moved = true;
    }
  }
}

/** Every state reachable in one step, each with the step that gets there in `act`. */
function solverMoves(s, drawCount) {
  const out = [];
  const push = (act, fn) => {
    const n = cloneState(s);
    fn(n);
    n.act = act;
    out.push(n);
  };
  // 1. Anything to a foundation
  s.cols.forEach((col, i) => {
    const top = col.up[col.up.length - 1];
    if (top !== undefined && fitsF(s.f, top)) {
      push({ t: 'cf', i }, (n) => {
        n.cols[i].up.pop();
        n.f[suitOf(top)] += 1;
        flipTop(n.cols[i]);
      });
    }
  });
  const w = s.waste[s.waste.length - 1];
  if (w !== undefined && fitsF(s.f, w)) {
    push({ t: 'wf' }, (n) => {
      n.waste.pop();
      n.f[suitOf(w)] += 1;
    });
  }
  // 2. Column to column: whole face-up runs that uncover a card or free a column,
  //    and partial runs that let the card underneath go to a foundation
  s.cols.forEach((col, i) => {
    for (let k = 0; k < col.up.length; k++) {
      const head = col.up[k];
      const whole = k === 0;
      const useful = whole
        ? col.down.length > 0 || rankOf(head) !== 13
        : fitsF(s.f, col.up[k - 1]);
      if (!useful) continue;
      s.cols.forEach((dest, j) => {
        if (i === j || !fitsT(dest, head)) return;
        if (!dest.up.length && whole && col.down.length === 0) return;
        push({ t: 'cc', i, card: head, j }, (n) => {
          const run = n.cols[i].up.splice(k);
          n.cols[j].up.push(...run);
          flipTop(n.cols[i]);
        });
      });
    }
  });
  // 3. Waste to a column
  if (w !== undefined) {
    s.cols.forEach((dest, j) => {
      if (fitsT(dest, w)) {
        push({ t: 'wc', j }, (n) => {
          n.waste.pop();
          n.cols[j].up.push(w);
        });
      }
    });
  }
  // 4. Draw (or turn the waste back over)
  if (s.stock.length) {
    push({ t: 'd' }, (n) => {
      const k = Math.min(drawCount, n.stock.length);
      for (let i = 0; i < k; i++) n.waste.push(n.stock.pop());
    });
  } else if (s.waste.length && (s.lim == null || s.p < s.lim)) {
    push({ t: 'd' }, (n) => {
      n.stock = n.waste.reverse();
      n.waste = [];
      n.p += 1;
    });
  }
  return out;
}

/**
 * Try to prove the deal can be won.
 * @returns {{solved:boolean, nodes:number, exhausted:boolean, path?:object[]}}
 *   exhausted = gave up on the budget; path = the winning steps when `trace` is set
 *   (it stops once every card is face up with the stock empty, as the rest plays itself)
 */
export function solveDeal(deck, drawCount = 1, { budget = 60000, trace = false, scoring = 'standard' } = {}) {
  const game = new KlondikeGame({ deck, drawCount, scoring });
  return solvePosition(game, { budget, trace });
}

export function solvePosition(game, { budget = 25000, trace = true } = {}) {
  const { drawCount } = game;
  const start = solverStateFrom(game);
  start.acts = [];
  playSafe(start, trace ? start.acts : null);
  start.prev = null;
  const seen = new Set();
  const stack = [start];
  let nodes = 0;
  const pathTo = (s) => {
    if (!trace) return undefined;
    const chain = [];
    for (let n = s; n; n = n.prev) chain.push(n.acts);
    return chain.reverse().flat();
  };
  while (stack.length) {
    if (nodes >= budget) return { solved: false, nodes, exhausted: true };
    const s = stack.pop();
    nodes++;
    const won = s.f.every((n) => n === 13) || (!s.stock.length && !s.waste.length && s.cols.every((c) => !c.down.length));
    if (won) return { solved: true, nodes, exhausted: false, path: pathTo(s) };
    const key = stateKey(s);
    if (seen.has(key)) continue;
    seen.add(key);
    const next = solverMoves(s, drawCount);
    // Push in reverse so the first (most promising) move is tried first
    for (let i = next.length - 1; i >= 0; i--) {
      const n = next[i];
      if (trace) n.acts = [n.act];
      playSafe(n, trace ? n.acts : null);
      if (trace) n.prev = s;
      stack.push(n);
    }
  }
  return { solved: false, nodes, exhausted: false };
}

/** Translate a solver step into the same sources and destinations used by the UI. */
export function actionHint(game, a) {
  if (a.t === 'd') return { draw: true };
  const src = a.t.startsWith('w') ? { pile: 'waste' } : { pile: 'tableau', index: a.i };
  if (a.t === 'cc') src.card = game.tableau[a.i].findIndex((c) => c.id === a.card);
  const dest = a.t.endsWith('f') ? { pile: 'foundation' } : { pile: 'tableau', index: a.j };
  return { src, dest };
}

// With no intervening play, further passes repeat the first full pass. In Draw 3
// the two covered cards in each packet are not playable just because they fit.
function usefulDraw(game) {
  const { stock, waste, drawCount } = game;
  const playable = (id) => fitsFoundation(id, game.foundations[suitOf(id)]) ||
    game.tableau.some((col) => fitsTableau(id, col));
  for (let n = stock.length; n > 0; n -= drawCount) {
    if (playable(stock[Math.max(0, n - drawCount)])) return true;
  }
  if (game.passes >= game.maxPasses) return false;
  const total = stock.length + waste.length;
  for (let i = 0; i < total; i += drawCount) {
    const k = Math.min(i + drawCount, total) - 1;
    if (playable(k < waste.length ? waste[k] : stock[total - 1 - k])) return true;
  }
  return false;
}

/** Local fallback when a complete winning line can't be found within the hint budget. */
export function tacticalHint(game, { visibleOnly = false } = {}) {
  if (game.status !== 'playing') return null;
  const foundation = { pile: 'foundation' };
  const safe = game.safeFoundationMove();
  if (safe) return { src: safe, dest: foundation };
  let space, home, split;
  for (const [index, col] of game.tableau.entries()) {
    for (let card = 0; card < col.length; card++) {
      if (!col[card].up) continue;
      const src = { pile: 'tableau', index, card };
      const dest = game.bestMove(src);
      if (!dest) continue;
      if (card && !col[card - 1].up) return { src, dest };
      if (dest.pile === 'foundation') home ??= { src, dest };
      else if (card === 0 || fitsFoundation(col[card - 1].id, game.foundations[suitOf(col[card - 1].id)])) {
        space ??= { src, dest };
      } else split ??= { src, dest };
    }
  }
  const waste = { pile: 'waste' };
  const dest = game.bestMove(waste);
  if (dest) return { src: waste, dest };
  if (space || home) return space || home;
  if (visibleOnly ? game.canDraw() : usefulDraw(game)) return { draw: true };
  // Borrow a foundation card as a landing place for an exposed run.
  for (let index = 0; index < 4; index++) {
    const src = { pile: 'foundation', index };
    const target = game.bestMove(src);
    if (!target) continue;
    const landing = [{ id: game.cardsAt(src)[0], up: true }];
    if (game.cardsAt(waste).some((id) => fitsTableau(id, landing)) ||
        game.tableau.some((col) => col.some((c) => c.up && fitsTableau(c.id, landing)))) {
      return { src, dest: target };
    }
  }
  return split;
}

/** Play a solver path on a real game (used by the tests to check the solver's claims). */
export function replayPath(game, path) {
  for (const a of path) {
    const h = actionHint(game, a);
    const res = h.draw ? game.draw() : game.move(h.src, h.dest);
    if (!res || !res.ok) return false;
  }
  while (game.canAutoFinish()) if (!game.autoFinishStep().ok) return false;
  return game.status === 'won';
}

/**
 * Deal a game that the solver has proved winnable (or the last try, if none was
 * proved within `maxTries`).
 */
export function winnableDeck(rng = Math.random, drawCount = 1, { maxTries = 30, budget = 60000, scoring = 'standard' } = {}) {
  let deck = null;
  for (let i = 0; i < maxTries; i++) {
    deck = shuffledDeck(rng);
    if (solveDeal(deck, drawCount, { budget, scoring }).solved) return { deck, proven: true, tries: i + 1 };
  }
  return { deck, proven: false, tries: maxTries };
}
