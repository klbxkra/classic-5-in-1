import { make, species, movesFor, MAX_LEVEL, createBattle, act } from './battle.js';
import { start, step, interact, objects, walkable, areas, badges, rescue, victory } from './world.js';

export const starters = [0,3,6];
export const directions = {up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
const forms = mons => mons.map(m=>m.id);
const union = (...sets) => [...new Set(sets.flat())];

export function adventure(id) {
  const world=start();
  return {
    version:1, world, party:[make(id,5)], reserve:[], owned:[id], seen:[id], badges:0,
    lanterns:6, tonics:4, dir:'down', battle:null, event:null, report:null,
    note:'The lighthouse has gone dark. Find Pip and bring the fleet home.',
    visits:[world.area], catches:0, evolutions:0, battles:0, wins:0
  };
}

// The daily team, opponent and combat rolls come from a separate seed.
export function trial(rng, date) {
  const pool=[1,4,7,10,13,16];
  for (let i=pool.length-1;i>0;i--) {
    const j=Math.floor(rng()*(i+1));
    [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  const s=adventure(pool[0]);
  s.daily=date;
  s.tonics=1;
  s.lanterns=0;
  s.party=pool.slice(0,3).map(id=>make(id,12));
  encounter(s,{name:'Daily duel', wild:false, type:'battle',seed:1+Math.floor(rng()*2147483646),
    text:'Three allies. One tonic. Study their next move to win the daily duel.',
    enemies:pool.slice(3).map(id=>({id,level:11}))});
  return s;
}

// A battle and the field share the same party. Store it just once.
export function snapshot(state) {
  if (!state.battle) return state;
  const {party,...battle}=state.battle;
  return {...state,battle};
}

export function restore(data, date) {
  const w=data?.world;
  if (!w || !Number.isInteger(w.area) || !w.flags || typeof w.flags!=='object' ||
      !Number.isInteger(w.x) || !Number.isInteger(w.y) || !areas[w.area]?.rows[w.y]?.[w.x] ||
      !areas[w.home] || !Number.isInteger(w.chimes) || w.chimes<0 || w.chimes>3 ||
      ![data.lanterns,data.tonics,data.badges].every(n=>Number.isSafeInteger(n) && n>=0) || data.badges>3) return null;
  if (data.report && (data.battle || !species[data.report.id] || !Array.isArray(data.report.log))) return null;

  if (!data || data.version!==1 || data.daily!==date || !areas[data.world?.area] ||
      !Array.isArray(data.party) || !data.party.length || !Array.isArray(data.reserve) ||
      !Array.isArray(data.owned) || !Array.isArray(data.seen) || !Array.isArray(data.visits)) return null;
  if (data.party.length>4 || data.visits.some(i=>!Number.isInteger(i) || !areas[i])) return null;
  const valid=m=>Number.isInteger(m?.id) && species[m.id] && Number.isInteger(m.level) &&
    m.level>0 && m.level<=MAX_LEVEL && Number.isInteger(m.spark) && m.spark>=0 && m.spark<=2 &&
    Number.isInteger(m.maxHp) && Number.isInteger(m.hp) && m.maxHp>0 && m.hp>=0 && m.hp<=m.maxHp;
  if (![...data.party,...data.reserve].every(valid)) return null;
  const b=data.battle;
  if (b) {
    if (!data.event || !Array.isArray(b.enemies) || !b.enemies.every(valid) ||
        !b.enemies[b.foe]?.hp || !data.party[b.active]?.hp || b.status!=='playing' ||
        !Array.isArray(data.log) || !movesFor(b.enemies[b.foe])[b.intent]) return null;
    // Keep a single source of truth after a JSON round trip.
    b.party=data.party;
  }
  return data;
}

export function encounter(s,event) {
  s.event=event;
  s.battle=createBattle(s.party,event.enemies.map(m=>make(m.id,m.level)),{wild:!!event.wild,seed:event.seed});
  s.party=s.battle.party;
  s.seen=union(s.seen,forms(s.battle.enemies));
  s.log=[event.text || event.name];
}

function rest(s) {
  for (const m of [...s.party,...s.reserve]) m.hp=m.maxHp;
  s.tonics=Math.max(1,s.tonics);
  s.lanterns=Math.max(2,s.lanterns);
}

function resolve(s,event) {
  if (!event) return;
  s.note=event.text || '';
  if (event.type==='heal') rest(s);
  if (event.type==='battle') encounter(s,event);
  if (event.type==='travel') s.visits=union(s.visits,s.world.area);
  s.tonics+=event.tonics||0;
  s.lanterns+=event.lanterns||0;
}

export function walk(s,dir) {
  if (s.battle || s.report) return;
  if (dir) s.dir=dir;
  const event=dir ? step(s.world,...directions[dir]) : interact(s.world);
  s.note='';
  resolve(s,event);
  if (!dir && !event) s.note='Move next to a person, sign or landmark to interact.';
  return event;
}

// Tap a destination to walk a shortest route, stopping on the first event.
// Interactable objects are reachable endpoints, never shortcuts through walls.
export function route(w,x,y) {
  const target=objects(w).some(o=>o.x===x && o.y===y);
  const queue=[{x:w.x,y:w.y,path:[]}], seen=new Set([w.x+','+w.y]);
  for (const p of queue) {
    if (p.x===x && p.y===y) return p.path;
    for (const [dir,[dx,dy]] of Object.entries(directions)) {
      const a=p.x+dx,b=p.y+dy,k=a+','+b;
      if (seen.has(k)) continue;
      if (!(target && a===x && b===y) && !walkable(w,a,b)) continue;
      seen.add(k);
      queue.push({x:a,y:b,path:[...p.path,dir]});
    }
  }
  return null;
}

export function tonic(s,index) {
  const m=s.party[index];
  if (!m || s.battle || !s.tonics || m.hp===m.maxHp) return false;
  m.hp=Math.min(m.maxHp,m.hp+Math.ceil(m.maxHp/2));
  s.tonics--;
  return true;
}

export function lead(s,index) {
  if (s.battle || !s.party[index]?.hp) return false;
  [s.party[0],s.party[index]]=[s.party[index],s.party[0]];
  return true;
}

export function exchange(s,slot,index) {
  if (s.battle || !s.party[slot] || !s.reserve[index]?.hp) return false;
  [s.party[slot],s.reserve[index]]=[s.reserve[index],s.party[slot]];
  return true;
}

export function turn(s,action) {
  const b=s.battle;
  if (!b || (action.type==='capture' && (!s.lanterns || !b.wild)) ||
      (action.type==='heal' && !s.tonics)) return false;
  const before=forms(b.party), oldTurn=b.turn;
  const log=act(b,action);
  if (b.turn===oldTurn && b.status==='playing') return false;
  if (action.type==='capture') s.lanterns--;
  if (action.type==='heal') s.tonics--;
  s.party=b.party;
  s.log=log;
  for (const [i,m] of s.party.entries()) {
    if (before[i]!==m.id) s.evolutions++;
  }
  s.owned=union(s.owned,forms(b.party));
  s.seen=union(s.seen,s.owned);
  if (b.status==='playing') return true;

  const event=s.event;
  const won=b.status==='won' || b.status==='caught';
  const report={status:b.status,won,turns:b.turn,log:[...log],name:event.name,
    id:b.status==='caught' ? b.enemies[b.foe].id : b.party[b.active].id};
  s.battle=s.event=null;
  s.report=report;
  s.battles++;
  if (won) s.wins++;
  s.note='';
  if (s.daily) return true;
  if (b.status==='caught') {
    const m=b.enemies[b.foe];
    const reserve=s.party.length>=4;
    (reserve ? s.reserve : s.party).push(m);
    s.catches++;
    s.owned=union(s.owned,m.id);
    s.note=species[m.id].name+(reserve?' is in reserve. Swap from Party.':' joined your party!');
  } else if (b.status==='won' && !event.wild) {
    const prize=victory(s.world,event);
    resolve(s,prize);
    if (prize?.tonics) report.log.push('+'+prize.tonics+' tonics · +'+prize.lanterns+' lanterns');
    s.badges=badges(s.world);
  } else if (b.status==='lost') {
    rescue(s.world);
    rest(s);
    s.note='Back at shelter. Everyone has recovered and your progress is safe.';
  }
  if (!s.party[0].hp) lead(s,s.party.findIndex(m=>m.hp>0));
  report.reward=s.note;
  return true;
}
