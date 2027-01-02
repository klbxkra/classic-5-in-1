import assert from 'node:assert/strict';
import test from 'node:test';
import { mulberry32 } from '../shared/daily.js';
import { make } from '../games/emberwild/battle.js';
import { adventure, trial, turn, lead, tonic, exchange, encounter, snapshot, restore, walk } from '../games/emberwild/engine.js';

const disk=s=>JSON.parse(JSON.stringify(snapshot(s)));

test('A seeded daily has its own three allies, one tonic and a single copy of the party',()=>{
  const s=trial(mulberry32(123),'day');
  assert.equal(s.tonics,1);
  assert.equal(s.party.length,3);
  assert.equal(s.lanterns,0);
  assert.deepEqual(s,trial(mulberry32(123),'day'));
  assert.equal(restore(disk(s),'another day'),null);
  assert.equal(restore(disk(s)),null);
  assert.equal(disk(s).battle.party,undefined);
  assert.equal(turn(s,{type:'capture'}),false);
  assert.equal(turn(s,{type:'heal'}),false);
  assert.equal(turn(s,{type:'move',index:3}),false);
  assert.equal(s.battle.turn,0);
  turn(s,{type:'move',index:0});
  const t=restore(disk(s),'day');
  assert.deepEqual(t,s);
  assert.equal(t.party,t.battle.party);
  assert.ok(turn(t,{type:'heal'}));
  assert.equal(t.tonics,0);
  assert.equal(turn(t,{type:'heal'}),false);
});

test('A fifth creature goes to reserve, swaps in, and survives a reload',()=>{
  const s=adventure(0);
  s.party.push(make(3),make(9),make(12));
  encounter(s,{name:'Wild encounter',wild:true,seed:1,enemies:[{id:6,level:5}]});
  assert.equal(lead(s,1),false);
  s.battle.enemies[0].hp=1;
  assert.ok(turn(s,{type:'capture'}));
  assert.equal(s.report.status,'caught');
  assert.equal(s.catches,1);
  assert.equal(s.lanterns,5);
  assert.equal(s.party.length,4);
  assert.equal(s.reserve[0].id,6);
  assert.equal(turn(s,{type:'capture'}),false);
  s.report=null;
  assert.ok(exchange(s,2,0));
  assert.equal(s.reserve[0].id,9);
  assert.ok(lead(s,2));
  assert.equal(restore(disk(s)).party[0].id,6);
  assert.equal(exchange(s,3,22),false);
  assert.equal(tonic(s,1),false);
  s.party[0].hp=0;
  assert.ok(tonic(s,0));
  assert.equal(s.party[0].hp,Math.ceil(s.party[0].maxHp/2));
  assert.equal(s.tonics,3);
});

test('Defeat rescues the party and supplies without losing dungeon progress',()=>{
  const s=adventure(3);
  s.world.flags.west=true;
  s.world.area=3;
  s.lanterns=s.tonics=0;
  s.party[0].hp=1;
  encounter(s,{name:'Rematch',wild:false,seed:1,enemies:[{id:8,level:25}]});
  assert.ok(turn(s,{type:'move',index:0}));
  assert.equal(s.report.status,'lost');
  assert.equal(s.world.area,0);
  assert.equal(s.world.flags.west,true);
  assert.equal(s.party[0].hp,s.party[0].maxHp);
  assert.equal(s.lanterns,2);
  assert.equal(s.tonics,1);
  assert.equal(s.wins,0);
  assert.equal(walk(s,'up'),undefined);
  s.report=null;
  assert.equal(walk(s).type,'heal');
});

test('Broken saves and incomplete battles cannot open an unplayable field',()=>{
  const s=adventure(0);
  for (const data of [null,{}, {...s,party:[]},{...s,world:{area:10}},{...s,badges:-1},
    {...s,party:[{id:5}]},{...s,report:{}},{...s,battle:{}}]) assert.equal(restore(data),null);
  const d=disk(trial(mulberry32(1),'day'));
  d.battle.intent=99;
  assert.equal(restore(d,'day'),null);
});
