import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LEVEL, species, make, multiplier, movesFor, preview, nextXP, catchChance, createBattle, act,
} from '../games/emberwild/battle.js';

const move = index => ({type:'move',index});
const replay = b => JSON.parse(JSON.stringify(b));
const ready = (a=0,b=3) => createBattle([make(a)],[make(b)],{wild:true,seed:43});

test('Emberwild has six balanced elements and 18 distinct forms with valid moves', ()=>{
  assert.equal(new Set(species.map(s=>s.name)).size,18);
  const elements = [...new Set(species.map(s=>s.element))];
  assert.equal(elements.length,6);
  for (const element of elements) {
    const values = elements.map(e=>multiplier(element,e));
    assert.deepEqual(values.sort(), [.7,.7,1,1,1.5,1.5]);
    assert.equal(multiplier(element,element),1);
  }
  for (const {id,stage} of species) {
    const mon = make(id,[5,9,16][stage]);
    assert.ok(mon.hp === mon.maxHp && mon.hp > 0);
    const moves = movesFor(mon);
    assert.equal(moves.length,stage ? 4 : 3);
    assert.deepEqual(moves.map(m=>m.cost),stage ? [0,0,1,2] : [0,0,1]);
    for (const m of moves) {
      assert.ok(elements.includes(m.element));
      assert.ok(m.power>0 && m.description && m.name);
    }
  }
  assert.throws(()=>make(18),RangeError);
  assert.throws(()=>make(1,0),RangeError);
});

test('Every family evolves twice with HP deficit preserved and no level-cap overflow', ()=>{
  for (let id=0;id<18;id+=3) {
    for (const level of [8,15,29]) {
      const mon = make(id+(level===8?0:level===15?1:2),level);
      mon.hp -= 10;
      mon.xp = nextXP(mon)-1;
      const ally = make(3);
      const exhausted = {...make(6),hp:0};
      const b = createBattle([mon,ally,exhausted],[{id:0,level:1}]);
      b.enemies[0].hp=1;
      const lines = act(b,move(0));
      assert.equal(b.status,'won');
      const result=b.party[0];
      assert.equal(result.level,level+1);
      assert.equal(result.id,id+(level===8?1:2));
      assert.equal(result.hp,result.maxHp-10);
      assert.equal(result.maxHp,make(result.id,result.level).maxHp);
      assert.ok(b.party[1].xp>0);
      assert.equal(b.party[2].xp,0);
      assert.equal(mon.level,level);
      if (result.level===MAX_LEVEL) {
        assert.equal(result.xp,0);
        assert.equal(nextXP(result),0);
      } else assert.ok(lines.some(line=>line.includes('evolved')));
      const end = replay(b);
      assert.deepEqual(act(b,move(0)),[]);
      assert.deepEqual(b,end);
    }
  }
});

test('Gentle wild hits spare at one HP, marks improve odds and a catch clears combat effects', ()=>{
  const b = ready();
  const target = b.enemies[0];
  const full=catchChance(target);
  target.hp=1;
  const low=catchChance(target);
  assert.ok(full < low);
  act(b,move(1));
  assert.equal(target.hp,1);
  assert.equal(target.effect,'Marked');
  assert.ok(catchChance(target)>low && catchChance(target)<1);
  assert.equal(b.party[0].spark,1);
  const restored=replay(b);
  for (const game of [b,restored]) {
    act(game,{type:'capture'});
    assert.equal(game.status,'caught');
    assert.ok(game.party[0].xp>0);
    assert.equal(game.party[0].spark,0);
    assert.equal(game.enemies[0].effect,'');
    assert.equal(game.party.length,1);
  }
  assert.deepEqual(b,restored);
  const fail=ready();
  fail.seed=1200;
  act(fail,{type:'capture'});
  assert.equal(fail.status,'playing');
  assert.ok(fail.party[0].hp<fail.party[0].maxHp);
  act(fail,{type:'flee'});
  assert.equal(fail.status,'fled');
  assert.equal(fail.party[0].xp,0);
});

