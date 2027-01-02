import { audio } from '../../shared/audio.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { storage } from '../../shared/storage.js';
import { createDailySession, finishDaily, showDailyDialog, leaveDailyUrl } from '../../shared/daily-ui.js';
import { SUITS, suitOf, isRed, cardName, cardLabel, RANK_LABELS, rankOf } from '../klondike/engine.js';
import { deal, dailyDeal, legal, move, run, safeHome, capacity, won, solve, tour, tourStars } from './engine.js';

const id = 'freecell';
initGameShell({id,title:'FreeCell',accent:'#5eead4',subtitle:'Open table',helpHtml:`
<p>Build down in alternating colours. Send each suit home from ace to king. Cards at home stay there.</p>
<p>Tap a card, then its destination, or drag. Select the first card of a run to carry it. Any card fits an empty column. Each open cell holds one card. Deal → Cell tour offers four chapters with fewer cells each time. Striped spaces are closed.</p>
<p>A group can carry one more card than your free cells. Each empty column doubles this, except the destination itself. Use Deal → Practice to try it.</p>
<p>Safe ↑ sends low or fully supported cards home. Hint runs a bounded search. Tab and Enter select, U undoes, R redoes and Escape cancels.</p>`});
const $ = name => document.getElementById(name);
const table = $('table'), menu = $('menu'), input = menu.querySelector('input');
const message = text => { $('status').textContent = text; };
let daily = createDailySession(id,'FreeCell');
let stage, assisted;
let seed, board, actions, future, selected, history, practice, drag;
const key = () => stage ? 'freecell:stage:'+stage.seed : id + (daily ? ':daily' : ':current');
const label = i => i<8 ? 'column '+(i+1) : i<12 ? 'cell '+(i-7) : 'home '+SUITS[i-12];
const random = () => 1+Math.floor(Math.random()*999999);
const valid = n => Number.isInteger(n) && n>=1 && n<=999999;
const best = n => storage.get('freecell:best:'+n,null);
function save() {
  if (!practice) storage.set(key(),{version:1,seed,assisted,date:daily?.key,actions,future,won:won(board),updated:Date.now()});
}
function load(n, saved, tutorial=false) {
  practice=tutorial;
  seed=n;
  actions=[];
  history=[];
  future=[];
  selected=drag=null;
  assisted=false;
  board=deal(n,tutorial ? 4 : stage?.cells);
  if (stage && !tutorial) storage.set('freecell:lastStage',{number:tour.indexOf(stage)+1,seed});
  if (tutorial) {
    // A three-card transfer needs two open cells. Filling another blocks it.
    board = [[6,18,4],[20],[10],[22],[9],[31],[28],[30],[11],[15],[],[],[],[],[],[]];
  } else if (saved?.seed===n && !saved.won && Array.isArray(saved.actions)) {
    assisted=Boolean(saved.assisted);
    for (const action of saved.actions) {
      const next = Array.isArray(action) && move(board,...action);
      if (!next) break;
      history.push(board);
      board=next;
      actions.push(action);
    }
    future = Array.isArray(saved.future) && saved.future.every(Array.isArray) && actions.length===saved.actions.length ? saved.future : [];
  }
  $('choose').textContent = practice ? 'Exit lesson' : stage ? 'Stage '+(tour.indexOf(stage)+1) : (daily ? 'Daily ' : 'Deal ') + '#' + n;
  $('choose').disabled = Boolean(daily);
  draw();
  save();
}
function openStage(level) {
  stage=level;
  const url=new URL(location.href);
  url.searchParams.delete('deal');
  url.searchParams.set('stage',tour.indexOf(stage)+1);
  window.history.replaceState(null,'',url);
  load(stage.seed,storage.get(key()));
}
function resume(n) {
  stage=null;
  const saved = storage.get(key());
  if (daily) return load(dailyDeal(daily.rng),saved?.date===daily.key ? saved : null);
  if (valid(n) && saved && !saved.won && saved.seed!==n && saved.actions?.length &&
      !confirm('Replace the unfinished numbered deal?')) n=saved.seed;
  const number = valid(n) ? n : valid(saved?.seed) && !saved.won ? saved.seed : random();
  load(number,saved);
  const url = new URL(location.href);
  url.searchParams.delete('stage');
  url.searchParams.set('deal',number);
  window.history.replaceState(null,'',url);
}
function free() {
  leaveDailyUrl();
  daily=null;
  resume();
}

