import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';
import { blocks } from '../../shared/share.js';
import {
  KlondikeGame,
  winnableDeck,
  shuffledDeck,
  suitOf,
  rankOf,
  isRed,
  cardName,
  RANK_LABELS,
  SUITS,
} from './engine.js';

const GAME_ID = 'klondike';
const SOLVER_BUDGET = 25000;

const HELP_HTML = `
  <h3>How to Play</h3>
  <p>Move all 52 cards onto the four <strong>foundations</strong>, one pile per suit, from Ace up to King.</p>
  <ul>
    <li><strong>Columns:</strong> build down in alternating colours (a red 9 on a black 10). You can move a whole run at once. Only a King can go into an empty column.</li>
    <li><strong>Stock:</strong> tap the deck to turn over 1 or 3 cards. When it runs out, tap again to turn the pile back over.</li>
    <li><strong>Tap a card</strong> to send it to the best place, or <strong>drag</strong> it where you want it.</li>
    <li><strong>Options:</strong> winnable deals (on by default: every deal has been checked and can be won), auto-move safe cards, Vegas scoring and the card back.</li>
    <li><strong>Scoring:</strong> +10 to a foundation, +5 from the deck to a column, +5 for turning a card, −15 for taking a card back off a foundation, −100 (Draw 1) or −20 (Draw 3) each time you go through the deck again, plus a time bonus when you win. <em>Vegas:</em> the deal costs 52, each card home earns 5, and the deck goes round once (Draw 1) or three times (Draw 3).</li>
    <li><strong>Daily:</strong> one shared Draw 1 deal a day that is always winnable. <em>New</em> during a daily gives it up.</li>
  </ul>
  <h3>Keyboard</h3>
  <ul>
    <li><kbd>Tab</kbd> to a card, <kbd>Enter</kbd> to send it to the best place</li>
    <li><kbd>D</kbd> draw, <kbd>U</kbd> or <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>H</kbd> hint, <kbd>N</kbd> new deal</li>
  </ul>
`;

const shell = initGameShell({
  id: GAME_ID,
  title: 'Klondike',
  subtitle: 'Solitaire',
  accent: '#4ade80',
  helpHtml: HELP_HTML,
});

let daily = createDailySession(GAME_ID, 'Klondike');

const els = {
  app: document.getElementById('kl-app'),
  table: document.getElementById('kl-table'),
  cards: document.getElementById('kl-cards'),
  stock: document.getElementById('kl-stock'),
  waste: document.getElementById('kl-waste'),
  found: [...document.querySelectorAll('.kl-found-slot')],
  cols: [...document.querySelectorAll('.kl-col-slot')],
  drawSegs: [...document.querySelectorAll('.kl-seg[data-draw]')],
  winnable: document.getElementById('kl-winnable'),
  automove: document.getElementById('kl-automove'),
  optionsBtn: document.getElementById('kl-options'),
  options: document.getElementById('kl-options-dialog'),
  optionsClose: document.getElementById('kl-options-close'),
  scoringSegs: [...document.querySelectorAll('[data-scoring]')],
  backSwatches: [...document.querySelectorAll('.kl-back-swatch')],
  score: document.getElementById('kl-score'),
  moves: document.getElementById('kl-moves'),
  time: document.getElementById('kl-time'),
  undo: document.getElementById('kl-undo'),
  hint: document.getElementById('kl-hint'),
  newBtn: document.getElementById('kl-new'),
  message: document.getElementById('kl-message'),
  result: document.getElementById('kl-result'),
  resultTitle: document.getElementById('kl-result-title'),
  resultSub: document.getElementById('kl-result-sub'),
  again: document.getElementById('kl-again'),
};

let game = null;
let started = false; // timer starts on the first move
let busy = false; // auto-finish or dealing in progress
let timer = 0;
let lastSave = 0;
let messageTimer = 0;
let geo = null; // current layout
const cardEls = [];
const cardInfo = new Array(52); // where each card is: { src, x, y, z, up }

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---------- Settings ----------
const prefs = {
  get draw() {
    return storage.get('klondike:draw', 1) === 3 ? 3 : 1;
  },
  set draw(v) {
    storage.set('klondike:draw', v === 3 ? 3 : 1);
  },
  get winnable() {
    return storage.get('klondike:winnable', true) !== false;
  },
  set winnable(v) {
    storage.set('klondike:winnable', Boolean(v));
  },
  get autoMove() {
    return storage.get('klondike:automove', false) === true;
  },
  set autoMove(v) {
    storage.set('klondike:automove', Boolean(v));
  },
  get scoring() {
    return storage.get('klondike:scoring', 'standard') === 'vegas' ? 'vegas' : 'standard';
  },
  set scoring(v) {
    storage.set('klondike:scoring', v === 'vegas' ? 'vegas' : 'standard');
  },
  get back() {
    const b = storage.get('klondike:back', 'navy');
    return ['navy', 'crimson', 'forest', 'plum'].includes(b) ? b : 'navy';
  },
  set back(v) {
    storage.set('klondike:back', v);
  },
};

