import { storage } from '../../shared/storage.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { audio } from '../../shared/audio.js';
import { createDailySession, showDailyDialog, finishDaily } from '../../shared/daily-ui.js';
import { areas, objects, objective, cleared } from './world.js';
import { movesFor, nextXP, species, catchChance, multiplier, preview } from './battle.js';
import { adventure, trial, walk, route, restore, snapshot, turn, starters, lead, exchange, tonic } from './engine.js';
import { drawWorld, drawArena, drawCreature } from './art.js';

const id='emberwild', title='Emberwild';
const shell=initGameShell({id,title,accent:'#ffcf68',subtitle:'Island adventure',helpHtml:`
  <p>Restore the lighthouse by earning three lens shards from the keepers. Follow the gold marker. Explore tall grass to find wild creatures and stop at a lantern lodge to heal for free.</p>
  <p>Tap the map to walk or hold the arrows. Bump into people and landmarks to interact. Journal shows a map and a route to the next objective. Your progress saves automatically.</p>
  <p>You act first. The forecast shows the next attack against your current companion. Switch to resist it or finish the foe first. Two free moves build spark for stronger attacks.</p>
  <p>Guard halves the next hit. Marked increases incoming damage and capture odds. Your second move leaves wild creatures alive. Use a lantern to catch them. A missed catch costs a turn.</p>
  <p>Four companions travel with you. Healthy allies share experience. Evolve at levels 9 and 16. Tonics restore half your health and can revive allies outside a battle.</p>
  <p>Daily duel supplies a separate team and one tonic for everyone. Win in fewer turns to score higher.</p>
  <p>Keyboard · Arrows or WASD to walk, Space to interact, P for Party, G for Guide, J for Journal. In battle use 1–4 for moves, P to switch, T for a tonic, C to catch and F to flee.</p>`});
const $=key=>document.getElementById(key);
const menu=$('menu'), body=$('content');
const colors={Flame:'#ff9a70',Leaf:'#a2ed85',Tide:'#79dcff',Shade:'#d0afff',Stone:'#dfb68a',Volt:'#ffe665'};
const types=Object.keys(colors);
const daily=createDailySession(id,title);
const slot=daily?'emberwild:daily':'emberwild:current';
const ctx=name=>$(name).getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const still=()=>reduced.matches || document.documentElement.hasAttribute('data-reduce-motion');
let state=restore(storage.get(slot),daily?.key);
let choice=0, path=[], held=null, timer=0, frame=0, screen, anim=-400;
if (daily && !daily.existing && !state) state=trial(daily.rng,daily.key);

function el(tag,text,cls) {
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  if (text!==undefined) node.textContent=text;
  return node;
}
function button(label,click,disabled=false) {
  const b=el('button',label);
  b.disabled=disabled;
  b.onclick=click;
  return b;
}
function sprite(n,flip=false) {
  const canvas=el('canvas');
  canvas.width=canvas.height=80;
  drawCreature(canvas.getContext('2d'),n,0,0,80,flip,0);
  return canvas;
}
function persist(record=false) {
  state.updated=Date.now();
  storage.set(slot,snapshot(state));
  if (!record || daily) return;
  // Campaign counters are absolute so resuming a result cannot double count.
  storage.updateGameStats(id,{
    gamesPlayed:state.battles,gamesWon:state.wins,
    extra:{catches:state.catches,evolutions:state.evolutions,discovered:state.owned.length,
      lenses:state.badges,champion:cleared(state.world)}
  });
}

