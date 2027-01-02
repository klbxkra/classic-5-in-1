import { audio } from '../../shared/audio.js';
import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { createDailySession, finishDaily, showDailyDialog, dailyLabel, leaveDailyUrl } from '../../shared/daily-ui.js';
import { blocks } from '../../shared/share.js';
import { updateRecords, practice, settle, balance } from './club.js';
import { CHALLENGES, CHAPTERS, chapterOf, route, firstHome, challengeGame, goalLabel, goalMet, starsFor } from './challenges.js';
import { search } from './search.js';
import {
  KlondikeGame,
  actionHint,
  tacticalHint,
  cardLabel,
  shuffledDeck,
  suitOf,
  rankOf,
  isRed,
  cardName,
  RANK_LABELS,
  SUITS,
} from './engine.js';

const GAME_ID = 'klondike';

const HELP_HTML = `
  <h3>How to Play</h3>
  <p>Move all 52 cards onto the four <strong>foundations</strong>, one pile per suit, from Ace up to King.</p>
  <ul>
    <li><strong>Columns:</strong> build down in alternating colours (a red 9 on a black 10). You can move a whole run at once. An empty column takes a King or a run beginning with a King.</li>
    <li>Tap the deck to draw 1 or 3 cards. Only the top face-up card beside it can be played. When the deck runs out, tap <strong>↻ Recycle</strong> or an unplayable top card to turn the pile back over. Vegas limits the number of passes.</li>
    <li>Tap a card for a quick move, or drag it where you want it. Turn on <strong>Choose destination</strong> in Options to tap a card and then pick a highlighted pile. Tap the same card again or press Escape to cancel.</li>
    <li><strong>Options:</strong> winnable deals (on by default: every deal has been checked and can be won), auto-move safe cards, Vegas scoring and the card back.</li>
    <li><strong>Scoring:</strong> +10 to a foundation, +5 from the deck to a column, +5 for turning a card, −15 for taking a card back off a foundation, −100 (Draw 1) or −20 (Draw 3) each time you go through the deck again, plus a time bonus when you win. <em>Vegas:</em> the deal costs 52, each card home earns 5, and the deck goes round once (Draw 1) or three times (Draw 3).</li>
    <li><strong>Daily:</strong> one shared Draw 1 deal a day that is always winnable. <em>New</em> during a daily gives it up.</li>
    <li>Choose <strong>★ Challenges</strong> in free play for 36 deals, practice, records, numbered games and a Vegas series. Win, meet par and complete the listed goal for three stars. Every draw, recycle, undo, redo and automatic move counts. Restart a deal in Options.</li>
  </ul>
  <h3>Keyboard</h3>
  <ul>
    <li><kbd>Tab</kbd> to a card, <kbd>Enter</kbd> to send it to the best place</li>
    <li><kbd>D</kbd> draw, <kbd>U</kbd> or <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>R</kbd> redo, <kbd>H</kbd> hint, <kbd>N</kbd> new deal</li>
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
let challenge = null;

const els = {
  app: document.getElementById('kl-app'),
  table: document.getElementById('kl-table'),
  cards: document.getElementById('kl-cards'),
  stock: document.getElementById('kl-stock'),
  count: document.getElementById('kl-count'),
  home: document.getElementById('kl-home'),
  pass: document.getElementById('kl-pass'),
  restart: document.getElementById('kl-restart'),
  challenges: document.getElementById('kl-challenges'),
  levels: document.getElementById('kl-levels'),
  levelList: document.getElementById('kl-level-list'),
  free: document.getElementById('kl-free'),
  waste: document.getElementById('kl-waste'),
  found: [...document.querySelectorAll('.kl-found-slot')],
  cols: [...document.querySelectorAll('.kl-col-slot')],
  drawSegs: [...document.querySelectorAll('.kl-seg[data-draw]')],
  winnable: document.getElementById('kl-winnable'),
  automove: document.getElementById('kl-automove'),
  choose: document.getElementById('kl-choose'),
  optionsBtn: document.getElementById('kl-options'),
  options: document.getElementById('kl-options-dialog'),
  optionsClose: document.getElementById('kl-options-close'),
  scoringSegs: [...document.querySelectorAll('[data-scoring]')],
  backSwatches: [...document.querySelectorAll('.kl-back-swatch')],
  score: document.getElementById('kl-score'),
  moves: document.getElementById('kl-moves'),
  time: document.getElementById('kl-time'),
  undo: document.getElementById('kl-undo'),
  redo: document.getElementById('kl-redo'),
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
let searchWorker = null;
let hint = null;
let hintTimer = 0;
let chooseDestination = storage.get('klondike:choose', false) === true;
let selection = null;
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
    return ['navy', 'crimson', 'forest', 'plum', 'amber'].includes(b) ? b : 'navy';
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
  const data = { ...game.toJSON({ history: game.status === 'playing' }), started };
  if (daily) storage.set('klondike:daily', { key: daily.key, game: data });
  else if (challenge?.series) {
    if (game.status === 'playing') {
      challenge.series.game = data;
      storage.set(seriesKey, challenge.series);
    }
  } else if (challenge?.numbered) storage.set(numberKey, { seed: challenge.seed, game: data });
  else if (challenge) storage.set(challengeKey(challenge), { ...data, updated:now });
  else storage.set('klondike:current', { ...data, updated:Date.now() });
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
      ...(!daily ? { byRules: updateRecords(x.byRules, game, true) } : {}),
      ...(vegas ? { vegasBest: x.vegasBest == null ? game.score : Math.max(Number(x.vegasBest), game.score) } : {}),
      draw3Wins: (Number(x.draw3Wins) || 0) + (game.drawCount === 3 ? 1 : 0),
      noUndoWins: (Number(x.noUndoWins) || 0) + (game.undos === 0 ? 1 : 0),
      fewestMoves: x.fewestMoves == null ? game.moves : Math.min(Number(x.fewestMoves), game.moves),
    },
  });
}

function recordLoss() {
  const prev = storage.getGameStats(GAME_ID);
  storage.updateGameStats(GAME_ID, { gamesPlayed: (prev.gamesPlayed || 0) + 1, extra: {
    streak: 0, ...(!daily ? { byRules: updateRecords(prev.extra.byRules, game, false) } : {}),
  } });
}

// ---------- Cards ----------
const pipRows = [
  [], [], [1, 0, 1], [1, 1, 1], [2, 0, 2], [2, 1, 2], [2, 2, 2],
  [2, 1, 2, 0, 2], [2, 1, 2, 1, 2], [2, 0, 2, 1, 2, 0, 2], [2, 1, 2, 0, 2, 1, 2],
];

function faceHtml(id) {
  const r = rankOf(id);
  const s = SUITS[suitOf(id)];
  const label = RANK_LABELS[r];
  let centre = `<span class="kl-pip">${s}</span>`;
  if (r > 10) {
    centre = `<span class="kl-court"><small>${['♞', '♛', '♚'][r - 11]}</small>${label}<small>${s}</small></span>`;
  } else if (r > 1) {
    const pips = pipRows[r].map((n, i, rows) => {
      const y = i / (rows.length - 1);
      return `<span style="top:${y * 100}%;rotate:${y > 0.5 ? 180 : 0}deg">${n === 2 ? `<b>${s}</b><b>${s}</b>` : s.repeat(n)}</span>`;
    });
    centre = `<span class="kl-pips">${pips.join('')}</span>`;
  }
  return `<span class="kl-corner">${label}<small>${s}</small></span>${centre}<span class="kl-corner is-br">${label}<small>${s}</small></span>`;
}

function buildCards() {
  els.cards.innerHTML = '';
  for (let id = 0; id < 52; id++) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `kl-card s-${suitOf(id)}${isRed(id) ? ' is-red' : ''}`;
    el.classList.toggle('is-ten', rankOf(id) === 10);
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
  const wSide = Math.min((W - 11 * g) / 10, (H - g - 3) / (1.4 * 2.4), 112);
  const side = wSide > wTop * 1.04;
  const w = Math.max(30, Math.floor(side ? wSide : wTop));
  const h = Math.round(w * 1.4);
  const lefty = document.documentElement.hasAttribute('data-left-handed');
  const pos = { stock: null, waste: null, found: [], cols: [], colTop: 0 };
  if (!side) {
    const ox = Math.round((W - (7 * w + 6 * g)) / 2);
    const x = (c) => ox + c * (w + g);
    pos.stock = { x: x(0), y: 0 };
    pos.waste = { x: x(1), y: 0, fan: { dx: Math.round(w * 0.36), dy: 0 } };
    for (let f = 0; f < 4; f++) pos.found.push({ x: x(3 + f), y: 0 });
    pos.colTop = h + Math.round(g * 1.6);
    for (let c = 0; c < 7; c++) pos.cols.push({ x: x(c), y: pos.colTop });
  } else {
    // Side rails: stock and waste on one side, the foundations 2×2 on the other.
    // Right-handed: deck on the left, as on a real table; left-handed swaps the rails.
    const ox = Math.round((W - (10 * w + 10 * g)) / 2);
    const deckRailW = w;
    const foundRailW = 2 * w + g;
    const deckX = lefty ? ox + foundRailW + 2 * g + 7 * (w + g) : ox;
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
  els.app.classList.toggle('is-narrow', geo.w < 65);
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
    if (downs * down + ups * up > avail) up = Math.max(1, (avail - downs * down) / Math.max(1, ups));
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
      covered: !top && fromTop < fanCount,
      strip: geo.side && !top ? pos.waste.fan.dy : 0,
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
      const strip = card.up && i < col.length - 1 ? off.up : 0;
      cardInfo[card.id] = { src: card.up ? { pile: 'tableau', index: c, card: i } : null, x: pos.cols[c].x, y, z: z++, up: card.up, strip };
      y += card.up ? off.up : off.down;
    });
  });
}

function render({ animate = true, layoutOnly = false } = {}) {
  if (!layoutOnly) clearHint();
  animate = animate && !reduceMotion();
  layoutCards();
  for (let id = 0; id < 52; id++) {
    const el = cardEls[id];
    const info = cardInfo[id];
    const t = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px)`;
    el.classList.toggle('no-anim', !animate);
    if (animate && el.style.transform !== t) {
      // Lift moving cards above the rest while they travel
      el.style.zIndex = String(600 + info.z);
      el.style.transform = t;
      const z = info.z;
      window.setTimeout(() => {
        if (cardInfo[id] && cardInfo[id].z === z) el.style.zIndex = String(z);
      }, 220);
    } else {
      el.style.zIndex = String(info.z);
      if (!animate) el.style.transform = t;
    }
    el.classList.toggle('is-covered', Boolean(info.covered));
    el.classList.toggle('is-stacked', Boolean(info.strip));
    if (info.strip) el.style.setProperty('--kl-strip', `${Math.max(8, info.strip - 2)}px`);
    el.classList.toggle('is-down', !info.up);
    el.classList.toggle('in-stock', info.src?.pile === 'stock');
    const interactive = Boolean(info.src) && info.up;
    el.tabIndex = interactive ? 0 : -1;
    if (interactive) {
      el.removeAttribute('aria-hidden');
      const place = info.src.pile === 'tableau' ? `column ${info.src.index + 1}` : info.src.pile;
      el.setAttribute('aria-label', `${cardName(id)}, ${place}`);
    } else {
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('aria-label');
    }
  }
  const n = game.stock.length;
  const recycle = !n && game.canDraw();
  els.stock.classList.toggle('is-empty', !n);
  els.stock.classList.toggle('can-recycle', recycle);
  els.count.textContent = n || (recycle ? 'Recycle' : game.waste.length ? 'Limit' : 'Empty');
  const cost = game.scoring === 'vegas' ? (game.maxPasses - game.passes) + ' left' : game.drawCount === 1 ? '−100' : '−20';
  if (recycle) els.count.innerHTML = 'Recycle<small>' + cost + '</small>';
  els.stock.setAttribute('aria-label', n ? `Stock: ${n} cards, draw` : recycle ? 'Recycle waste into stock · ' + cost : stockMessage());
  els.stock.title = els.stock.getAttribute('aria-label');
  renderHud();
}

