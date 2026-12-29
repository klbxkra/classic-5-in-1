// Original pixel art for the arcade launcher. Regenerate with node tools/build-arcade-art.mjs (Node 22.2+).
// Only the tiny finished PNGs go to the browser.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const folder = new URL('../icons/arcade/', import.meta.url);
mkdirSync(folder, {recursive:true});
let seed = 541;
const rand = n => Math.floor(((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296) * n);
const clamp = x => Math.max(0, Math.min(1, x));
const mix = (a,b,t) => {
  t = clamp(t);
  let c = 0;
  for (const shift of [16,8,0]) c |= Math.round(((a>>shift)&255)*(1-t) + ((b>>shift)&255)*t) << shift;
  return c;
};
const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([u32(data.length),body,u32(crc32(body))]);
}
class Art {
  constructor(w,h) {
    this.w=w; this.h=h;
    this.data=new Int32Array(w*h).fill(-1);
  }
  put(x,y,c) {
    if (x>=0 && x<this.w && y>=0 && y<this.h) this.data[y*this.w+x]=c;
  }
  box(x,y,w,h,c,r=0) {
    for (let dy=0;dy<h;dy++) {
      const edge=Math.max(0,r-Math.min(dy,h-1-dy));
      for (let dx=edge;dx<w-edge;dx++) this.put(x+dx,y+dy,c);
    }
  }
  oval(cx,cy,w,h,c) {
    for(let y=-h;y<=h;y++) {
      const d=Math.round(w*Math.sqrt(1-(y/h)**2));
      this.box(cx-d,cy+y,2*d+1,1,c);
    }
  }
  line(x,y,dx,dy,c,size=1) {
    const steps = Math.max(Math.abs(dx),Math.abs(dy),1);
    for(let i=0;i<=steps;i++) this.box(x+Math.round(dx*i/steps),y+Math.round(dy*i/steps),size,size,c);
  }
  sprite(rows,palette,x,y,scale=1) {
    rows.forEach((row,j)=>[...row].forEach((key,i)=>{
      if (key in palette) this.box(x+i*scale,y+j*scale,scale,scale,palette[key]);
    }));
  }
  stamp(sprite,cx,cy,angle=0,scale=1) {
    const sn=Math.sin(angle), cs=Math.cos(angle);
    const r=Math.ceil(Math.hypot(sprite.w,sprite.h)*scale/2);
    for(let y=-r;y<=r;y++) for(let x=-r;x<=r;x++) {
      const u=Math.floor(((x+.5)*cs+(y+.5)*sn)/scale+sprite.w/2);
      const v=Math.floor(((y+.5)*cs-(x+.5)*sn)/scale+sprite.h/2);
      const c=sprite.data[v*sprite.w+u];
      if(u>=0 && v>=0 && u<sprite.w && v<sprite.h && c>=0) this.put(cx+x,cy+y,c);
    }
  }
  shine(x,y,r,c=0xffface) {
    this.box(x-r,y,2*r+1,1,c);
    this.box(x,y-r-1,1,2*r+3,c);
    if (r>2) this.box(x-1,y-1,3,3,c);
  }
  save(name) {
    const rows=Buffer.alloc(this.h*(1+this.w*3));
    for(let i=0;i<this.data.length;i++) rows.writeUIntBE(this.data[i],1+3*i+Math.floor(i/this.w),3);
    writeFileSync(new URL(name+'.png',folder),Buffer.concat([
      Buffer.from([137,80,78,71,13,10,26,10]),
      chunk('IHDR',Buffer.concat([u32(this.w),u32(this.h),Buffer.from([8,2,0,0,0])])),
      chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))
    ]));
  }
}