const fmtScore = (g) => (g.scoring === 'vegas' ? `${g.score < 0 ? '−' : ''}$${Math.abs(g.score)}` : String(g.score));

// ---------- Saving and records ----------
function saveProgress(force = false) {
  if (!game) return;
  const now = Date.now();
  if (!force && now - lastSave < 4000) return;
  lastSave = now;
  const data = { ...game.toJSON(), started };
  if (daily) storage.set('klondike:daily', { key: daily.key, game: data });
  else storage.set('klondike:current', data);
}

function recordWin() {
  const prev = storage.getGameStats(GAME_ID);
  const x = prev.extra || {};
  const streak = (Number(x.streak) || 0) + 1;
  const vegas = game.scoring === 'vegas';
  storage.updateGameStats(GAME_ID, {
    gamesPlayed: (prev.gamesPlayed || 0) + 1,
    gamesWon: (prev.gamesWon || 0) + 1,
    bestTime: game.elapsed,
    // Vegas points are a different scale, so they keep their own best
    ...(vegas ? {} : { highScore: game.score }),
    bestStreak: streak,
    extra: {
      streak,
      ...(vegas ? { vegasBest: x.vegasBest == null ? game.score : Math.max(Number(x.vegasBest), game.score) } : {}),
      draw3Wins: (Number(x.draw3Wins) || 0) + (game.drawCount === 3 ? 1 : 0),
      noUndoWins: (Number(x.noUndoWins) || 0) + (game.undos === 0 ? 1 : 0),
      fewestMoves: x.fewestMoves == null ? game.moves : Math.min(Number(x.fewestMoves), game.moves),
    },
  });
}

function recordLoss() {
  const prev = storage.getGameStats(GAME_ID);
  storage.updateGameStats(GAME_ID, { gamesPlayed: (prev.gamesPlayed || 0) + 1, extra: { streak: 0 } });
}

// ---------- Cards ----------
function faceHtml(id) {
  const r = rankOf(id);
  const s = SUITS[suitOf(id)];
  const label = RANK_LABELS[r];
  const centre = r > 10
    ? `<span class="kl-court">${label}<small>${s}</small></span>`
    : `<span class="kl-pip">${r === 1 ? s : s}</span>`;
  return `<span class="kl-corner">${label}<small>${s}</small></span>${centre}<span class="kl-corner is-br">${label}<small>${s}</small></span>`;
}

function buildCards() {
  els.cards.innerHTML = '';
  for (let id = 0; id < 52; id++) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `kl-card s-${suitOf(id)}${isRed(id) ? ' is-red' : ''}`;
    el.innerHTML = faceHtml(id);
    el.dataset.id = String(id);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('click', (e) => {
      // Pointer taps are handled on pointerup; this catches Enter/Space from the keyboard
      if (e.detail === 0) tapCard(id);
    });
    els.cards.appendChild(el);
    cardEls[id] = el;
  }
}

// ---------- Layout ----------
function computeGeometry() {
  const W = els.table.clientWidth;
  const H = els.table.clientHeight;
  const g = Math.round(Math.max(4, Math.min(12, W * 0.012)));
  const wTop = Math.min((W - 8 * g) / 7, H / (1.4 * 3.2), 112);
  const wSide = Math.min((W - 11 * g) / 10, H / (1.4 * 2.4), 112);
  const side = wSide > wTop * 1.04;
  const w = Math.max(30, Math.floor(side ? wSide : wTop));
  const h = Math.round(w * 1.4);
  const lefty = document.documentElement.hasAttribute('data-left-handed');
  const pos = { stock: null, waste: null, found: [], cols: [], colTop: 0 };
  if (!side) {
    const ox = Math.round((W - (7 * w + 6 * g)) / 2);
    const x = (c) => ox + c * (w + g);
    pos.stock = { x: x(0), y: 0 };
    pos.waste = { x: x(1), y: 0, fan: { dx: Math.round(w * 0.24), dy: 0 } };
    for (let f = 0; f < 4; f++) pos.found.push({ x: x(3 + f), y: 0 });
    pos.colTop = h + Math.round(g * 1.6);
    for (let c = 0; c < 7; c++) pos.cols.push({ x: x(c), y: pos.colTop });
  } else {
    // Side rails: stock and waste on one side, the foundations 2×2 on the other.
    // Right-handed: deck on the left, as on a real table; left-handed swaps the rails.
    const ox = Math.round((W - (10 * w + 10 * g)) / 2);
    const deckRailW = w;
    const foundRailW = 2 * w + g;
    const deckX = lefty ? ox + foundRailW + g + 7 * (w + g) + g : ox;
    const foundX = lefty ? ox : ox + deckRailW + 2 * g + 7 * (w + g);
    const tabX = lefty ? ox + foundRailW + 2 * g : ox + deckRailW + 2 * g;
    pos.stock = { x: deckX, y: 0 };
    pos.waste = { x: deckX, y: h + g, fan: { dx: 0, dy: Math.round(h * 0.2) } };
    for (let f = 0; f < 4; f++) pos.found.push({ x: foundX + (f % 2) * (w + g), y: Math.floor(f / 2) * (h + g) });
    pos.colTop = 0;
    for (let c = 0; c < 7; c++) pos.cols.push({ x: tabX + c * (w + g), y: 0 });
  }
  // Keep everything on the table, whatever the rounding did
  const all = [pos.stock, pos.waste, ...pos.found, ...pos.cols];
  const minX = Math.min(...all.map((p) => p.x));
  const maxX = Math.max(...all.map((p) => p.x)) + w;
  const shift = minX < 0 ? -minX : maxX > W ? W - maxX : 0;
  if (shift) for (const p of all) p.x += shift;
  return { W, H, g, w, h, side, pos };
}

