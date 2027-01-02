import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, move, plan, solve, capacity, won, tour, tourStars } from '../games/freecell/engine.js';
import { route, challengeGame, firstHome } from '../games/klondike/challenges.js';
import { KlondikeGame } from '../games/klondike/engine.js';

test('All 24 Cell tour pars are attainable with legal single-card transfers', () => {
  assert.equal(new Set(tour.map(t=>t.seed)).size,24);
  for (const level of tour) {
    let board=deal(level.seed,level.cells);
    const moves=solve(board);
    assert.ok(moves?.length,level.seed);
    assert.equal(tourStars(level,moves.length,false),3);
    assert.equal(tourStars(level,moves.length,true),2);
    assert.equal(tourStars(level,level.par+1,true),1);
    assert.equal(capacity(board),level.cells+1);
    for (let i=8+level.cells;i<12;i++) assert.equal(move(board,0,i),null);
    for (const action of moves) {
      const next=move(board,...action);
      for (const step of plan(board,...action)) {
        board=move(board,...step);
        assert.ok(board);
      }
      assert.deepEqual(board,next);
    }
    assert.equal(won(board),true);
    assert.equal(board.filter(p=>p===null).length,4-level.cells);
  }
});

test('Klondike challenge counters rewind, persist, and default safely on legacy saves', () => {
  assert.equal(new Set(route).size,36);
  const g=challengeGame(route.find(l=>l.home));
  g.foundations[0].push(0);
  while (g.stock.length) g.draw();
  assert.equal(g.challengeStats.draws,8);
  g.draw();
  assert.equal(firstHome(g),1);
  g.undo();
  assert.equal(g.challengeStats.home,0);
  const saved=g.toJSON();
  const resumed=KlondikeGame.fromJSON(saved);
  resumed.redo();
  assert.deepEqual(resumed.challengeStats,{home:1,run:0,draws:8});
  resumed.draw();
  assert.equal(resumed.challengeStats.draws,9);
  assert.equal(saved.challengeStats.draws,8);
  delete saved.challengeStats;
  assert.equal(KlondikeGame.fromJSON(saved).challengeStats.draws,0);
});
