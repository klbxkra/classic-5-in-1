// World coordinates are independent of the CSS size and the display refresh rate.
import { mulberry32 } from '../../shared/daily.js';

export const WIDTH=432, HEIGHT=540, R=6, PADDLE_Y=482, STEP=1/120;
export const BW=42, BH=20, CIRCUIT_SIZE=10;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// Dots leave channels. Digits give durability. W widens, G guards, S splits and
// X sets off a burst that takes one layer off each adjacent brick.
export const arenas=[
  ['First light',[
    '...111...', '..11X11..', '.1111111.', '11W111G11', '.11.2.11.', '..1.S.1..'
  ]],
  ['Twin peaks',[
    '.121.121.', '11X1.1X11', '1.11.11.1', '..21112..', '.1.1S1.1.', 'W1..1..1G'
  ]],
  ['Undertow',[
    '111...111', '.121.121.', '..1X1X1..', '...2W2...', '.1..1..1.', '12S1.1G21', '.11...11.'
  ]],
  ['Solar sail',[
    '...121...', '..12X21..', '.12.1.21.', '11..G..11', '2.11.11.2', '.11S1W11.', '..2...2..'
  ]],
  ['Relay',[
    'G11...11W', '222111222', '1.1.X.1.1', '1X1...1X1', '.21.3.12.', '..11S11..', '1..212..1'
  ]],
  ['Amethyst',[
    '...232...', '..21S12..', '.21...12.', '31.1X1.13', '12..2..21', '.1G...W1.', '..21X12..', '...121...'
  ]],
  ['Sidewinder',[
    '22X11..11', '1...2..G2', '11..211X1', '.S.1.1...', '1X112..11', '2W..2...1', '11..11X22', '..3...3..'
  ]],
  ['Binary stars',[
    '.2.1.1.2.', '232...232', '1X11.11X1', '2G2.3.2W2', '.2.1S1.2.', '...212...', '112...211', '1X1...1X1'
  ]],
  ['Afterimage',[
    '1.22122.1', '121.X.121', '2G2.2.2W2', '.2.313.2.', '..11S11..', '1X1...1X1', '212.2.212', '1.1S1G1.1', '...232...'
  ]],
  ['Event horizon',[
    '...3X3...', '.2221222.', '21G1.1W12', '3X1.2.1X3', '12.2S2.21', '3X1.2.1X3', '21W1.1G12', '.2221222.', '...1S1...'
  ]],
  // Overdrive. P capsules drill through the next three bricks.
  ['Borealis',[
    '.3..2..3.', '.2.1X1.2.', '1X1.2.1X1', '121.S.121', '2.1.3.1.2', 'W...2...G', '..1.P.1..'
  ]],
  ['Corkscrew',[
    '..122X211', '.12.....2', '1G..3X1.2', '2..3.1..1', '2.1X3..1W', '2.....21.', '11X2211..', '...P.S...'
  ]],
  ['Skybridge',[
    '.2111112.', '12X333X21', '2.1...1.2', '3.1.S.1.3', '3.W...G.3', '2.......2', '1P..X..P1', '..12.21..'
  ]],
  ['Seismograph',[
    '....3....', '..3.2.3..', '1.2.X.2.1', '2.X121X.2', '3.1S1G1.3', 'X21...12X', '1W..P..11', '.2..2..2.', '.P.....1.'
  ]],
  ['Slipstream',[
    '1..21X1..', 'X1..321..', '231..21W.', '.23G..211', '..1X1..X1', '1..131..2', 'S2..13P..', '.X1..121.', '.1P...11S'
  ]],
  ['Fission',[
    '...1X1...', '..23.32..', '.21S.G12.', '121.3.121', 'X...X...X', '12P.3.P21', '.21W.S12.', '..23.32..', '...1X1...'
  ]],
  ['Jet engine',[
    '..3X.X3..', '.23W.G32.', '12.121.21', 'X..232..X', '12.1X1.21', '.3.212.3.', '..2.S.2..', '.1P.1.P1.', '12..S..21'
  ]],
  ['Night watch',[
    '3.2...2.3', '2321.1232', '1X1W.G1X1', '113...311', '.2.XSX.2.', 'P1.232.1P', '...121...', '..21.12..', '.1X1P1X1.'
  ]],
  ['Interlock',[
    '2311X...3', 'X...21332', '3.S.1...X', '2.2X3.G.1', '1.P.3.P.1', '1.W.3X2.2', 'X...1.S.3', '23312...X', '3...X1132'
  ]],
  ['Supernova',[
    'X1..3..1X', '131232131', '.2XW.GX2.', '.31P3P13.', '32S3X3S23', '.31P3P13.', '.2XG.WX2.', '131232131', 'X1..P..1X'
  ]]
].map(([name,rows])=>({name,rows}));