function applyGeometry() {
  geo = computeGeometry();
  els.app.style.setProperty('--kl-card-w', `${geo.w}px`);
  els.app.style.setProperty('--kl-card-h', `${geo.h}px`);
  const place = (el, p) => {
    el.style.left = `${Math.round(p.x)}px`;
    el.style.top = `${Math.round(p.y)}px`;
  };
  place(els.stock, geo.pos.stock);
  place(els.waste, geo.pos.waste);
  els.found.forEach((el, i) => place(el, geo.pos.found[i]));
  els.cols.forEach((el, i) => place(el, geo.pos.cols[i]));
}

/** Vertical spacing for a column so it fits in the table. */
function columnOffsets(col) {
  const { h, H, pos } = geo;
  let down = Math.round(h * 0.13);
  let up = Math.round(h * 0.3);
  const downs = col.filter((c, i) => !c.up && i < col.length - 1).length;
  const ups = Math.max(0, col.length - 1 - downs);
  const avail = H - pos.colTop - h - 4;
  const need = downs * down + ups * up;
  if (need > avail && need > 0) {
    const scale = avail / need;
    down = Math.max(4, Math.floor(down * scale));
    up = Math.max(Math.round(h * 0.14), Math.floor(up * scale));
    if (downs * down + ups * up > avail) up = Math.max(10, Math.floor((avail - downs * down) / Math.max(1, ups)));
  }
  return { down, up };
}

/** Where every card sits right now. */
function layoutCards() {
  const { pos } = geo;
  let z = 1;
  // Stock: a tidy pile with a hint of thickness
  game.stock.forEach((id, i) => {
    cardInfo[id] = { src: { pile: 'stock' }, x: pos.stock.x - Math.floor(i / 8), y: pos.stock.y - Math.floor(i / 8), z: z++, up: false };
  });
  // Waste: the top cards fan out in Draw 3
  const fanCount = game.drawCount === 3 ? Math.min(Math.max(1, game.fan), game.waste.length) : 1;
  game.waste.forEach((id, i) => {
    const fromTop = game.waste.length - 1 - i;
    const k = fromTop < fanCount ? fanCount - 1 - fromTop : 0;
    const top = i === game.waste.length - 1;
    cardInfo[id] = {
      src: top ? { pile: 'waste' } : null,
      x: pos.waste.x + k * pos.waste.fan.dx,
      y: pos.waste.y + k * pos.waste.fan.dy,
      z: z++,
      up: true,
    };
  });
  game.foundations.forEach((f, s) => {
    f.forEach((id, i) => {
      cardInfo[id] = { src: i === f.length - 1 ? { pile: 'foundation', index: s } : null, x: pos.found[s].x, y: pos.found[s].y, z: z++, up: true };
    });
  });
  game.tableau.forEach((col, c) => {
    const off = columnOffsets(col);
    let y = pos.cols[c].y;
    col.forEach((card, i) => {
      cardInfo[card.id] = { src: card.up ? { pile: 'tableau', index: c, card: i } : null, x: pos.cols[c].x, y, z: z++, up: card.up };
      y += card.up ? off.up : off.down;
    });
  });
}