test('Guard reduces damage, piercing ignores it, disruption can change an announced move', ()=>{
  const m=make(0), target=make(3);
  const [hit,,pierce]=movesFor(m);
  const plain=preview(m,target,hit), hard=preview(m,target,pierce);
  target.effect='Guard';
  assert.ok(preview(m,target,hit)<plain);
  assert.equal(preview(m,target,pierce),hard);
  target.effect='Marked';
  assert.ok(preview(m,target,hit)>plain);
  const b=ready(9,6);
  b.party[0].spark=1;
  b.enemies[0].spark=1;
  b.intent=2;
  const result=act(b,move(2)).join(' ');
  assert.match(result,/lost 1 spark/);
  assert.match(result,/Vine Tap/);
  assert.equal(b.party[0].spark,0);
  assert.equal(b.enemies[0].spark,1);
});

test('No free turns for healing or switching, no paid turns for invalid actions', ()=>{
  const b=createBattle([make(0),make(3),{...make(9),hp:0}],[make(12)]);
  const fresh=replay(b);
  for (const action of [
    move(2),move(-1),move(3),move(.5),{type:'heal'},{type:'capture'},{type:'flee'},
    {type:'switch',index:2},{type:'switch',index:0},{type:'unknown'},
  ]) {
    assert.ok(act(b,action).length>0);
    assert.deepEqual(b,fresh);
  }
  act(b,{type:'switch',index:1});
  assert.equal(b.active,1);
  assert.ok(b.party[1].hp < b.party[1].maxHp);
  assert.equal(b.party[0].hp,b.party[0].maxHp);
  b.party[1].hp=1;
  act(b,{type:'heal'});
  assert.ok(b.party[1].hp>1 && b.party[1].hp<1+Math.ceil(b.party[1].maxHp/2));
  b.party[1].hp=1;
  act(b,move(0));
  assert.equal(b.active,0);
  b.party[0].hp=1;
  act(b,move(0));
  assert.equal(b.status,'lost');
  assert.equal(b.turn,4);
});

test('Opposing squads advance without free hits or duplicate XP on reload',()=>{
  const exhausted={...make(12),hp:0};
  const team=[exhausted,make(0),make(3),make(6)];
  const b=createBattle(team,[0,3,6,9].map(id=>({...make(id),hp:1})));
  assert.equal(b.active,1);
  for (let i=0;i<4;i++) {
    assert.equal(b.foe,i);
    assert.equal(b.turn,i);
    const saved=replay(b);
    assert.deepEqual(act(b,move(1)),act(saved,move(1)));
    assert.deepEqual(b,saved);
    assert.equal(b.party[1].hp,b.party[1].maxHp);
  }
  assert.equal(b.status,'won');
});

test('All 324 matchups finish under a damage-first strategy with valid state and stable reloads',()=>{
  for (const a of species) for (const e of species) {
    const level = stage => [5,9,16][stage];
    const b = createBattle([make(a.id,level(a.stage))],[make(e.id,level(e.stage))],{seed:18*a.id+e.id});
    while (b.status==='playing' && b.turn<50) {
      const m=b.party[0], foe=b.enemies[0];
      const moves=movesFor(m);
      let index=0;
      for (const [i,skill] of moves.entries()) {
        if (skill.cost<=m.spark && preview(m,foe,skill)>preview(m,foe,moves[index])) index=i;
      }
      const copy=replay(b);
      const turn=b.turn;
      assert.deepEqual(act(b,move(index)),act(copy,move(index)));
      assert.deepEqual(copy,b);
      assert.equal(b.turn,turn+1);
      for (const c of [m,foe]) {
        assert.ok(c.spark>=0 && c.spark<=2);
        assert.ok(c.hp>=0 && c.hp<=c.maxHp);
      }
    }
    assert.ok(['won','lost'].includes(b.status));
  }
});