export function dailyRoute(seed) {
  const rng=mulberry32(seed);
  return [Math.floor(rng()*3),3+Math.floor(rng()*3),6+Math.floor(rng()*4)];
}

function loadArena(g) {
  const index=g.route[g.stage];
  const rng=mulberry32(g.seed+index);
  const flip=g.mode==='daily' && rng()<.5;
  const shift=g.mode==='daily' ? Math.floor(rng()*3) : 0;
  const powers='WGS';
  g.bricks=[];
  arenas[index].rows.forEach((row,j)=>{
    [...row].forEach((ch,i)=>{
      if (ch==='.') return;
      const col=flip?8-i:i;
      let kind=powers.includes(ch) ? powers[(powers.indexOf(ch)+shift)%3] : 'XP'.includes(ch)?ch:'';
      if (kind==='S' && !g.multi) kind='G';
      const hp=Number(ch)||1;
      g.bricks.push({x:11+46*col,y:52+24*j,hp,max:hp,kind,row:j,col});
    });
  });
  g.remaining=g.bricks.length;
  g.speed=g.overdrive ? 335+(index-CIRCUIT_SIZE)*11 : 282+index*13;
  serve(g);
}

export function createRun({mode='campaign',seed=0,arena=0,multi=true,overdrive=false}={}) {
  overdrive=mode==='practice' ? arena>=CIRCUIT_SIZE : mode==='campaign' && overdrive;
  const route=mode==='daily' ? dailyRoute(seed) : mode==='practice' ? [arena] :
    Array.from({length:CIRCUIT_SIZE},(_,i)=>i+(overdrive?CIRCUIT_SIZE:0));
  const g={mode,seed,route,overdrive,stage:0,multi:mode==='daily'||multi,score:0,lives:3,
    peak:0,broken:0,cleared:0,ticks:0,catches:0,splits:0};
  loadArena(g);
  return g;
}

export const paddleWidth=g=>g.wide>0?132:96;
export const multiplier=g=>Math.min(5,1+Math.floor(Math.max(0,g.combo-1)/3));
export const ended=g=>g.phase==='lost'||g.phase==='won';
function serve(g) {
  g.phase='ready';
  g.paddle=WIDTH/2;
  g.balls=[];
  g.drops=[];
  g.shield=false;
  g.pierce=0;
  g.wide=0;
  g.combo=0;
  g.emptyReturns=0;
}

export function steer(g,x) {
  const half=paddleWidth(g)/2;
  g.paddle=clamp(x,half,WIDTH-half);
}

export function aim(g) {
  const side=(g.stage+g.lives+g.seed)%2 ? 1 : -1;
  return side*.32 + (WIDTH/2-g.paddle)*.0014;
}
function ball(x,y,angle,speed) {
  return {x,y,vx:Math.sin(angle)*speed,vy:-Math.cos(angle)*speed};
}

export function advance(g) {
  if (g.phase==='cleared') {
    g.stage++;
    g.lives=Math.min(3,g.lives+1);
    loadArena(g);
  } else if (g.phase==='ready') {
    g.balls=[ball(g.paddle,PADDLE_Y-R,aim(g),g.speed)];
    g.phase='playing';
  }
}