const dark=0x311837, rust=0xa74620, amber=0xf78827, gold=0xffbe30, lemon=0xffed71, white=0xfffee2;
function trophy() {
  const t=new Art(48,48);
  for (const x of [1,33]) {
    t.box(x,7,14,16,dark,3);
    t.box(x+1,8,12,14,amber,2);
    t.box(x+1,8,12,12,lemon,2);
    t.box(x+2,9,11,12,gold,2);
    t.box(x+3,10,8,9,dark,1);
    t.box(x+4,11,6,7,-1,1);
    t.box(x+1,10,1,4,white);
  }
  t.box(19,26,10,12,dark);
  t.box(20,27,8,9,amber);
  t.box(21,28,4,8,gold);
  t.box(21,31,2,4,lemon);
  t.box(16,34,16,5,dark,2);
  t.box(17,35,14,3,amber,1);
  t.box(19,35,9,2,lemon);
  t.box(12,37,24,8,dark,2);
  t.box(13,38,22,5,0x753047,1);
  t.box(14,38,18,2,0xc05b42);
  t.box(18,39,12,5,dark);
  t.box(19,40,10,3,gold);
  t.box(20,40,6,2,lemon);
  t.box(10,44,28,4,dark,1);
  t.box(11,45,26,1,0xd9693d);
  t.box(11,46,26,1,0x7c3040);
  for (let y=6;y<30;y++) {
    const inset=y<17 ? 0 : Math.floor((y-16)**2/14);
    const w=30-2*inset;
    const x=9+inset;
    t.box(x,y,w,1,dark);
    if(y===29) continue;
    t.box(x+1,y,w-2,1,rust);
    t.box(x+1,y,w-4,1,amber);
    if(y<26) t.box(x+2,y,w-7,1,gold);
    if(y<24) t.box(x+3,y,4,1,lemon);
    if(y<20) t.box(x+4,y,2,1,white);
    if(y<21) t.box(x+w-5,y,1,1,lemon);
  }
  t.box(7,2,34,6,dark,1);
  t.box(8,3,32,4,rust);
  t.box(8,3,32,3,gold);
  t.box(9,3,30,1,lemon);
  t.box(10,3,9,1,white);
  t.box(11,4,4,2,white);
  const star=['......#......','......#......','.....###.....','.....###.....','#############','.###########.','..#########..','...#######...','...#######...','...###.###...','..##.....##..','..#.......#..'];
  t.sprite(star,{'#':lemon},18,12);
  t.sprite(star,{'#':0xc55620},18,11);
  t.sprite(star.slice(0,6),{'#':rust},18,11);
  return t;
}

