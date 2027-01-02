import { drawCreature } from './sprites.js';
export { drawCreature };

// Terrain palettes run from deep shadow to sunlit leaf tips. Scenery
// uses the same colours for a familiar horizon when a battle begins.
const palettes={
  grove:['#153545','#15595a','#218562','#4db45b','#9bdb62','#d4ef7b','#efca87','#cba06f','#fade9e','#67799a','#95b5c1','#dff0d9'],
  coast:['#153651','#156277','#16957e','#45c481','#8bdf7c','#ebf797','#f5d796','#e2b175','#ffe6b4','#5c7893','#8ea8ba','#d4dfcb'],
  cave: ['#231940','#42326c','#6550a0','#9875cf','#62c7d1','#b4f9ff','#927daf','#726395','#b39ac2','#4e456f','#8172a6','#b3a0d2'],
  peak: ['#1e2451','#3b5580','#5586a0','#9ab8ca','#c0e7e7','#fffdf2','#b2ccd9','#93abc3','#d1e5e3','#625a81','#918eb1','#f0f6ef'],
  night:['#231442','#382269','#683788','#b64291','#ef7bb0','#ffd3b4','#8b6b9f','#674f8a','#ab89aa','#52376c','#88619e','#c38cbb']
};
const ink='#211932', milk='#fff5c6', gold='#ffbc42';
const cache=new Map();
function cached(key,width,height,render) {
  if (!cache.has(key)) {
    const c=document.createElement('canvas');
    c.width=width; c.height=height;
    render(c.getContext('2d'));
    cache.set(key,c);
  }
  return cache.get(key);
}
function noise(x,y) {
  let n=(Math.imul(x,13951)^Math.imul(y,19331))+1234;
  n=Math.imul(n^(n>>>10),0x45d9f3b);
  return (n^(n>>>16))>>>0;
}
function brush(ctx) {
  const box=(color,x,y,w=1,h=1)=>{
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(x),Math.round(y),w,h);
  };
  function oval(c,x,y,w,h=w) {
    for(let a=-h;a<=h;a++) {
      const r=Math.round(Math.sqrt(1-(a/(h+.3))**2)*w);
      box(c,x-r,y+a,2*r+1);
    }
  }
  function spark(c,x,y,r=1) {
    box(c,x-r,y,r*2+1);
    box(c,x,y-r,1,r*2+1);
  }
  return {box,oval,spark};
}

