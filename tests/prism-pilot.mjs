import { STEP, PADDLE_Y, R, createRun, ended, advance, tick, snapshot } from '../games/prism-break/engine.js';

// Follow the nearest descending ball, vary the impact point and catch
// capsules when the ball is safely on its way up.
export function chase(g) {
  const eta=b=>(PADDLE_Y-R-b.y)/b.vy;
  const b=g.balls.filter(b=>b.vy>0 && b.y<=PADDLE_Y-R).sort((a,b)=>eta(a)-eta(b))[0];
  let x=g.paddle;
  if (b) x=b.x-(g.remaining<=3 ? 0 : Math.sin(g.ticks*.0091)*31);
  else if (g.drops.length) x=g.drops[0].x;
  return g.paddle+Math.min(740*STEP,Math.max(-740*STEP,x-g.paddle));
}

// The browser can resume a real checkpoint one tick before the last hit
// without waiting for ten minutes of wall time or adding debug hooks.
export function lastHit(options,stage) {
  const g=createRun(options);
  let prior;
  while (!ended(g) && g.ticks<180000) {
    if (g.phase!=='playing') { advance(g); continue; }
    if (g.stage===stage && g.remaining<=9) prior=snapshot(g);
    tick(g,chase(g));
    if (g.stage===stage && !g.remaining) return prior;
  }
  throw Error('Pilot did not finish arena '+stage);
}

export function lastMiss() {
  const g=createRun({multi:false});
  while (!ended(g) && g.ticks<10000) {
    if (g.phase==='ready') advance(g);
    const ball=g.balls[0];
    if (g.lives===1 && ball.y>520) return snapshot(g);
    tick(g,ball.x>216?48:384);
  }
  throw Error('Expected a final miss');
}
