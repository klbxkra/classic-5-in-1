// Tiles use row-major indices. Uppercase moves are pushes, lowercase moves are walks.
export const directions = 'URDL';

export function parse(rows) {
  const width = rows[0].length;
  const tiles = rows.join('');
  const floor = new Set(), bays = new Set(), crates = [];
  let player;
  for (let i=0; i<tiles.length; i++) {
    if (tiles[i]==='#') continue;
    floor.add(i);
    if ('.*'.includes(tiles[i])) bays.add(i);
    if ('$*'.includes(tiles[i])) crates.push(i);
    if (tiles[i]==='@') player=i;
  }
  const delta = [-width,1,width,-1];
  // Pull an imaginary crate backwards from each bay. Unreachable squares
  // are permanent dead ends, even with every other crate removed.
  const safe = new Set(bays);
  for (const i of safe) for (const d of delta) {
    if (floor.has(i-d) && floor.has(i-2*d)) safe.add(i-d);
  }
  return {width, height:rows.length, floor, bays, safe, delta, start:{player, crates, pushes:0}};
}

export function solved(room, state) {
  return state.crates.every(i=>room.bays.has(i));
}

export function step(room, state, letter) {
  const d=room.delta[directions.indexOf(letter.toUpperCase())];
  const player=state.player+d;
  if (!room.floor.has(player)) return null;
  const index=state.crates.indexOf(player);
  if (index<0) return {...state,player};
  const dest=player+d;
  if (!room.floor.has(dest) || state.crates.includes(dest)) return null;
  const crates=state.crates.slice();
  crates[index]=dest;
  return {player, crates, pushes:state.pushes+1};
}

// One flood fill supplies every shortest walking route, never moving a crate.
export function walks(room, state) {
  const paths=new Map([[state.player,'']]);
  for (const [i,path] of paths) {
    for (let k=0; k<4; k++) {
      const next=i+room.delta[k];
      if (room.floor.has(next) && !paths.has(next) && !state.crates.includes(next)) {
        paths.set(next,path+directions[k].toLowerCase());
      }
    }
  }
  return paths;
}

export function pushes(room, state, paths=walks(room,state)) {
  const choices=[];
  for (const box of state.crates) {
    room.delta.forEach((d,k)=>{
      if (paths.has(box-d) && room.floor.has(box+d) && !state.crates.includes(box+d)) {
        choices.push({box, dest:box+d, route:paths.get(box-d)+directions[k]});
      }
    });
  }
  return choices;
}

// A full 2×2 of walls and crates cannot be pushed in any direction. It is
// harmless when every trapped crate is on a bay.
export function trapped(room, crates) {
  for (const i of crates) {
    if (!room.safe.has(i)) return true;
    if (room.bays.has(i)) continue;
    for (const dx of [-1,1]) for (const dy of [-room.width,room.width]) {
      if ([i+dx,i+dy,i+dx+dy].every(k=>!room.floor.has(k) || crates.includes(k))) return true;
    }
  }
  return false;
}

// Breadth first by pushes. Positions in the same walkable area share a key.
// null means proven impossible, undefined means the search budget ran out.
export function solve(room, state=room.start, limit=25000) {
  const queue=[{state,path:''}], seen=new Set();
  for (let head=0; head<queue.length; head++) {
    const {state:current,path}=queue[head];
    if (solved(room,current)) return path;
    if (trapped(room,current.crates)) continue;
    const paths=walks(room,current);
    const key=Math.min(...paths.keys())+':'+current.crates.slice().sort((a,b)=>a-b).join(',');
    if (seen.has(key)) continue;
    if (seen.size>=limit) return undefined;
    seen.add(key);
    for (const {box,dest,route} of pushes(room,current,paths)) {
      if (!room.safe.has(dest)) continue;
      const crates=current.crates.map(i=>i===box?dest:i);
      queue.push({state:{player:box,crates,pushes:current.pushes+1},path:path+route});
    }
  }
  return null;
}
