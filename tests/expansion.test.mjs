import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../shared/daily.js';
import { fitsTableau } from '../games/klondike/engine.js';
import { resumable } from '../shared/catalogue.js';
import { deal, solve, dailyDeal, won, move, plan, capacity, legal } from '../games/freecell/engine.js';
import { clue, gallery, countPictures } from '../games/pixel-picnic/engine.js';
import { SudokuGame, generatePuzzle, nextStep } from '../games/sudoku/engine.js';
import { MinesweeperEngine } from '../games/minesweeper/engine.js';
import { deduction } from '../games/minesweeper/solver.js';
import { FiveGuessGame } from '../games/five-guess/engine.js';
import { HangmanEngine } from '../games/hangman/engine.js';
import { createGame, solvePhrase, nextRound, guessLetter, episodePhrase, episodes } from '../games/penguin-plunge/engine.js';
import * as words from '../games/word-twister/engine.js';

test('Only kings can fill an empty Klondike column, while FreeCell accepts any rank',()=>{
  const piles=Array.from({length:16},()=>[]);
  for (let card=0;card<52;card++) {
    piles[0]=[card];
    assert.equal(fitsTableau(card,[]),card%13===12);
    assert.equal(legal(piles,0,1),true);
  }
});

test('FreeCell dailies replay all the way home with legal single-card transfers',()=>{
  let groups=0;
  for (let i=0;i<50;i++) {
    const seed=i ? dailyDeal(mulberry32(i)) : 1;
    assert.equal(seed,i ? dailyDeal(mulberry32(i)) : 1);
    let p=deal(seed);
    assert.deepEqual(p.slice(0,8).map(col=>col.length),[7,7,7,7,6,6,6,6]);
    assert.equal(new Set(p.flat()).size,52);
    const path=solve(p,260);
    assert.ok(path);
    for (const action of path) {
      if (action[2]>1) groups++;
      let singles=p;
      for (const step of plan(p,...action)) {
        assert.ok(legal(singles,...step));
        singles=move(singles,...step);
      }
      p=move(p,...action);
      assert.deepEqual(singles,p);
    }
    assert.ok(won(p));
  }
  assert.ok(groups>0);
});

test('an empty destination does not double the available workspace',()=>{
  const p=[[6,18,4],[20],[10],[22],[9],[31],[28],[],[11],[15],[23],[],[],[],[],[]];
  assert.equal(capacity(p,7),2);
  assert.equal(capacity(p,1),4);
  assert.equal(legal(p,0,7,3),false);
  assert.equal(legal(p,0,1,3),true);
  assert.deepEqual(plan(p,0,1,3).reduce((s,a)=>move(s,...a),p),move(p,0,1,3));
  assert.equal(legal(p,0,8),false);
  assert.equal(legal(p,0,12),false);
});

test('each original Pixel Picnic clue grid admits exactly one picture',()=>{
  assert.equal(clue('0000'),'0');
  assert.equal(clue('1101011'),'2 1 2');
  assert.equal(gallery.length,12);
  for (const p of gallery) {
    assert.equal(p.picture.length,p.size*p.size);
    assert.equal(countPictures(p),1,p.name);
  }
  assert.equal(countPictures({size:2,rows:['1','1'],cols:['1','1']}),2);
});