function logo() {
  // Draw the title on a two-pixel grid with a stepped bronze extrusion.
  const letters={E:[31,16,16,30,16,16,31],M:[17,27,31,21,17,17,17],B:[30,17,17,30,17,17,30],
    R:[30,17,17,30,20,18,17],W:[17,17,17,21,21,31,10],I:[31,4,4,4,4,4,31],
    L:[16,16,16,16,16,16,31],D:[30,17,17,17,17,17,30]};
  const g=ctx('logo');
  for (const [offset,margin] of [[3,1],[0,1],[2,0],[0,0]]) {
    [...'EMBERWILD'].forEach((c,i)=>letters[c].forEach((row,y)=>{
      g.fillStyle=margin?'#201d36':offset?'#bd5125':y<2?'#fff4b0':y<5?'#ffd05e':'#ff9e39';
      for (let x=0;x<5;x++) if (row & (16>>x))
        g.fillRect(4+i*12+x*2-margin,2+y*2+offset-margin,2+2*margin,2+2*margin);
    }));
  }
}
function pick(n) {
  choice=n;
  for (const [i,b] of [...$('starters').children].entries()) b.setAttribute('aria-pressed',starters[i]===n);
  $('bio').textContent=species[n].description;
  $('begin').textContent='Set out with '+species[n].name+'  ▶';
}
function intro() {
  logo();
  $('starters').replaceChildren(...starters.map(n=>{
    const {name,element}=species[n];
    const b=button('',()=>{pick(n);audio.play('wildCry',{id:n});});
    const tag=el('small',element);
    tag.style.color=colors[element];
    b.append(sprite(n,n===0),el('b',name),tag);
    return b;
  }));
  pick(0);
  $('begin').onclick=()=>{
    state=adventure(choice);
    persist(true);
    audio.play('wildLight');
    render();
  };
}

