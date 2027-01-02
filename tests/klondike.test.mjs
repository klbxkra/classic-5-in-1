import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KlondikeGame,
  shuffledDeck,
  solveDeal,
  solvePosition,
  tacticalHint,
  replayPath,
  winnableDeck,
  fitsTableau,
  fitsFoundation,
  rankOf,
  suitOf,
} from '../games/klondike/engine.js';
import { mulberry32, dailyRng } from '../shared/daily.js';
import { CHALLENGES, challengeGame, starsFor } from '../games/klondike/challenges.js';
import { updateRecords, settle, balance } from '../games/klondike/club.js';
import { search } from '../games/klondike/search.js';

test('banking is idempotent across a reload and stops after five hands', () => {
  let series = { scores: [] };
  for (let i = 0; i < 5; i++) {
    series = settle({ ...series, game: {} }, i, i * 10 - 52);
    assert.equal(series.game, null);
    series = JSON.parse(JSON.stringify(series));
    assert.equal(settle(series, i, 208), series);
  }
  assert.equal(balance(series), -160);
  assert.equal(settle(series, 5, 208), series);
});

test('free-play attempts and best times stay within each rule combination', () => {
  let records;
  for (const scoring of ['standard','vegas']) {
    for (const drawCount of [1,3]) {
      const game = { scoring, drawCount, moves: 102, elapsed: 90 };
      records = updateRecords(records, game, true);
      records = updateRecords(records, { ...game, moves: 105, elapsed: 84 }, true);
      records = updateRecords(records, { ...game, moves: 20 }, false);
      assert.deepEqual(records[scoring + drawCount], { played: 3, wins: 2, moves: 102, time: 84 });
    }
  }
  assert.equal(Object.keys(records).length, 4);
});

test('player-view hints ignore hidden tableau cards and stock order', () => {
  for (const level of CHALLENGES) {
    const game = challengeGame(level);
    const hint = tacticalHint(game, {visibleOnly:true});
    game.stock.reverse();
    for (const c of game.tableau.flat()) {
      if (!c.up) Object.defineProperty(c, 'id', {get() { assert.fail('hidden card read'); }});
    }
    assert.deepEqual(tacticalHint(game, {visibleOnly:true}), hint);
  }
});

const card = (rank, suit) => suit * 13 + rank - 1; // suit 0 ♠, 1 ♥, 2 ♦, 3 ♣

test('all 36 challenges have distinct, replayable three-star solutions', () => {
  assert.equal(new Set(CHALLENGES.map((c) => c.seed)).size, 36);
  for (const level of CHALLENGES) {
    const game = challengeGame(level);
    const result = solvePosition(game);
    assert.equal(starsFor(game, level), 0);
    assert.ok(result.solved, level.name);
    assert.ok(replayPath(game, result.path));
    assert.equal(starsFor(game, level), 3, level.name);
    game.hints++;
    if (level.run) game.challengeStats.run = level.run - 1;
    if (level.draws) game.challengeStats.draws = level.draws + 1;
    if (level.home) game.challengeStats.home = level.home - 1;
    if (level.flips) game.firstFlips = level.flips - 1;
    if (level.passes) game.passes = level.passes;
    assert.equal(starsFor(game, level), 2);
    game.moves = level.par + 1;
    assert.equal(starsFor(game, level), 1);
    game.hints = 0;
    game.undos = 1;
    assert.equal(starsFor(game, level), 1);
    assert.equal(game.undo().ok, false);
    assert.equal(game.redo().ok, false);
  }
});

test('a hint can find a win from a position partway through a deal without changing it', () => {
  const g = challengeGame(CHALLENGES[0]);
  const steps = solvePosition(g).path;
  replayPath(g, steps.slice(0, 20));
  const state = JSON.stringify(g);
  const result = solvePosition(g);
  assert.deepEqual(search({ position: g.toJSON({ history: false }) }), result.path[0]);
  assert.equal(JSON.stringify(g), state);
  assert.ok(replayPath(g, result.path));
});

test('the background deal generator preserves the shared daily sequence', () => {
  const date = '2026-12-06';
  const daily = winnableDeck(dailyRng('klondike', date), 1, { budget: 25000, maxTries: 60 });
  assert.deepEqual(search({ date, drawCount: 1, scoring: 'standard' }), daily.deck);
});