function renderHud() {
  els.score.textContent = fmtScore(game);
  els.moves.textContent = challenge?.par ? `${game.moves}/${challenge.par}` : String(game.moves);
  els.home.textContent = `${game.foundationCount()}/52`;
  els.pass.textContent = game.scoring === 'vegas' ? `Pass ${game.passes + 1}/${game.maxPasses + 1}` : '';
  if (challenge?.run) els.pass.textContent = `Run ${game.challengeStats.run}/${challenge.run}`;
  if (challenge?.home) els.pass.textContent = `Home ${firstHome(game)}/${challenge.home}${game.passes ? ' 🔒' : ''}`;
  if (challenge?.draws) els.pass.textContent = `Draws ${game.challengeStats.draws}/${challenge.draws}`;
  if (challenge?.flips) els.pass.textContent = `Flips ${game.firstFlips}/${challenge.flips}`;
  if (challenge?.passes) els.pass.textContent = `Pass ${game.passes + 1}/${challenge.passes}`;
  if (challenge?.series) els.pass.textContent = `Hand ${challenge.hand + 1}/5 · Total ${balance(challenge.series) + (game.status === 'playing' ? game.score : 0)}`;
  els.time.textContent = fmtTime(game.elapsed);
  els.drawSegs.forEach((b) => {
    const active = Number(b.dataset.draw) === game.drawCount;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
    b.disabled = Boolean(challenge || daily);
  });
  els.challenges.hidden = Boolean(daily);
  els.newBtn.querySelector('.kl-btn-text').textContent = challenge ? 'Free play' : 'New';
  els.newBtn.querySelector('[aria-hidden]').textContent = challenge ? '↩' : '＋';
  els.newBtn.title = challenge ? 'Return to free play' : 'New deal (N)';
  els.newBtn.setAttribute('aria-label', challenge ? 'Return to free play' : 'New deal');
  els.app.dataset.back = prefs.back;
  els.undo.disabled = game.status !== 'playing' || game.history.length === 0;
  els.redo.disabled = game.status !== 'playing' || game.future.length === 0;
  els.hint.disabled = game.status !== 'playing';
  const won = game.status !== 'playing';
  els.result.hidden = !won;
  if (won) {
    els.resultTitle.textContent = challenge?.par ? `${challenge.name} · ${starLabel(starsFor(game, challenge))}` : 'You won!';
    els.resultSub.textContent = `${fmtTime(game.elapsed)} · ${game.moves} moves · score ${game.scoring === 'vegas' ? fmtScore(game) : game.score.toLocaleString()}`;
    if (challenge?.series) {
      els.resultTitle.textContent = challenge.series.scores.length === 5 ? 'Series complete' : 'Hand banked';
      els.resultSub.textContent = 'Balance · ' + balance(challenge.series) + ' points';
    } else if (challenge?.par) {
      const goals = [game.moves <= challenge.par ? 'Par met' : 'Over par', (goalMet(game, challenge) ? '✓ ' : '✗ ') + goalLabel(challenge)];
      els.resultSub.textContent = `${game.moves} moves · ${goals.join(' · ')}`;
    }
    byId('next').hidden = !challenge?.par || route.at(-1) === challenge;
    els.again.textContent = challenge?.series ? 'Scorecard' : challenge ? 'Challenges' : daily ? 'Free play' : 'Deal again';
  }
  shell.setStatusText(daily ? dailyLabel(daily) : challenge ? challenge.name : `Draw ${game.drawCount}${game.scoring === 'vegas' ? ' · Vegas' : ''}`);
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
  say('');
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
  return daily ? 'No useful move found. Try undo.' : 'No useful move found. Try undo or restart.';
}