function ground(ctx,t,p,n,tide,edge) {
  const {box,oval}=brush(ctx);
  if(t==='~'){
    box('#178abd',0,0,16,16);
    for(let i=0;i<4;i++) {
      const x=(n*3+i*7)%13,y=(i*5+n*5)%16;
      box(i%2===tide?'#53cfdf':'#146faa',x,y,3);
      if (i===tide) box('#c3ffff',x+3,y-1);
    }
    for(const [bit,x,y,w,h] of [[1,0,0,16,2],[2,14,0,2,16],[4,0,14,16,2],[8,0,0,2,16]]) {
      if(!(edge&bit)) continue;
      box('#99f0e6',x,y,w,h);
      box('#effff9',x,y,w===2?1:16,h===2?1:16);
    }
    return;
  }
  if (t==='=') {
    box('#422237',0,0,16,16);
    if (edge) { ctx.translate(16,0);ctx.rotate(Math.PI/2); }
    for(let i=0;i<16;i+=4) {
      box('#aa6043',i,0,3,16); box('#ffc36c',i,0,1,16);
      box('#59353c',i+1,3);box('#59353c',i+1,12);
    }
    box('#582d39',0,0,16,2);box('#582d39',0,14,16,2);
    box('#ffc879',0,0,16);box('#ffc879',0,14,16);
    return;
  }
  if (t==='_') {
    box('#815448',0,0,16,16);
    for(let j=0;j<16;j+=4) {
      box('#c58a5e',0,j,16,3);box('#e8b175',0,j,16);
      box('#9d6551',(j*3+n*7)%16,j,1,3);
    }
    return;
  }
  const soil=t==='.'||t===':', sand=t===':';
  box(soil?sand?'#ffe3a4':p[6]:p[3],0,0,16,16);
  for(let i=0;i<9;i++) {
    const q=noise(n+8,i);
    box(soil?sand?i%2?'#fff1bf':'#f3c786':p[i%2?8:7]:p[i%2?2:4],q%16,(q>>6)&15,i%2+1);
  }
  if(soil) {
    if (sand && n===3) {
      box('#e8ad78',5,11,4);box('#fff8df',5,10,4);box('#fff8df',6,9,2);
      box('#ffa078',7,10);
    }
    if(n===1) {
      box(p[7],6,7,4,2);box(p[8],7,7,3);
      box(p[7],4,9,2);
    }
    if(!sand && edge) {
      for(let i=0;i<16;i++) {
        const wid=1+noise(i,n)%3;
        if(edge&1) box(p[3],i,0,1,wid);
        if(edge&2) box(p[3],16-wid,i,wid);
        if(edge&4) box(p[4],i,16-wid,1,wid);
        if(edge&8) box(p[3],0,i,wid);
      }
    }
  }
  if(t===','){
    for(const [x,y] of [[2,4],[11,5],[5,9],[14,10],[1,14],[9,14]]){
      const h=2+noise(x,n)%3;
      box(p[2],x-2,y,5,2);box(p[1],x-1,y+1,3);
      box(p[2],x,y-h,2,h+1);box(p[4],x-1,y-h,1,h+1);
      box(p[4],x+1,y-1,2);box(p[5],x+2,y-2);
      box(p[5],x-1,y-h);
    }
    if(n===1||n===2) {
      oval(n===1?'#ff7881':milk,6,5,1);box('#ffd746',6,5);
    }
  }
  if(t==='^'){
    oval(p[0],8,10,8,6); oval(p[0],7,7,6,6);
    oval(p[9],8,9,7,5);oval(p[9],7,7,5,5);
    oval(p[10],6,6,4,3);oval(p[10],4,10,2,1);
    box(p[11],4,4,4);box(p[11],3,5,2);
    box(p[0],10,12,2);box(p[0],12,10,1,2);
    if(n===4) { box(p[11],5,5,3,3);box(p[10],7,7,2); }
  }
}
function tree(ctx,p,n,peak) {
  const {box,oval}=brush(ctx);
  oval(p[1],9,20,8,2);
  box(p[0],6,12,6,9);box('#794140',7,14,4,6);box('#c48352',7,16,1,3);
  if(peak) {
    for(let i=2;i>=0;i--){
      for(let j=0;j<6;j++) {
        const r=i+j;
        box(p[0],9-r,2+i*5+j,2*r+1,3);
        box(p[j===0?5:j<3?4:3],9-r,2+i*5+j,2*r);
        box(p[5],9-r,2+i*5+j,r);
      }
    }
    return;
  }
  const crown=[[4,12,4],[13,12,4],[8,14,4],[8,8,7],[6,6,4],[11,7,4],[9,5,4]];
  for(const [x,y,r] of crown) oval(p[0],x,y,r);
  for(const [x,y,r] of crown) {
    oval(p[1],x,y,r-1);
    oval(p[2],x-1,y-1,r-2);
  }
  for(const [x,y,r] of [[4,10,3],[8,12,3],[13,10,3],[7,7,4],[11,7,3],[8,4,3]]){
    oval(p[3],x,y,r,2);oval(p[4],x-1,y-1,r-1,1);
    box(p[5],x-2,y-2,2);
  }
  if(n===3) for (const [x,y] of [[4,11],[13,8],[8,6]]) {
    box('#ef6160',x,y,2,2);box('#ffdb7a',x,y);
  }
}