// Sweep a circle against four faces and four rounded corners. Return the
// first entering contact, including its outward normal, in seconds.
export function brickContact(b,brick,limit) {
  const {x,y,vx,vy}=b;
  const left=brick.x, right=left+BW, top=brick.y, bottom=top+BH;
  const endX=x+vx*limit, endY=y+vy*limit;
  if (Math.max(x,endX)<left-R || Math.min(x,endX)>right+R ||
      Math.max(y,endY)<top-R || Math.min(y,endY)>bottom+R) return null;
  if (vy) {
    const t=((vy>0?top-R:bottom+R)-y)/vy, at=x+t*vx;
    if (t>=0 && t<=limit && at>=left && at<=right) return {t,nx:0,ny:-Math.sign(vy)};
  }
  if (vx) {
    const t=((vx>0?left-R:right+R)-x)/vx, at=y+t*vy;
    if (t>=0 && t<=limit && at>=top && at<=bottom) return {t,nx:-Math.sign(vx),ny:0};
  }
  const speed2=vx*vx+vy*vy;
  for (let i=0;i<4;i++) {
    const dx=x-(i&1?right:left), dy=y-(i&2?bottom:top);
    const dot=dx*vx+dy*vy;
    if (dot>=0) continue;
    const disc=dot*dot-speed2*(dx*dx+dy*dy-R*R);
    if (disc<=0) continue;
    const t=(-dot-Math.sqrt(disc))/speed2;
    if (t<0 || t>limit) continue;
    const nx=(dx+t*vx)/R, ny=(dy+t*vy)/R;
    if ((i&1?nx>=0:nx<=0) && (i&2?ny>=0:ny<=0)) return {t,nx,ny};
  }
  return null;
}

function damage(g,brick,emit) {
  if (!brick.hp) return;
  brick.hp--;
  g.emptyReturns=0;
  g.combo++;
  g.peak=Math.max(g.peak,g.combo);
  g.score+=(brick.hp?35:100)*multiplier(g);
  emit('hit',brick);
  if (brick.hp) return;
  g.broken++;
  g.remaining--;
  g.speed=Math.min(490,g.speed+1.65);
  if (brick.kind==='X') {
    for (const other of g.bricks) {
      if (other.hp && Math.abs(other.row-brick.row)<=1 && Math.abs(other.col-brick.col)<=1) damage(g,other,emit);
    }
  } else if (brick.kind) {
    g.drops.push({kind:brick.kind,x:brick.x+BW/2,y:brick.y+BH/2});
  }
}

function catchDrop(g,d,emit) {
  g.catches++;
  g.score+=150;
  if (d.kind==='G') g.shield=true;
  if (d.kind==='P') g.pierce=3;
  if (d.kind==='W') {
    g.wide=14;
    steer(g,g.paddle);
  }
  if (d.kind==='S' && g.balls.length<3) {
    // Launch the extras from the paddle so they never spawn inside a brick.
    for (const angle of [-.52,.52]) {
      if (g.balls.length<3) g.balls.push(ball(g.paddle,PADDLE_Y-R,angle,g.speed));
    }
    g.splits++;
  }
  emit('catch',d);
}

function reflect(g,b,nx,ny) {
  const dot=b.vx*nx+b.vy*ny;
  const vx=b.vx-2*dot*nx, vy=b.vy-2*dot*ny;
  const angle=clamp(Math.atan2(Math.abs(vx),Math.abs(vy)),.07,1.28);
  b.vx=(Math.sign(vx)||1)*Math.sin(angle)*g.speed;
  b.vy=(Math.sign(vy)||-1)*Math.cos(angle)*g.speed;
}