function landscape() {
  const art=new Art(600,124);
  for (let y=0;y<124;y++) for (let x=0;x<600;x++) {
    const s=y<44 ? mix(0x382372,0x9c51bb,y/44) : mix(0x9c51bb,0xff9286,(y-44)/45);
    const glow=1-Math.hypot((x-450)/167,(y-87)/79);
    art.put(x,y,mix(s,0xffdd86,glow*1.36));
  }
  for (let i=0;i<225;i++) art.box(rand(600),rand(66),1,1,rand(2)?0xe7beff:0xfffee4);
  // Tiers of long, brightly rimmed clouds.
  for (const [x,y,w] of [[230,40,85],[318,53,76],[353,30,51],[273,71,102],[399,72,37],[497,47,76],[537,22,72],[475,65,90],[553,59,90]]) {
    const col=y>39 ? 0xff9f9c : 0xc67adc;
    for(let i=0;i<9;i++) {
      const dx=rand(w-14), h=2+rand(7)+Math.round(Math.sin(dx/w*Math.PI)*6);
      art.box(x+dx,y-h,16+rand(12),h,col,Math.floor(h*.29));
    }
    art.box(x,y-3,w,4,col,2);
    art.box(x-7,y,w+5,2,mix(col,0xffdc9a,.61));
    art.box(x+8,y+4,w/3|0,1,col);
    art.box(x+w-5,y+2,12,1,col);
  }
  const snow = [0xffb2b1,0xd779b4,0x9958b0];
  for (const [cx,top,w] of [[288,46,68],[368,61,61],[513,59,53],[562,40,61],[320,45,59],[600,52,57],[395,75,37]]) {
    let ridge=0;
    for(let i=0;i<58;i++) {
      ridge+=rand(3)-1;
      const r=Math.floor(i*w/54)+rand(3);
      const split=Math.floor(i*.22)+ridge;
      art.box(cx-r,top+i,r+split+1,1,0x7746a5);
      art.box(cx+split,top+i,r-split+1,1,0x532c88);
      if (i<22) {
        art.box(cx-r,top+i,Math.max(1,Math.round((r+1)*(1-i/22))),1,snow[Math.floor(i/8)]);
        art.box(cx+split,top+i,Math.min(r,Math.round((22-i)*.18)),1,0xb06abd);
      }
    }
  }
  for(let x=0;x<600;x++) {
    const y=Math.round(81+5*Math.sin(x/50)+4*Math.sin(x/17)+rand(3));
    art.box(x,y,1,124-y,0x593684);
    art.box(x,89,1,35,mix(0x9843a2,0xffb58d,1-Math.abs(x-450)/77));
  }
  for(let i=0;i<560;i++){
    const x=rand(600),y=89+rand(35);
    art.box(x,y,rand(16)+2,1,mix(0x743c9a,rand(2)?0xffdf98:0xf788a8,1-Math.abs(x-446)/101));
  }
  const lake = art.data.slice();
  for (const [level,col] of [[0,0x482777],[1,0x311c57],[2,0x1c153e]]) {
    for(let x=0;x<600;x++) {
      const edge=Math.abs(x-449);
      const y=Math.round(106+level*9-edge*.22+Math.sin(x/21)*4);
      if (edge<55+level*17) continue;
      art.box(x,y,1,125-y,col);
      if(rand(4)) continue;
      const h=rand(11+level*8)+4+Math.round(edge/22);
      for(let j=0;j<h;j++) {
        const d=Math.floor(j*.23*(1-j%5*.12));
        art.box(x-d,y-h+j,2*d+1,1,col);
      }
    }
  }
  // A stepped shoreline and its reflections break up the forest silhouette.
  for (let y=91;y<124;y++) {
    const span = Math.floor((y-91)*2.2)+rand(12);
    const left = 398-span+rand(8), right = 502+span-rand(8);
    for (let x=left;x<right;x++) art.put(x,y,lake[y*600+x]);
    art.box(left,y,4+rand(8),1,0x934995);
    art.box(right-4,y,4+rand(8),1,0xb065a2);
    if (y%3===0) {
      art.box(415-rand(11),y,rand(18)+2,1,0xffaf9e);
      art.box(467+rand(11),y,rand(18)+2,1,0xffca95);
    }
  }
  for(let y=0;y<124;y++) for(let x=0;x<392;x++) {
    const opacity=clamp((392-x)/195);
    art.put(x,y,mix(art.data[y*600+x],mix(0x281951,0x1c153f,y/124),opacity));
  }
  for(let i=0;i<110;i++) art.box(rand(330),rand(124),1,1,rand(2)?0x815eaf:0x493174);
  for (const [x,y,r] of [[17,16,1],[235,56,1],[253,86,2],[288,23,3],[332,34,1],[359,11,2],[391,52,3],[402,16,2],[493,11,2],[512,50,4],[549,33,2],[580,10,1],[475,90,1],[420,101,2],[370,71,1]]) art.shine(x,y,r);
  const narrow = new Art(320,124);
  for(let y=0;y<124;y++) for(let x=0;x<320;x++) narrow.put(x,y,art.data[y*600+x+211]);
  narrow.stamp(trophy(),240,57,0,1.38);
  narrow.shine(225,32,3,0xffffff);
  narrow.shine(261,48,2,0xffffff);
  narrow.save('summit-small');
  art.stamp(trophy(),451,56,0,1.83);
  art.shine(429,22,4,0xffffff);
  art.shine(481,45,3,0xffffff);
  art.save('summit');
}
landscape();

const ink=0x17132d, milk=0xfff6dc, shadow=0x221939;
const letters={
  A:'01110/11011/11011/11111/11011/11011/11011',
  B:'11110/11011/11011/11110/11011/11011/11110',
  C:'01111/11000/11000/11000/11000/11000/01111',
  G:'01111/11000/11000/11011/11011/11011/01111',
  U:'11011/11011/11011/11011/11011/11011/01110',
  E:'11111/11000/11000/11110/11000/11000/11111',
  S:'01111/11000/11000/01110/00011/00011/11110',
  K:'11011/11011/11110/11100/11110/11011/11011',
  1:'00100/01100/00100/00100/00100/00100/01110',
  2:'01110/10001/00001/00010/00100/01000/11111',
  3:'11110/00001/00001/01110/00001/00001/11110',
  4:'00010/00110/01010/10010/11111/00010/00010',
  5:'11111/10000/10000/11110/00001/00001/11110',
  6:'01110/10000/10000/11110/10001/10001/01110',
  7:'11111/00001/00010/00100/01000/01000/01000',
  8:'01110/10001/10001/01110/10001/10001/01110',
  9:'01110/10001/10001/01111/00001/00010/01100',
};
function glyph(a,key,x,y,col,size=1) {
  a.sprite(letters[key].split('/'),{1:col},x,y,size);
}
function cover(name,base,light,draw) {
  const a=new Art(144,76);
  for(let y=0;y<76;y++) for(let x=0;x<144;x++) {
    const f=clamp(1-Math.hypot((x-72)/96,(y-35)/66));
    a.put(x,y,mix(base,light,f*f));
  }
  for(let i=0;i<56;i++) {
    const b=rand(2)+1;
    a.box(rand(144),rand(76),b,b,mix(base,light,.25+rand(4)/16));
  }
  const tint=mix(light,0xffffff,.52);
  for(const [x,y,r] of [[23,27,2],[117,48,2],[38,60,1],[104,15,1]]) {
    a.shine(x+rand(9)-4,y+rand(9)-4,r,tint);
  }
  a.oval(72,65,31,3,mix(base,ink,.4));
  draw(a);
  a.save(name);
}

