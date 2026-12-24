import { initGameShell, isHelpOpen } from '../../shared/shell.js';
import { storage } from '../../shared/storage.js';
import { createDailySession, finishDaily, showDailyDialog, leaveDailyUrl } from '../../shared/daily-ui.js';
import { gallery, clue } from './engine.js';

const id='pixel-picnic';
initGameShell({id,title:'Pixel Picnic',accent:'#fcd34d',subtitle:'Picture logic',helpHtml:`
<p>Numbers describe solid runs in order, separated by at least one gap. A clue of 2 1 means two filled squares, a gap, then a single square. Zero means leave the line empty.</p>
<p>Press and drag to paint. Mark gaps with Cross or right-click. Repeat a mark to erase it. Undo reverses an entire stroke. A crossed-out clue matches your current line. Check both directions.</p>
<p>Arrow keys move, Space paints, X crosses and U undoes. Complete pictures to collect them. Each puzzle saves separately.</p>`});
const $=id=>document.getElementById(id);
const grid=$('grid'), menu=document.querySelector('dialog');
let daily=createDailySession(id,'Pixel Picnic');
let puzzle, board, past, future, stroke, cells, rows, cols, tool=1, done;
const key=()=>id+(daily ? ':daily' : ':picture:'+puzzle.id);
function save() {
  const data={version:1,date:daily?.key,id:puzzle.id,board,past,future,done,updated:Date.now()};
  storage.set(key(),data);
  if (!daily) storage.set(id+':current',{id:puzzle.id,done,moves:past.length,updated:data.updated});
}
function start(index, reset=false) {
  puzzle=gallery[index] || gallery[0];
  const n=puzzle.size;
  const saved=storage.get(key());
  const resume=!reset && saved?.id===puzzle.id && saved.date===daily?.key && saved.board.length===n*n;
  board=resume ? saved.board : Array(n*n).fill(0);
  past=resume ? saved.past : [];
  future=resume ? saved.future : [];
  done=resume && saved.done;
  stroke=null;
  $('album').disabled=Boolean(daily);
  grid.style.setProperty('--ink',puzzle.color);
  grid.style.gridTemplateColumns='2.1fr repeat('+n+',1fr)';
  grid.style.gridTemplateRows='2.1fr repeat('+n+',1fr)';
  grid.replaceChildren();
  function label(text,cls='') {
    const el=document.createElement('span');
    el.className=cls;
    el.textContent=text;
    grid.append(el);
    return el;
  }
  label(n+'×'+n);
  cols=puzzle.cols.map(c=>label(c.split(' ').join('\n')));
  rows=[];
  cells=board.map((_,i)=>{
    if (!(i%n)) rows.push(label(puzzle.rows[i/n],'row'));
    const b=document.createElement('button');
    b.dataset.index=i;
    if (i%n===5) b.classList.add('start');
    if (Math.floor(i/n)===5) b.classList.add('middle');
    b.onclick=e=>{ if (!e.detail) mark(i,tool); };
    grid.append(b);
    return b;
  });
  render();
  save();
}
function render() {
  const n=puzzle.size;
  const bits=board.map(v=>Number(v===1)).join('');
  const solved=bits===puzzle.picture;
  if (solved && !done) {
    done=true;
    const stats=storage.getGameStats(id);
    const collected=[...new Set([...(stats.extra?.collected||[]),puzzle.id])];
    storage.updateGameStats(id,{gamesPlayed:stats.gamesPlayed+1,gamesWon:stats.gamesWon+1,extra:{collected}});
    if (daily) finishDaily(daily,{won:true,headline:'Picture complete!',summary:n+'×'+n+' solved',score:n*n},{onFreePlay:free});
  }
  $('name').textContent=done ? puzzle.name : (daily?'Daily #'+daily.number:'Picture '+(puzzle.id+1));
  $('info').textContent=done ? 'Collected! Open Album to play another picture.' : 'Drag to mark a run. Leave a gap between runs.';
  $('undo').disabled=!past.length || done;
  $('redo').disabled=!future.length || done;
  $('reset').disabled=Boolean(done && daily);
  cells.forEach((b,i)=>{
    const value=board[i];
    b.classList.toggle('ink',value===1);
    b.textContent=value===2 && !done ? '×':'';
    b.setAttribute('aria-label','Row '+(Math.floor(i/n)+1)+', column '+(i%n+1)+', '+['blank','filled','crossed'][value]);
  });
  rows.forEach((row,i)=>{
    row.classList.toggle('match',clue(bits.slice(n*i,n*i+n))===puzzle.rows[i]);
    cols[i].classList.toggle('match',clue(rows.map((_,j)=>bits[j*n+i]).join(''))===puzzle.cols[i]);
  });
}
function begin(i, t) {
  stroke={before:board.slice(),value:board[i]===t ? 0:t};
  paint(i);
}
function paint(i) {
  if (!cells[i]) return;
  const n=puzzle.size;
  const prev=stroke.last;
  // Fill skipped cells along a straight stroke even on low sample-rate touchscreens.
  if (prev!=null && prev!==i && (prev%n===i%n || Math.floor(prev/n)===Math.floor(i/n))) {
    const step=Math.sign(i-prev)*(prev%n===i%n?n:1);
    for (let j=prev+step;j!==i;j+=step) {
      board[j]=stroke.value;
      cells[j].classList.toggle('ink',stroke.value===1);
      cells[j].textContent=stroke.value===2 ? '×':'';
    }
  }
  stroke.last=i;
  board[i]=stroke.value;
  cells[i].classList.toggle('ink',stroke.value===1);
  cells[i].textContent=stroke.value===2 ? '×':'';
}
function end(cancel=false) {
  if (!stroke) return;
  if (cancel) board=stroke.before;
  else {
    past.push(stroke.before);
    if (past.length>100) past.shift();
    future=[];
  }
  stroke=null;
  render();
  save();
}
function mark(i,t) { if (!done && !stroke) { begin(i,t);end(); } }
grid.oncontextmenu=e=>e.preventDefault();
grid.onpointerdown=e=>{
  if (done || stroke || !e.target.matches('button')) return;
  grid.setPointerCapture(e.pointerId);
  begin(+e.target.dataset.index,e.button===2 ? 2:tool);
  stroke.id=e.pointerId;
};
grid.onpointermove=e=>{
  if (stroke?.id!==e.pointerId) return;
  const b=document.elementFromPoint(e.clientX,e.clientY);
  if (grid.contains(b) && b.dataset.index!=null) paint(+b.dataset.index);
};
grid.onpointerup=e=>{ if (stroke?.id===e.pointerId) {grid.onpointermove(e); end();} };
grid.onpointercancel=()=>end(true);
grid.onlostpointercapture=()=>end(true);
function travel(from,to) {
  if (!from.length || done || stroke) return;
  to.push(board);
  board=from.pop();
  render();save();
}
$('undo').onclick=()=>travel(past,future);
$('redo').onclick=()=>travel(future,past);
$('reset').onclick=()=>{ if (done || confirm('Clear every mark on this picture?')) start(puzzle.id,true); };
for (const name of ['fill','cross']) $(name).onclick=()=>{
  tool=name==='fill'?1:2;
  for (const t of ['fill','cross']) $(t).setAttribute('aria-pressed',String(t===name));
};
window.addEventListener('keydown',e=>{
  if (menu.open || isHelpOpen()) return;
  if (e.key==='u') $('undo').click();
  if (!grid.contains(e.target)) return;
  const i=+e.target.dataset.index;
  if (e.key==='x') mark(i,2);
  const delta={ArrowUp:-puzzle.size,ArrowDown:puzzle.size,ArrowLeft:-1,ArrowRight:1}[e.key];
  if (delta) { e.preventDefault(); cells[i+delta]?.focus(); }
});
$('album').onclick=()=>{
  const earned=storage.getGameStats(id).extra?.collected || [];
  $('list').replaceChildren(...gallery.map(p=>{
    const b=document.createElement('button');
    const art=[...p.picture].map((v,i)=>v==='1' ? '<rect width="1" height="1" x="'+(i%p.size)+'" y="'+Math.floor(i/p.size)+'"/>' : '').join('');
    b.innerHTML=earned.includes(p.id) ? '<svg fill="'+p.color+'" viewBox="0 0 '+p.size+' '+p.size+'">'+art+'</svg>'+p.name :
      'No. '+(p.id+1)+' · '+p.size+'×'+p.size;
    b.onclick=()=>{menu.close();start(p.id);};
    return b;
  }));
  menu.showModal();
};
function free() { daily=null;leaveDailyUrl();start(storage.get(id+':current')?.id??0); }
if (daily?.existing) { const session=daily;free();showDailyDialog(session); }
else if (daily) start((daily.number-1)%gallery.length);
else free();