function render({ animate = true } = {}) {
  layoutCards();
  for (let id = 0; id < 52; id++) {
    const el = cardEls[id];
    const info = cardInfo[id];
    const t = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px)`;
    el.classList.toggle('no-anim', !animate);
    if (el.style.transform !== t) {
      // Lift moving cards above the rest while they travel
      el.style.zIndex = String(600 + info.z);
      el.style.transform = t;
      const z = info.z;
      window.setTimeout(() => {
        if (cardInfo[id] && cardInfo[id].z === z) el.style.zIndex = String(z);
      }, animate ? 220 : 0);
    } else {
      el.style.zIndex = String(info.z);
    }
    el.classList.toggle('is-down', !info.up);
    const interactive = Boolean(info.src) && info.up;
    el.tabIndex = interactive ? 0 : -1;
    if (info.up) {
      el.removeAttribute('aria-hidden');
      el.setAttribute('aria-label', cardName(id));
    } else {
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('aria-label');
    }
  }
  els.stock.classList.toggle('is-empty', game.stock.length === 0);
  els.stock.classList.toggle('is-done', game.stock.length === 0 && game.waste.length === 0);
  els.stock.setAttribute('aria-label', game.stock.length ? `Stock: ${game.stock.length} cards, draw` : game.waste.length ? 'Stock empty: turn the deck over' : 'Stock empty');
  renderHud();
}

function renderHud() {
  els.score.textContent = fmtScore(game);
  els.moves.textContent = String(game.moves);
  els.time.textContent = fmtTime(game.elapsed);
  els.drawSegs.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.draw) === game.drawCount));
  els.app.dataset.back = prefs.back;
  els.undo.disabled = game.status !== 'playing' || game.history.length === 0;
  els.hint.disabled = game.status !== 'playing';
  const won = game.status === 'won';
  els.result.hidden = !won;
  if (won) {
    els.resultTitle.textContent = 'You won!';
    els.resultSub.textContent = `${fmtTime(game.elapsed)} · ${game.moves} moves · score ${game.scoring === 'vegas' ? fmtScore(game) : game.score.toLocaleString()}`;
    els.again.textContent = daily ? 'Free play' : 'Deal again';
  }
  shell.setStatusText(daily ? dailyLabel(daily) : `Draw ${game.drawCount}${game.scoring === 'vegas' ? ' · Vegas' : ''}`);
}

function say(text, ms = 1800) {
  window.clearTimeout(messageTimer);
  els.message.textContent = text;
  if (ms) messageTimer = window.setTimeout(() => { els.message.textContent = ''; }, ms);
}

// ---------- Moves ----------
function beginPlay() {
  if (!started) {
    started = true;
    startTimer();
  }
}

function afterMove(res, { sound = 'place' } = {}) {
  if (!res || !res.ok) return;
  beginPlay();
  if (res.to && res.to.pile === 'foundation') audio.play('cardFound');
  else if (sound === 'place') audio.play('cardPlace');
  if (res.flipped) window.setTimeout(() => audio.play('cardFlip'), 90);
  render();
  saveProgress(true);
  if (game.status === 'won') {
    win();
    return;
  }
  if (game.canAutoFinish()) {
    autoFinish();
    return;
  }
  if (autoMoveSafe()) return;
  if (!game.hasMoves()) say(noMovesText(), 4000);
}

function noMovesText() {
  return game.scoring === 'vegas' && !game.canDraw() && game.waste.length ? 'Deck used up: undo, or deal again' : 'No moves left: undo, or deal again';
}

/** With "Auto-move safe cards" on, send home one card no column could still need; afterMove repeats it. */
function autoMoveSafe() {
  if (!prefs.autoMove || busy || game.status !== 'playing' || !game.safeFoundationMove()) return false;
  busy = true;
  window.setTimeout(() => {
    busy = false;
    const src = game.status === 'playing' ? game.safeFoundationMove() : null;
    if (src) afterMove(game.move(src, { pile: 'foundation' }, { auto: true }));
  }, 150);
  return true;
}

function tapCard(id) {
  if (busy || game.status !== 'playing') return;
  const info = cardInfo[id];
  if (!info || !info.src || !info.up) return;
  if (info.src.pile === 'foundation') return;
  const dest = game.bestMove(info.src);
  if (!dest) {
    audio.play('cardReject');
    const el = cardEls[id];
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
    return;
  }
  afterMove(game.move(info.src, dest));
}

function draw() {
  if (busy || game.status !== 'playing') return;
  const res = game.draw();
  if (!res.ok) return;
  beginPlay();
  audio.play(res.recycled ? 'cardRecycle' : 'cardFlip');
  render();
  saveProgress(true);
  if (autoMoveSafe()) return;
  if (!game.hasMoves()) say(noMovesText(), 4000);
}

function undo() {
  if (busy) return;
  const res = game.undo();
  if (!res.ok) return;
  audio.play('toggle');
  render();
  saveProgress(true);
}

function autoFinish() {
  busy = true;
  say('Finishing…', 0);
  const step = () => {
    const res = game.autoFinishStep();
    if (res.ok) {
      audio.play('cardFound');
      render();
    }
    if (res.ok && game.status === 'playing') {
      window.setTimeout(step, 90);
    } else {
      busy = false;
      say('');
      saveProgress(true);
      if (game.status === 'won') win();
    }
  };
  window.setTimeout(step, 200);
}

function win() {
  stopTimer();
  audio.play('mineWin');
  recordWin();
  saveProgress(true);
  renderHud();
  celebrate();
  if (daily && !daily.finished && !daily.existing) {
    const t = fmtTime(game.elapsed);
    finishDaily(daily, {
      won: true,
      score: game.score,
      headline: `Cleared in ${t}`,
      summary: `${game.moves} moves · ${t}${game.undos ? ` · ${game.undos} undo${game.undos === 1 ? '' : 's'}` : ' · no undos'}`,
      grid: `${blocks(10, 10, '🟩', '⬜')} 52/52`,
    }, { onFreePlay: () => deal() });
  }
}

/** Cards hop off the foundations in a little cascade. */
function celebrate() {
  if (document.documentElement.hasAttribute('data-reduce-motion')) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const order = [];
  for (let r = 13; r >= 1; r--) for (let s = 0; s < 4; s++) order.push(s * 13 + r - 1);
  order.forEach((id, i) => {
    window.setTimeout(() => {
      const el = cardEls[id];
      const info = cardInfo[id];
      el.style.transition = 'transform 700ms cubic-bezier(0.3, -0.2, 0.6, 1)';
      el.style.zIndex = String(2000 + i);
      el.style.transform = `translate(${Math.round(info.x + (Math.random() - 0.5) * geo.W * 0.6)}px, ${Math.round(geo.H - geo.h * 0.6)}px) rotate(${Math.round((Math.random() - 0.5) * 50)}deg)`;
      for (let k = 1; k <= 5; k++) window.setTimeout(() => leaveTrail(el, 1999 + i), k * 110);
      window.setTimeout(() => {
        el.style.zIndex = '';
        el.style.transition = '';
        el.style.transform = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px)`;
      }, 900);
    }, i * 30);
  });
}