test('recycles, undo and redo survive a reload with correct order, fan, score and counters', () => {
  for (const drawCount of [1, 3]) {
    const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(116)), drawCount });
    g.score = 130;
    while (g.stock.length) g.draw();
    const before = g.snapshot();
    assert.equal(g.draw().recycled, true);
    const recycled = g.snapshot();
    const moves = g.moves;
    assert.equal(g.score, drawCount === 1 ? 30 : 110);
    assert.ok(g.undo().ok);
    assert.equal(g.snapshot(), before);
    const loaded = KlondikeGame.fromJSON(JSON.parse(JSON.stringify(g)));
    assert.ok(loaded.redo().ok);
    assert.equal(loaded.snapshot(), recycled);
    loaded.undo();
    loaded.undo();
    assert.equal(loaded.moves, moves + 4);
    assert.equal(loaded.undos, 3);
    loaded.draw();
    assert.equal(loaded.redo().ok, false);
    assert.equal(loaded.snapshot(), before);
  }
});

test('history is bounded, grouped with safe moves, and optional for older saves', () => {
  const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(42)) });
  for (let i = 0; i < 340; i++) g.draw();
  assert.equal(g.history.length, 300);
  const before = g.snapshot();
  g.draw();
  while (g.safeFoundationMove()) g.move(g.safeFoundationMove(), { pile: 'foundation' }, { auto: true });
  const after = g.snapshot();
  g.undo();
  assert.equal(g.snapshot(), before);
  g.redo();
  assert.equal(g.snapshot(), after);
  assert.equal(KlondikeGame.fromJSON(g.toJSON({ history: false })).undo().ok, false);
});

test('Draw 3 hints skip buried cards, respect Vegas and include the last short packet', () => {
  const g = new KlondikeGame({ drawCount: 3 });
  g.tableau = Array.from({ length: 7 }, () => []);
  g.stock = [7, 6, 0];
  assert.equal(g.hasMoves(), false, 'ace covered on every pass');
  g.stock.unshift(13);
  assert.deepEqual(tacticalHint(g), { draw: true });
  g.draw();
  g.draw();
  assert.equal(tacticalHint(g).dest.pile, 'foundation');
  g.waste = [9, 8, 0, 7];
  assert.deepEqual(tacticalHint(g), { draw: true }, 'recycle to expose an ace');
  g.scoring = 'vegas';
  g.passes = 2;
  assert.equal(g.hasMoves(), false);
  g.tableau[0] = [{ id: 26, up: true }];
  assert.ok(g.hasMoves(), 'a single tableau move counts even without a draw');
  assert.equal(g.canMove({ pile: 'tableau', index: 0 }, { pile: 'foundation', index: 1 }), false);
});

test('a deal has 28 tableau cards (one face up per column) and 24 in the stock', () => {
  const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(1)) });
  assert.deepEqual(g.tableau.map((c) => c.length), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(g.tableau.every((col) => col.filter((c) => c.up).length === 1 && col[col.length - 1].up));
  assert.equal(g.stock.length, 24);
  const all = [...g.stock, ...g.tableau.flat().map((c) => c.id)];
  assert.equal(new Set(all).size, 52);
});

test('building rules: alternate colours down, Kings into empty columns, foundations by suit', () => {
  assert.ok(fitsTableau(card(9, 1), [{ id: card(10, 0), up: true }]), 'red 9 on black 10');
  assert.ok(!fitsTableau(card(9, 3), [{ id: card(10, 0), up: true }]), 'black on black');
  assert.ok(!fitsTableau(card(8, 1), [{ id: card(10, 0), up: true }]), 'must be one lower');
  assert.ok(!fitsTableau(card(9, 1), [{ id: card(10, 0), up: false }]), 'not on a face-down card');
  assert.ok(fitsTableau(card(13, 2), []), 'King into an empty column');
  assert.ok(!fitsTableau(card(12, 2), []));
  assert.ok(fitsFoundation(card(1, 2), []));
  assert.ok(fitsFoundation(card(2, 2), [card(1, 2)]));
  assert.ok(!fitsFoundation(card(2, 1), [card(1, 2)]), 'same suit only');
});