function stockMessage() {
  return game.waste.length ? 'Vegas pass limit reached. Play the top card or undo.' : 'No cards left in the deck.';
}

/** With "Auto-move safe cards" on, send home one card no column could still need; afterMove repeats it. */
function autoMoveSafe(groupWithLast = true) {
  if (!prefs.autoMove || busy || game.status !== 'playing' || !game.safeFoundationMove()) return false;
  busy = true;
  window.setTimeout(() => {
    busy = false;
    const src = game.status === 'playing' ? game.safeFoundationMove() : null;
    if (src) afterMove(game.move(src, { pile: 'foundation' }, { auto: groupWithLast }));
  }, 150);
  return true;
}

function tapCard(id) {
  if (busy || game.status !== 'playing') return;
  const info = cardInfo[id];
  if (!info || !info.src || !info.up) return;
  if (selection) {
    if (playSelection(cardEls[id])) return;
    const cancel = selection.id === id;
    clearHint();
    say('');
    if (cancel) return;
  }
  const hinted = hint?.src && game.cardsAt(hint.src)[0] === id;
  const dest = hinted ? hint.dest : game.bestMove(info.src);
  if (!dest) {
    if (info.src.pile === 'waste' && !game.stock.length) {
      draw();
      return;
    }
    say(`No move for ${cardLabel(id)}`);
    audio.play('cardReject');
    const el = cardEls[id];
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
    return;
  }
  if (chooseDestination && !hinted) selectCard(id, info.src);
  else afterMove(game.move(info.src, dest));
}