/** A fading copy of a card where it is right now (for the win cascade). */
function leaveTrail(el, z) {
  const ghost = el.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  ghost.classList.add('kl-ghost');
  ghost.style.transition = 'none';
  ghost.style.transform = getComputedStyle(el).transform;
  ghost.style.zIndex = String(z);
  el.parentNode.appendChild(ghost);
  window.setTimeout(() => ghost.remove(), 520);
}

// ---------- Hints ----------
function findHint() {
  const srcs = [{ pile: 'waste' }];
  game.tableau.forEach((col, i) => {
    col.forEach((c, k) => { if (c.up) srcs.push({ pile: 'tableau', index: i, card: k }); });
  });
  const tops = srcs.filter((s) => s.pile === 'waste' || s.card === game.tableau[s.index].length - 1);
  // 1. Anything to a foundation
  for (const s of tops) if (game.canMove(s, { pile: 'foundation' })) return { src: s, dest: { pile: 'foundation' } };
  // 2. Moves that turn over a face-down card, or move a King into an empty column usefully
  for (const s of srcs) {
    if (s.pile !== 'tableau') continue;
    const col = game.tableau[s.index];
    if (s.card === 0 || col[s.card - 1].up) continue;
    for (let j = 0; j < 7; j++) {
      const d = { pile: 'tableau', index: j };
      if (game.canMove(s, d)) return { src: s, dest: d };
    }
  }
  // 3. From the waste to a column
  for (let j = 0; j < 7; j++) {
    const d = { pile: 'tableau', index: j };
    if (game.canMove({ pile: 'waste' }, d)) return { src: { pile: 'waste' }, dest: d };
  }
  // 4. Turn over the deck
  if (game.canDraw()) return { draw: true };
  return null;
}

function showHint() {
  if (busy || game.status !== 'playing') return;
  const h = findHint();
  document.querySelectorAll('.is-hint, .is-target').forEach((el) => el.classList.remove('is-hint', 'is-target'));
  if (!h) {
    say(noMovesText(), 3000);
    audio.play('wrong');
    return;
  }
  audio.play('hint');
  const marked = [];
  if (h.draw) {
    els.stock.classList.add('is-target');
    marked.push(els.stock);
    say(game.stock.length ? 'Draw from the deck' : 'Turn the deck back over');
  } else {
    const ids = game.cardsAt(h.src);
    ids.forEach((id) => { cardEls[id].classList.add('is-hint'); marked.push(cardEls[id]); });
    const dest = h.dest.pile === 'foundation' ? els.found[suitOf(ids[0])] : els.cols[h.dest.index];
    const destCol = h.dest.pile === 'tableau' ? game.tableau[h.dest.index] : null;
    const destEl = destCol && destCol.length ? cardEls[destCol[destCol.length - 1].id] : dest;
    destEl.classList.add(destEl === dest ? 'is-target' : 'is-hint');
    marked.push(destEl);
  }
  window.setTimeout(() => marked.forEach((el) => el.classList.remove('is-hint', 'is-target')), 1500);
}