function character(ctx,kind,dir) {
  const {box,oval}=brush(ctx);
  const [coat,hair,trim]=({
    player:['#167fb4','#943531','#ff6530'],rival:['#753a96','#3d274f','#ef5483'],
    keeper:['#24688c','#482630','#ff9c34'],champion:['#9b3c56','#423f75','#ffe269'],
    healer:['#14a090','#923752','#fad8dd'],villager:['#b26f36','#71402f','#73b450']
  })[kind]||['#af7682','#713545','#e5ad7e'];
  const d=dir==='left'?-1:dir==='right'?1:0;
  oval('#201a4370',8,20,7,2);
  box(ink,4,13,9,8);box(ink,3,14,11,4);
  box(coat,5,13,7,5);box(trim,6,14,3,3);
  box('#fcce8c',4,15,1,2);box('#fcce8c',12,15,1,2);
  box(hair,5,19,2);box(hair,10,19,2);
  if (dir==='up') {
    box('#643044',5,13,7,6);box('#e08039',6,14,5,4);box(milk,8,15,1,2);
  }
  oval(ink,8,8,7,6);oval(hair,8,8,6,5);
  if (dir!=='up') {
    oval('#df824e',8+2*d,10,5,3);oval('#ffd185',8+2*d,10,4,2);
    for(const i of [-1,1]) if (!d||i!==d) {
      const x=8+d*4+i*2;
      box(ink,x,9,2,3);box('#fffaf0',x,9);
    }
    box('#e68862',5+d*2,12,2);box('#e68862',10+d*2,12,2);
  }
  box(ink,4,2,9,5);box(trim,4,3,9,4);box(trim,3,5,11,3);
  box(hair,2,7,2,3);box(hair,13,7,2,3);
  box(ink,3,6,11);box(coat,3,6,10);
  if(kind==='player'||kind==='champion'){
    box(ink,11,2,5,3);box(gold,11,3,4);box(gold,13,1,2,2);box(milk,14,1,2);
    box(milk,7+3*d,5,3,2);
  } else box(milk,5,4,4);
}
function landmark(ctx,item,p,tick) {
  const {box,oval,spark}=brush(ctx);
  const k=item.kind;
  if(k==='portal') {
    oval(ink,12,19,7,4);oval(p[2],12,18,6,4);
    oval('#184f77',12,18,5,3);
    for(let i=-3;i<=3;i++) box('#8cfff9',12+i,15+Math.abs(i)+tick,1,2);
  } else if(k==='house'){
    box(ink,2,11,20,13);box('#fed58b',3,11,18,12);
    box(ink,17,4,4,6);box('#b05237',18,5,2,5);
    for(let i=9;i>=0;i--) {
      const w=5+Math.floor(i*.72);
      box(ink,12-w,i+4,2*w+1,2);
      box(i%3===1?'#ff8746':i%3===2?'#dc4737':'#953039',13-w,5+i,2*w-1);
    }
    box(ink,8,15,8,9);box('#864038',9,16,6,7);box(gold,10,19);
    for(const x of [4,17]) {box(ink,x,16,3,4);box('#fffa9e',x+1,17,2,2);}
    box(milk,9,5,6);box('#ffc458',7,8,4);
  } else if (k==='gate'){
    oval(ink,12,12,5);oval(gold,12,12,4);oval(ink,12,12,2);
    box(ink,5,12,15,11);box('#dd6b24',6,13,13,9);box(gold,6,13,13,6);
    box(milk,7,13,11);oval(ink,12,16,1);box(ink,12,16,1,4);
  } else if(k==='shrine'){
    oval(ink,12,20,7,3);oval(p[9],12,19,6,2);oval(p[10],12,18,5,1);
    for(let i=-6;i<=6;i++) {
      const w=4-Math.round(Math.abs(i)*.6);
      box(ink,11-w,10+tick+i,2*w+3);
      box(item.lit?'#29edf2':'#925ae5',12-w,10+tick+i,w+1);
      box(item.lit?'#04aede':'#6648a5',13,10+tick+i,w);
    }
    spark(milk,11,9+tick);
    if (item.lit) {spark(milk,6,13-tick*5);spark(milk,18,6+tick*6);}
  } else if(k==='sign') {
    box(ink,10,11,5,12);box('#aa4e30',11,12,3,10);
    box(ink,5,8,15,10);box('#c47a43',6,9,13,8);
    box('#ffd280',6,9,13,6);box(ink,8,11,9);box(ink,8,13,6);
  } else if(k==='chest') {
    box(ink,5,11,15,12);box('#a43432',6,12,13,10);
    box('#e6652d',6,12,13,4);box(gold,7,12,11);box(ink,5,16,15);
    for(const x of [7,16]) box(gold,x,13,2,9);
    box(ink,10,15,5,5);box(gold,11,16,3,3);box(ink,12,17);
    spark(milk,7+tick*10,12,2);
  } else {
    ctx.translate(4,1);
    character(ctx,k,'down');
  }
}