function selectCard(id, src) {
  clearHint();
  selection = { id, src, targets: new Map() };
  const mark = (dest, label) => {
    if (!game.canMove(src, dest)) return;
    const target = targetElement(dest, id);
    selection.targets.set(target, dest);
    target.classList.add('is-target');
    if (target.classList.contains('kl-slot')) {
      target.removeAttribute('aria-hidden');
      target.setAttribute('role', 'button');
      target.setAttribute('aria-label', label);
      target.tabIndex = 0;
    }
  };
  mark({ pile: 'foundation', index: suitOf(id) }, `Foundation for ${cardName(id)}`);
  els.cols.forEach((_, index) => mark({ pile: 'tableau', index }, `Empty column ${index + 1}`));
  game.cardsAt(src).forEach((n) => cardEls[n].classList.add('is-hint'));
  say(`${cardLabel(id)} · Choose a highlighted pile`, 0);
}

function playSelection(el) {
  const dest = selection?.targets.get(el);
  if (!dest || busy || drag) return false;
  afterMove(game.move(selection.src, dest));
  return true;
}

function draw() {
  if (busy || drag || game.status !== 'playing') return;
  const res = game.draw();
  if (!res.ok) {
    say(stockMessage(), 2600);
    return;
  }
  say(res.recycled ? 'Deck recycled' : '');
  beginPlay();
  audio.play(res.recycled ? 'cardRecycle' : 'cardFlip');
  render();
  saveProgress(true);
  if (autoMoveSafe()) return;
  if (!game.stock.length && game.waste.length) {
    say(game.canDraw() ? 'Tap ↻ Recycle to turn the pile over' : stockMessage(), 3000);
  } else if (!game.hasMoves()) say(noMovesText(), 4000);
}

function undo(redo = false) {
  if (busy || drag) return;
  const res = redo ? game.redo() : game.undo();
  if (!res.ok) return;
  say('');
  audio.play(redo ? 'redo' : 'undo');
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
  audio.play('win');
  if (challenge?.series) closeHand();
  else if (challenge?.par) {
    const key = challengeKey(challenge) + ':best';
    const best = storage.get(key, {});
    storage.set(key, {
      stars: Math.max(best.stars || 0, starsFor(game, challenge)),
      moves: Math.min(best.moves ?? Infinity, game.moves),
    });
  } else if (!challenge) recordWin();
  saveProgress(true);
  renderHud();
  celebrate();
  if (daily && !daily.finished && !daily.existing) {
    const t = fmtTime(game.elapsed);
    finishDailyGame({
      won: true,
      score: game.score,
      headline: `Cleared in ${t}`,
      summary: `${game.moves} moves · ${t}${game.undos ? ` · ${game.undos} undo${game.undos === 1 ? '' : 's'}` : ' · no undos'}`,
      grid: `${blocks(10, 10, '🟩', '⬜')} 52/52`,
    });
  }
}

/** Cards hop off the foundations in a little cascade. */
function celebrate() {
  const winner = game;
  if (document.documentElement.hasAttribute('data-reduce-motion')) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (challenge?.par && starsFor(game, challenge) === 3) {
    els.result.animate([
      { boxShadow: '0 0 0 0 #facc1500' },
      { boxShadow: '0 0 24px 3px #facc1599', borderColor: '#fde68a' },
      { boxShadow: '0 0 0 0 #facc1500' },
    ], { duration: 1100, iterations: 2 });
  }
  const order = [];
  for (let r = 13; r >= 1; r--) for (let s = 0; s < 4; s++) order.push(s * 13 + r - 1);
  order.forEach((id, i) => {
    window.setTimeout(() => {
      if (winner !== game) return;
      const el = cardEls[id];
      const info = cardInfo[id];
      const ghost = el.cloneNode(true);
      ghost.tabIndex = -1;
      ghost.setAttribute('aria-hidden', 'true');
      ghost.classList.add('kl-ghost');
      ghost.style.zIndex = String(2000 + i);
      els.cards.appendChild(ghost);
      const x = info.x + (Math.random() - 0.5) * geo.W * 0.6;
      const fall = ghost.animate([
        { transform: el.style.transform, opacity: 1 },
        { transform: `translate(${x}px, ${geo.H}px) rotate(${Math.random() * 80 - 40}deg)`, opacity: 0 },
      ], { duration: 950, easing: 'cubic-bezier(.3,-.2,.6,1)' });
      fall.onfinish = () => ghost.remove();
    }, i * 30);
  });
}