// ---------- Dragging ----------
let drag = null;

function onPointerDown(e) {
  if (busy || game.status !== 'playing' || e.button > 0) return;
  const id = Number(e.currentTarget.dataset.id);
  const info = cardInfo[id];
  if (info && info.src && info.src.pile === 'stock') {
    // The stock's cards sit on top of its slot, so a tap on them draws
    e.preventDefault();
    draw();
    return;
  }
  if (!info || !info.up) return;
  if (!info.src) {
    // A covered waste or foundation card: nothing to pick up
    return;
  }
  const ids = game.cardsAt(info.src);
  e.preventDefault();
  drag = {
    id,
    src: info.src,
    ids,
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    pointerId: e.pointerId,
  };
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // Older browsers: the window listeners below still work
  }
}

function onPointerMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < 7 || !drag.ids.length) return;
    drag.moved = true;
    audio.play('cardPick');
    const head = cardInfo[drag.ids[0]];
    drag.ids.forEach((id, i) => {
      cardEls[id].classList.add('is-dragging');
      cardEls[id].style.zIndex = String(1000 + i);
      // Every card in the stack turns about the same point: the top middle of the first card
      cardEls[id].style.transformOrigin = `50% ${Math.round(head.y - cardInfo[id].y)}px`;
    });
    drag.lastDx = 0;
    drag.vx = 0;
    drag.tilt = 0;
  }
  drag.vx += dx - drag.lastDx;
  drag.lastDx = dx;
  drag.dx = dx;
  drag.dy = dy;
  placeDragged();
  if (!drag.raf && !reduceMotion()) drag.raf = requestAnimationFrame(tiltStep);
  highlightDrop(dropTarget(dx, dy));
}

function reduceMotion() {
  return document.documentElement.hasAttribute('data-reduce-motion') ||
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function placeDragged() {
  const rot = drag.tilt ? ` rotate(${drag.tilt.toFixed(2)}deg)` : '';
  for (const id of drag.ids) {
    const info = cardInfo[id];
    cardEls[id].style.transform = `translate(${Math.round(info.x + drag.dx)}px, ${Math.round(info.y + drag.dy)}px)${rot}`;
  }
}

function tiltStep() {
  if (!drag || !drag.moved) return;
  const target = Math.max(-8, Math.min(8, drag.vx * 0.35));
  drag.vx *= 0.55;
  drag.tilt += (target - drag.tilt) * 0.3;
  if (Math.abs(drag.tilt) < 0.05 && Math.abs(drag.vx) < 0.05) drag.tilt = 0;
  placeDragged();
  drag.raf = requestAnimationFrame(tiltStep);
}

function dropTarget(dx, dy) {
  const head = cardInfo[drag.ids[0]];
  const cx = head.x + dx + geo.w / 2;
  const cy = head.y + dy + geo.h / 2;
  let best = null;
  let bestDist = Infinity;
  const consider = (dest, x, y, bottom) => {
    if (!game.canMove(drag.src, dest)) return;
    // Distance from the dragged card's centre to the target pile's column of space
    const ddx = Math.max(0, Math.abs(cx - (x + geo.w / 2)) - geo.w * 0.15);
    const ddy = cy < y ? y - cy : cy > bottom ? cy - bottom : 0;
    const dist = Math.hypot(ddx, ddy);
    if (dist < bestDist && ddx < geo.w * 0.9 && ddy < geo.h * 0.9) {
      best = dest;
      bestDist = dist;
    }
  };
  if (drag.ids.length === 1) {
    const s = suitOf(drag.ids[0]);
    const p = geo.pos.found[s];
    consider({ pile: 'foundation' }, p.x, p.y, p.y + geo.h);
  }
  game.tableau.forEach((col, j) => {
    const p = geo.pos.cols[j];
    const last = col.length ? cardInfo[col[col.length - 1].id] : null;
    consider({ pile: 'tableau', index: j }, p.x, p.y, (last ? last.y : p.y) + geo.h);
  });
  return best;
}

function highlightDrop(dest) {
  els.found.forEach((el) => el.classList.remove('is-target'));
  els.cols.forEach((el) => el.classList.remove('is-target'));
  if (!dest) return;
  if (dest.pile === 'foundation') els.found[suitOf(drag.ids[0])].classList.add('is-target');
  else els.cols[dest.index].classList.add('is-target');
}

function onPointerUp(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  drag = null;
  highlightDrop(null);
  if (d.raf) cancelAnimationFrame(d.raf);
  d.ids.forEach((id) => {
    cardEls[id].classList.remove('is-dragging');
    cardEls[id].style.transformOrigin = '';
  });
  if (!d.moved) {
    tapCard(d.id);
    return;
  }
  drag = d;
  const dest = e.type === 'pointerup' ? dropTarget(e.clientX - d.startX, e.clientY - d.startY) : null;
  drag = null;
  if (dest) {
    afterMove(game.move(d.src, dest));
  } else {
    audio.play('cardReject');
    render();
  }
}

window.addEventListener('pointermove', onPointerMove, { passive: true });
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);