cover('word-twister',0x632753,0xff9051,a=>{
  for (const [key,x,y,angle,score] of [['A',44,42,-.24,1],['C',100,42,.23,3],['B',72,33,-.06,3]]) {
    const tile=new Art(33,36);
    tile.box(0,0,33,36,dark,4);
    tile.box(2,2,29,32,rust,2);
    tile.box(2,2,29,30,amber,2);
    tile.box(2,2,29,27,0xffdf8f,2);
    tile.box(3,2,27,2,white,1);
    tile.box(2,4,2,22,lemon);
    glyph(tile,key,9,5,0x652f26,3);
    glyph(tile,score,24,20,0x96491e);
    a.stamp(tile,x,y,angle);
  }
});
cover('penguin-plunge',0x133971,0x26c9fa,a=>{
  a.box(36,55,72,11,0x225fa3,5);
  a.box(37,55,70,9,0x59d8fc,4);
  a.box(54,61,9,4,0x2598dc);
  a.box(92,58,7,6,0x2598dc);
  a.box(37,54,70,6,0xe9ffff,3);
  for(let i=0;i<12;i++) a.box(rand(144),rand(55),1,1,white);
  a.sprite([
    '..........#######.........',
    '........###########.......',
    '.......#############......',
    '......###############.....',
    '......###www###www###.....',
    '.....###wwwww#wwwww###....',
    '.....###ww#wwwww#ww###....',
    '.....###ww#wwwww#ww###....',
    '.....###bbwwyyywwbb###....',
    '.....####wwwwoowww####....',
    '......####wwwwwww####.....',
    '.....#rrrrrrrrrrrrrrr#....',
    '....##rrrppprrrrrrrrr##...',
    '...###dddrrrrrrrrrdd####..',
    '..###wwwwwwwwwwwwrrr#####.',
    '.###wwwwwwwwwwwwwrrrww####',
    '###wwwwwwwwwwwwwwrprww####',
    '##.wwwwwwwwwwwwwwrrrww#..#',
    '...#wwwwwwwwwwwwwdddww#...',
    '...#wwwwwwwwwwwwwwwww##...',
    '...##wwwwwwwwwwwwwww###...',
    '....##ccccccccccccc###....',
    '.....####ccccccc#####.....',
    '.....oyyy#######yyyyo.....',
    '....oyyyyyy#.#yyyyyyyo....',
    '....oooooooo.ooooooooo....',
  ],{'#':ink,w:0xfffaff,c:0xaedbff,y:gold,o:amber,r:0xf54150,d:0xa51c47,p:0xff9986,b:0xff9e96},46,8,2);
});
cover('hangman',0x104344,0x29a880,a=>{
  const wood=(x,y,w,h)=>{
    a.box(x-1,y-1,w+2,h+2,ink);
    a.box(x,y,w,h,0x984d30);
    a.box(x,y,w-1,h-1,0xe88c48);
    a.box(x,y,w,1,0xffdb81);
    a.box(x,y,1,h,0xffb958);
  };
  a.line(43,34,20,-22,ink,6);
  a.line(44,34,20,-22,0xf4ad56,4);
  wood(41,11,6,50); wood(38,10,47,6); wood(32,59,30,5);
  a.box(76,16,2,8,0xf9d490);
  a.oval(77,30,8,8,milk); a.oval(77,30,6,6,0x217064);
  a.box(76,38,3,12,milk);
  for (const s of [-1,1]) {
    a.line(76,40,s*8,5,milk,2);
    a.line(76,49,s*6,7,milk,2);
  }
  for(let x=66;x<108;x+=12) a.box(x,62,9,2,milk);
  a.sprite(['.###.','#...#','....#','..##.','..#..','.....','..#..'],{'#':lemon},94,24,2);
});
cover('minesweeper',0x57223c,0xfa6855,a=>{
  for(let i=0;i<3;i++){
    const x=42+i*20;
    a.box(x-1,45,22,19,ink);
    a.box(x,46,20,17,0x656598);
    a.box(x,46,18,15,0xfff6e9);
    a.box(x+2,48,16,13,0xafb1cd);
  }
  a.box(91,15,3,40,ink);a.box(87,54,12,3,ink);
  a.box(92,16,1,36,white);
  for(let x=0;x<22;x++) {
    const bend=Math.round(Math.sin(x/4)*2);
    a.box(94+x,15+bend,1,16,ink);
    a.box(94+x,17+bend,1,12,x<13?0xff3746:0xcc143d);
    a.box(94+x,17+bend,1,2,0xff9d72);
  }
  for(let i=0;i<8;i++) {
    const angle=i*Math.PI/4;
    a.line(58,36,Math.round(Math.cos(angle)*24),Math.round(Math.sin(angle)*24),ink,5);
  }
  a.oval(60,38,19,19,ink);a.oval(59,36,16,16,0x363551);a.oval(57,33,14,13,0x525376);
  a.oval(62,39,13,13,0x27233b);
  a.box(48,26,9,8,white,2);a.box(51,31,5,4,0xb4caf9);
  a.box(58,23,3,3,white);
  a.box(67,44,5,3,0xfd625c,1);
});
cover('iron-bastion',0x283e32,0xc4c45a,a=>{
  for(let i=0;i<6;i++) {
    const x=32+(i%3)*18,y=14+Math.floor(i/3)*8;
    a.box(x,y,17,7,0x9c4b35);a.box(x,y,17,2,0xe18a4b);
  }
  a.box(36,41,67,22,ink,8);a.box(39,44,61,16,0x5b5960,6);
  for(let x=49;x<=91;x+=14) {
    a.oval(x,52,7,7,ink);a.oval(x,52,5,5,0x838c66);a.oval(x,52,2,2,0x384046);
  }
  a.box(32,34,73,13,ink,4);a.box(34,36,69,9,0x4c772f,3);a.box(37,36,63,4,0x93b443);
  a.box(50,20,36,17,ink,5);a.box(52,22,32,13,0x80a242,4);
  a.box(55,22,24,3,0xdaeb74);a.box(55,15,19,6,ink,1);a.box(57,17,15,3,0xa0c254);
  a.line(78,25,26,-12,ink,9);a.line(79,26,26,-12,0x8ca643,6);
  a.box(104,10,10,12,ink,1);a.box(106,12,6,8,0x6f902c);a.box(106,12,6,2,lemon);
  a.shine(64,29,3);a.box(40,39,9,4,lemon);
});
cover('five-guess',0x35246a,0x9855de,a=>{
  for(let row=0;row<3;row++) for(let i=0;i<5;i++){
    const x=25+19*i,y=10+19*row;
    const c=row===1?[0x19b88e,0xe99030,0x4c81da,0x1bbe86,0x20bc86][i]:0x554986;
    a.box(x,y,18,18,ink,2);a.box(x+1,y+1,16,15,c,2);
    a.box(x+2,y+1,14,1,mix(c,white,.4));
    if(row===1) glyph(a,'GUESS'[i],x+4,y+2,white,2);
    else a.box(x+3,y+3,12,11,0x352a61,1);
  }
});