// ---------- Solver and hints ----------
// Long searches stay off the input thread. Moving a card cancels a pending hint.
function runSearch(request, complete) {
  const fallback = () => {
    searchWorker?.terminate();
    searchWorker = null;
    complete(search(request));
  };
  try {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    searchWorker = worker;
    worker.onmessage = ({ data }) => {
      if (worker !== searchWorker) return;
      worker.terminate();
      searchWorker = null;
      complete(data);
    };
    worker.onerror = () => {
      if (worker === searchWorker) fallback();
    };
    worker.postMessage(request);
  } catch {
    fallback();
  }
}

function clearHint() {
  if (selection) {
    for (const target of selection.targets.keys()) {
      if (!target.classList.contains('kl-slot')) continue;
      target.setAttribute('aria-hidden', 'true');
      target.removeAttribute('role');
      target.removeAttribute('aria-label');
      target.removeAttribute('tabindex');
    }
    selection = null;
    say('');
  }
  if (searchWorker && !busy) say('');
  if (!busy) {
    searchWorker?.terminate();
    searchWorker = null;
  }
  hint = null;
  window.clearTimeout(hintTimer);
  els.table.querySelectorAll('.is-hint, .is-target').forEach((el) => el.classList.remove('is-hint', 'is-target'));
}

function targetElement(dest, id) {
  const f = dest.pile === 'foundation';
  const index = f ? suitOf(id) : dest.index;
  const col = f ? game.foundations[index] : game.tableau[index];
  if (!col.length) return f ? els.found[index] : els.cols[index];
  const top = col[col.length - 1];
  return cardEls[f ? top : top.id];
}

function showHint() {
  if (busy || drag || game.status !== 'playing') return;
  clearHint();
  const solver = byId('solver').checked;
  const display = (action) => {
    const label = action ? 'Winning path' : solver ? 'Suggestion' : 'Visible tip';
    hint = action ? actionHint(game, action) : tacticalHint(game, { visibleOnly: !solver });
    if (!hint) {
      say(noMovesText(), 3000);
      audio.play('wrong');
      return;
    }
    game.hints++;
    saveProgress(true);
    audio.play('hint');
    if (hint.draw) {
      els.stock.classList.add('is-target');
      say(label + (game.stock.length ? ' · Draw from the deck' : ' · Tap ↻ Recycle'), 4000);
    } else {
      const { src, dest } = hint;
      const ids = game.cardsAt(src);
      ids.forEach((id) => cardEls[id].classList.add('is-hint'));
      targetElement(dest, ids[0]).classList.add('is-target');
      const col = dest.pile === 'tableau' ? game.tableau[dest.index] : null;
      const target = !col ? 'foundation' : col.length ? cardLabel(col[col.length - 1].id) : 'empty column';
      const below = src.pile === 'tableau' ? game.tableau[src.index][(src.card ?? game.tableau[src.index].length - 1) - 1] : null;
      const reason = below && !below.up ? ' · Reveal a card' : src.pile === 'foundation' ? ' · Build a new run' : '';
      say(`${label} · ${cardLabel(ids[0])}${ids.length > 1 ? ' run' : ''} → ${target}${reason}`, 4000);
    }
    hintTimer = window.setTimeout(clearHint, 4000);
  };
  if (!solver) return display(null);
  say('Checking for a winning path…', 0);
  runSearch({ position: game.toJSON({ history: false }) }, display);
}

// ---------- Dragging ----------
let drag = null;

function onPointerDown(e) {
  if (busy || drag || game.status !== 'playing' || e.button > 0) return;
  const id = Number(e.currentTarget.dataset.id);
  const info = cardInfo[id];
  if (!info || !info.up) return;
  if (!info.src) {
    if (game.waste.includes(id)) say('Only the top card can be played');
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
    clearHint();
    say('');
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
  drag.raf = drag.tilt ? requestAnimationFrame(tiltStep) : 0;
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
  const target = dest ? targetElement(dest, drag.ids[0]) : null;
  if (dropEl === target) return;
  dropEl?.classList.remove('is-target');
  dropEl = target;
  dropEl?.classList.add('is-target');
}
let dropEl = null;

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
    if (e.type === 'pointerup') tapCard(d.id);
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
  if (!started || game.status !== 'playing' || document.visibilityState === 'hidden' || els.levels.open) return;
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
  if (reduceMotion()) {
    render({ animate: false });
    return;
  }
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
  clearHint();
  els.cards.querySelectorAll('.kl-ghost').forEach((ghost) => ghost.remove());
  cardEls.forEach((el) => { el.style.transitionDelay = ''; });
  game = g;
  started = wasStarted && game.moves > 0;
  stopTimer();
  if (started && game.status === 'playing') startTimer();
  els.message.textContent = '';
}

