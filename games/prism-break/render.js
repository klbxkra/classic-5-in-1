import { WIDTH as W, HEIGHT as H, BW, BH, PADDLE_Y, R, paddleWidth, aim } from './engine.js';
import { mulberry32 } from '../../shared/daily.js';

const tones=['#fa57a7','#ff8d62','#ffcd61','#44e5ba','#36caff','#9678ff','#e47afa'];
const glyph={W:'↔',G:'◇',S:'Ⅲ',X:'✦',P:'»'};
const powers={W:'#60f6ff',G:'#94ffb6',S:'#edb3ff',P:'#ffd267'};
function polygon(ctx,color,points) {
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i=1;i<points.length;i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fill();
}
function rect(ctx,x,y,w,h,r,color) {
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,r);
  ctx.fillStyle=color;
  ctx.fill();
}
function disk(ctx,x,y,r,color) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=color;
  ctx.fill();
}
function glow(ctx,x,y,r,color) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,'transparent');
  disk(ctx,x,y,r,g);
}

function skyline(ctx,index,stage,count) {
  const rand=mulberry32(250+index);
  const sky=ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,'#090e29');
  sky.addColorStop(.42,'#151444');
  sky.addColorStop(.74,'#51255f');
  sky.addColorStop(.75,'#221845');
  sky.addColorStop(1,'#090e2a');
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,W,H);
  glow(ctx,60,205,200,'#0b77ac50');
  glow(ctx,343,330,180,'#ca308442');
  for(let i=0;i<128;i++) {
    const x=rand()*W,y=rand()*377,r=rand();
    disk(ctx,x,y,.2+r,'#cedfff99');
    if(r>.94) {
      ctx.fillStyle='#99e7ff77';
      ctx.fillRect(x-3,y-.5,6,1);
      ctx.fillRect(x-.5,y-3,1,6);
    }
  }
  const sun=94+((index*107+220)%247);
  glow(ctx,sun,364,100,tones[index%7]+'58');
  ctx.save();
  ctx.beginPath();
  ctx.arc(sun,362,44,0,Math.PI*2);
  ctx.clip();
  const disc=ctx.createLinearGradient(0,318,0,402);
  disc.addColorStop(0,'#ffbe85b8');
  disc.addColorStop(.74,tones[index%7]+'99');
  ctx.fillStyle=disc;
  ctx.fillRect(sun-45,317,90,30);
  for(let i=0;i<8;i++) ctx.fillRect(sun-45,348+i*7,90,6-i*.55);
  ctx.restore();
  for(let layer=0;layer<2;layer++) {
    const base=404-layer*3;
    let x=-38,y=base-20;
    while(x<W) {
      const next=x+22+rand()*45, peak=base-7-rand()*(layer?37:70);
      const shape=[[x,y],[next,peak],[next,base],[x,base]];
      polygon(ctx,layer?'#101734':'#281d50',shape);
      polygon(ctx,layer?'#181c48':'#422a69',[[x,y],[next,peak],[next-23,base]]);
      ctx.strokeStyle=layer?'#705eaea0':'#dc7aa979';
      ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(next,peak);ctx.stroke();
      x=next;y=peak;
    }
  }
  ctx.strokeStyle='#7b70ff45';
  ctx.beginPath();
  for(let i=-11;i<=11;i++) {
    ctx.moveTo(W/2+i*15,405);
    ctx.lineTo(W/2+i*68,H);
  }
  for(let i=0;i<9;i++) {
    const y=405+2*i*i;
    ctx.moveTo(0,y);ctx.lineTo(W,y);
  }
  ctx.stroke();
  ctx.fillStyle='#b19dff77';ctx.fillRect(0,403,W,2);
  for(const x of [0,W-4]) {
    for(let i=0;i<9;i++) rect(ctx,x,14+56*i,4,36,2,tones[(i+index)%7]+'88');
  }
  for(let i=0;i<count;i++) {
    const x=W/2+(i-(count-1)/2)*17, r=i===stage?6:4;
    if (i===stage) glow(ctx,x,23,14,'#75faffaa');
    polygon(ctx,i<stage?'#56e8da':i===stage?'#ffffff':'#596491',[[x-r,23],[x,23-r],[x+r,23],[x,23+r]]);
  }
}

function gem(ctx,b,color) {
  const {x,y,hp}=b;
  ctx.save();
  ctx.translate(x,y);
  rect(ctx,0,2,BW,BH,4,'#080c29');
  rect(ctx,0,0,BW,BH,4,color);
  polygon(ctx,'#ffffff77',[[2,1],[40,1],[35,5],[7,5]]);
  polygon(ctx,'#ffffff49',[[1,3],[7,6],[7,14],[1,18]]);
  polygon(ctx,'#14206042',[[41,2],[41,17],[35,14],[35,6]]);
  polygon(ctx,'#12104668',[[2,19],[7,14],[35,14],[40,19]]);
  polygon(ctx,'#ffffff24',[[7,5],[25,5],[16,14],[7,14]]);
  if (hp>1) {
    rect(ctx,6,4,30,12,3,'#0b173bbf');
    for(let i=0;i<hp;i++) {
      const xx=21+7*(i-(hp-1)/2);
      polygon(ctx,'#fff',[[xx-2.7,10],[xx,6],[xx+2.7,10],[xx,14]]);
    }
  }
  if (b.kind) {
    rect(ctx,10,1,22,18,6,'#0c173aee');
    ctx.font='900 16px Arial, sans-serif';
    ctx.textBaseline='middle';ctx.textAlign='center';
    ctx.fillStyle=powers[b.kind]||'#ffe19d';
    ctx.fillText(glyph[b.kind],21,11);
  }
  ctx.restore();
}

