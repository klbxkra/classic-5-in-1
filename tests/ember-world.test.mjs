import test from 'node:test';
import assert from 'node:assert/strict';
import { areas, badges, cleared, interact, objective, objects, rescue, start, step, victory, walkable } from '../games/emberwild/world.js';

const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
const key=(x,y)=>x+','+y;
const focus=w=>objects(w).find(o=>o.focus);
const tile=(w,name)=>objects(w).find(o=>o.name===name);

// Independently explore all legal cardinal moves. Landmarks are reached by
// bumping them, never used as shortcuts through another trainer or gate.
function paths(w) {
  const queue=[[w.x,w.y]], routes=new Map([[key(w.x,w.y),[]]]);
  for (const [x,y] of queue) {
    for (const delta of dirs) {
      const a=x+delta[0], b=y+delta[1], k=key(a,b);
      if (routes.has(k)) continue;
      routes.set(k,[...routes.get(key(x,y)),delta]);
      if (walkable(w,a,b)) queue.push([a,b]);
    }
  }
  return routes;
}
function visit(w,item=focus(w)) {
  assert.ok(item,objective(w));
  const path=paths(w).get(key(item.x,item.y));
  assert.ok(path?.length,'Reach '+item.name+' in '+areas[w.area].name);
  let event;
  for (const delta of path) {
    event=step(w,...delta);
    assert.ok(walkable(w,w.x,w.y),'Arrival on an open tile');
  }
  return event;
}
function advance(w) {
  const event=visit(w);
  assert.ok(event?.text);
  if (event.type==='battle') {
    assert.equal(event.wild,false);
    assert.equal(victory(w,event).type,'gift');
  }
  return event;
}
function reach(name) {
  const w=start();
  for (let n=0;n<28;n++) {
    if (focus(w)?.name===name) return w;
    advance(w);
  }
  assert.fail('No objective named '+name);
}