function freshDeal() {
  const drawCount = daily ? 1 : prefs.draw;
  const scoring = daily ? 'standard' : prefs.scoring;
  clearHint();
  stopTimer();
  game = null;
  busy = true;
  els.app.setAttribute('aria-busy', 'true');
  els.app.querySelector('.kl-toolbar').inert = true;
  els.result.hidden = true;
  say('Shuffling…', 0);
  const ready = (deck) => {
    busy = false;
    els.app.removeAttribute('aria-busy');
    els.app.querySelector('.kl-toolbar').inert = false;
    setGame(new KlondikeGame({ deck, drawCount, scoring }));
    saveProgress(true);
    dealAnimation();
  };
  if (!prefs.winnable && !daily) ready(shuffledDeck());
  else runSearch({ drawCount, scoring, date: daily?.key }, ready);
}

/** Deal a new free-play game (leaving the daily, if any). */
function deal({ confirmGiveUp = false } = {}) {
  if (busy || drag) return;
  if (daily && !daily.finished && !daily.existing && confirmGiveUp) {
    if (!window.confirm("Give up today's daily? It will count as a loss.")) return;
    giveUpDaily();
    return;
  }
  if (!daily && game && game.status === 'playing' && game.moves > 0) recordLoss();
  if (daily) {
    daily = null;
    leaveDailyUrl();
    resumeOrDeal();
  } else freshDeal();
}

function finishDailyGame(result) {
  // The shared results dialog appears after a delay. Freeze this deal until it closes.
  clearHint();
  busy = true;
  finishDaily(daily, result, { onFreePlay: () => {
    busy = false;
    deal();
  } });
}

function giveUpDaily() {
  const done = game.foundationCount();
  stopTimer();
  recordLoss();
  finishDailyGame({
    won: false,
    score: done * 10,
    headline: 'Gave up',
    summary: `${done}/52 cards home · ${game.moves} moves`,
    grid: `${blocks(Math.round((done / 52) * 10), 10, '🟩', '⬜')} ${done}/52`,
  });
}

function resume(saved) {
  setGame(KlondikeGame.fromJSON(saved), { wasStarted: saved.started });
  render({ animate: false });
  if (game.canAutoFinish()) autoFinish();
}

function startDaily() {
  const saved = storage.get('klondike:daily', null);
  if (saved?.key === daily.key && saved.game) {
    resume(saved.game);
    if (game.status === 'won' && !daily.existing) win();
  } else freshDeal();
}

function resumeOrDeal() {
  const saved = storage.get('klondike:current', null);
  if (saved?.status === 'playing' && Array.isArray(saved.deck)) resume(saved);
  else freshDeal();
}

// ---------- Challenge selection ----------
const seriesKey = 'klondike:series';
const numberKey = 'klondike:numbered';
const byId = (id) => document.getElementById('kl-' + id);
const challengeKey = (level) => `klondike:challenge:${level.seed}`;
const starLabel = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const numbered = (seed) => ({ name: 'Deal #' + seed, numbered: true, seed, drawCount: 1 });
const isNumber = (seed) => Number.isInteger(seed) && seed > 0 && seed <= 999999;
function seriesLevel(series) {
  const hand = series.scores.length;
  return { series, hand, name: 'Vegas ' + (hand + 1) + '/5', scoring: 'vegas', drawCount: 3 };
}

function switchChallenge(level, restart = false) {
  if (busy || drag || daily) return;
  if (restart && !window.confirm('Reset this attempt? Your best result will be kept.')) return;
  els.levels.close();
  if (!restart && level === challenge && game?.status === 'playing') return;
  saveProgress(true);
  clearHint();
  challenge = level;
  if (level?.par) storage.set('klondike:lastStage',{number:route.indexOf(level)+1,seed:level.seed});
  const url = new URL(location.href);
  for (const k of ['challenge', 'deal', 'series']) url.searchParams.delete(k);
  if (level?.series) url.searchParams.set('series', '1');
  else if (level) url.searchParams.set(level.numbered ? 'deal' : 'challenge', level.seed);
  history.replaceState(history.state, '', url);
  if (!level) return resumeOrDeal();
  const data = level.numbered ? storage.get(numberKey) : null;
  const saved = level.series ? level.series.game : level.numbered
    ? (data?.seed === level.seed ? data.game : null) : storage.get(challengeKey(level));
  if (!restart && saved?.status === 'playing') resume(saved);
  else {
    setGame(level.series ? new KlondikeGame(level) : challengeGame(level));
    saveProgress(true);
    dealAnimation();
  }
}

function showSection(name) {
  for (const tab of els.levels.querySelectorAll('[data-view]')) {
    const active = name === tab.dataset.view;
    tab.setAttribute('aria-pressed', String(active));
    byId(tab.dataset.view).hidden = !active;
  }
  els.levels.querySelector('.shell-modal-body').scrollTop = 0;
}
for (const tab of els.levels.querySelectorAll('[data-view]')) {
  tab.onclick = () => showSection(tab.dataset.view);
}