// ---------- Timer ----------
function tick() {
  if (!started || game.status !== 'playing' || document.visibilityState === 'hidden') return;
  if (document.querySelector('.shell-modal-backdrop.is-open')) return;
  game.elapsed += 1;
  els.time.textContent = fmtTime(game.elapsed);
  saveProgress();
}

function startTimer() {
  stopTimer();
  timer = window.setInterval(tick, 1000);
}

function stopTimer() {
  window.clearInterval(timer);
  timer = 0;
}

// ---------- Deals ----------
function dealAnimation() {
  // Start every card on the stock, then let them fly to their places
  for (let id = 0; id < 52; id++) {
    const el = cardEls[id];
    el.classList.add('no-anim');
    el.style.transform = `translate(${geo.pos.stock.x}px, ${geo.pos.stock.y}px)`;
  }
  void els.cards.offsetWidth;
  const order = game.tableau.flatMap((col) => col.map((c) => c.id));
  order.forEach((id, i) => { cardEls[id].style.transitionDelay = `${i * 22}ms`; });
  render();
  window.setTimeout(() => order.forEach((id) => { cardEls[id].style.transitionDelay = ''; }), order.length * 22 + 300);
  audio.play('cardShuffle');
}

function setGame(g, { wasStarted = false } = {}) {
  game = g;
  started = wasStarted && game.moves > 0;
  stopTimer();
  if (started && game.status === 'playing') startTimer();
  els.message.textContent = '';
}

function makeDeck(rng, drawCount, scoring = 'standard') {
  if (!prefs.winnable && !daily) return shuffledDeck(rng);
  return winnableDeck(rng, drawCount, { budget: SOLVER_BUDGET, maxTries: 40, scoring }).deck;
}

/** Deal a new free-play game (leaving the daily, if any). */
function deal({ confirmGiveUp = false } = {}) {
  if (busy) return;
  if (daily && !daily.finished && !daily.existing && confirmGiveUp) {
    if (game.moves > 0 && !window.confirm("Give up today's daily? It will count as a loss.")) return;
    giveUpDaily();
    return;
  }
  if (!daily && game && game.status === 'playing' && game.moves > 0) recordLoss();
  if (daily) {
    daily = null;
    leaveDailyUrl();
  }
  busy = true;
  say('Shuffling…', 0);
  window.setTimeout(() => {
    const drawCount = prefs.draw;
    const scoring = prefs.scoring;
    setGame(new KlondikeGame({ deck: makeDeck(Math.random, drawCount, scoring), drawCount, scoring }));
    busy = false;
    say('');
    saveProgress(true);
    dealAnimation();
  }, 30);
}

function giveUpDaily() {
  const done = game.foundationCount();
  stopTimer();
  recordLoss();
  finishDaily(daily, {
    won: false,
    score: done * 10,
    headline: 'Gave up',
    summary: `${done}/52 cards home · ${game.moves} moves`,
    grid: `${blocks(Math.round((done / 52) * 10), 10, '🟩', '⬜')} ${done}/52`,
  }, { onFreePlay: () => deal() });
}

function startDaily() {
  const saved = storage.get('klondike:daily', null);
  if (saved && saved.key === daily.key && saved.game) {
    setGame(KlondikeGame.fromJSON(saved.game), { wasStarted: saved.game.started });
    render({ animate: false });
  } else {
    busy = true;
    say('Shuffling…', 0);
    const deck = winnableDeck(daily.rng, 1, { budget: SOLVER_BUDGET, maxTries: 60 }).deck;
    busy = false;
    say('');
    setGame(new KlondikeGame({ deck, drawCount: 1 }));
    saveProgress(true);
    dealAnimation();
  }
  if (game.status === 'won' && !daily.existing) win();
}

function resumeOrDeal() {
  const saved = storage.get('klondike:current', null);
  if (saved && saved.status === 'playing' && Array.isArray(saved.deck)) {
    setGame(KlondikeGame.fromJSON(saved), { wasStarted: saved.started });
    render({ animate: false });
  } else {
    const drawCount = prefs.draw;
    const scoring = prefs.scoring;
    setGame(new KlondikeGame({ deck: makeDeck(Math.random, drawCount, scoring), drawCount, scoring }));
    saveProgress(true);
    dealAnimation();
  }
}

