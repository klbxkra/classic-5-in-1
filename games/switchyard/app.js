import { audio } from '../../shared/audio.js';
import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { storage } from '../../shared/storage.js';
import { createDailySession, finishDaily, showDailyDialog, leaveDailyUrl } from '../../shared/daily-ui.js';
import { parse, solved, step, walks, pushes, directions, trapped } from './engine.js';
import { rooms, lines, dispatch } from './rooms.js';

const id='switchyard';
initGameShell({ id, title:'Switchyard', subtitle:'Freight puzzles', accent:'#ffc566', helpHtml:`
  <p>Guide the blue engine and push every orange crate onto a dashed bay. You can push one crate at a time. You cannot pull.</p>
  <p>Tap a tile to walk. Tap a crate and choose an arrow to walk around it and push. Undo reverses the entire action. A crate against two walls can get stuck permanently.</p>
  <p>Earn a star for finishing, a second for matching par and a third for doing both without hints. Only pushes count. Retry starts a fresh attempt. Every room saves separately.</p>
  <p>Move with the arrow keys or WASD. U undoes, Y redoes and H shows a suggested push. The daily has separate progress and results.</p>` });

const $=name=>document.getElementById(name);
const yard=$('yard'), map=$('map');
const arrows='↑→↓←', names=['up','right','down','left'];
const box=`<svg class="box" viewBox="0 0 64 64" aria-hidden="true">
  <rect x="4" y="4" width="56" height="57" rx="7" fill="#60371f"/>
  <rect x="4" y="2" width="56" height="54" rx="6" fill="currentColor"/>
  <path fill="#1a1b29" opacity=".35" d="M11 9h42v40H11z"/>
  <path stroke="#152135" opacity=".35" stroke-width="2" d="M11 22H53M11 35H53"/>
  <path stroke="currentColor" stroke-width="7" d="M9 8l45 42M54 8L9 50"/>
  <path stroke="white" opacity=".5" stroke-width="2" d="M10 5h44"/>
  <g class="check"><circle cx="32" cy="29" r="17" fill="#123844"/><path d="M22 29l7 7 13-15" stroke="white" stroke-width="5" fill="none"/></g>
</svg>`;
const driver=`<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect x="7" y="16" width="50" height="44" rx="12" fill="#101d33"/>
  <rect x="11" y="9" width="42" height="45" rx="9" fill="#29a3fc" stroke="#0c3159" stroke-width="2"/>
  <path d="M14 19Q14 9 24 9H40Q50 9 50 19" fill="#aff2ff"/>
  <path d="M17 24h30v14l-6 4H23l-6-4z" fill="#10243b"/>
  <path d="M24 28v6M40 28v6" stroke="white" stroke-width="4" stroke-linecap="round"/>
  <path d="M16 49H48" stroke="#ffdf79" stroke-width="5" stroke-dasharray="5 4"/>
  <path d="M26 8h12" stroke="#f59b28" stroke-width="6" stroke-linecap="round"/>
</svg>`;
let daily=createDailySession(id,'Switchyard');
let roomRecord, index, room, state, history, future, assisted, selected, worker, tiles;
const record=()=>storage.getGameStats(id).extra?.rooms || {};
const key=()=>daily ? id+':daily' : id+':room:'+index;
const label=i=>'row '+(1+Math.floor(i/room.width))+', column '+(1+i%room.width);
function save() {
  const meta={version:1,index,updated:Date.now(),moves:history.length,done:solved(room,state)};
  storage.set(key(),{...meta,date:daily?.key,actions:history.map(a=>a.route),future,assisted});
  if (!daily) storage.set(id+':current',meta);
}
function cancelSearch() {
  worker?.terminate();
  worker=null;
  $('hint').textContent='Hint';
}
function apply(route) {
  if (typeof route!=='string' || !/^[urdl]*[URDL]?$/.test(route) || !route || route.length>room.floor.size) return false;
  let next=state;
  for (const c of route) {
    const after=step(room,next,c);
    if (!after || (after.pushes>next.pushes)!==directions.includes(c)) return false;
    next=after;
  }
  history.push({before:state,route});
  state=next;
  return true;
}
function openRoom(n,reset=false) {
  cancelSearch();
  index=Number.isInteger(n) && rooms[n] ? n : 0;
  room=parse(daily ? dispatch(daily.number).rows : rooms[index].rows);
  state=room.start;
  history=[];
  future=[];
  assisted=false;
  selected=null;
  const saved=storage.get(key());
  if (!reset && saved?.version===1 && saved.index===index && saved.date===daily?.key && Array.isArray(saved.actions)) {
    for (const route of saved.actions) if (solved(room,state) || !apply(route)) break;
    future=Array.isArray(saved.future) ? saved.future : [];
    assisted=!!saved.assisted;
  }
  $('zone').textContent=daily ? 'Daily dispatch #'+daily.number : lines[Math.floor(index/5)]+' · '+(index+1)+'/'+rooms.length;
  $('name').textContent=rooms[index].name;
  $('rooms').disabled=!!daily;
  $('par').textContent=rooms[index].par;
  roomRecord=daily ? null : record()[index];
  yard.style.setProperty('--w',room.width);
  yard.style.setProperty('--h',room.height);
  tiles=Array.from({length:room.width*room.height},(_,i)=>{
    const floor=room.floor.has(i);
    const el=document.createElement(floor?'button':'div');
    el.className=floor ? 'track'+(room.bays.has(i)?' bay':'') : 'wall';
    if (floor) {
      el.dataset.tile=i;
      el.onclick=()=>tap(i);
    }
    return el;
  });
  yard.replaceChildren(...tiles);
  draw();
  save();
}
function draw(text='',hint=null) {
  const done=solved(room,state);
  const stuck=trapped(room,state.crates);
  const choices=selected==null ? [] : pushes(room,state).filter(p=>p.box===selected && (!hint || p.dest===hint.dest));
  $('count').textContent=state.pushes;
  $('bays').textContent=state.crates.filter(i=>room.bays.has(i)).length+'/'+room.bays.size;
  $('best').textContent=daily ? '—' : roomRecord?.best ?? '—';
  $('undo').disabled=done || !history.length;
  $('redo').disabled=done || !future.length;
  $('retry').disabled=!!daily && done;
  $('hint').disabled=done;
  $('next').hidden=!done || !!daily;
  $('next').textContent=index===rooms.length-1 ? 'View route map' : 'Next room →';
  $('message').classList.toggle('clear',done);
  const tip=daily ? 'Load every bay. Match par in as few pushes as you can.' :
    index===0 && !history.length ? 'Tap the orange crate, then →. Push it onto the dashed bay.' :
    index===1 ? 'Walk behind the crate to change push direction.' :
    index===2 ? 'Avoid corners unless they contain a bay.' :
    'Tap a tile to walk or a crate to see available pushes.';
  $('message').textContent=done ? (daily ? 'Dispatch complete!' :
    'Room cleared · '+stars(roomRecord?.stars||1)+' best') : text ||
    (stuck ? 'A crate cannot reach a bay. Undo the last push.' : tip);
  for (const i of room.floor) {
    const el=tiles[i], crate=state.crates.includes(i);
    const option=choices.find(c=>c.dest===i);
    const dir=option ? room.delta.indexOf(i-selected) : -1;
    const piece=state.player===i?'driver':crate?'crate':'floor';
    const code=piece+dir;
    if (el.dataset.state!==code) {
      el.dataset.state=code;
      el.innerHTML=option ? '<span>'+arrows[dir]+'</span>' : crate ? box : state.player===i ? driver : '';
      el.classList.toggle('target',!!option);
      el.setAttribute('aria-label',label(i)+', '+(option?'push '+names[dir]:piece)+(room.bays.has(i)?', bay':''));
    }
    el.classList.toggle('selected',i===selected);
    el.disabled=done;
  }
}
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
function finish() {
  const stats=storage.getGameStats(id);
  const records=record();
  const par=state.pushes===rooms[index].par;
  const earned=par ? (assisted?2:3) : 1;
  if (!daily) {
    const previous=records[index];
    records[index]={best:Math.min(previous?.best??Infinity,state.pushes),stars:Math.max(previous?.stars||0,earned)};
    roomRecord=records[index];
  }
  const total=Object.values(records).reduce((sum,r)=>sum+r.stars,0);
  storage.updateGameStats(id,{gamesPlayed:stats.gamesPlayed+1,gamesWon:stats.gamesWon+1,
    extra:{rooms:records,stars:total,cleared:Object.keys(records).length}});
  if (daily) finishDaily(daily,{won:true,headline:'Dispatch complete',score:Math.max(1,1000-state.pushes),
    summary:state.pushes+' pushes · Par '+rooms[index].par+(assisted?' · Hint used':'')},{onFreePlay:free});
}
function move(route,redo=false) {
  if (solved(room,state)) return;
  cancelSearch();
  selected=null;
  if (!apply(route)) {
    audio.play('cardReject');
    return draw('Blocked. Push one crate at a time into open space.');
  }
  const before=history.at(-1).before;
  if (solved(room,state)) audio.play('win');
  else if (redo) audio.play('redo');
  else if (before.pushes===state.pushes) audio.play('step');
  else audio.play('crate',{docked:room.bays.has(state.crates[before.crates.indexOf(state.player)])});
  if (!redo) future=[];
  if (solved(room,state)) finish();
  draw();
  if (!document.documentElement.hasAttribute('data-reduce-motion') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const slide=(from,to)=>{
      const x=from%room.width-to%room.width;
      const y=Math.floor(from/room.width)-Math.floor(to/room.width);
      tiles[to].querySelector('svg')?.animate([
        {transform:'translate('+x*100+'%,'+y*100+'%)'}, {transform:'none'}
      ],{duration:105,easing:'ease-out'});
    };
    // Never draw a shortcut through a wall when a tap includes a long walk.
    if (route.length===1) slide(before.player,state.player);
    if (before.pushes!==state.pushes) slide(state.player,state.crates[before.crates.indexOf(state.player)]);
  }
  save();
}
function tap(i) {
  if (solved(room,state)) return;
  cancelSearch();
  const paths=walks(room,state);
  const options=pushes(room,state,paths);
  const target=options.find(c=>c.box===selected && c.dest===i);
  if (target) return move(target.route);
  if (state.crates.includes(i)) {
    selected=selected===i?null:i;
    if (selected==null) return draw();
    return draw(options.some(c=>c.box===i) ? 'Choose an arrow to push. Tap the crate again to cancel.' :
      'No space to push this crate. Try another or undo.');
  }
  selected=null;
  if (paths.get(i)) move(paths.get(i));
  else draw(i===state.player?'':'The driver cannot walk through crates.');
}
function drive(c) {
  const dest=state.player+room.delta[directions.indexOf(c)];
  move(state.crates.includes(dest)?c:c.toLowerCase());
}
$('undo').onclick=()=>{
  cancelSearch();
  selected=null;
  const last=history.pop();
  audio.play('undo');
  future.push(last.route);
  state=last.before;
  draw();
  save();
};
$('redo').onclick=()=>move(future.pop(),true);
$('retry').onclick=()=>{
  if (solved(room,state) || !history.length || confirm('Restart this room and clear the current attempt?')) openRoom(index,true);
};
$('hint').onclick=()=>{
  selected=null;
  if (worker) { cancelSearch(); draw(); return; }
  draw('Checking possible pushes…');
  $('hint').textContent='Cancel';
  worker=new Worker(new URL('./guide.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{
    cancelSearch();
    if (data==='limit') return draw('Search limit reached. Try undoing a push.');
    if (!data) return draw('No solution from here. Undo a push or retry.');
    const hint=pushes(room,state).find(c=>data.startsWith(c.route));
    selected=hint.box;
    assisted=true;
    save();
    draw('Push the crate at '+label(hint.box)+' '+names[room.delta.indexOf(hint.dest-hint.box)]+'.',hint);
  };
  worker.onerror=()=>{ cancelSearch(); draw('Hint unavailable. You can still play.'); };
  worker.postMessage({room,state});
};
$('rooms').onclick=()=>{
  cancelSearch();
  selected=null;
  draw();
  const records=record();
  $('routes').replaceChildren();
  $('progress').textContent=Object.values(records).reduce((sum,r)=>sum+r.stars,0)+' / '+rooms.length*3+' stars';
  rooms.forEach((r,i)=>{
    if (!(i%5)) {
      const h=document.createElement('h3');
      h.textContent=lines[i/5];
      $('routes').append(h);
    }
    const b=document.createElement('button');
    b.dataset.room=i;
    b.setAttribute('aria-current',String(i===index));
    b.title=r.name+' · Par '+r.par;
    b.innerHTML=(i+1)+'<span>'+stars(records[i]?.stars??0)+'</span>';
    b.setAttribute('aria-label',(i+1)+' '+b.title+', '+(records[i]?.stars??0)+' stars');
    b.onclick=()=>{map.close();openRoom(i);};
    $('routes').append(b);
  });
  map.showModal();
};
$('next').onclick=()=>index===rooms.length-1 ? $('rooms').click() : openRoom(index+1);
for (const b of document.querySelectorAll('[data-dir]')) b.onclick=()=>drive(b.dataset.dir);
window.addEventListener('keydown',e=>{
  if (e.ctrlKey || e.altKey || e.metaKey || map.open || isHelpOpen() ||
      document.querySelector('.shell-modal-backdrop.is-open,dialog[open]')) return;
  const key=e.key.toLowerCase();
  const dir={arrowup:'U',w:'U',arrowright:'R',d:'R',arrowdown:'D',s:'D',arrowleft:'L',a:'L'}[key];
  if (dir) {e.preventDefault(); drive(dir);}
  if (!e.repeat && ['u','y','h'].includes(key)) $({u:'undo',y:'redo',h:'hint'}[key]).click();
});
function free() {
  leaveDailyUrl();
  daily=null;
  openRoom(storage.get(id+':current')?.index);
}
if (daily?.existing) { const session=daily; free(); showDailyDialog(session); }
else if (daily) openRoom(dispatch(daily.number).index);
else free();
