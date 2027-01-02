import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { storage } from '../../shared/storage.js';
import { audio } from '../../shared/audio.js';
import { createDailySession, finishDaily, showDailyDialog, leaveDailyUrl } from '../../shared/daily-ui.js';
import { WIDTH, STEP, stepFrame, arenas, createRun, tick, steer, advance, ended, multiplier, snapshot, restore } from './engine.js';
import { Court } from './render.js';

const id='prism-break';
const $=name=>document.getElementById(name);
const court=$('court'), picker=$('picker');
initGameShell({id,title:'Prism Break',accent:'#70f6ff',subtitle:'Brick arcade',helpHtml:`
  <p>Launch the ball and clear every brick. Move the paddle with your mouse, drag anywhere on the court or use ← → or A and D. Use Space to launch or pause. Press P to pause or resume.</p>
  <p>Hit near an edge for a sharper angle. With three bricks left, a centre hit aims at the nearest one. After three returns with no brick hits, the next catch aims automatically. White diamonds count remaining layers. A star bursts through one layer of each neighbouring brick.</p>
  <p>Catch falling capsules with your paddle. ↔ widens it for 14 seconds, ◇ guards one miss and Ⅲ releases up to two extra balls. Losing the last ball costs a life. Clear an arena to recover one life, up to three.</p>
  <p>Break a brick for 100 points or chip it for 35. Every three hits before a paddle return raise the multiplier for the next hit, up to ×5. A catch adds 150. Each clear earns 500 plus 150 per remaining life.</p>
  <p>Choose Arenas for the original ten stages or ten faster Overdrive stages. Catch a gold » capsule in Overdrive to drill through three bricks, breaking all their layers. All balls share those charges.</p>
  <p>Each circuit tracks separate single-ball and multiball bests. Practise any arena without affecting your run or records. Each daily has three seeded arenas with multiball and one recorded attempt.</p>`});
const view=new Court(court);
let daily=createDailySession(id,'Prism Break');
const seed=daily ? Math.floor(daily.rng()*0x100000000) : 0;
const preference=()=>storage.get(id+':multi',true)!==false;
let game, paused=false, best=0, target=0, pointer=null;
let raf=0, previous=0, debt=0, checkpoint=0;
const keys=new Set();
const slot=()=>id+(daily?':daily':':current');
const recordKey=()=>daily?'dailyBest':game.overdrive?(game.multi?'overdriveMultiBest':'overdriveSoloBest'):
  game.multi?'multiBest':'soloBest';
const fmt=n=>n.toLocaleString('en-US');
function save() {
  if (game.mode==='practice') return;
  const done=ended(game);
  storage.set(slot(),{version:1,date:daily?.key,updated:Date.now(),done,
    state:done?null:snapshot(game)});
  checkpoint=game.ticks;
}
function saved() {
  const data=storage.get(slot());
  return data?.version===1 && data.date===daily?.key
    ? restore(data.state,daily?'daily':'campaign',daily?seed:0) : null;
}

function resetInput() {
  keys.clear();
  pointer=null;
  target=game.paddle;
  previous=0;
  debt=0;
}
function install(run) {
  game=run;
  best=storage.getGameStats(id).extra?.[recordKey()]||0;
  paused=game.phase==='playing';
  checkpoint=game.ticks;
  resetInput();
  cancelAnimationFrame(raf);
  raf=0;
  show();
}
function campaign() {
  leaveDailyUrl();
  daily=null;
  install(saved() || createRun({multi:preference()}));
}

function record() {
  if (game.mode==='practice') return;
  const stats=storage.getGameStats(id);
  const extra=stats.extra||{};
  const key=recordKey();
  best=Math.max(extra[key]||0,game.score);
  const won=game.phase==='won';
  storage.updateGameStats(id,{
    gamesPlayed:stats.gamesPlayed+Number(ended(game)),
    gamesWon:stats.gamesWon+Number(won),
    highScore:daily ? stats.highScore : game.score,
    extra:{[key]:best,peak:Math.max(game.peak,extra.peak||0),
      splits:Math.max(game.splits,extra.splits||0),
      furthest:Math.max(daily||game.overdrive?0:game.cleared,extra.furthest||0),
      overdriveFurthest:Math.max(game.overdrive?game.cleared:0,extra.overdriveFurthest||0)}
  });
  if (daily && ended(game)) {
    finishDaily(daily,{won,score:game.score,headline:won?'Circuit complete':'Run over',
      summary:fmt(game.score)+' points · '+game.cleared+'/3 cleared'},{onFreePlay:campaign});
  }
}