// ---------- Events ----------
els.stock.addEventListener('click', draw);
els.stock.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    draw();
  }
});
els.undo.addEventListener('click', undo);
els.hint.addEventListener('click', showHint);
els.newBtn.addEventListener('click', () => {
  audio.play('uiClick');
  if (!daily && game.status === 'playing' && game.moves > 0 && !window.confirm('Deal a new game? This one will count as a loss.')) return;
  deal({ confirmGiveUp: true });
});
els.again.addEventListener('click', () => {
  audio.play('uiClick');
  deal();
});
els.drawSegs.forEach((b) => b.addEventListener('click', () => {
  const n = Number(b.dataset.draw);
  if (n === game.drawCount) return;
  if (!daily && game.status === 'playing' && game.moves > 0 && !window.confirm(`Switch to Draw ${n}? This deal will count as a loss.`)) return;
  audio.play('uiClick');
  prefs.draw = n;
  if (daily && !daily.finished && !daily.existing) saveProgress(true);
  deal();
}));
// ---------- Options ----------
function renderOptions() {
  els.winnable.checked = prefs.winnable;
  els.automove.checked = prefs.autoMove;
  els.scoringSegs.forEach((b) => {
    const on = b.dataset.scoring === prefs.scoring;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
  els.backSwatches.forEach((b) => {
    const on = b.dataset.back === prefs.back;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
}

function openOptions() {
  renderOptions();
  els.options.hidden = false;
  requestAnimationFrame(() => {
    els.options.classList.add('is-open');
    els.optionsClose.focus();
  });
}

function closeOptions() {
  if (els.options.hidden) return;
  els.options.classList.remove('is-open');
  window.setTimeout(() => {
    if (!els.options.classList.contains('is-open')) els.options.hidden = true;
  }, 170);
  els.optionsBtn.focus();
}

els.optionsBtn.addEventListener('click', () => {
  audio.play('uiClick');
  openOptions();
});
els.optionsClose.addEventListener('click', closeOptions);
els.options.addEventListener('click', (e) => {
  if (e.target === els.options) closeOptions();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.options.hidden) {
    e.preventDefault();
    e.stopPropagation();
    closeOptions();
  }
}, true);
els.winnable.addEventListener('change', () => {
  prefs.winnable = els.winnable.checked;
  audio.play('toggle');
  say(prefs.winnable ? 'New deals can always be won' : 'New deals are fully random (some can’t be won)', 2600);
});
els.automove.addEventListener('change', () => {
  prefs.autoMove = els.automove.checked;
  audio.play('toggle');
  if (prefs.autoMove && game && !busy) {
    closeOptions();
    autoMoveSafe();
  }
});
els.scoringSegs.forEach((b) => b.addEventListener('click', () => {
  const s = b.dataset.scoring;
  if (s === prefs.scoring) return;
  if (!daily && game.status === 'playing' && game.moves > 0 && !window.confirm(`Switch to ${s === 'vegas' ? 'Vegas' : 'Standard'} scoring? This deal will count as a loss.`)) return;
  audio.play('uiClick');
  prefs.scoring = s;
  renderOptions();
  closeOptions();
  if (daily && !daily.finished && !daily.existing) {
    say('The daily always uses standard scoring; this applies to your next deal', 3200);
    return;
  }
  // An automatic move may be under way; deal as soon as it has finished
  const dealWhenFree = () => (busy ? window.setTimeout(dealWhenFree, 80) : deal());
  dealWhenFree();
}));
els.backSwatches.forEach((b) => b.addEventListener('click', () => {
  prefs.back = b.dataset.back;
  audio.play('toggle');
  renderOptions();
  renderHud();
}));

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.altKey) return;
  if (isHelpOpen() || document.querySelector('.shell-modal-backdrop.is-open')) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey) {
    if (k === 'z') {
      e.preventDefault();
      undo();
    }
    return;
  }
  if (k === 'd') draw();
  else if (k === 'u') undo();
  else if (k === 'h') showHint();
  else if (k === 'n') els.newBtn.click();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveProgress(true);
});
window.addEventListener('pagehide', () => saveProgress(true));

let fitTimer = 0;
const relayout = () => {
  window.clearTimeout(fitTimer);
  fitTimer = window.setTimeout(() => {
    applyGeometry();
    if (game) render({ animate: false });
  }, 60);
};
window.addEventListener('layoutchange', relayout);
window.addEventListener('classic5in1:settings', relayout);
if (typeof ResizeObserver === 'function') new ResizeObserver(relayout).observe(els.table);

// ---------- Boot ----------
buildCards();
applyGeometry();
if (daily && !daily.existing) {
  startDaily();
} else if (daily) {
  const session = daily;
  daily = null;
  leaveDailyUrl();
  resumeOrDeal();
  showDailyDialog(session, { onFreePlay: () => {} });
} else {
  resumeOrDeal();
}
