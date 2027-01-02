import { chase } from './prism-pilot.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  R, STEP, stepFrame, WIDTH, HEIGHT, BW, BH, PADDLE_Y, arenas, dailyRoute, brickContact,
  createRun, advance, tick, paddleWidth, snapshot, restore, ended
} from '../games/prism-break/engine.js';

const playing=options=>{
  const g=createRun(options);
  advance(g);
  return g;
};

test('all twenty maps fit the court, use distinct formations and keep power markers in single-ball mode',()=>{
  assert.equal(arenas.length,20);
  assert.equal(new Set(arenas.map(a=>a.rows.join(''))).size,20);
  for (const [arena,{rows}] of arenas.entries()) {
    assert.ok(rows.length<=9 && rows.every(row=>/^[.123XSGWP]{9}$/.test(row)));
    const g=createRun({mode:'practice',arena,multi:false});
    assert.ok(g.bricks.every(b=>b.x>0 && b.x+BW<WIDTH && b.y+BH<300 && b.kind!=='S'));
    assert.ok(g.bricks.some(b=>b.kind==='W'));
    assert.equal(g.bricks.some(b=>b.kind==='P'),arena>=10);
    assert.equal(g.remaining,g.bricks.length);
  }
  for (let i=0;i<100;i++) {
    const [a,b,c]=dailyRoute(i);
    assert.ok(a<3 && b>=3 && b<6 && c>=6 && c<10);
    const g=createRun({mode:'daily',seed:i,multi:false});
    assert.equal(g.multi,true);
    assert.deepEqual(g,createRun({mode:'daily',seed:i}));
  }
});

test('swept circle detects a whole brick crossed in one tick, rounded corners and near misses',()=>{
  const brick={x:100,y:100};
  const face=brickContact({x:116,y:60,vx:0,vy:15000},brick,STEP);
  assert.deepEqual(face,{t:34/15000,nx:0,ny:-1});
  const corner=brickContact({x:70,y:70,vx:7000,vy:7000},brick,STEP);
  assert.ok(Math.abs(corner.nx+Math.SQRT1_2)<1e-6 && Math.abs(corner.ny+Math.SQRT1_2)<1e-6);
  assert.equal(brickContact({x:94.1,y:90,vx:0,vy:960},brick,STEP),null);
  const g=playing();
  g.balls=[{x:118,y:165,vx:0,vy:-14000}];
  g.speed=14000;
  g.bricks=[{...brick,hp:2},{x:300,y:100,hp:1}];
  g.remaining=2;
  tick(g);
  assert.equal(g.bricks[0].hp,1);
  assert.ok(g.balls[0].vy>0);
  assert.equal(g.score,35);
});

test('paddle impact steers left and right, handles high speeds and cannot rescue a ball below it',()=>{
  for(const offset of [-40,0,40]) {
    const g=playing();
    g.balls=[{x:g.paddle+offset,y:PADDLE_Y-20,vx:0,vy:10000}];
    tick(g);
    const b=g.balls[0];
    assert.ok(b.vy<0 && b.y<PADDLE_Y-R);
    if(offset) assert.equal(Math.sign(b.vx),Math.sign(offset));
    else assert.ok(Math.abs(b.vx)<35);
  }
  const g=playing();
  g.balls=[{x:g.paddle,y:PADDLE_Y+1,vx:0,vy:10000}];
  tick(g);
  assert.equal(g.phase,'ready');
  assert.equal(g.lives,2);
});

test('a burst chips each neighbour once and resolving the last layer pays exactly one clear bonus',()=>{
  const g=playing();
  const tile=(col,kind,hp)=>({x:100+46*col,y:100,row:0,col,kind,hp});
  g.bricks=[tile(0,'',1),tile(1,'X',1),tile(2,'',2)];
  g.remaining=3;
  g.balls=[{x:165,y:128,vy:-360,vx:0}];
  tick(g);
  assert.deepEqual(g.bricks.map(b=>b.hp),[0,0,1]);
  assert.equal(g.score,235);
  g.balls=[{x:205,y:128,vy:-360,vx:0}];
  tick(g);
  assert.equal(g.phase,'cleared');
  assert.equal(g.score,235+200+950);
  const saved=g.score;
  tick(g);
  assert.equal(g.score,saved);
  advance(g);
  assert.equal(g.stage,1);
  assert.equal(g.phase,'ready');
  assert.equal(g.lives,3);
});