test('All ten regions, three shards, the lighthouse and rotating Moonwell rematches are reachable',()=>{
  let w=start();
  const areasSeen=new Set(), bosses=[];
  for (let n=0;n<32 && !w.rounds;n++) {
    areasSeen.add(w.area);
    assert.equal(objects(w).filter(o=>o.focus).length,1);
    const before=badges(w);
    const event=advance(w);
    assert.match(objective(w),/\w/);
    if (event.type==='battle') {
      bosses.push(event.key);
      if (event.key==='champion') assert.equal(before,3);
      assert.equal(victory(w,event),null,'No duplicate prizes');
    }
    assert.equal(cleared(w),bosses.includes('champion'));
    w=JSON.parse(JSON.stringify(w));
  }
  assert.deepEqual(bosses,['pip','alder','brine','flint','race','champion','ash','rain','moon']);
  assert.equal(w.rounds,1);
  assert.equal(areasSeen.size,10);
  const teams=[];
  for (let n=0;n<10;n++) {
    const e=advance(w);
    assert.equal(e.key,'moon');
    assert.equal(victory(w,e),null,'No duplicate rematch rewards');
    assert.ok(e.enemies.every(m=>m.level<=30));
    teams.push(e.enemies.map(m=>m.id).join());
  }
  assert.equal(new Set(teams).size,3);

  // Once the campaign opens all gates, every walkable tile and landmark
  // must have a route. Every portal needs a usable return journey.
  for (const [i,map] of areas.entries()) {
    w.area=i;
    assert.ok(map.rows.every(r=>r.length===map.rows[0].length && /^[.,#~^=:_]+$/.test(r)));
    const portal=objects(w).find(o=>o.kind==='portal');
    const [a,b]=dirs.find(([x,y])=>walkable(w,portal.x+x,portal.y+y));
    w.x=portal.x+a;
    w.y=portal.y+b;
    const routes=paths(w);
    for (const [y,row] of map.rows.entries()) {
      for (let x=0;x<row.length;x++) if (walkable(w,x,y)) assert.ok(routes.has(key(x,y)),map.name+' '+x+','+y);
    }
    for (const o of objects(w)) {
      assert.ok(routes.has(key(o.x,o.y)),o.name);
      if (o.kind!=='portal') continue;
      const copy=structuredClone(w);
      assert.equal(visit(copy,o).type,'travel');
      assert.equal(areas[copy.area].name,o.name);
      assert.equal(visit(copy,tile(copy,map.name)).type,'travel');
      assert.equal(copy.area,i);
    }
  }
});

test('Locked routes and a failed duel preserve progression and the healer checkpoint',()=>{
  const w=start();
  assert.equal(visit(w,tile(w,'Whistlewood')).type,'text');
  assert.equal(w.area,0);
  assert.equal(visit(w,tile(w,'Supply crate')).type,'gift');
  assert.ok(!tile(w,'Supply crate'));
  assert.equal(visit(w,tile(w,'Pip')).type,'battle');
  rescue(w);
  assert.equal(w.flags.pip,undefined);
  assert.equal(interact(w).type,'heal');
  assert.equal(focus(w).name,'Pip');
  const saved=reach('Keeper Brine');
  assert.equal(visit(saved).type,'battle');
  rescue(saved);
  assert.equal(saved.area,2);
  assert.equal(interact(saved).type,'heal');
  assert.equal(visit(saved,tile(saved,'Scoria Rise')).type,'text');
  assert.equal(visit(saved,tile(saved,'Echo Atoll')).type,'text');
  assert.equal(advance(saved).type,'travel');
  assert.equal(focus(saved).name,'Keeper Brine');
  assert.ok(saved.flags.west && saved.flags.east);
  assert.equal(badges(saved),1);
});

test('Both sluices and the bell combination gate progress, with recovery after incorrect notes',()=>{
  const w=reach('West winch');
  const reachable=o=>paths(w).has(key(o.x,o.y));
  assert.equal(reachable(tile(w,'East winch')),false);
  assert.equal(reachable(tile(w,'Keeper Brine')),false);
  advance(w);
  assert.equal(reachable(tile(w,'East winch')),true);
  assert.equal(reachable(tile(w,'Keeper Brine')),false);
  advance(w);
  assert.equal(reachable(tile(w,'Keeper Brine')),true);

  const cave=reach('West bell');
  advance(cave);
  assert.equal(tile(cave,'West bell').lit,true);
  visit(cave,tile(cave,'Middle bell'));
  assert.equal(cave.chimes,0);
  assert.ok(!cave.flags.tuned);
  assert.equal(tile(cave,'West bell').lit,false);
  for (let i=0;i<3;i++) advance(cave);
  assert.ok(cave.flags.tuned);
  assert.equal(advance(cave).key,'flint');
});

test('All 18 forms can be found, rare forms only after the beacon. Saved hunts resume deterministically',()=>{
  const found=new Set();
  for (const [name,rare] of [['Keeper Alder',false],['West winch',false],['Belltone Mine',false],['West bell',false],['Warden Ash',true],['Pip of the Fleet',true]]) {
    const w=reach(name);
    const terrain=areas[w.area].rows;
    const y=terrain.findIndex(row=>row.includes(',,'));
    w.x=terrain[y].indexOf(',,');
    w.y=y;
    const copy=structuredClone(w);
    let gap=0;
    for (let j=0;j<2000;j++) {
      const dx=j%2?-1:1;
      const event=step(w,dx,0);
      assert.deepEqual(step(copy,dx,0),event);
      assert.ok(++gap<=7);
      if (!event) continue;
      assert.ok(gap>=3 && event.wild);
      gap=0;
      const {id,level}=event.enemies[0];
      assert.ok(rare || id%3!==2);
      assert.equal(id%3,level>=16?2:level>=9?1:0);
      found.add(id);
    }
  }
  assert.equal(found.size,18);
});

test('The world rejects diagonal moves and steps into walls without advancing time',()=>{
  const w=start(), before=structuredClone(w);
  for (const delta of [[0,0],[-1,1],[2,0],[0,-10],[0.5,0.5]]) assert.equal(step(w,...delta),null);
  assert.deepEqual(w,before);
  step(w,0,-1);
  const byTree=structuredClone(w);
  step(w,0,-1);
  assert.deepEqual(w,byTree);
});