function play(action, redo=false) {
  const next = move(board,...action);
  if (!next) return false;
  history.push(board);
  board=next;
  actions.push(action);
  if (!redo) future=[];
  selected=null;
  return true;
}
function commit(cue) {
  audio.play(won(board) ? 'win' : cue || (actions.at(-1)?.[1] >= 12 ? 'cardFound' : 'cardPlace'));
  save();
  draw();
  if (practice || !won(board)) return;
  const stats=storage.getGameStats(id);
  const count=actions.length;
  if (stage) {
    const stars=stats.extra?.tour || {};
    storage.updateGameStats(id,{gamesPlayed:stats.gamesPlayed+1,gamesWon:stats.gamesWon+1,
      extra:{tour:{...stars,[seed]:Math.max(stars[seed]||0,tourStars(stage,count,assisted))}}});
    return;
  }
  const record=best(seed);
  if (!record || count<record) storage.set('freecell:best:'+seed,count);
  storage.updateGameStats(id,{gamesPlayed:stats.gamesPlayed+1,gamesWon:stats.gamesWon+1,
    extra:{fewest:Math.min(stats.extra?.fewest??Infinity,count)}});
  if (daily) finishDaily(daily,{won:true,score:Math.max(1,1000-count),headline:'All four suits home',summary:count+' moves'}, {onFreePlay:free});
}
function select(i,n) {
  if (!board[i] || won(board)) return;
  if (selected) {
    const [from,count]=selected;
    if (from!==i && play([from,i,count])) return commit();
    if (from!==i) {
      audio.play('cardReject');
      message(count>capacity(board,i) ? 'Not enough space. This destination allows '+capacity(board,i)+'.' : 'That move does not fit. Tap the selection to clear it.');
      return;
    }
    selected=null;
  } else if (i<12 && n>0) {
    if (n>run(board,i)) {
      audio.play('cardReject');
      return message('Select a descending run in alternating colours.');
    }
    audio.play('cardPick');
    selected=[i,n];
  }
  draw();
}
function draw() {
  const home=board.slice(12).flat().length;
  const max=capacity(board);
  $('meta').textContent = practice ? 'Practice · Three-card transfer' :
    home+'/52 home  ·  '+actions.length+' moves  ·  Carry '+max+(stage ? '  ·  Par '+stage.par+(assisted?' · Assisted':'') : '  ·  Best '+(best(seed)??'—'));
  $('retry').disabled=Boolean(daily?.finished);
  $('undo').disabled=!actions.length || won(board);
  $('redo').disabled=!future.length || won(board);
  $('auto').disabled=practice || !safeHome(board);
  $('hint').disabled=practice || won(board);
  const style=getComputedStyle(table);
  const width=(table.clientWidth-7*parseFloat(style.columnGap))/8;
  const h=Math.floor(Math.min(width*1.6,table.clientHeight*.265));
  const room=table.clientHeight-2*h-parseFloat(style.rowGap);
  const step=Math.max(11,Math.floor(Math.min(width*.80,room/Math.max(6,...board.slice(0,8).map(c=>c.length-1)))));
  table.style.setProperty('--card',h+'px');
  table.style.setProperty('--w',Math.min(width,h*.84)+'px');
  table.style.setProperty('--step',step+'px');
  const piles = board.map((col,i) => {
    const pile = document.createElement('div');
    if (!col) {
      pile.className='pile locked';
      pile.setAttribute('aria-label',label(i)+' closed');
      pile.setAttribute('role','img');
      pile.textContent='×';
      return pile;
    }
    pile.onclick=e=>{ if (e.target===pile && selected) select(i,0); };
    pile.className='pile'+(i>=12?' home':'');
    if (i<8 && step*(col.length-1)>room) pile.classList.add('long');
    pile.dataset.pile=i;
    const count=i<8 ? col.length : Math.min(1,col.length);
    for (let j=Math.max(0,count-1);j>=0;j--) {
      const c=col.at(-1-j);
      const b=document.createElement('button');
      b.dataset.n=count ? j+1 : 0;
      b.className=count ? 'card'+(isRed(c)?' red':'') : 'slot';
      b.setAttribute('aria-label',label(i)+', '+(count ? cardName(c) : 'empty'));
      b.style.top=(count ? step*(count-1-j) : 0)+'px';
      if (count) b.dataset.face=cardLabel(c);
      if (count) b.innerHTML=RANK_LABELS[rankOf(c)]+SUITS[suitOf(c)]+(!j ? '<b>'+SUITS[suitOf(c)]+'</b>' : '');
      else b.textContent=i>=12 ? SUITS[i-12] : i>=8 ? '◇' : '·';
      if (selected) {
        const [from,n]=selected;
        b.classList.toggle('chosen',from===i && j<n);
        b.classList.toggle('valid',!j && legal(board,from,i,n));
      }
      b.onclick=e=>{
        select(i,count ? j+1 : 0);
        if (!e.detail) table.querySelector('[data-pile="'+i+'"] button:last-child')?.focus();
      };
      pile.append(b);
    }
    return pile;
  });
  table.replaceChildren(...piles.slice(8),...piles.slice(0,8));
  // On short screens keep the playable end in view and allow vertical swipes to inspect the rest.
  for (const pile of table.querySelectorAll('.long')) pile.scrollTop=pile.scrollHeight;
  message(won(board) && stage ? tourStars(stage,actions.length,assisted)+'/3 stars! Tap Stage '+(tour.indexOf(stage)+1)+' to choose another deal.' :
    won(board) ? 'All suits home! Retry for fewer moves or choose a new deal.' :
    practice ? (board[1].length===4 ? 'Solved! You used both empty cells. Exit lesson to return.' :
      'Park 5♠ in a cell and see Carry drop. Undo, then move 7♠–6♥–5♠ onto 8♥.') :
    selected ? selected[1]+' selected · Capacity '+max+' onto cards, '+capacity(board,board.findIndex((c,i)=>i<8&&!c.length))+' to an empty column if available.' :
      stage ? 'Finish in '+stage.par+' moves for a bonus star.'+(assisted?'':' Avoid hints and undo for another.') :
      'Select a card or run, then tap its destination.');
}
table.onpointerdown=e=>{
  const card=e.target.closest('.card');
  if (!card || won(board)) return;
  drag={i:+card.parentElement.dataset.pile,n:+card.dataset.n,x:e.clientX,y:e.clientY,id:e.pointerId};
};
window.addEventListener('pointercancel',()=>{drag=null;});
window.addEventListener('pointerup',e=>{
  if (!drag || drag.id!==e.pointerId) return;
  const {x,y,i,n}=drag;
  drag=null;
  if (Math.hypot(e.clientX-x,e.clientY-y)<9) return;
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pile');
  const dest=target ? +target.dataset.pile : -1;
  selected=null;
  if (dest>=0 && play([i,dest,n])) commit();
  else { audio.play('cardReject'); draw(); }
});
$('undo').onclick=()=>{
  if (history.length && !won(board)) {
    assisted=true;
    future.push(actions.pop());
    board=history.pop();
    selected=null;
    commit('undo');
  }
};
$('redo').onclick=()=>{ if (future.length && !won(board) && play(future.pop(),true)) commit('redo'); };
$('auto').onclick=()=>{
  let action;
  while ((action=safeHome(board))) play(action);
  commit();
};
$('hint').onclick=()=>{
  audio.play('hint');
  const hintPath=solve(board,450);
  if (!hintPath?.length) return message('No path found within the search limit. Try clearing a cell or undoing.');
  assisted=true;
  save();
  const [from,to,n]=hintPath[0];
  selected=[from,n];
  draw();
  message('Winning path · Move '+cardLabel(board[from].at(-n))+' to '+label(to)+'.');
};
$('retry').onclick=()=>{
  if (!actions.length || won(board) || confirm('Retry this same deal from the beginning?')) load(seed,null,practice);
};
$('choose').onclick=()=>{
  if (practice) return stage ? openStage(stage) : resume();
  $('return').hidden=!stage;
  input.value=stage ? storage.get('freecell:current')?.seed || seed : seed;
  const stars=storage.getGameStats(id).extra?.tour || {};
  $('total').textContent=tour.reduce((sum,t)=>sum+(stars[t.seed]||0),0)+' / '+tour.length*3+' ★';
  const grid=$('tour');
  grid.replaceChildren();
  tour.forEach((level,i)=>{
    if (tour[i-1]?.cells!==level.cells) {
      const title=document.createElement('strong');
      title.textContent=level.cells+(level.cells===1?' open cell':' open cells');
      grid.append(title);
    }
    const b=document.createElement('button'),rating=document.createElement('small');
    const score=stars[level.seed]||0;
    b.textContent=i+1;
    rating.textContent=score ? '★'.repeat(score) : '·';
    b.append(rating);
    b.title='Stage '+(i+1)+' · Par '+level.par+' · '+score+' stars';
    b.setAttribute('aria-label',b.title);
    if (level===stage) b.setAttribute('aria-current','true');
    b.onclick=()=>{menu.close();if (level!==stage || won(board)) openStage(level);};
    grid.append(b);
  });
  input.oninput();
  menu.showModal();
};
input.oninput=()=>{ $('record').textContent=best(input.valueAsNumber) ? 'Best · '+best(input.valueAsNumber)+' moves' : 'No record yet'; };
$('number').onsubmit=e=>{e.preventDefault();menu.close();resume(input.valueAsNumber);};
$('copy').onclick=async()=>{
  if (!input.reportValidity()) return;
  const url=location.origin+location.pathname+'?deal='+input.valueAsNumber;
  try { await navigator.clipboard.writeText(url); $('record').textContent='Link copied'; }
  catch { $('record').textContent=url; }
};
$('lesson').onclick=()=>{menu.close();load(1,null,true);};
$('return').onclick=()=>{menu.close();resume();};
$('new').onclick=()=>{ menu.close();resume(random()); };
window.addEventListener('keydown',e=>{
  if (e.ctrlKey || e.metaKey || e.altKey || menu.open || isHelpOpen()) return;
  if (e.key==='Escape' && selected) {selected=null;draw();}
  if (e.key==='u') $('undo').click();
  if (e.key==='r') $('redo').click();
});
new ResizeObserver(()=>{ if (board) draw(); }).observe(table);
const requested=tour[Number(new URLSearchParams(location.search).get('stage'))-1];
if (!daily && requested) openStage(requested);
else if (daily?.existing) { const session=daily; free(); showDailyDialog(session); }
else resume(Number(new URLSearchParams(location.search).get('deal')));