test('guard absorbs one miss, widening expires and split balls share a single life',()=>{
  const g=playing();
  g.drops=['S','G','W','S'].map(kind=>({kind,x:g.paddle,y:PADDLE_Y-5}));
  tick(g);
  assert.equal(g.balls.length,3);
  assert.equal(g.splits,1);
  assert.equal(g.shield,true);
  assert.equal(paddleWidth(g),132);
  g.wide=STEP;
  const miss=y=>({x:30,y,vx:0,vy:400});
  g.balls[0]=miss(HEIGHT-24);
  tick(g);
  assert.equal(g.shield,false);
  assert.ok(g.balls[0].vy<0);
  assert.equal(paddleWidth(g),96);
  g.balls[0]=miss(HEIGHT+R-1);
  tick(g);
  assert.equal(g.lives,3);
  g.balls=[miss(HEIGHT+R-1),miss(HEIGHT+R-1)];
  tick(g);
  assert.equal(g.phase,'ready');
  assert.equal(g.lives,2);
  for(let i=0;i<2;i++) {
    advance(g);
    g.balls=[miss(HEIGHT+R-1)];
    tick(g);
  }
  assert.equal(g.phase,'lost');
  advance(g);
  assert.equal(g.phase,'lost');
});

test('checkpoints resume deterministically, reject corrupt state and never cross daily boundaries',()=>{
  const g=playing({mode:'daily',seed:1324});
  g.drops.push({kind:'S',x:g.paddle,y:PADDLE_Y});
  for(let i=0;i<210;i++) tick(g);
  const data=JSON.parse(JSON.stringify(snapshot(g)));
  const copy=restore(data,'daily',1324);
  assert.deepEqual(copy,g);
  assert.equal(restore(data,'campaign'),null);
  assert.equal(restore(data,'daily',1325),null);
  for (const patch of [{hp:[]},{stage:-1},{phase:'won'},{lives:0},{balls:[null]},{paddle:Infinity}]) {
    assert.equal(restore({...data,...patch},'daily',1324),null);
  }
  for(let i=0;i<1100;i++) {
    const x=215+125*Math.cos(i/70);
    tick(g,x);
    tick(copy,x);
  }
  assert.deepEqual(copy,g);
});

// A bounded-speed paddle follows the nearest descending ball. The same input
// policy plays every stage without editing the board or granting extra lives.
function play(options) {
  const g=createRun(options);
  let last=0;
  while (!ended(g) && g.ticks<180000) {
    if(g.phase!=='playing') {advance(g);continue;}
    tick(g,chase(g),kind=>{if(kind==='hit') last=g.ticks;});
    if (g.ticks-last>8000) assert.fail('Stalled on arena '+g.stage);
    for(const b of g.balls) {
      if (!(b.x>=R-.001 && b.x<=WIDTH-R+.001 && b.y>=R-.001)) assert.fail('Ball left the court');
    }
  }
  assert.equal(g.phase,'won');
  assert.equal(g.cleared,g.route.length);
  return g;
}

for (const overdrive of [false,true]) test((overdrive?'Overdrive':'campaign')+' clears all ten arenas in both modes with a bounded-speed paddle',()=>{
  const multi=play({overdrive}),solo=play({overdrive,multi:false});
  assert.ok(multi.splits>0);
  assert.equal(solo.splits,0);
  assert.equal(solo.broken,multi.broken);
  const start=overdrive?10:0;
  assert.deepEqual(solo.route,Array.from({length:10},(_,i)=>start+i));
  assert.equal(solo.broken,arenas.slice(start,start+10).reduce((n,a)=>n+a.rows.join('').replaceAll('.','').length,0));
});

test('Pierce drills through three layered bricks, restores mid-flight and then rebounds normally',()=>{
  const g=playing({overdrive:true});
  g.drops.push({x:g.paddle,y:PADDLE_Y-8,kind:'P'});
  tick(g);
  assert.equal(g.pierce,3);
  for (const b of g.bricks.filter(b=>b.max>1).slice(0,4)) {
    const pass=g.pierce>0;
    g.balls=[{x:b.x+BW/2,y:b.y+BH+R+1,vx:0,vy:-340}];
    tick(g);
    assert.equal(b.hp,pass?0:b.max-1);
    assert.equal(g.balls[0].vy<0,pass);
    assert.deepEqual(restore(snapshot(g),'campaign'),g);
  }
  assert.equal(restore({...snapshot(g),pierce:4},'campaign'),null);
  const original=playing(), legacy=snapshot(original);
  delete legacy.pierce;
  delete legacy.overdrive;
  assert.deepEqual(restore(legacy,'campaign'),original);
});

test('daily runs escape repeated empty rallies',()=>{
  for (const seed of [39,45,99,115,121,157]) play({mode:'daily',seed});
});

test('30, 60 and 120 Hz frame groupings reproduce identical physics',()=>{
  const run=hz=>{
    const g=playing();
    let debt=0;
    for (let frame=0;frame<20*hz;frame++) {
      debt=stepFrame(debt,1/hz,()=>tick(g,chase(g)));
    }
    assert.equal(g.ticks,2400);
    return g;
  };
  assert.deepEqual(run(30),run(120));
  assert.deepEqual(run(60),run(120));
  assert.deepEqual(run(144),run(120));
  let count=0;
  stepFrame(0,10,()=>{count++;});
  assert.equal(count,12);
});
