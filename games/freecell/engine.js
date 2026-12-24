import { shuffledDeck, rankOf, suitOf, isRed } from '../klondike/engine.js';
import { mulberry32 } from '../../shared/daily.js';

export function dailyDeal(rng) {
  for (let i=0;i<12;i++) {
    const seed = 1 + Math.floor(rng()*999999);
    if (solve(deal(seed),260)) return seed;
  }
  return 1; // covered by the solution replay test
}

export function deal(seed) {
  const piles = Array.from({length:16}, () => []);
  shuffledDeck(mulberry32(seed)).forEach((card,i) => piles[i%8].push(card));
  return piles;
}

const fits = (card, base) => base == null || (isRed(card) !== isRed(base) && rankOf(card)+1 === rankOf(base));
const spaces = (p, a, b, exclude) => p.slice(a,b).flatMap((col,i) => col.length || i+a===exclude ? [] : [i+a]);
export const capacity = (p, dest) => (spaces(p,8,12).length+1) * 2**spaces(p,0,8,dest).length;
export const won = p => p.slice(12).every(col => col.length===13);

export function run(p, from) {
  const cards = p[from];
  let n = cards.length ? 1 : 0;
  while (n && n < cards.length && fits(cards.at(-n),cards.at(-n-1))) n++;
  return n;
}

export function legal(p, from, to, count=1) {
  if (from===to || from>=12 || !p[from] || !p[to] || !Number.isInteger(count) || count<1 || count>run(p,from)) return false;
  const card = p[from].at(-count);
  if (to>=12) return count===1 && to===12+suitOf(card) && p[to].length+1===rankOf(card);
  if (to>=8) return count===1 && !p[to].length;
  return fits(card,p[to].at(-1)) && (count===1 || count<=capacity(p,to));
}

// Expand a transfer into single legal moves. An empty destination cannot double as workspace.
export function plan(p, from, to, count=1) {
  if (!legal(p,from,to,count)) return [];
  const cells = spaces(p,8,12);
  const path = [];
  function split(a,b,n,empty) {
    if (n<=cells.length+1) {
      for (let i=0;i<n-1;i++) path.push([a,cells[i]]);
      path.push([a,b]);
      for (let i=n-2;i>=0;i--) path.push([cells[i],b]);
      return;
    }
    const [temp,...rest] = empty;
    const k = Math.min(n-1, (cells.length+1)*2**rest.length);
    split(a,temp,k,rest);
    split(a,b,n-k,rest);
    split(temp,b,k,rest);
  }
  split(from,to,count,spaces(p,0,8,to));
  return path;
}

export function move(p, from, to, count=1) {
  if (!legal(p,from,to,count)) return null;
  const next = p.slice();
  next[from] = p[from].slice(0,-count);
  next[to] = p[to].concat(p[from].slice(-count));
  return next;
}

export function safeHome(p) {
  for (let i=0;i<12;i++) {
    const c = p[i].at(-1);
    if (c==null || !legal(p,i,12+suitOf(c))) continue;
    const opposite = isRed(c) ? [12,15] : [13,14];
    if (rankOf(c)<=2 || opposite.every(j=>p[j].length>=rankOf(c)-1)) return [i,12+suitOf(c),1];
  }
}

// Depth-first search with symmetry reduction for interchangeable empty columns and cells.
// Budget exhaustion means unknown. Only complete, replayable paths certify daily deals.
export function solve(p, budget=2200) {
  const seen = new Set();
  function visit(board,depth) {
    if (depth>100 || budget<=0) return null;
    const path = [];
    let auto;
    while ((auto=safeHome(board))) {
      path.push(auto);
      board = move(board,...auto);
    }
    if (won(board)) return path;
    const key = board.slice(0,8).map(c=>c.join('.')).sort().join('/')+'|'+board.slice(8,12).flat().sort().join('.');
    if (seen.has(key)) return null;
    seen.add(key);
    budget--;
    const choices = [];
    const add = (a,b,n,weight) => choices.push({ action:[a,b,n], weight });
    const empty = spaces(board,0,8)[0], cell = spaces(board,8,12)[0];
    for (let a=0;a<12;a++) {
      const col = board[a];
      if (!col.length) continue;
      const home = 12+suitOf(col.at(-1));
      if (legal(board,a,home)) add(a,home,1,4);
      // Avoid reversible splits and shuffling whole columns between empty slots.
      const n=run(board,a);
      {
        const expose = col.at(-n-1);
        const value = expose==null ? 9 : 4 - rankOf(expose)/3 + (rankOf(expose)===board[12+suitOf(expose)].length+1 ? 10 : 0);
        for (let b=0;b<8;b++) {
          if (!board[b].length && (b!==empty || n===col.length || a>=8)) continue;
          if (legal(board,a,b,n)) add(a,b,n,value + (board[b].length ? 4 : -3) + n/3);
        }
        if (a<8 && col.length>1 && n===1 && cell!=null) add(a,cell,1,value-3);
      }
    }
    for (const {action} of choices.sort((a,b)=>b.weight-a.weight)) {
      const result = visit(move(board,...action),depth+1);
      if (result) return [...path,action,...result];
      if (!budget) break;
    }
    return null;
  }
  return visit(p,0);
}