const fields=Object.fromEntries(['mode','arena','score','best','chain','lives','left','boost','tip','headline','result','detail','restart','action'].map(k=>[k,$(k)]));
function put(name,text) {
  if (fields[name].textContent!==text) fields[name].textContent=text;
}
function hud() {
  put('score',fmt(game.score));
  put('chain','×'+multiplier(game));
  put('lives','♥'.repeat(game.lives)||'0');
  fields.lives.setAttribute('aria-label',String(game.lives));
  put('left',game.remaining+' brick'+(game.remaining===1?'':'s'));
  const effects=[];
  if (game.wide>0) effects.push('↔ '+Math.ceil(game.wide)+'s');
  if (game.shield) effects.push('◇ Guard');
  if (game.pierce) effects.push('» Pierce '+game.pierce);
  if (game.balls.length>1) effects.push(game.balls.length+' balls');
  put('boost',effects.join(' · ') || (game.multi?'Multiball':'Single ball'));
  if (game.phase==='playing' && !paused) {
    put('tip',game.emptyReturns>=3?'Aim assist ready on your next catch.':
      game.remaining<=3?'Centre hits target a remaining brick.':'Hit the edges to angle your shots.');
  }
}
function show() {
  const practice=game.mode==='practice';
  const phase=paused?'paused':game.phase;
  const num=game.route[game.stage];
  const finished=ended(game);
  const cleared=phase==='cleared';
  const overlay=paused||cleared||finished;
  document.querySelector('main').dataset.phase=phase;
  put('mode',practice?'Practice · '+(num+1)+'/'+arenas.length:
    (daily?'Daily #'+daily.number:game.overdrive?'Overdrive':'Campaign')+' · '+(game.stage+1)+'/'+game.route.length);
  put('arena',arenas[num].name);
  put('best',practice||!best?'—':fmt(best));
  $('overlay').hidden=!overlay;
  $('choose').hidden=!!daily;
  $('restart').hidden=!!daily||finished;
  $('split').hidden=!game.multi;
  $('pierce').hidden=!game.overdrive;
  put('restart',practice?'Retry':'New run');
  put('action',phase==='paused'?'Resume':phase==='playing'?'Pause':cleared?'Next arena →':
    finished?(daily?'Daily complete':practice?'Retry':'Play again'):'Launch');
  $('action').disabled=!!daily && finished;
  if (overlay) {
    put('headline',paused?'Paused':cleared?'Arena clear':phase==='lost'?'Run over':practice?'Arena clear':daily?'Circuit complete':'Campaign clear');
    put('result',paused?arenas[num].name:fmt(game.score)+' points');
    put('detail',paused?'Resume when ready':cleared?'Up next · '+arenas[game.route[game.stage+1]].name:
      game.cleared+'/'+game.route.length+' cleared · '+game.peak+' best chain');
  }
  put('tip',paused?'Your ball and paddle are frozen.':cleared?'Your next serve starts with '+Math.min(3,game.lives+1)+' lives.':
    finished?(practice?'Retry or return to your campaign from Arenas.':'Best chain · '+game.peak+' hits. Capsules caught · '+game.catches+'.'):
    'Tap to launch. Drag or use ← → to move.');
  hud();
  view.draw(game);
}

function pause() {
  if (!game || paused || game.phase!=='playing') return;
  paused=true;
  cancelAnimationFrame(raf);
  raf=0;
  resetInput();
  save();
  show();
}
function startNew(multi,overdrive=game.overdrive) {
  if (daily) return;
  pause();
  const active=game.mode==='practice'?saved():game;
  if (active && !ended(active) && (active.ticks || active.phase==='playing') &&
      !confirm('Start again and replace the saved campaign?')) return;
  storage.set(id+':multi',multi);
  install(createRun({multi,overdrive}));
  save();
}
function retry() {
  if (game.mode==='practice') install(createRun({mode:'practice',arena:game.route[0],multi:game.multi}));
  else startNew(game.multi);
}
function action() {
  if (isHelpOpen() || picker.open || daily?.finished) return;
  if (ended(game)) return retry();
  if (game.phase==='playing' && !paused) return pause();
  if (paused) paused=false;
  else advance(game);
  resetInput();
  save();
  show();
  schedule();
}
let hitThisFrame=false;
function effect(type,obj) {
  if (type==='hit') {
    view.hit(obj);
    if (!hitThisFrame) audio.play('prism',{armored:obj.hp>0,burst:obj.kind==='X',combo:game.combo});
    hitThisFrame=true;
  } else audio.play(type==='catch'?'powerup':type);
}