function marker(ctx,item,x,y,tick) {
  const {box}=brush(ctx);
  y-=9+tick;
  if(item.focus) {
    for(let i=0;i<6;i++) box(ink,x-6+i,y+i,13-i*2,3);
    for(let i=0;i<6;i++) box(i===0?milk:'#ffda46',x-5+i,y+i+1,11-i*2);
  } else if(item.kind==='healer'){
    box(ink,x-4,y,9,6);box(ink,x-2,y+5,5,2);
    box('#ff5576',x-3,y+1,3,2);box('#ff5576',x+1,y+1,3,2);
    for(let i=0;i<4;i++) box('#ff5576',x-3+i,y+3+i,7-2*i);
    box(milk,x-2,y+1);
  } else if(['keeper','champion','rival'].includes(item.kind)){
    box(ink,x-2,y,5,8);box(gold,x-1,y+1,3,3);box(milk,x,y+5,1,2);
  }
}

// Only the visible 17 × 11 cells and a one-tile overdraw margin are visited.
// Terrain variants and object poses are cached, including the water phase.
export function drawWorld(ctx,area,w,items,dir='down',frame=0) {
  const {theme,rows}=area, p=palettes[theme]||palettes.grove;
  const tile=(x,y)=>rows[y]?.[x]??(theme==='coast'?'~':theme==='cave'?'^':'#');
  const tick=(Math.floor(frame/5)&1);
  const posX=x=>(x-w.x+8)*16, posY=y=>(y-w.y+5)*16;
  const forest=[];
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  for(let y=w.y-5;y<=w.y+6;y++) {
    for(let x=w.x-1-8;x<=w.x+9;x++) {
      const a=posX(x),b=posY(y),t=tile(x,y);
      const n=noise(x,y)%6, tide=t==='~'?tick:0;
      let edge=0;
      if(t==='=') {
        // Keep north-south planking continuous over both water and rock.
        edge=Number((tile(x,y-1)==='='||tile(x,y+1)==='=') && tile(x-1,y)!=='='&&tile(x+1,y)!=='=');
      } else if(t==='~'||t==='.') {
        const match=t==='~'?c=>c!=='~'&&c!=='=':c=>c===','||c==='#';
        edge=Number(match(tile(x,y-1)))+2*match(tile(x+1,y))+4*match(tile(x,y+1))+8*match(tile(x-1,y));
      }
      const key=[theme,t,n,tide,edge].join(':');
      ctx.drawImage(cached(key,16,16,c=>ground(c,t,p,n,tide,edge)),a,b);
      if(t==='#') forest.push([a,b,n]);
    }
  }
  for(const [a,b,n] of forest) {
    ctx.drawImage(cached(theme+'tree'+n,19,23,c=>tree(c,p,n,theme==='peak')),a-1,b-7);
  }
  const visible=items.filter(o=>Math.abs(w.x-o.x)<=9&&Math.abs(w.y-o.y)<=6);
  for(const item of visible) {
    const key=[theme,item.kind,!!item.lit,tick].join(':');
    ctx.drawImage(cached(key,25,24,c=>landmark(c,item,p,tick)),posX(item.x)-4,posY(item.y)-8);
  }
  for (const item of visible) marker(ctx,item,posX(item.x)+8,posY(item.y)-7,tick);
  ctx.drawImage(cached('hero'+dir,17,23,c=>character(c,'player',dir)),128,73);
  // The gold pointer docks at the viewport edge when its landmark scrolls out.
  const goal=items.find(o=>o.focus);
  if(goal) {
    const dx=goal.x-w.x, dy=goal.y-w.y;
    if(Math.abs(dx)>8||dy>5||dy<=-5) {
      const ratio=Math.max(Math.abs(dx)/127,Math.abs(dy)/79);
      ctx.save();
      ctx.translate(Math.round(136+dx/ratio),Math.round(88+dy/ratio));
      const horizontal=Math.abs(dx)*79>Math.abs(dy)*127;
      ctx.rotate((horizontal ? -Math.sign(dx)*.5 : dy<0?1:0)*Math.PI);
      marker(ctx,goal,0,5,tick);
      ctx.restore();
    }
  }
  ctx.restore();
}
const skies={
  grove:['#4e95ec','#79c9ff','#adf0f2','#ffebac','#ffffff','#91ced0','#459ca3','#238783'],
  peak: ['#6857bc','#ec8ba8','#ffba86','#ffeaaf','#fff2c4','#bb8cb3','#956ea3','#614a89'],
  coast:['#3589eb','#67beff','#91e7fb','#ffedac','#ffffff','#77cad3','#409bbb','#177ba6'],
  cave: ['#201843','#322159','#5a4295','#9465bf','#be99ed','#7964ba','#533884','#412965'],
  night:['#17133e','#2e2465','#563280','#ac5497','#fde8b4','#9a5195','#61368c','#3a276d']
};