function draw() {
  if (document.hidden || menu.open || isHelpOpen()) return;
  if (screen==='intro') drawArena(ctx('sky'),'grove',frame);
  if (screen==='field') {
    const w=state.world, g=ctx('world');
    drawWorld(g,areas[w.area],w,objects(w),state.dir,frame);
  }
  if (screen==='fight') {
    const g=ctx('scene'),b=state.battle;
    drawArena(g,daily?'night':areas[state.world.area].theme,frame);
    const phase=still()?0:Math.max(0,1-(performance.now()-anim)/330);
    const hit=Math.round(10*Math.sin(Math.PI*phase));
    drawCreature(g,b.enemies[b.foe].id,161+Math.floor(hit/3),12,76,false,frame);
    drawCreature(g,b.party[b.active].id,21+hit,43,84,true,frame);
    if (hit>0) {
      g.fillStyle='#fff3ae';
      for (let i=0;i<8;i++) {
        const radius=8+(1-phase)*27;
        g.fillRect(Math.floor(167+radius*Math.cos(i*.785)),Math.floor(69+radius*Math.sin(i*.785)),4,4);
      }
    }
  }
}
function render() {
  screen=!state?'intro':state.battle?'fight':state.report?'result':'field';
  for (const name of ['intro','field','fight','result']) $(name).hidden=name!==screen;
  if (screen==='intro') intro();
  if (screen==='field') field();
  if (screen==='fight') battleView();
  if (screen==='result') summary();
  draw();
}
function field() {
  const w=state.world;
  const area=areas[w.area];
  $('place').textContent=area.name;
  $('lenses').textContent='◆ '.repeat(state.badges)+'◇ '.repeat(3-state.badges)+' Lenses';
  $('goal').textContent=objective(w);
  const m=state.party[0];
  const line=species[m.id].name+' · Lv '+m.level+' · '+m.hp+'/'+m.maxHp+' HP';
  $('dialogue').textContent=state.note || (state.world.steps<4
    ? 'Tap a spot to walk. Bump into people to chat. Open Journal to see your map.' : line);
  $('bag').innerHTML='<b>×'+Number(state.lanterns)+'</b> Lanterns<br><b>×'+Number(state.tonics)+'</b> Tonics';
  const adjacent=objects(w).filter(o=>Math.abs(o.x-w.x)+Math.abs(o.y-w.y)===1);
  const near=adjacent.find(o=>o.focus) || adjacent[0];
  const verbs={healer:'Rest',shrine:'Activate',chest:'Open',portal:'Travel',villager:'Talk',sign:'Read',
    rival:'Duel',keeper:'Duel',champion:'Duel'};
  $('use').textContent=verbs[near?.kind] || 'Interact';
  $('use').title=near?.name || 'Stand beside a landmark';
  $('party').textContent='Party '+state.party.length;
  shell.setStatusText(cleared(w)?'Champion':'Island trail');
}
function stop() {
  clearTimeout(timer);
  held=null;
  path=[];
}
function blocked() { return menu.open || isHelpOpen() || document.hidden || daily?.finished; }
function move(dir) {
  if (screen!=='field' || blocked()) return stop();
  const before=state.world.steps;
  const event=walk(state,dir);
  if (event || before===state.world.steps) stop();
  else audio.play('step');
  if (event?.type==='battle') audio.play('wildCry',{id:state.battle.enemies[0].id});
  else if (event) audio.play(['heal','gift'].includes(event.type)?'wildLight':'uiClick');
  if (event || before!==state.world.steps) persist();
  if (state.battle) render();
  else { field();draw(); }
}
function repeat(dir) {
  stop();
  held=dir;
  function next(delay) {
    move(dir);
    if (held) timer=setTimeout(()=>next(136),delay);
  }
  next(285);
}
function walkTo(x,y) {
  stop();
  const w=state.world;
  const steps=route(w,x,y);
  if (!steps) {
    $('dialogue').textContent='No open path there. Try another tile.';
    return;
  }
  if (!steps.length) return move();
  path=steps;
  function next() {
    move(path.shift());
    if (path.length) timer=setTimeout(next,116);
  }
  next();
}
$('world').onclick=e=>{
  const box=$('world').getBoundingClientRect();
  const cell=Math.min(box.width/17,box.height/11);
  const x=Math.round((e.clientX-box.left-box.width/2)/cell);
  const y=Math.round((e.clientY-box.top-box.height/2)/cell);
  if (Math.abs(x)<=8 && Math.abs(y)<=5) walkTo(state.world.x+x,state.world.y+y);
};
$('use').onclick=()=>{stop();move();};
for (const key of document.querySelectorAll('[data-dir]')) {
  key.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return;
    key.setPointerCapture(e.pointerId);
    repeat(key.dataset.dir);
  };
  key.onlostpointercapture=()=>{if (held) stop();};
  key.onclick=e=>{if (!e.detail) move(key.dataset.dir);};
}
window.addEventListener('blur',stop);
document.addEventListener('visibilitychange',()=>{stop();draw();});
function meter(m) {
  const box=el('div',undefined,'meter'), fill=el('i');
  const pct=m.hp/m.maxHp;
  fill.style.width=100*pct+'%';
  fill.style.setProperty('--fill',pct>.5?'#69e5ae':pct>.22?'#ffcd65':'#ff826e');
  box.append(fill);
  return box;
}
function plate(key,m) {
  const {name,element}=species[m.id];
  const top=el('div',undefined,'between'), bottom=el('div',undefined,'between');
  const label=el('b',name);
  label.style.color=colors[element];
  top.append(label,el('span','Lv '+m.level));
  bottom.append(el('span',m.hp+'/'+m.maxHp),el('small',m.effect || element));
  $(key).replaceChildren(top,meter(m),bottom);
}
const effects={guard:'Guard',plain:'Strike',mark:'Mark',pierce:'Pierce',drain:'Drain',disrupt:'Disrupt'};
function battleView() {
  const b=state.battle, m=b.party[b.active], foe=b.enemies[b.foe];
  const next=movesFor(foe)[b.intent];
  shell.setStatusText(daily?'Daily #'+daily.number:'Duel');
  $('enemy').textContent=state.event.name+(b.wild?'':' · '+(b.foe+1)+'/'+b.enemies.length);
  $('round').textContent='Turn '+(b.turn+1);
  plate('us',m);
  plate('them',foe);
  const incoming=el('span',next.name+' · '+preview(foe,m,next)+' dmg');
  incoming.style.color=colors[next.element];
  $('intent').replaceChildren(el('b','Foe'),incoming,el('b','Spark '+'◆'.repeat(m.spark)+'◇'.repeat(2-m.spark)));
  $('log').textContent=state.log.join('\n');
  $('log').scrollTop=$('log').scrollHeight;
  const buttons=movesFor(m).map((skill,index)=>{
    const n=button('',()=>command('move',index),skill.cost>m.spark);
    n.dataset.move=index;
    n.title=skill.description;
    n.style.setProperty('--type',colors[skill.element]);
    const damage=Math.min(preview(m,foe,skill),foe.hp-Number(b.wild && skill.gentle));
    const match=multiplier(skill.element,species[foe.id].element);
    const gain=skill.cost?'−'+skill.cost+' ◆':'+1 ◆';
    n.append(el('b',skill.name),el('span',skill.element+' '+(match>1?'↑':match<1?'↓':'')+damage+' dmg'),
      el('small',gain+' · '+effects[skill.effect]+(skill.gentle && b.wild?' · Spare':'')));
    return n;
  });
  if (buttons.length===3) buttons.push(el('div','4th move at Lv 9','build'));
  $('moves').replaceChildren(...buttons);
  $('intent').title=next.description;
  $('heal').textContent='Tonic ×'+state.tonics;
  $('heal').disabled=!state.tonics || m.hp===m.maxHp;
  $('swap').disabled=!b.party.some((p,i)=>p.hp && i!==b.active);
  $('catch').hidden=$('flee').hidden=!b.wild;
  $('catch').disabled=!state.lanterns;
  $('catch').textContent=state.lanterns?'Catch '+Math.round(catchChance(foe)*100)+'% · ×'+state.lanterns:'No lanterns';
}
function command(type,index) {
  if (screen!=='fight' || blocked()) return;
  const b=state.battle;
  const focus=document.activeElement?.dataset?.move;
  if (!turn(state,{type,index})) return;
  anim=type==='move'?performance.now():-400;
  persist(!!state.report);
  if (state.report) {
    const status=state.report.status;
    audio.play(({caught:'wildLight',won:'win',lost:'lose',fled:'uiClick'})[status]);
  } else if (type==='move') audio.play('wildStrike',{strong:index>=2});
  else audio.play(type==='switch'?'uiClick':'wildLight');
  render();
  if (focus!==undefined && state.battle) {
    const btn=$('moves').children[+focus];
    (btn && !btn.disabled?btn:$('moves').firstChild).focus({preventScroll:true});
  }
}
$('intent').onclick=()=>{
  const b=state.battle, active=b.party[b.active], foe=b.enemies[b.foe], next=movesFor(foe)[b.intent];
  openMenu('Battle forecast');
  body.append(el('small',species[foe.id].name+' · '+species[foe.id].element),
    el('b',next.name+' · '+next.element+' · '+preview(foe,active,next)+' incoming damage'),
    el('p',next.description.replace('Spare wild foes. ','')),
    el('p','You act first. Guard cuts incoming damage in half. Marked adds 50% to the next hit. Switching changes the forecast.'),
    el('small',species[active.id].name+' · '+active.spark+'/2 spark'));
  for (const m of movesFor(active)) {
    const entry=el('article');
    entry.append(el('b',m.name+' · '+m.element+' · '+(m.cost?'Costs '+m.cost:'Gain 1')+' ◆'),el('p',m.description));
    body.append(entry);
  }
};
$('heal').onclick=()=>command('heal');
$('catch').onclick=()=>command('capture');
$('flee').onclick=()=>command('flee');
function summary() {
  const r=state.report;
  const headline=({won:'Victory!',caught:'A new companion!',lost:'Party exhausted',fled:'Safe escape'})[r.status];
  $('prize').replaceChildren(sprite(r.id));
  $('foeName').textContent=r.name+' · '+r.turns+(r.turns===1?' turn':' turns');
  $('outcome').textContent=headline;
  $('details').textContent=r.log.join('\n');
  $('reward').textContent=r.reward||'';
  $('continue').hidden=!!daily;
  if (daily && !daily.existing) {
    const score=r.won?Math.max(1,1000-20*r.turns+state.party.filter(m=>m.hp).length*50):0;
    finishDaily(daily,{won:r.won,score,headline,summary:score+' pts in '+r.turns+' turns'},{onFreePlay:()=>location.reload()});
  }
}
$('continue').onclick=()=>{
  if (daily || !state.report) return;
  state.report=null;
  state.note='';
  persist();
  render();
};

