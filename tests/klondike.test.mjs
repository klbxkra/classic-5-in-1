import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KlondikeGame,
  shuffledDeck,
  solveDeal,
  replayPath,
  winnableDeck,
  fitsTableau,
  fitsFoundation,
  rankOf,
  suitOf,
} from '../games/klondike/engine.js';
import { mulberry32, dailyRng } from '../shared/daily.js';

const card = (rank, suit) => suit * 13 + rank - 1; // suit 0 ♠, 1 ♥, 2 ♦, 3 ♣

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