function playingCard(letter,suit) {
  const a=new Art(35,48);
  a.box(0,0,35,48,ink,4);
  a.box(2,2,31,44,0xc0c5dd,2);
  a.box(2,2,31,42,white,2);
  const red=0xe33451, color=suit==='heart'||suit==='diamond'?red:ink;
  glyph(a,letter,5,5,color);
  const masks={
    heart:['.###...###.','#####.#####','###########','###########','.#########.','..#######..','...#####...','....###....','.....#.....'],
    spade:['.....#.....','....###....','...#####...','..#######..','.#########.','###########','#####.#####','.###.#.###.','....###....','...#####...'],
    diamond:['....#....','...###...','..#####..','.#######.','#########','.#######.','..#####..','...###...','....#....'],
  };
  const shape=masks[suit];
  a.sprite(shape,{'#':color},17-shape[0].length,15,2);
  a.sprite(shape,{'#':color},22,34);
  return a;
}
cover('klondike',0x0d424d,0x37b586,a=>{
  a.stamp(playingCard('K','spade'),57,35,-.23,1.12);
  a.stamp(playingCard('A','heart'),84,39,.19,1.12);
});
cover('sudoku',0x502856,0xe06a98,a=>{
  a.box(41,8,62,62,ink,4);a.box(43,10,58,57,0xe586a4,2);
  for(let i=0;i<9;i++){
    const x=44+(i%3)*19,y=11+Math.floor(i/3)*19;
    a.box(x,y,18,18,i===4?gold:milk,1);
    if(i!==2 && i!==6) glyph(a,'839154672'[i],x+4,y+2,i===4?rust:0x472660,2);
  }
  const pencil=new Art(10,50);
  pencil.box(0,0,10,43,ink,2);pencil.box(1,1,8,6,0xe84669,1);
  pencil.box(1,7,8,4,0xafaecf);pencil.box(1,11,8,30,gold);pencil.box(2,11,2,30,lemon);
  for(let i=0;i<5;i++) {
    pencil.box(i,40+2*i,10-2*i,2,ink);
    if(i<4) pencil.box(i+1,40+2*i,8-2*i,2,milk);
  }
  a.stamp(pencil,102,43,.65);
});
cover('freecell',0x162c6e,0x418edc,a=>{
  for(const [i,key,suit] of [[0,'A','spade'],[1,'2','heart'],[2,'3','spade'],[3,'4','diamond']]){
    a.stamp(playingCard(key,suit),44+i*19,37+(i===0||i===3?5:0),.22*(i-1.5));
  }
});
cover('pixel-picnic',0x452550,0xde6387,a=>{
  a.sprite([
    '.......##......',
    '..##..#g#.###..',
    '.#gg##yg##yg#..',
    '.#gyggygbyg##..',
    '..##gbgggg###..',
    '..#gbggbgbgrr#.',
    '.#rrrrrbrrgrrd#',
    '#rrpprrrrrrrrd#',
    '#rppprryrryrdd#',
    '#rrryrrrrrrrdd#',
    '.#rrrrrrryrdd#.',
    '.#drrryrrrrdd#.',
    '..#drrrryrdd#..',
    '...#drrrrdd#...',
    '....#ddrdd#....',
    '.....#####.....',
  ],{'#':ink,g:0x69c743,y:0xffed80,b:0x257650,r:0xfb3d52,d:0xb81b4c,p:0xffabba},42,5,4);
});
cover('switchyard',0x603124,0xe79f47,a=>{
  for(let y=48;y<67;y+=6) a.box(20,y,106,4,0x532337);
  for(let x=37;x<=97;x+=52){
    a.box(x,46,5,24,ink);
    a.box(x+1,46,2,24,0xac8190);
  }
  const crate=(x,y,w)=>{
    a.box(x,y,w,w,ink,2);
    a.box(x+2,y+2,w-4,w-4,rust);
    a.box(x+3,y+2,w-6,w-7,gold);
    a.box(x+6,y+6,w-12,w-12,0x8b422a);
    for (let j=9;j<w-7;j+=6) a.box(x+j,y+7,5,w-14,0xbf6230);
    a.line(x+5,y+5,w-14,w-14,amber,4);a.line(x+5,y+w-9,w-14,14-w,gold,4);
    a.box(x+4,y+2,w-8,2,lemon);
    for(const dx of [3,w-6]) for(const dy of [4,w-8]) a.box(x+dx,y+dy,2,2,ink);
  };
  crate(40,14,41);crate(74,30,33);
});
cover('prism-break',0x241e5c,0x5b40d8,a=>{
  for(let i=0;i<5;i++)for(let j=0;j<3;j++){
    if ((i===2 && j>=1) || (j===2 && i===3)) continue;
    const x=27+i*18,y=11+j*9;
    a.box(x,y,17,8,ink,1);
    a.box(x+1,y+1,15,6,[0xff5085,0xffb443,0x40eee8][j]);
    a.box(x+2,y+1,12,1,white);
  }
  for(let i=1;i<=6;i++)a.oval(82-i*2,36+i*3,4-Math.floor(i/2),4-Math.floor(i/2),mix(white,0x5237be,i/6));
  a.oval(82,36,5,5,0xb7fffa);a.oval(82,35,4,4,0xffffff);
  a.box(42,56,48,10,ink,2);a.box(44,58,44,6,0xff4389,1);a.box(51,58,30,6,0x47c5fe);
  a.box(45,58,42,2,0xb9fffd);
});