function openMenu(name) {
  stop();
  $('title').textContent=name;
  body.replaceChildren();
  if (!menu.open) {
    audio.play('uiClick');
    menu.showModal();
  }
}
$('close').onclick=()=>menu.close();
menu.onclose=()=>{if (screen==='field') field();draw();};
function card(m) {
  const p=el('article'), row=el('div',undefined,'row'), info=el('div');
  const {name,element}=species[m.id];
  const top=el('div',undefined,'between'), type=el('small',element);
  type.style.color=colors[element];
  top.append(el('b',name+' · Lv '+m.level),type);
  info.append(top,meter(m),el('div',m.hp+'/'+m.maxHp+' HP · '+(nextXP(m)?m.xp+'/'+nextXP(m)+' XP':'Max Lv'),'sub'));
  row.append(sprite(m.id),info);
  p.append(row);
  return p;
}
function party() {
  const b=state.battle;
  openMenu(b?'Switch companion':'Travel party');
  body.append(el('p',b?'Switching takes one turn. Your new ally takes the incoming hit.':
    'Your lead fights first. Tonics restore half a health bar. Visit a lodge to rest the whole team.'));
  state.party.forEach((m,i)=>{
    const p=card(m), actions=el('div',undefined,'row');
    if (b) {
      const foe=b.enemies[b.foe],skill=movesFor(foe)[b.intent];
      actions.append(button(i===b.active?'In battle':'Switch in · '+preview(foe,m,skill)+' incoming damage',
        ()=>{menu.close();command('switch',i);},!m.hp || i===b.active));
    } else {
      actions.append(button(i?'Lead':'Leading',()=>{lead(state,i);persist();party();},!m.hp || !i),
        button('Tonic ×'+state.tonics,()=>{tonic(state,i);audio.play('wildLight');persist();party();},
          m.hp===m.maxHp || !state.tonics));
      if (state.reserve.length) actions.append(button('Trade out',()=>reserve(i)));
    }
    const details=el('details');
    details.append(el('summary','Moves'));
    for (const move of movesFor(m)) details.append(el('p',move.name+' · '+move.element+' · '+move.cost+' ◆ · '+move.description));
    p.append(actions,details);
    body.append(p);
  });
  if (!b) body.append(el('p',state.reserve.length+' in reserve · Four can travel together.'));
}
function reserve(i) {
  openMenu('Swap '+species[state.party[i].id].name);
  body.append(button('‹ Party',party));
  state.reserve.forEach((m,j)=>{
    const p=card(m);
    p.append(button('Bring along',()=>{exchange(state,i,j);persist();party();},!m.hp));
    body.append(p);
  });
}
function guide() {
  openMenu('Field guide · '+state.owned.length+'/18');
  const detail=el('article'),grid=el('div',undefined,'entry');
  const show=n=>{
    const {element,name,description,evolvesAt}=species[n];
    const strong=types.filter(t=>multiplier(element,t)>1);
    const line=el('small',name+' · '+element);
    line.style.color=colors[element];
    detail.replaceChildren(line,el('p',description),el('div','Strong against '+strong.join(' & ')+(evolvesAt?' · Evolves at Lv '+evolvesAt:''),'sub'));
    for (const [i,b] of [...grid.children].entries()) b.setAttribute('aria-pressed',i===n);
  };
  for (const {id:n,name} of species) {
    const seen=state.seen.includes(n),owned=state.owned.includes(n);
    const b=button('',()=>show(n),!seen);
    const img=sprite(n);
    if (!seen) img.className='hiddenForm';
    b.append(img,el('div',seen?(owned?'★ ':'')+name:'???'));
    grid.append(b);
  }
  show(state.party[0].id);
  body.append(detail,el('p','★ Collected · Tap any creature you have seen.'),grid);
}
function chart(w,items) {
  const {rows}=areas[w.area];
  const canvas=el('canvas');
  canvas.width=rows[0].length*8;
  canvas.height=rows.length*8;
  canvas.className='chart';
  canvas.setAttribute('aria-label','Area map of '+areas[w.area].name);
  const g=canvas.getContext('2d');
  const inks={'~':'#186596','#':'#17624e','^':'#48536d',',':'#7ec576',':':'#dfbd80','=':'#b87952','_':'#bb98ad'};
  rows.forEach((r,y)=>[...r].forEach((c,x)=>{
    g.fillStyle=inks[c] || '#aaa475';
    g.fillRect(8*x,8*y,8,8);
    if (c===',' || c==='#') {
      g.fillStyle='#0c523978';
      g.fillRect(8*x+2,8*y+2,2,4);
      g.fillRect(8*x+4,8*y+1,2,3);
    }
  }));
  function mark(x,y,color) {
    g.fillStyle='#102339';
    g.fillRect(8*x,8*y,8,8);
    g.fillStyle=color;
    g.fillRect(8*x+1,8*y+1,6,6);
  }
  for (const o of items) mark(o.x,o.y,o.focus?'#ffe352':o.kind==='healer'?'#ff6773':o.kind==='portal'?'#84f4ff':'#44506a');
  mark(w.x,w.y,'white');
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor((e.clientX-rect.left)*rows[0].length/rect.width);
    const y=Math.floor((e.clientY-rect.top)*rows.length/rect.height);
    menu.close();
    walkTo(x,y);
  };
  return canvas;
}
function journal() {
  openMenu('Trail journal');
  const w=state.world, goal=objective(w);
  const items=objects(w), focus=items.find(o=>o.focus);
  body.append(el('small',areas[w.area].name),el('b',goal));
  if (focus) {
    body.append(button('Walk to '+focus.name+' ▶',()=>{menu.close();walkTo(focus.x,focus.y);}));
  }
  body.append(chart(w,items),el('p','Tap the chart to walk. White marks your position, gold marks the objective and red marks a lodge.'),
    el('p','Walking stops for wild encounters. Look for crates and lantern lodges along the way.'),
    el('small','Places visited · '+state.visits.length+'/'+areas.length),
    el('p',state.visits.map(i=>areas[i].name).join('  ·  ')),
    el('small','Island record'),
    el('p',state.badges+'/3 lens shards · '+state.catches+' catches · '+state.wins+' battles won · '+w.steps+' steps'),
    el('p',cleared(w)?'Beacon restored! Seek rare creatures and rematches beyond the ferry.':
      'A storm shattered the lighthouse lens. Earn the three shards and beat the champion to light the way home.'),
    el('small','Progress saves in this browser'));
}
$('party').onclick=$('swap').onclick=party;
$('guide').onclick=guide;
$('journal').onclick=journal;