test('drawing one or three cards, then turning the deck over', () => {
  const g1 = new KlondikeGame({ deck: shuffledDeck(mulberry32(2)), drawCount: 1 });
  g1.draw();
  assert.equal(g1.waste.length, 1);
  const g3 = new KlondikeGame({ deck: shuffledDeck(mulberry32(2)), drawCount: 3 });
  for (let i = 0; i < 8; i++) g3.draw();
  assert.equal(g3.stock.length, 0);
  assert.equal(g3.waste.length, 24);
  const order = g3.waste.slice();
  g3.score = 50;
  const res = g3.draw();
  assert.equal(res.recycled, true);
  assert.equal(g3.score, 30, 'Draw 3 costs 20 per pass');
  assert.equal(g3.passes, 1);
  g3.draw();
  assert.deepEqual(g3.waste, order.slice(0, 3), 'the deck comes round in the same order');
});

test('moves score, turn the next card, and undo puts everything back', () => {
  // Find a deal with a column-to-column move available on the first turn
  for (let s = 1; s < 400; s++) {
    const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(s)) });
    for (let i = 1; i < 7; i++) {
      for (let j = 0; j < 7; j++) {
        const src = { pile: 'tableau', index: i };
        const dest = { pile: 'tableau', index: j };
        if (!g.canMove(src, dest)) continue;
        const before = JSON.stringify(g.toJSON().tableau);
        const res = g.move(src, dest);
        assert.equal(res.ok, true);
        assert.equal(res.flipped, true);
        assert.equal(g.score, 5, 'turning a card scores 5');
        assert.equal(g.tableau[i].length, i);
        assert.ok(g.tableau[i][i - 1].up);
        g.undo();
        assert.equal(JSON.stringify(g.toJSON().tableau), before);
        assert.equal(g.score, 0);
        assert.equal(g.undos, 1);
        return;
      }
    }
  }
  assert.fail('no deal with an opening move found');
});

test('only proper runs can be picked up', () => {
  const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(3)) });
  g.tableau[0] = [
    { id: card(9, 0), up: true },
    { id: card(8, 1), up: true },
    { id: card(7, 3), up: true },
  ];
  assert.equal(g.cardsAt({ pile: 'tableau', index: 0, card: 0 }).length, 3);
  g.tableau[0][2] = { id: card(7, 2), up: true }; // red on red breaks the run
  assert.equal(g.cardsAt({ pile: 'tableau', index: 0, card: 0 }).length, 0);
  assert.equal(g.cardsAt({ pile: 'tableau', index: 0, card: 2 }).length, 1);
});

test('the solver only claims wins it can actually play out', () => {
  let solved = 0;
  for (const drawCount of [1, 3]) {
    for (let s = 0; s < 25; s++) {
      const deck = shuffledDeck(mulberry32(7000 + s));
      const r = solveDeal(deck, drawCount, { budget: 25000, trace: true });
      if (!r.solved) continue;
      solved++;
      const g = new KlondikeGame({ deck, drawCount });
      assert.equal(replayPath(g, r.path), true, `deal ${s} (draw ${drawCount}) replays to a win`);
      assert.equal(g.foundations.every((f) => f.length === 13 && f.every((id, i) => rankOf(id) === i + 1 && suitOf(id) === suitOf(f[0]))), true);
    }
  }
  assert.ok(solved >= 25, `most deals are provably winnable (got ${solved}/50)`);
});

test('the daily deal is the same for everyone and is winnable', () => {
  const a = winnableDeck(dailyRng('klondike', '2026-12-04'), 1, { budget: 25000, maxTries: 60 });
  const b = winnableDeck(dailyRng('klondike', '2026-12-04'), 1, { budget: 25000, maxTries: 60 });
  assert.deepEqual(a.deck, b.deck);
  assert.equal(a.proven, true);
  const c = winnableDeck(dailyRng('klondike', '2026-12-05'), 1, { budget: 25000, maxTries: 60 });
  assert.notDeepEqual(a.deck, c.deck);
});

test('auto-finish, win bonus and saved games', () => {
  const deck = shuffledDeck(mulberry32(42));
  const r = solveDeal(deck, 1, { budget: 60000, trace: true });
  assert.equal(r.solved, true);
  const g = new KlondikeGame({ deck, drawCount: 1 });
  g.elapsed = 100;
  assert.equal(replayPath(g, r.path), true);
  assert.equal(g.status, 'won');
  assert.ok(g.score >= 7000, 'time bonus of 700,000 / 100 s added');

  const h = new KlondikeGame({ deck: shuffledDeck(mulberry32(5)), drawCount: 3 });
  h.draw();
  h.elapsed = 12;
  const back = KlondikeGame.fromJSON(JSON.parse(JSON.stringify(h.toJSON())));
  assert.deepEqual(back.toJSON(), h.toJSON());
});