function rebound(g,b,center) {
  const offset=clamp((b.x-center)/(paddleWidth(g)/2),-1,1);
  let angle=offset*1.13;
  // A centre hit helps with the last few targets. Break repeating
  // trajectories after three returns without damaging a brick.
  const focus=g.emptyReturns>=3;
  g.emptyReturns=(focus || g.combo) ? 0 : g.emptyReturns+1;
  if (focus || (g.remaining<=3 && Math.abs(offset)<.22)) {
    let distance=Infinity;
    for (const hit of g.bricks) {
      const dx=hit.x+BW/2-b.x;
      if (hit.hp && Math.abs(dx)<distance) {
        angle=Math.atan2(dx,b.y-hit.y-BH/2);
        distance=Math.abs(dx);
      }
    }
  } else if (Math.abs(angle)<.09) angle=(Math.sign(angle)||Math.sign(b.vx)||1)*.09;
  b.vx=Math.sin(angle)*g.speed;
  b.vy=-Math.cos(angle)*g.speed;
  g.combo=0;
}

// Consume the remainder of the tick after each collision. A bounded loop
// avoids pathological stalls if several surfaces meet at the same instant.
function travel(g,b,dt,oldX,emit) {
  let left=dt;
  for (let pass=0;pass<10 && left>1e-9;pass++) {
    let t=left, type='', nx=0, ny=0, brick=null, center;
    if (b.vx) {
      const wall=((b.vx>0?WIDTH-R:R)-b.x)/b.vx;
      if (wall>=0 && wall<=t) { t=wall; type='wall'; nx=-Math.sign(b.vx); }
    }
    if (b.vy<0) {
      const roof=(R-b.y)/b.vy;
      if (roof>=0 && roof<=t) { t=roof; type='wall'; nx=0; ny=1; }
    } else if (b.vy>0) {
      const pad=(PADDLE_Y-R-b.y)/b.vy;
      if (pad>=0 && pad<=t) {
        center=oldX+(g.paddle-oldX)*((dt-left+pad)/dt);
        if (Math.abs(b.x+b.vx*pad-center)<=paddleWidth(g)/2+R*.7) {
          t=pad; type='pad';
        }
      }
      const line=(HEIGHT-23-b.y)/b.vy;
      if (g.shield && line>=0 && line<=t) { t=line; type='shield'; nx=0; ny=-1; }
    }
    // Bricks are in row order. Skip rows outside this short swept segment.
    const minY=Math.min(b.y,b.y+b.vy*t)-R, maxY=Math.max(b.y,b.y+b.vy*t)+R;
    if (minY<=52+24*8+BH && maxY>=52) {
      for (const item of g.bricks) {
        if (item.y>maxY) break;
        if (!item.hp || item.y+BH<minY) continue;
        const contact=brickContact(b,item,t);
        if (!contact) continue;
        ({t,nx,ny}=contact);
        brick=item;
        type='brick';
      }
    }
    b.x+=t*b.vx;
    b.y+=t*b.vy;
    if (!type) break;
    left-=t;
    if (type==='pad') {
      rebound(g,b,center);
      emit('paddle',b);
    } else if (brick && g.pierce>0) {
      g.pierce--;
      while (brick.hp) damage(g,brick,emit);
    } else {
      if (brick) damage(g,brick,emit);
      if (type==='shield') {g.shield=false; emit('guard',b);}
      reflect(g,b,nx,ny);
    }
    if (!g.remaining) return;
  }
}

const quiet=()=>{};
export function tick(g,target=g.paddle,emit=quiet) {
  if (g.phase!=='playing') return;
  g.ticks++;
  g.wide=Math.max(0,g.wide-STEP);
  const oldX=g.paddle;
  steer(g,target);
  for (let i=g.drops.length-1;i>=0;i--) {
    const d=g.drops[i];
    d.y+=158*STEP;
    const caught=d.y>=PADDLE_Y-9 && d.y<=PADDLE_Y+19 && Math.abs(d.x-g.paddle)<=paddleWidth(g)/2+8;
    if (caught) catchDrop(g,d,emit);
    if (caught || d.y>HEIGHT+10) g.drops.splice(i,1);
  }
  for (let i=g.balls.length-1;i>=0;i--) {
    const b=g.balls[i];
    travel(g,b,STEP,oldX,emit);
    if (!g.remaining) {
      g.score+=500+150*g.lives;
      g.cleared++;
      g.phase=g.cleared===g.route.length?'won':'cleared';
      g.balls=[];
      g.drops=[];
      return;
    }
    if (b.y>HEIGHT+R) g.balls.splice(i,1);
  }
  if (!g.balls.length) {
    if (--g.lives===0) g.phase='lost';
    else serve(g);
  }
}