function renderMap() {
  els.levelList.replaceChildren();
  let total = 0;
  CHAPTERS.forEach((title, chapter) => {
    const heading = document.createElement('h3');
    heading.textContent = (chapter + 1) + ' · ' + title;
    els.levelList.append(heading);
    CHALLENGES.filter((_, i) => chapterOf(i) === chapter).forEach((level, i) => {
      const key = challengeKey(level);
      const best = storage.get(key + ':best', {});
      const saved = storage.get(key);
      const active = saved?.status === 'playing' && saved.moves > 0;
      const row = document.createElement('div');
      row.className = 'kl-level-row';
      const button = document.createElement('button');
      button.className = 'kl-level';
      button.setAttribute('aria-current', String(challenge === level));
      const mode = level.scoring === 'vegas' ? 'Vegas · ' : '';
      const stars = Math.max(0, Math.min(3, Number(best.stars) || 0));
      total += stars;
      const last = best.moves ? ' · Best ' + Number(best.moves) : '';
      button.innerHTML = `<span><strong>${chapter * 6 + i + 1}. ${level.name}</strong>
        <small>${mode}Draw ${level.drawCount} · Par ${level.par}${last}</small>
        <small>${active ? 'Resume · ' : ''}${goalLabel(level)}</small></span>
        <span aria-label="${stars} of 3 stars">${starLabel(stars)}</span>`;
      button.onclick = () => switchChallenge(level);
      row.append(button);
      if (active) {
        const retry = document.createElement('button');
        retry.className = 'kl-btn';
        retry.textContent = '↺';
        retry.setAttribute('aria-label', 'Retry ' + level.name);
        retry.onclick = () => switchChallenge(level, true);
        row.append(retry);
      }
      els.levelList.append(row);
    });
  });
  byId('stars').textContent = total + ' / ' + CHALLENGES.length * 3 + ' stars';
}

function renderClub() {
  const series = storage.get(seriesKey, { scores: [] });
  const count = series.scores.length;
  const playing = challenge?.series && game.status === 'playing';
  byId('number').value = storage.get(numberKey)?.seed || 1;
  byId('link').textContent = '';
  byId('ledger').textContent = (count === 5 ? 'Final' : 'Banked') + ' · ' + balance(series) +
    ' points · ' + count + '/5 hands' + (count ? ' (' + series.scores.join(', ') + ')' : '') +
    (series.game ? ' · Current hand ' + series.game.score : '');
  byId('bank').hidden = !playing;
  byId('bank').textContent = 'Bank ' + game.score + ' points';
  byId('series').textContent = series.game ? 'Resume hand' : count && count < 5 ? 'Next hand' : 'Start series';
  byId('series').onclick = () => {
    if (playing) return els.levels.close();
    switchChallenge(seriesLevel(count === 5 ? { scores: [] } : series));
  };
  const records = storage.getGameStats(GAME_ID).extra.byRules || {};
  const rows = ['standard1','standard3','vegas1','vegas3'].map((key) => {
    const r = records[key];
    return `<tr><td>${key.startsWith('vegas') ? 'Vegas' : 'Standard'} · ${key.at(-1)}</td>
      <td>${Number(r?.wins || 0)}/${Number(r?.played || 0)}</td>
      <td>${r?.time != null ? fmtTime(Number(r.time)) : '—'}</td><td>${Number(r?.moves) || '—'}</td></tr>`;
  });
  byId('records').innerHTML = `<h3>Free play</h3><table><thead><tr><th>Rules · draw</th><th>Wins / plays</th><th>Time</th><th>Moves</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table><p>Best time and fewest moves since this update. Earlier results remain in Stats.</p>`;
}

function closeHand() {
  const { series, hand } = challenge;
  challenge.series = settle(series, hand, game.score);
  storage.set(seriesKey, challenge.series);
}
byId('bank').onclick = () => {
  if (!challenge?.series || game.status !== 'playing' || !window.confirm('End this hand and bank ' + game.score + ' points?')) return;
  closeHand();
  game.status = 'banked';
  stopTimer();
  render();
  renderClub();
};

byId('number-form').onsubmit = (e) => {
  e.preventDefault();
  const seed = byId('number').valueAsNumber;
  if (!isNumber(seed)) return;
  openNumber(seed);
};

function openNumber(seed) {
  const previous = storage.get(numberKey);
  if (previous?.seed !== seed && previous?.game.status === 'playing' && previous.game.moves &&
      !window.confirm('Replace your previous numbered deal?')) {
    if (!game) switchChallenge(numbered(previous.seed));
    return;
  }
  switchChallenge(numbered(seed));
}
byId('copy').onclick = async () => {
  if (!byId('number-form').reportValidity()) return;
  const url = location.origin + location.pathname + '?deal=' + byId('number').valueAsNumber;
  try {
    await navigator.clipboard.writeText(url);
    byId('link').textContent = 'Link copied';
  } catch { byId('link').textContent = url; }
};
CHAPTERS.forEach((name, index) => {
  const button = document.createElement('button');
  button.className = 'kl-level';
  button.textContent = 'Try · ' + name;
  button.onclick = () => practice(byId('practice'), index);
  byId('lessons').append(button);
});
function openChallenges() {
  if (busy || drag || daily) return;
  clearHint();
  renderMap();
  renderClub();
  els.free.hidden = !challenge;
  els.levels.showModal();
  showSection(challenge?.series || challenge?.numbered ? 'extra' : 'map');
}