test('Draw 3 fans only the cards from the last draw, and undo brings the fan back', () => {
  const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(5)), drawCount: 3 });
  g.draw();
  assert.equal(g.fan, 3);
  // Make the top waste card playable, then play it: the fan shrinks to the two left
  g.tableau[0] = [];
  const top = g.waste[g.waste.length - 1];
  g.waste[g.waste.length - 1] = card(13, suitOf(top));
  assert.ok(g.move({ pile: 'waste' }, { pile: 'tableau', index: 0 }).ok);
  assert.equal(g.fan, 2);
  g.undo();
  assert.equal(g.fan, 3);
  g.draw();
  assert.equal(g.fan, 3);
  // Saved games keep the fan
  assert.equal(KlondikeGame.fromJSON(JSON.parse(JSON.stringify(g.toJSON()))).fan, 3);
  // Turning the deck over leaves nothing fanned
  while (g.stock.length) g.draw();
  g.draw();
  assert.equal(g.fan, 0);
});

test('Vegas scoring: the deal costs 52, foundations pay 5, and the deck goes round a limited number of times', () => {
  const g1 = new KlondikeGame({ deck: shuffledDeck(mulberry32(3)), drawCount: 1, scoring: 'vegas' });
  assert.equal(g1.score, -52);
  assert.equal(g1.maxPasses, 0);
  for (let i = 0; i < 24; i++) g1.draw();
  assert.equal(g1.canDraw(), false, 'Draw 1 Vegas: one time through');
  const g3 = new KlondikeGame({ deck: shuffledDeck(mulberry32(3)), drawCount: 3, scoring: 'vegas' });
  assert.equal(g3.maxPasses, 2);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < 8; i++) g3.draw();
    if (pass < 2) {
      assert.ok(g3.canDraw());
      g3.draw();
    }
  }
  assert.equal(g3.canDraw(), false, 'Draw 3 Vegas: three times through');
  assert.equal(g3.score, -52, 'no recycle penalty in Vegas');
  const saved = KlondikeGame.fromJSON(JSON.parse(JSON.stringify(g3.toJSON())));
  assert.equal(saved.scoring, 'vegas');
  assert.equal(saved.canDraw(), false);

  for (let s = 1; s < 3000; s++) {
    const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(s)), scoring: 'vegas' });
    const i = g.tableau.findIndex((col) => rankOf(col[col.length - 1].id ?? col[col.length - 1]) === 1);
    if (i < 0) continue;
    assert.equal(g.move({ pile: 'tableau', index: i }, { pile: 'foundation' }).ok, true);
    assert.equal(g.score, -47, 'a card to a foundation pays 5; turning a card pays nothing');
    return;
  }
  assert.fail('no deal with an Ace showing');
});

test('automatic moves undo together with the move that set them off', () => {
  for (let s = 1; s < 5000; s++) {
    const g = new KlondikeGame({ deck: shuffledDeck(mulberry32(s)) });
    const ace = g.tableau.findIndex((col) => rankOf(col[col.length - 1].id ?? col[col.length - 1]) === 1);
    if (ace < 0) continue;
    let move = null;
    for (let i = 1; i < 7 && !move; i++) {
      if (i === ace) continue;
      for (let j = 0; j < 7; j++) {
        if (j !== ace && g.canMove({ pile: 'tableau', index: i }, { pile: 'tableau', index: j })) {
          move = [i, j];
          break;
        }
      }
    }
    if (!move) continue;
    const before = JSON.stringify(g.toJSON());
    g.move({ pile: 'tableau', index: move[0] }, { pile: 'tableau', index: move[1] });
    assert.equal(g.move({ pile: 'tableau', index: ace }, { pile: 'foundation' }, { auto: true }).ok, true);
    g.undo();
    const after = g.toJSON();
    const b = JSON.parse(before);
    assert.deepEqual(after.tableau, b.tableau);
    assert.deepEqual(after.foundations, b.foundations);
    assert.equal(g.undos, 1);
    return;
  }
  assert.fail('no suitable deal found');
});