const keys={arrowup:'up',arrowdown:'down',arrowleft:'left',arrowright:'right',w:'up',a:'left',s:'down',d:'right'};
window.addEventListener('keydown',e=>{
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || blocked() || daily?.existing) return;
  const k=e.key.toLowerCase();
  if (screen==='field' && keys[k]) {
    e.preventDefault();
    if (!e.repeat) repeat(keys[k]);
    return;
  }
  if (e.repeat || e.target.closest('button,a') && (k===' ' || k==='enter')) return;
  if (screen==='field') {
    const key={p:'party',j:'journal',g:'guide',' ':'use',enter:'use'}[k];
    if (key) {e.preventDefault(); $(key).click();}
  } else if (screen==='fight') {
    if (/^[1-4]$/.test(k)) $('moves').querySelector('[data-move="'+(Number(k)-1)+'"]')?.click();
    const key={p:'swap',c:'catch',t:'heal',f:'flee'}[k];
    if (key && !$(key).hidden) $(key).click();
  } else if (screen==='intro') {
    if (k==='arrowleft' || k==='arrowright') pick((choice+(k==='arrowright'?3:6))%9);
    if (k==='enter') $('begin').click();
  } else if (screen==='result' && (k==='enter' || k===' ')) {
    e.preventDefault();
    $('continue').click();
  }
});
window.addEventListener('keyup',e=>{if (held && keys[e.key.toLowerCase()]===held) stop();});
if (daily?.existing) showDailyDialog(daily,{onFreePlay:()=>location.reload()});
else {
  if (daily) persist();
  render();
  // No continuous animation work in hidden tabs, menus or motion-reduced play.
  setInterval(()=>{
    if (!document.hidden && !menu.open && !still() && screen!=='result') {frame++;draw();}
  },100);
}