function bat(ctx,g) {
  const width=paddleWidth(g),x=g.paddle-width/2,y=PADDLE_Y;
  ctx.save();
  ctx.shadowColor=g.emptyReturns>=3?'#ffdc64':'#3ddfff';ctx.shadowBlur=12;
  rect(ctx,x,y,width,14,7,g.emptyReturns>=3?'#ffdc64':'#76f6ff');
  ctx.shadowBlur=0;
  rect(ctx,x+2,y+3,width-4,10,5,'#1a558b');
  rect(ctx,x+12,y+2,width-24,8,4,'#d5fffe');
  rect(ctx,x+17,y+6,width-34,5,3,'#59cff5');
  for(const edge of [x+5,x+width-11]) rect(ctx,edge,y+4,6,6,2,'#fc7dce');
  polygon(ctx,'#153258',[[g.paddle-7,y+1],[g.paddle+7,y+1],[g.paddle,y+8]]);
  ctx.restore();
}

export class Court {
  constructor(canvas) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.base=document.createElement('canvas');
    this.layer=document.createElement('canvas');
    this.particles=[];
    this.trails=new WeakMap();
    this.motion=matchMedia('(prefers-reduced-motion: reduce)');
  }
  resize() {
    const width=Math.max(1,Math.round(this.canvas.clientWidth*Math.min(devicePixelRatio,2)));
    if (this.base.width===width && this.canvas.width===width) return;
    for (const c of [this.canvas,this.base,this.layer]) {
      c.width=width;
      c.height=Math.round(width*H/W);
      c.getContext('2d').setTransform(c.width/W,0,0,c.height/H,0,0);
    }
    this.bricks=null;
  }
  hit(b) {
    this.dirty=true;
    if (this.reduced || this.particles.length>=60) return;
    for (let i=0;i<6;i++) {
      this.particles.push({x:b.x+BW/2,y:b.y+BH/2,vx:Math.cos(i*1.05)*115,vy:Math.sin(i*1.05)*95-45,
        life:.32,color:tones[(b.row+this.index)%7]});
    }
  }
  draw(g,dt=0) {
    const ctx=this.ctx;
    this.reduced=this.motion.matches || document.documentElement.hasAttribute('data-reduce-motion');
    if (this.bricks!==g.bricks) {
      this.bricks=g.bricks;
      this.index=g.route[g.stage];
      skyline(this.base.getContext('2d'),this.index,g.stage,g.route.length);
      this.particles=[];
      this.dirty=true;
    }
    if (this.dirty) {
      const layer=this.layer.getContext('2d');
      layer.drawImage(this.base,0,0,W,H);
      for (const b of g.bricks) if (b.hp) gem(layer,b,tones[(b.row+this.index)%7]);
      this.dirty=false;
    }
    ctx.drawImage(this.layer,0,0,W,H);
    if (g.phase==='ready') {
      ctx.save();
      ctx.setLineDash([3,8]);ctx.lineCap='round';ctx.strokeStyle='#edffffbd';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(g.paddle,PADDLE_Y-16);
      ctx.lineTo(g.paddle+Math.sin(aim(g))*107,PADDLE_Y-R-Math.cos(aim(g))*107);
      ctx.stroke();ctx.restore();
      glow(ctx,g.paddle,PADDLE_Y-R,18,'#8deaffaa');
      disk(ctx,g.paddle,PADDLE_Y-R,R,'white');
    }
    if(g.shield) {
      rect(ctx,4,H-19,W-8,4,2,'#80ffbd');
      for (let x=10;x<W;x+=18) rect(ctx,x,H-14,9,2,1,'#80ffbd88');
    }
    for (const d of g.drops) {
      rect(ctx,d.x-15,d.y-10,30,20,9,powers[d.kind]);
      ctx.font='900 17px Arial, sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#111535';
      ctx.fillText(glyph[d.kind],d.x,d.y+1);
    }
    for (const b of g.balls) {
      if(!this.reduced) {
        let points=this.trails.get(b);
        if (!points) {points=[];this.trails.set(b,points);}
        if (dt) {
          points.unshift({x:b.x,y:b.y});
          if (points.length>9) points.pop();
        }
        for (let i=points.length-1;i>=0;i--) disk(ctx,points[i].x,points[i].y,5-i*.5,'#75eaff5c');
      }
      glow(ctx,b.x,b.y,18,g.pierce?'#ffab34ee':'#77f5ffcc');
      disk(ctx,b.x,b.y,R+1.5,'#1b4463');
      disk(ctx,b.x,b.y,R,g.pierce?powers.P:'#fff');
    }
    if (this.reduced) this.particles.length=0;
    for (let i=this.particles.length-1;i>=0;i--) {
      const p=this.particles[i];
      p.life-=dt;
      if(p.life<=0) { this.particles.splice(i,1);continue; }
      p.x+=dt*p.vx;p.y+=dt*p.vy;p.vy+=dt*235;
      ctx.fillStyle=p.color;
      ctx.fillRect(p.x,p.y,14*p.life,14*p.life);
    }
    bat(ctx,g);
  }
}