function schedule() {
  if (!raf && !paused && (game.phase==='playing' || (game.phase==='ready' && keys.size))) {
    raf=requestAnimationFrame(frame);
  }
}
function frame(now) {
  raf=0;
  if (paused) return;
  if (document.hidden || isHelpOpen() || picker.open) { keys.clear(); pause(); return; }
  const dt=previous ? Math.min(.1,(now-previous)/1000) : 0;
  previous=now;
  hitThisFrame=false;
  const direction=Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
  const ready=game.phase==='ready';
  const oldBalls=game.balls.length, oldWide=Math.ceil(game.wide), oldCatches=game.catches;
  const oldCombo=game.combo, oldFocus=game.emptyReturns, oldShield=game.shield;
  debt=stepFrame(debt,dt,()=>{
    if (direction) target=game.paddle+direction*660*STEP;
    if (ready) steer(game,target);
    else tick(game,target,effect);
    return ready || game.phase==='playing';
  });
  if (!ready && game.phase!=='playing') {
    audio.play(game.phase==='ready' ? 'wrong' : game.phase==='lost' ? 'lose' : 'win');
    resetInput();
    if (game.phase!=='ready') record();
    save();
    show();
    return;
  }
  if (game.ticks-checkpoint>=360) save();
  if (hitThisFrame || oldBalls!==game.balls.length || oldWide!==Math.ceil(game.wide) ||
      oldCatches!==game.catches || oldCombo!==game.combo || oldFocus!==game.emptyReturns ||
      oldShield!==game.shield) hud();
  view.draw(game,dt);
  schedule();
  if (!raf) previous=0;
}

function pointerX(e) {
  const box=court.getBoundingClientRect();
  return (e.clientX-box.left)*WIDTH/box.width;
}
court.addEventListener('pointerdown',e=>{
  if (pointer!==null || e.button!==0 || paused || !['ready','playing'].includes(game.phase)) return;
  if (game.phase==='ready') {
    steer(game,pointerX(e));
    action();
  } else target=pointerX(e);
  pointer=e.pointerId;
  court.setPointerCapture(pointer);
});
court.addEventListener('pointermove',e=>{
  if (paused || (pointer!==e.pointerId && (pointer!==null || e.pointerType!=='mouse'))) return;
  if (game.phase==='playing') target=pointerX(e);
  if (game.phase==='ready') {
    steer(game,pointerX(e));
    target=game.paddle;
    view.draw(game);
  }
});
court.addEventListener('lostpointercapture',e=>{if(pointer===e.pointerId) pointer=null;});
court.addEventListener('pointercancel',e=>{if(pointer===e.pointerId) pause();});
window.addEventListener('keydown',e=>{
  if (e.ctrlKey || e.metaKey || e.altKey || isHelpOpen() || picker.open) return;
  const key=e.key.toLowerCase();
  if (['arrowleft','arrowright','a','d'].includes(key)) {
    e.preventDefault();
    keys.add(key);
    schedule();
  } else if (key==='p' || key===' ' || key==='escape') {
    if (key===' ' && e.target.closest('button,a') && e.target!==$('action')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (key==='escape') pause();
    else if (key===' ' || game.phase==='playing') action();
  }
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
$('action').onclick=action;
$('restart').onclick=retry;
$('choose').onclick=()=>{
  pause();
  $('return').hidden=game.mode!=='practice';
  $('multi').checked=preference();
  picker.showModal();
};
$('return').onclick=()=>{ picker.close();campaign();$('action').focus(); };
$('fresh').onclick=()=>{ picker.close();startNew($('multi').checked,false);$('action').focus(); };
$('overdrive').onclick=()=>{ picker.close();startNew($('multi').checked,true);$('action').focus(); };
arenas.forEach(({name},arena)=>{
  const b=document.createElement('button');
  b.dataset.arena=arena;
  b.innerHTML='<b>'+String(arena+1).padStart(2,'0')+'</b>'+name;
  b.onclick=()=>{
    picker.close();
    install(createRun({mode:'practice',arena,multi:$('multi').checked}));
    $('action').focus();
  };
  $('arenas').append(b);
});
function suspend() {
  keys.clear();
  pause();
}
window.addEventListener('blur',suspend);
window.addEventListener('pagehide',suspend);
document.addEventListener('visibilitychange',()=>{if(document.hidden) suspend();});
window.addEventListener('orientationchange',suspend);
document.querySelector('.shell-header').addEventListener('click',e=>{
  if (e.target.closest('[aria-label="How to Play"],[aria-label="Settings"],a')) suspend();
});
view.resize();
if (daily?.existing) {
  const result=daily;
  campaign();
  showDailyDialog(result);
} else if (daily) install(saved()||createRun({mode:'daily',seed}));
else campaign();
new ResizeObserver(()=>{view.resize();view.draw(game);}).observe(court);
