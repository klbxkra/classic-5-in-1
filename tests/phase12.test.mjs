import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, step, solved, walks, pushes, solve, trapped } from '../games/switchyard/engine.js';
import { rooms, dispatch } from '../games/switchyard/rooms.js';
import { storage } from '../shared/storage.js';
import { GAMES } from '../shared/catalogue.js';
import { buildContext, listAchievements, countUnlocked } from '../shared/achievements.js';

function replay(room,path) {
  let state=room.start;
  for (const c of path) {
    assert.ok(!solved(room,state));
    const next=step(room,state,c);
    assert.ok(next);
    assert.equal(next.pushes-state.pushes,Number(/[A-Z]/.test(c)));
    assert.equal(new Set(next.crates).size,room.bays.size);
    assert.ok(next.crates.every(i=>room.safe.has(i)));
    state=next;
  }
  assert.ok(solved(room,state));
  return state.pushes;
}

test('Switchyard has 40 distinct rooms with replayable minimum-push solutions',()=>{
  assert.equal(new Set(rooms.map(r=>r.rows.join(''))).size,40);
  for (const {rows,solution,par,name} of rooms) {
    const room=parse(rows);
    assert.ok(rows.every(row=>row.length===room.width && /^#.*#$/.test(row)));
    assert.ok(/^#+$/.test(rows[0]+rows.at(-1)));
    assert.equal(rows.join('').split('@').length,2);
    assert.equal(room.start.crates.length,room.bays.size);
    assert.equal(replay(room,solution),par,name);
    assert.equal(replay(room,solve(room,room.start,6000)),par,name);
  }
});

test('immobile crate groups are only traps when a crate is off its bay',()=>{
  for (const top of ['#-$$-#','#-**-#']) {
    const room=parse(['######','#@---#',top,'#-**-#','#-..-#','######']);
    assert.equal(trapped(room,room.start.crates),top.includes('$'));
  }
});

test('original daily dispatches stay stable and the extended schedule visits all 40 rooms in four orientations',()=>{
  const cycle=new Set();
  for (let day=1;day<=200;day++) {
    const {index,rows}=dispatch(day);
    if (day<=40) assert.equal(index,((day-1)*7+4)%20);
    else {
      cycle.add(index);
      assert.deepEqual(dispatch(day+160),{index,rows});
    }
    const lap=day<=40?Math.floor((day-1)/20):Math.floor((day-41)/40);
    let path=rooms[index].solution;
    if (lap&1) path=path.replace(/[udUD]/g,c=>({u:'d',d:'u',U:'D',D:'U'})[c]);
    if (lap&2) path=path.replace(/[lrLR]/g,c=>({l:'r',r:'l',L:'R',R:'L'})[c]);
    assert.equal(replay(parse(rows),path),rooms[index].par);
  }
  assert.equal(cycle.size,40);
});

test('walking routes never move crates, double pushes and walls block, traps differ from search limits',()=>{
  const r=parse(['#######','#@$$..#','#-----#','#######']);
  assert.equal(step(r,r.start,'R'),null);
  assert.equal(step(r,r.start,'U'),null);
  assert.ok(!walks(r,r.start).has(9));
  assert.deepEqual(pushes(r,r.start),[]);
  assert.equal(solve(r),null);
  const first=parse(rooms[0].rows);
  assert.equal(solve(first,first.start,0),undefined);
  for (const {route,dest} of pushes(first,first.start)) {
    let at=first.start;
    for (const c of route) at=step(first,at,c);
    assert.equal(at.pushes,1);
    assert.deepEqual(at.crates,[dest]);
    if (!first.safe.has(dest)) assert.equal(solve(first,at),null);
  }
});

test('read-only storage preserves existing records and exposes failed writes in the current tab',()=>{
  let full=true,writes=0;
  const data=new Map([['classic5in1:existing','17']]);
  globalThis.window={localStorage:{
    getItem:k=>data.get(k)??null,
    setItem(k,v){ writes++; if(full) throw Error('Full'); data.set(k,v); }
  }};
  try {
    assert.equal(storage.get('existing'),17);
    assert.equal(writes,0);
    storage.set('existing',18);
    assert.equal(storage.get('existing'),18);
    full=false;
    storage.set('existing',19);
    data.set('classic5in1:existing','20');
    assert.equal(storage.get('existing'),20);
    Object.defineProperty(window,'localStorage',{get(){throw Error('Disabled');}});
    storage.set('blocked',23);
    assert.equal(storage.get('blocked'),23);
  } finally { delete globalThis.window; }
});

test('one achievement snapshot reads each game record once and tallying is read-only',()=>{
  let reads=0;
  globalThis.window={localStorage:{getItem(){reads++;return null;}}};
  try {
    const ctx=buildContext();
    const awards=listAchievements(ctx);
    for (const game of GAMES) assert.ok(countUnlocked(game.id,awards).total>=6);
    assert.equal(reads,2*GAMES.length+2);
  } finally { delete globalThis.window; }
});