els.challenges.addEventListener('click', openChallenges);
els.free.addEventListener('click', () => switchChallenge(null));
els.restart.addEventListener('click', () => {
  if (busy || daily || drag || challenge?.series) return;
  if (game.moves && game.status === 'playing') {
    const loss = challenge ? '' : ' This attempt will count as a loss.';
    if (!window.confirm(`Restart this deal from the beginning?${loss}`)) return;
    if (!challenge) recordLoss();
  }
  closeOptions();
  setGame(new KlondikeGame(game));
  saveProgress(true);
  dealAnimation();
});

// ---------- Events ----------
els.stock.addEventListener('click', draw);
for (const slot of [...els.cols, ...els.found]) {
  slot.addEventListener('click', () => playSelection(slot));
  slot.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      playSelection(slot);
    }
  });
}
els.undo.addEventListener('click', () => undo());
els.redo.addEventListener('click', () => undo(true));
els.hint.addEventListener('click', showHint);
els.newBtn.addEventListener('click', () => {
  if (busy || drag) return;
  if (challenge) return switchChallenge(null);
  audio.play('uiClick');
  if (!daily && game.status === 'playing' && game.moves > 0 && !window.confirm('Deal a new game? This one will count as a loss.')) return;
  deal({ confirmGiveUp: true });
});
byId('next').addEventListener('click', () => {
  const next = route[route.indexOf(challenge) + 1];
  if (challenge?.par && next && game.status === 'won') switchChallenge(next);
});
els.again.addEventListener('click', () => {
  audio.play('uiClick');
  if (challenge) return openChallenges();
  deal();
});
els.drawSegs.forEach((b) => b.addEventListener('click', () => {
  if (busy || challenge || daily || drag) return;
  const n = Number(b.dataset.draw);
  if (n === game.drawCount) return;
  if (!daily && game.status === 'playing' && game.moves > 0 && !window.confirm(`Switch to Draw ${n}? This deal will count as a loss.`)) return;
  audio.play('uiClick');
  prefs.draw = n;
  deal();
}));
// ---------- Options ----------
function renderOptions() {
  els.choose.checked = chooseDestination;
  els.restart.hidden = Boolean(daily || challenge?.series);
  document.getElementById('kl-scoring-row').hidden = Boolean(challenge || daily);
  els.winnable.closest('.set-row').hidden = Boolean(challenge || daily);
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
  clearHint();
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
  if (busy || drag) return;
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
els.choose.addEventListener('change', () => {
  chooseDestination = storage.set('klondike:choose', els.choose.checked);
  audio.play('toggle');
});
els.automove.addEventListener('change', () => {
  prefs.autoMove = els.automove.checked;
  audio.play('toggle');
  if (prefs.autoMove && game && !busy) {
    closeOptions();
    autoMoveSafe(false);
  }
});
els.scoringSegs.forEach((b) => b.addEventListener('click', () => {
  if (daily || challenge || busy) return;
  const s = b.dataset.scoring;
  if (s === prefs.scoring) return;
  if (!daily && game.status === 'playing' && game.moves > 0 && !window.confirm(`Switch to ${s === 'vegas' ? 'Vegas' : 'Standard'} scoring? This deal will count as a loss.`)) return;
  audio.play('uiClick');
  prefs.scoring = s;
  renderOptions();
  closeOptions();
  deal();
}));
els.backSwatches.forEach((b) => b.addEventListener('click', () => {
  prefs.back = b.dataset.back;
  audio.play('toggle');
  renderOptions();
  renderHud();
}));

window.addEventListener('keydown', (e) => {
  if (busy || drag || els.levels.open || e.altKey) return;
  if (isHelpOpen() || document.querySelector('.shell-modal-backdrop.is-open')) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z' || k === 'y') {
      e.preventDefault();
      undo(e.shiftKey || k === 'y');
    }
    return;
  }
  if (k === 'escape' && selection) clearHint();
  else if (k === 'd') draw();
  else if (k === 'u') undo();
  else if (k === 'r') undo(true);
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
    if (drag) onPointerUp({ type: 'pointercancel', pointerId: drag.pointerId });
    applyGeometry();
    if (game) render({ animate: false, layoutOnly: true });
  }, 60);
};
window.addEventListener('layoutchange', relayout);
window.addEventListener('classic5in1:settings', relayout);
if (typeof ResizeObserver === 'function') new ResizeObserver(relayout).observe(els.table);

byId('solver').checked = storage.get('klondike:solver', true);
byId('solver').onchange = () => storage.set('klondike:solver', byId('solver').checked);
for (const name of ['face','felt']) {
  const control = byId(name);
  const target = name === 'felt' ? document.body : els.app;
  control.value = storage.get('klondike:' + name, control.value);
  target.dataset[name] = control.value;
  control.onchange = () => {
    target.dataset[name] = control.value;
    storage.set('klondike:' + name, control.value);
  };
}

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
  const seed = Number(new URL(location.href).searchParams.get('challenge'));
  const level = CHALLENGES.find((c) => c.seed === seed);
  const params = new URL(location.href).searchParams;
  const number = Number(params.get('deal'));
  const series = storage.get(seriesKey);
  if (params.has('series') && series && series.scores.length < 5) switchChallenge(seriesLevel(series));
  else if (isNumber(number)) openNumber(number);
  else if (level) switchChallenge(level);
  else resumeOrDeal();
}
