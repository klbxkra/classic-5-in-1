import test from 'node:test';
import assert from 'node:assert/strict';
import { adventure, route, walk, turn, restore, snapshot, starters, tonic } from '../games/emberwild/engine.js';
import { areas, objects, cleared, badges } from '../games/emberwild/world.js';
import { movesFor, preview, catchChance, species } from '../games/emberwild/battle.js';

// Use visible information only. Weaken a new family with the gentle move,
// otherwise prefer a finishing blow, then damage plus healing or shields.
function command(s) {
  const b=s.battle, ally=b.party[b.active], foe=b.enemies[b.foe];
  const incoming=preview(foe,ally,movesFor(foe)[b.intent]);
  const recruit=b.wild && s.lanterns>0 && s.party.length<4 &&
    s.party.every(m=>species[m.id].element!==species[foe.id].element);
  if (recruit && catchChance(foe)>.65) return {type:'capture'};
  const best=movesFor(ally).map((move,index)=>{
    const damage=preview(ally,foe,move);
    const finish=damage>=foe.hp && !(b.wild && move.gentle);
    let bonus=0;
    if (move.effect==='guard') bonus=incoming/2;
    if (move.effect==='mark') bonus=foe.maxHp*.11;
    if (move.effect==='drain') bonus=Math.min(ally.maxHp-ally.hp,damage/2);
    return {index,finish,score:move.cost>ally.spark ? -1 : finish ? 1000 : damage+bonus};
  }).sort((a,b)=>b.score-a.score)[0];
  if (s.tonics && ally.hp<ally.maxHp/2 && ally.hp<=incoming && (!best.finish || recruit)) return {type:'heal'};
  return {type:'move',index:recruit ? 1 : best.index};
}

// Enter the nearest brush and walk between two neighboring tiles, as a
// player hunting for a party member would. Bound the amount of training.
function hunt(s,visit,level) {
  const {rows}=areas[s.world.area];
  const distance=p=>Math.abs(p.x-s.world.x)+Math.abs(p.y-s.world.y);
  const pair=rows.map((row,y)=>({x:row.indexOf(',,'),y})).filter(p=>p.x>=0)
    .sort((a,b)=>distance(a)-distance(b))[0];
  for (let i=0;i<70 && s.party.every(m=>m.level<level);i++) {
    visit({x:pair.x+Number(s.world.x===pair.x),y:pair.y});
  }
}

for (const id of starters) test('Emberwild · '+species[id].name+' can win the championship and Moonwell on foot', ()=>{
  const s=adventure(id);
  function visit(target) {
    const path=route(s.world,target.x,target.y);
    assert.ok(path,'No route to '+target.name);
    for (const dir of path) {
      const event=walk(s,dir);
      if (!s.battle) continue;
      while (s.battle) {
        assert.ok(s.battle.turn<50,'Stalled against '+event.name);
        assert.ok(turn(s,command(s)));
        assert.ok(s.tonics>=0 && s.lanterns>=0);
        // Resume from disk after every action, including the victory report.
        const saved=restore(JSON.parse(JSON.stringify(snapshot(s))));
        assert.ok(saved);
        Object.assign(s,saved);
        if (s.battle) assert.equal(s.party,s.battle.party);
      }
      assert.ok(s.report.won,'Lost against '+event.name+' after '+s.world.steps+' steps');
      s.report=null;
      for (let i=0;i<s.party.length;i++) {
        if (s.party[i].hp<s.party[i].maxHp/2) tonic(s,i);
      }
    }
  }

  const prepared=new Set();
  const training={1:7,3:9,4:11,5:12};
  for (let i=0;i<40 && !s.world.rounds;i++) {
    const {area}=s.world;
    const items=objects(s.world);
    const chest=items.find(o=>o.kind==='chest');
    const healer=items.find(o=>o.kind==='healer');
    if (chest) visit(chest);
    if (healer) visit(healer);
    if (training[area] && !prepared.has(area)) hunt(s,visit,training[area]);
    prepared.add(area);
    const next=items.find(o=>o.focus);
    assert.ok(next,'No objective in '+areas[area].name);
    if (next.kind==='champion' && !cleared(s.world)) {
      assert.equal(badges(s.world),3);
      assert.equal(s.catches,3);
      assert.equal(s.party.length,4);
      assert.ok(s.evolutions>0);
      assert.ok(s.party.every(m=>m.level<=19),'Overleveled before the champion');
    }
    visit(next);
  }
  assert.ok(cleared(s.world));
  assert.equal(s.world.rounds,1);
  assert.equal(s.visits.length,areas.length);
  assert.equal(s.battles,s.wins);
  assert.ok(s.battles<=25,'Excessive quantity of battles to clear the campaign');
  assert.ok(s.owned.includes(id+2),'Starter never reached its final evolution');
});