function landscape(ctx,theme) {
  const sky=skies[theme]||skies.grove;
  const p=palettes[theme]||palettes.grove;
  const {box,oval,spark}=brush(ctx);
  const cave=theme==='cave', night=theme==='night', coast=theme==='coast';
  for (let i=0;i<4;i++) {
    const y=i*15;
    box(sky[i],0,y,272,15);
    if(i) for(let j=0;j<170;j++){
      const n=noise(i,j);box(sky[i],n%272,y-1-n%3,n%6+1);
    }
  }
  if(!cave) {
    oval(sky[3],128,24,17);
    oval(sky[4],128,24,14);
    if(night) oval(sky[0],123,20,13);
    for (let j=0;j<8;j++) {
      const v=noise(11,j), x=v%280, y=4+v%33;
      if(night) continue;
      box(sky[4],x-21,y,50,2);
      for(let a=-3;a<4;a++) {
        const r=noise(j,a)%7;
        oval(sky[4],x+a*5,y-2,6,r);
      }
      box(sky[2],x-25,y+1,60,2);
    }
  }
  if(night) for(let i=0;i<50;i++) {
    const n=noise(12,i);spark(milk,n%272,n%36,i%7?0:1);
  }
  for(let layer=0;layer<3;layer++) {
    for(let x=0;x<272;x++){
      const q=x+layer*83;
      const y=40+layer*12+(coast?10:0)+12*Math.sin(q/37)+5*Math.sin(q/8)+noise(x,layer)%3;
      box(sky[5+layer],x,y,1,85);
      if(layer===0 && !cave) box(sky[4],x,y,1,1+noise(x,9)%3);
    }
  }
  if(cave) {
    for(let j=0;j<272;j++) {
      const v=noise(j,12)%4;
      box(p[0],j,0,1,12+v+5*Math.round(Math.sin(j/11)));
      if(j%4===0) box(p[1],j,8,2,v*4);
    }
  } else {
    // A beacon on a distant ridge.
    const x=155;
    oval(sky[7],x,65,18,9);
    oval(sky[6],x-3,59,10,4);
    box(sky[7],x-4,27,9,35);box(sky[7],x-6,24,13,5);
    box(sky[7],x-3,20,7,6);box(sky[7],x,16,1,5);
    box(milk,x-1,22,3,4);
    box('#f3575a',x+1,16,6,3);box('#f3575a',x+6,17,4,3);
  }
  const water=coast?'#189ccb':cave?'#594795':night?'#583086':'#4bb3c8';
  box(water,0,64,272,64);
  for(let n=0;n<240;n++) {
    const r=noise(5,n),x=r%272,y=(r>>>4)%64+64;
    box(Math.abs(x-128)<15&&n%3===0?sky[4]:n%2?sky[6]:sky[5],x,y,3+r%8);
  }
  if(coast) {
    // White sails in the channel to Wickhaven.
    for (const [x,y] of [[117,58],[143,65],[84,64]]) {
      box(p[0],x,y,1,12);
      for(let k=1;k<10;k++) box(milk,x+1,y+k,Math.ceil(k*.7));
      for(let k=2;k<10;k++) box('#ff945b',x-Math.floor(k/2),y+k,Math.floor(k/2));
      box(p[0],x-7,y+10,16,2);box(p[0],x-5,y+12,12,2);
      box('#92e5e6',x-8,y+14,16);
    }
  }
  for(const side of [0,1]) {
    ctx.save();
    if(side) {ctx.translate(272,0);ctx.scale(-1,1);}
    if(cave) {
      for(let j=0;j<13;j++) {
        const h=noise(side,j)%80,x=noise(j,3)%50;
        for(let k=0;k<h;k++) {
          const w=Math.min(Math.floor((h-k)/2),6);
          box(p[1],x-w,80-k,2*w+1);
          box(p[3],x,80-k,w);
          box(p[4],x+w,80-k);
        }
      }
    } else if (coast) {
      // Curving palm trunks and fronds.
      for (let j=0;j<79;j++) {
        const x=Math.round(28*Math.exp(-j/33));
        box(p[0],x,j+17,7);box(j%9===0?'#784654':'#ab6051',x+2,j+17,4);
      }
      for(let n=0;n<11;n++){
        const a=n*.57;
        for(let j=0;j<43;j++) {
          const x=30+j*Math.cos(a),y=19+j*Math.sin(a)*.6-13*Math.sin(j*.07);
          const w=1+Math.ceil(3*Math.sin(j*.073));
          box(p[1],x-1,y-1,w+1,w+2);
          box(p[2],x,y,w,w);
          if(j%4) box(p[3],x+1,y,w,2);
        }
      }
      for (let n=0;n<3;n++) oval('#914838',26+n*4,20+n%2*3,3);
    } else {
      for(let j=0;j<15;j++) {
        const x=noise(side,j)%76,y=45+noise(j,side)%24;
        box(p[1],x,y,4,26);
        oval(p[1],x,y,12,8);oval(p[2],x-2,y-4,9,6);
        oval(p[3],x-1,y-6,7,4);
      }
      // Framing branches.
      box(p[0],0,0,9,114);box(p[1],7,20,4,74);
      for(let j=0;j<50;j++) {
        const x=noise(54,j)%65, y=26-(x*.45)+noise(side,j)%11;
        oval(p[1],x,y-18,11,15);
        oval(p[2],x,y-15,9,9);
        oval(p[3],x,y-12,7,6);
        oval(p[4],x,y-10,6,3);
      }
      for(let j=0;j<66;j++){
        const x=noise(j,11)%64, y=26-(x*.45)+noise(side,j)%9;
        box(p[1],x,y-5,3,3);
        box(p[3],x+1,y-5,3,2);
        if (j%4===0) box(p[5],x+2,y-6,2);
      }
    }
    ctx.restore();
  }
  function island(x,y,w) {
    const top=coast?'#ffe4aa':p[4];
    oval(p[0],x,y+6,w,14);
    oval(p[1],x,y+3,w,14);
    oval(p[2],x,y,w,14);
    oval(p[3],x,y-2,w-2,13);
    oval(top,x,y-3,w-6,11);
    for(let j=0;j<90;j++) {
      const dx=noise(x,j)%(2*w)-w;
      const dy=Math.round(Math.sqrt(1-(dx/w)**2)*10);
      box(noise(y,j)%2?p[3]:p[5],x+dx,y-dy+noise(j,x)%3-4,3);
      box(p[2],x+dx,y+dy+1,1,noise(j,y)%4);
    }
  }
  island(198,94,72);
  island(65,119,91);
  for(const [x,y] of [[196,95],[66,118]]) {
    oval('#18244233',x,y,32,5);
    oval('#1325434d',x,y,22,3);
  }
  for(const side of [0,1]) for(let i=0;i<33;i++){
    const n=noise(side,i), a=n%52, x=side?271-a:a,y=110+(a>>1)+n%9;
    oval(p[0],x,y,7,8);oval(p[1],x,y-3,5);
    box(p[2],x,y-8,3,2);
    if(i%6===1) spark(i%3?milk:'#fa7586',x,y-8,2);
  }
}

export function drawArena(ctx,theme='grove',frame=0) {
  ctx.drawImage(cached('arena'+theme,272,128,c=>landscape(c,theme)),0,0);
  const {spark}=brush(ctx);
  for(let i=0;i<14;i++) {
    const n=noise(20,i);
    const t=(n+frame)%72;
    spark(i%2?milk:'#fff9ab',Math.round(n%270+Math.sin(t*.12)*3),84-t,t>27&&t<32?1:0);
  }
}

export function drawCover(ctx) {
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(cached('arenagrove',272,128,c=>landscape(c,'grove')),40,4,192,120,0,0,144,76);
  const {oval}=brush(ctx);
  for(const [x,y,w] of [[14,59,33],[121,58,26],[63,72,36]]) {
    oval('#207257',x,y+3,w,8);
    oval('#73c55f',x,y,w,8);
    oval('#b1e75f',x,y-1,w-2,6);
    oval('#33846b',x,y-1,w-12,3);
  }
  drawCreature(ctx,6,-2,12,49,true);
  drawCreature(ctx,0,36,5,74);
  drawCreature(ctx,3,97,11,49);
  ctx.restore();
}