test('saved notes, redo and old Sudoku saves round-trip without answer-dependent erasing',()=>{
  const g=new SudokuGame(generatePuzzle('medium',mulberry32(14)));
  const i=g.values.indexOf(0);
  const d=g.solution[i]===1?2:1;
  const other=g.values.findIndex((v,j)=>!v && j!==i && Math.floor(j/9)===Math.floor(i/9));
  assert.ok(other>=0);
  g.toggleNote(other,d);
  g.setValue(i,d,{useAllValues:true});
  assert.equal(g.notes[other],0);
  g.undo();
  const restored=SudokuGame.fromJSON(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(restored.noteDigits(other),[d]);
  restored.redo();
  assert.equal(restored.notes[other],0);
  assert.equal(restored.mistakes,1);
  restored.undo();
  restored.autoNotes();
  assert.equal(restored.redo().ok,false);
  const old=g.toJSON();
  delete old.history;
  delete old.future;
  assert.deepEqual(SudokuGame.fromJSON(old).notes,g.notes);
});

test('every logical Sudoku entry follows from the supplied entries',()=>{
  for (const difficulty of ['easy','medium','hard','expert']) {
    const g=new SudokuGame(generatePuzzle(difficulty,mulberry32(100)));
    for (let i=0;i<81 && g.status==='playing';i++) {
      const step=nextStep(g.values);
      if (!step && difficulty==='expert') break;
      assert.ok(step && step.unit.includes(step.i));
      assert.ok(g.setValue(step.i,step.d).correct);
    }
    if (difficulty!=='expert') assert.equal(g.status,'won');
  }
});

test('Minesweeper suggestions cannot inspect covered mines or covered numbers',()=>{
  const g=new MinesweeperEngine();
  g.setMines([[0,0],[3,3]]);
  g.reveal(1,1);
  for (const c of g.grid.flat()) if (!c.isRevealed) {
    for (const key of ['isMine','adjacentMines']) Object.defineProperty(c,key,{get(){assert.fail(key);}});
  }
  assert.equal(deduction(g),null);
  g.getCell(0,0).isFlagged=true;
  const tip=deduction(g);
  assert.equal(tip.mine,false);
  assert.equal(tip.clues[0],g.getCell(1,1));
  assert.notEqual(tip.target,g.getCell(0,0));
});

test('Strict replays old feedback including surplus letters and preserves the released Hard rules',()=>{
  const g=new FiveGuessGame({answer:'PLANT',strict:true});
  assert.ok(g.guess('APPLE').ok);
  assert.match(g.review()[0],/exactly 1/);
  assert.equal(g.guess('APPLE').ok,false);
  assert.equal(g.guesses.length,1);
  const restored=FiveGuessGame.fromJSON(g.toJSON());
  assert.equal(restored.strict,true);
  assert.equal(restored.guess('PLANT').status,'won');
  assert.doesNotMatch(restored.shareGrid(),/[A-Z]/);
  const old=new FiveGuessGame({answer:'PLANT',hardMode:true});
  assert.equal(old.strict,false);
});

test('Hangman whole-word bets charge only distinct misses and cannot rescore wins',()=>{
  const g=new HangmanEngine();
  g.startTwoPlayerRound('SEA OTTER');
  assert.equal(g.bet('').accepted,false);
  g.bet('ocean');
  g.bet('OCEAN');
  assert.equal(g.strikes,2);
  assert.equal(g.bet('sea otter').status,'won');
  assert.equal(g.bet('sea otter').accepted,false);
  g.startTwoPlayerRound('BOAT');
  for(const word of ['one','two','three']) g.bet(word);
  assert.equal(g.status,'lost');
});

test('Penguin episode finale limits letter picks and still permits solving',()=>{
  for (const name of Object.keys(episodes)) {
    let state={...createGame({fixedPhrase:episodePhrase(name,1)}),episode:name,totalRounds:5};
    for (let round=1;round<=4;round++) {
      state=nextRound(solvePhrase(state,state.currentPhrase.phrase).state);
      assert.equal(state.currentPhrase.phrase,episodes[name][round]);
    }
    for (const c of 'ABC') state=guessLetter(state,c).state;
    assert.equal(guessLetter(state,'D').result.valid,false);
    assert.equal(solvePhrase(state,'').state,state);
    assert.equal(solvePhrase(state,state.currentPhrase.phrase).state.status,'arcade_won');
  }
});

test('last-second Twister completion resolves once in either order',()=>{
  const g=words.createGame({mode:'classic-timed',fixedRack:'AGREES'});
  g.timeLeft=1;
  const typed=[...'GREASE'].reduce(words.pickLetter,g);
  const expired=words.tickTimer(typed);
  assert.equal(words.submitGuess(expired).result.accepted,false);
  const cleared=words.tickTimer(words.submitGuess(typed).state);
  assert.equal(cleared.roundsCleared,1);
  assert.equal(words.tickTimer(cleared).roundsCleared,1);
});

test('Continue playing excludes daily and finished saves and orders active saves by recency',()=>{
  const saves={'sudoku:current':{status:'playing',puzzle:'0',values:'0',notes:[1],elapsed:120,difficulty:'hard'},
    'five-guess:current':{status:'won',guesses:['PLANT']},'freecell:daily':{actions:[[0,8]]},
    'pixel-picnic:current':{id:1,moves:3,updated:5},'penguin-plunge:current':{round:2,status:'round_won',updated:2}};
  assert.deepEqual(resumable({get:key=>saves[key]}).map(g=>g.id),['pixel-picnic','penguin-plunge','sudoku']);
});