// Cap catch-up after a long frame. Keep the fractional tick for the next frame.
export function stepFrame(debt,elapsed,move) {
  debt+=clamp(elapsed,0,.1);
  while (debt+1e-10>=STEP) {
    debt-=STEP;
    if (move()===false) return 0;
  }
  return Math.max(0,debt);
}

// Rebuild immutable arena geometry from the seed. Keep only the damaged
// layers, ball motion and counters in the checkpoint.
export function snapshot(g) {
  const {bricks,route,remaining,...state}=g;
  return {...state,balls:g.balls.map(b=>({...b})),drops:g.drops.map(d=>({...d})),hp:bricks.map(b=>b.hp)};
}

export function restore(data,mode,seed=0) {
  if (!data || data.mode!==mode || data.seed!==seed || typeof data.multi!=='boolean') return null;
  const g=createRun({mode,seed,multi:data.multi,overdrive:data.overdrive===true});
  if (!Number.isInteger(data.stage) || data.stage<0 || data.stage>=g.route.length ||
      !['ready','playing','cleared'].includes(data.phase)) return null;
  g.stage=data.stage;
  loadArena(g);
  if (!Array.isArray(data.hp) || data.hp.length!==g.bricks.length) return null;
  for (const [i,b] of g.bricks.entries()) {
    const hp=data.hp[i];
    if (!Number.isInteger(hp) || hp<0 || hp>b.max) return null;
    b.hp=hp;
    if (!hp) g.remaining--;
  }
  if ((g.remaining===0)!==(data.phase==='cleared') ||
      (data.phase==='cleared' && g.stage===g.route.length-1)) return null;
  for (const key of ['score','lives','peak','broken','cleared','ticks','catches','splits','combo','emptyReturns']) {
    if (!Number.isSafeInteger(data[key]) || data[key]<0) return null;
    g[key]=data[key];
  }
  if (g.lives<1 || g.lives>3 || g.cleared!==g.stage+Number(!g.remaining)) return null;
  if (!Number.isFinite(data.speed) || data.speed<280 || data.speed>490 ||
      !Number.isFinite(data.paddle) || !Number.isFinite(data.wide) || data.wide<0 || data.wide>14) return null;
  if (!Array.isArray(data.balls) || data.balls.length>(g.multi?3:1) ||
      (data.balls.length>0)!==(data.phase==='playing') ||
      !Array.isArray(data.drops) || data.drops.length>g.bricks.length) return null;
  for (const obj of [...data.balls,...data.drops]) {
    if (!obj || !Number.isFinite(obj.x) || !Number.isFinite(obj.y) ||
        obj.x<0 || obj.x>WIDTH || obj.y<0 || obj.y>HEIGHT+10) return null;
  }
  g.pierce=data.pierce??0;
  if (!Number.isInteger(g.pierce) || g.pierce<0 || g.pierce>(g.overdrive?3:0)) return null;
  const kinds=g.overdrive?['W','G','S','P']:['W','G','S'];
  if (data.emptyReturns>3 || data.drops.some(d=>!kinds.includes(d.kind)) ||
      data.balls.some(b=>!Number.isFinite(b.vx) || !Number.isFinite(b.vy) ||
        Math.hypot(b.vx,b.vy)<280 || Math.hypot(b.vx,b.vy)>491)) return null;
  g.phase=data.phase;
  g.speed=data.speed;
  g.wide=data.wide;
  g.shield=!!data.shield;
  g.balls=data.balls.map(b=>({...b}));
  g.drops=data.drops.map(d=>({...d}));
  steer(g,data.paddle);
  return g;
}
