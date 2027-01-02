// Emberwild field guide. Hand-drawn on a 40-pixel grid. Each layer is
// inked on its silhouette so overlapping tails, crests and paws read at 1×.
const sprites = new Map();
const palettes = [
  '381630 9c273b db352c ff6828 ffaa35 fff382 fff7d1 c34038 159696',
  '14234c 263878 245cb3 12a5e0 54edff bbfff9 fff9d9 2095b8 e65536',
  '132f36 563040 9a5836 cf823b ffcc55 b1f349 fff7c7 19a157 f95783',
  '231540 33295e 594da0 7e84dc c5cfff fff48e fffef0 ffa21c f4cf1d',
  '21193f 44335f 86515a ad6853 f1a963 ecb5ff ffe4ad 9148cf c372fc',
  '160f41 342158 473388 6452c2 b386ff ffdf72 ffffc8 c249bb 59f3f2'
].map(str => str.split(' ').map(color => '#'+color));

function sprite(id, pose) {
  const family=Math.floor(id/3), stage=id%3;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=40;
  const ctx=canvas.getContext('2d');
  const palette=[...palettes[family]];
  if (stage===2) {
    // Mature forms deepen into the colour of their element.
    palette[3]=['#ed4326','#217ade','#b06032','#639add','#cd8852','#4a47c2'][family];
    palette[4]=['#ffb727','#25f5f7','#f79949','#84efff','#ffd097','#f299fc'][family];
  }
  const layer=new Int8Array(1600).fill(-1);
  const pixel=(color,x,y)=>{
    if (x>=0 && y>=0 && x<40 && y<40) layer[y*40+x]=color;
  };
  function line(c,x,y,...points) {
    for (let i=0;i<points.length;i+=2) {
      const a=points[i], b=points[i+1], n=Math.max(Math.abs(x-a),Math.abs(y-b),1);
      for (let j=0;j<=n;j++) pixel(c,Math.round(x+(a-x)*j/n),Math.round(y+(b-y)*j/n));
      x=a; y=b;
    }
  }
  function poly(c,...points) {
    for (let y=0;y<40;y++) {
      const xx=[];
      for (let i=0;i<points.length;i+=2) {
        const k=(i+2)%points.length;
        const a=points[i+1], b=points[k+1];
        if ((a>y)!==(b>y)) xx.push(points[i]+(points[k]-points[i])*(y-a)/(b-a));
      }
      xx.sort((a,b)=>a-b);
      for(let i=0;i<xx.length;i+=2) line(c,Math.round(xx[i]),y,Math.round(xx[i+1]),y);
    }
    line(c,...points,points[0],points[1]);
  }
  function oval(c,x,y,w,h=w) {
    for(let i=-h;i<=h;i++) {
      const dx=Math.round(w*Math.sqrt(1-(i/(h+0.3))**2));
      line(c,x-dx,y+i,x+dx,y+i);
    }
  }
  function flush() {
    ctx.fillStyle=palette[0];
    for (let i=0;i<1600;i++) if (layer[i]>=0) {
      const x=i%40, y=(i/40)|0;
      ctx.fillRect(x-1,y,3,1);ctx.fillRect(x,y-1,1,3);
    }
    for (let i=0;i<1600;i++) if (layer[i]>=0) {
      ctx.fillStyle=palette[layer[i]];
      ctx.fillRect(i%40,(i/40)|0,1,1);
    }
    layer.fill(-1);
  }
  function eye(x,y,large=stage===0) {
    if (pose===2) { line(0,x-1,y,x+1,y+1,x+3,y); return; }
    oval(6,x+1,y,large?3:2,large?3:2);
    oval(0,x,y,large?2:1,large?3:2);
    line(8,x,y+(large?2:1),x+1,y+(large?2:1));
    pixel(6,x-1,y-1);
    if (large) { pixel(6,x,y-1);pixel(6,x-1,y-2); }
    if (stage===2) line(0,x-1,y-1,x+4,y-3);
  }
  function leg(x,y,c,foot) {
    poly(c,x-2,y,x+2,y,x+1,34,x-1,35,x-2,34);
    oval(foot,x-1,35,2,1);
  }
  const big=stage===2, young=stage===0;
  const lift=pose===1?1:0;
  switch(family) {
    case 0: {
      // Kindlit. Fire fans out into two separately swaying tails.
      if (big) {
        poly(2,26,31,33,21,37,24,38,20,38,30,34,33);
        poly(5,31,28,36,26,38,23,36,30,29,31);
        poly(2,20,21,24,14,30,10,30,5,24,8,25,3,20,8);
        line(5,21,17,27,10,25,11,28,7);
        flush();
      }
      poly(2,23,30,23,20,29,13,30,18,35,14,36,8-lift,38,17,36,24,32,29);
      poly(3,25,26,27,18,34,15,37,13,34,23,29,26);
      poly(5,25,20,27,12,31,8-lift,31,14,35,11,36,7-lift,38,15,35,20,33,18,29,23,29,18);
      line(6,26,18,29,13,29,16);
      flush();
      leg(20,28,1,1);leg(31,28,1,1);
      flush();
      oval(2,22,27,10,5);
      oval(3,22,25,9,4);
      oval(3,28,28,4,4);
      leg(15,27,3,1); leg(27,30,2,1);
      if (!young) {
        poly(4,14,25,22,14,24,18,30,13,28,19,33,20,27,25);
        line(5,22,22,27,19,25,23);
        if(big) poly(5,15,23,22,9,23,16,28,14,26,19,33,18,25,24,29,26,21,27);
      }
      flush();
      poly(4,8,23,21,19,24,26,20,26,22,30,18,29,14,33,12,30,9,30,10,27,7,27);
      poly(6,9,23,20,20,18,26,13,29,13,27,10,27);
      flush();
      const y=young?17:big?12:15;
      poly(2,7,y-3,4,y-11,8,y-10,13,y-6);
      poly(1,5,y-10,8,y-9,7,y-6);
      flush();
      oval(3,13,y,9,7);
      poly(3,14,y-5,24,y-11,23,y-3,19,y+2);
      poly(1,17,y-4,22,y-8,20,y-2);
      line(4,17,y-5,21,y-8);
      poly(1,20,y-9,24,y-11,24,y-7);
      poly(2,5,y+1,13,y+3,22,y-1,21,y+1,24,y+1,18,y+6,10,y+7);
      poly(6,2,y+2,8,y+2,11,y+5,16,y+4,19,y+3,16,y+6,9,y+7,3,y+5);
      line(0,2,y+2,4,y+2,3,y+3);
      line(0,6,y+4,8,y+5,10,y+4);
      poly(4,5,y-3,8,y-6,16,y-6,11,y-3,7,y-2);
      if (big) poly(5,7,y-5,14,y-10,12,y-7,18,y-8,13,y-5,9,y-4);
      eye(11,y);
      line(5,17,y,19,y-1); pixel(5,16,y+2);
      break;
    }
    case 1: {
      // Pebbub. A broad swimming tail, growing foam crest and a pearl.
      const z=lift*2;
      poly(1,20,30,29,28,32,17,37,12+z,37,22,34,29,25,34);
      poly(3,24,31,31,26,33,16,37,12+z,36,21,33,27);
      poly(4,31,24,29,20,29,15,33,18,36,11+z,36,20,33,19);
      pixel(6,31,18);
      flush();
      oval(2,13,35,5,1);oval(2,25,35,5,1);
      oval(3,19,26,10,8);
      oval(2,23,28,7,6);
      oval(6,16,27,7,7);
      line(4,10,35,13,35);line(4,23,35,26,35);
      if (big) {
        poly(4,26,28,31,21,31,26,37,24,34,30,28,31);
        line(6,29,28,34,27,31,29);
      }
      flush();
      const y=young?16:big?11:14;
      if (!young) {
        poly(4,7,y+9,16,y+6,31,y+4,27,y+9,31,y+11,21,y+13,16,y+11,9,y+12);
        line(6,9,y+10,12,y+10,18,y+8);
        flush();
      }
      oval(2,7,y-5,3);oval(3,23,y-6,4);oval(7,24,y-6,2);
      flush();
      oval(3,15,y,11,8);
      oval(4,14,y-3,8,4);
      if (!young) {
        poly(3,12,y-4,17,y-10,16,y-7,26,y-9,21,y-4);
        line(6,13,y-6,15,y-8,15,y-6,22,y-8);
        if (big) poly(4,24,y-2,32,y-7,30,y-2,34,y-2,28,y+2,23,y+3);
      }
      oval(6,12,y+4,8,4);
      oval(6,7,y+3,5,3);
      line(0,5,y+1,8,y+1,7,y+2,6,y+2);
      line(1,6,y+4,8,y+5,11,y+4);
      eye(13,y-1);
      line(6,20,y+1,24,y);line(6,20,y+3,25,y+3);
      pixel(6,9,y-4);pixel(6,11,y-5);
      flush();
      oval(2,9,27,3,3);oval(3,22,27,4,3);
      line(4,21,25,24,25);
      flush();
      oval(7,14,27,4);oval(4,14,26,3);oval(6,13,25,2,1);pixel(6,16,28);
      if (big) {
        line(6,13,28,14,29,16,27);
        oval(6,7,22,1);oval(6,22,21,1);
      }
      break;
    }
    case 2: {
      // Twiglet. Antlers carry new branches in every form.
      leg(19,28,1,1);leg(30,27,1,1);
      poly(7,29,27,31,19,37,17,36,22,30,26);
      line(5,30,24,35,19);
      flush();
      oval(2,23,26,10,5);oval(3,22,25,10,4);oval(4,25,23,6,2);
      oval(6,16,26,5,4);
      leg(14,27,3,1);leg(27,28,3,1);
      oval(3,28,27,4,3);
      line(6,24,23,25,23);line(6,27,25,28,25);pixel(6,30,23);
      flush();
      poly(7,8,23,16,17,24,21,21,22,24,26,19,25,17,30,14,27,10,29,11,25);
      line(5,10,23,17,24,23,21);
      if (big) { oval(8,19,24,2);pixel(6,19,24); }
      flush();
      const y=young?17:14;
      if (!young) {
        line(4,9,y-5,6,4,3,2);line(4,7,7,3,6);line(4,16,y-4,24,6,26,2);
        line(4,20,8,19,3);line(4,23,6,30,5);
        if (big) {
          poly(7,18,8,22,4,23,1,24,5,32,4,27,8,23,7);
          poly(7,5,6,2,6,4,2,10,2,8,5);
          for (const [x,k] of [[4,3],[18,3],[26,3],[31,5]]) {
            oval(8,x,k,2,1);oval(8,x,k,1,2);pixel(6,x,k);
          }
        }
        flush();
      }
      oval(3,13,y,9,7);
      poly(3,18,y-3,25,y-6,29,y-6,26,y-2,20,y+1);
      line(1,20,y-1,26,y-4);
      poly(2,5,y-3,2,y-7,7,y-6,10,y-3);
      poly(6,3,y+1,8,y+1,12,y+5,17,y+4,14,y+7,7,y+6,3,y+4);
      line(0,3,y+1,5,y+1,4,y+2);
      eye(11,y);
      pixel(6,16,y);pixel(6,18,y+2);pixel(6,16,y+3);
      poly(7,7,y-4,12,y-9,18,y-7,16,y-4,11,y-2);
      line(5,9,y-4,15,y-7);
      if (young) {
        line(7,12,11,14,5);
        poly(5,13,7,6,5,5,2,10,3,13,6);
        poly(7,14,7,18,3,23,3,20,7);
        line(5,15,7,19,5);
      }
      break;
    }
    case 3: {
      // Zapwing. Split lightning in flight feathers.
      const a=young?7:big?0:3, z=lift*3;
      poly(1,19,25,34,22,38,24,29,29,35,30,20,30);
      poly(8,24,26,37,24,31,26,32,27,26,30);
      if (big) {
        poly(2,11,21,2,3+z,9,7+z,9,2+z,15,7+z,18,10,20,22);
        line(5,4,6+z,8,11+z,8,9+z,11,13+z);
        poly(8,21,28,31,28,29,30,37,31,26,36,28,33,21,33);
      }
      flush();
      oval(7,13,33,4,1);oval(7,21,33,4,1);
      oval(1,19,24,10,8);oval(2,17,23,8,7);oval(5,15,25,6,5);
      poly(7,10,24,17,27,19,25,23,29,17,28,16,30);
      flush();
      const y=young?17:13;
      oval(3,13,y,9,8);
      poly(2,8,y-5,12,y-11,14,y-7,21,y-10,17,y-6,25,y-6,21,y-2,23,y+1,17,y+4,8,y+2);
      poly(8,9,y-4,13,y-9,13,y-6,19,y-8,14,y-4);
      if (big) poly(5,9,y-5,14,y-11,14,y-7,23,y-10,17,y-5,13,y-4);
      poly(1,5,y+1,10,y+1,21,y-4,17,y+1,21,y+1,12,y+5,7,y+4);
      poly(5,2,y+3,7,y,9,y+3,6,y+5);
      line(7,2,y+3,8,y+3);
      eye(11,y);
      line(5,14,y+3,19,y+1);
      flush();
      poly(1,21,20,28,11+a+z,37,4+a+z,35,12+a+z,38,11+a+z,33,19+a+z,27,25,23,27,19,25);
      poly(3,21,20,28,13+a+z,36,6+a+z,32,14+a+z,34,14+a+z,24,23);
      poly(8,20,24,30,13+a+z,29,18+a+z,37,12+a+z,26,24,27,19+a+z);
      line(5,21,23,26,18,25,21,30,18);
      break;
    }
    case 4: {
      // Tumblit. Polished stone scales and a geode shell.
      const n=young?4:big?0:2;
      poly(1,26,25,38,25,36,29,26,33);
      leg(17,29,2,1);leg(27,29,2,1);flush();
      oval(1,23,22+n,12,10-n);
      oval(2,23,21+n,12,9-n);
      oval(3,23,20+n,11,8-n);
      for(const x of [22,26,30]) line(1,x-2,17+n,x,22+n,x,29);
      line(4,23,20+n,30,19+n);
      flush();
      for(const [x,y,w,h] of [[31,23,4,young?6:big?15:10],[24,21,5,big?19:young?10:14],[17,20,4,big?13:young?6:9]]) {
        poly(7,x-w,y-4,x-2,y-h+2,x+1,y-h,x+w,y-6,x+2,y,x-2,y);
        poly(8,x-w,y-4,x+1,y-h,x,y-4,x-2,y);
        line(5,x-w+1,y-4,x+1,y-h,x+1,y-h+2);
        line(1,x-2,y,x,y-4,x+w,y-6);
        flush();
      }
      oval(2,11,32,4,3);oval(2,28,32,4,3);
      for(const x of [8,10,25,27]) line(6,x,34,x+1,33);
      flush();
      oval(1,13,24,10,8);
      oval(3,11,25,9,6);
      poly(4,2,26,10,25,14,28,13,31,5,30);
      oval(0,3,27,1);
      poly(2,4,21,7,15,13,13,19,15,22,20,18,24,14,21);
      poly(4,4,21,9,15,15,14,17,16,12,16,10,18,17,18,14,20);
      poly(8,8,17,11,13,13,16,10,20);
      line(5,9,16,11,14);
      eye(11,24);line(1,6,29,9,29);
      if (big) {
        poly(7,14,27,18,22,22,24,19,29);
        line(5,15,27,18,23,21,24);
        poly(5,5,21,3,14,7,17,9,20);
        line(6,4,16,6,20);
      }
      break;
    }
    case 5: {
      // Winklet. Two pairs of wings with a lunar ocellus each.
      const dy=young?5:big?0:2;
      for (const side of [-1,1]) {
        const X=x=>19+side*x;
        const top=3+dy+lift*4;
        poly(1,X(0),19,X(9),top+2,X(17),top,X(18),top+10,X(14),18,X(18),25,X(15),30,X(16),36-dy,X(9),33-dy,X(0),26);
        poly(3,X(1),23,X(14),21,X(16),26,X(12),31-dy,X(9),29-dy);
        poly(7,X(1),21,X(11),top+2,X(16),top+1,X(16),top+9,X(12),18);
        poly(2,X(1),21,X(10),top+4,X(15),top+3,X(14),18);
        oval(5,X(12),top+7,3,4);
        oval(2,X(11),top+6,3);
        pixel(6,X(10),top+7);
        oval(8,X(12),25,2,1);
        if (big) {
          line(8,X(3),19,X(8),9,X(13),5);
          line(4,X(4),25,X(11),30,X(14),34);
        }
        flush();
      }
      oval(3,19,25,4,7);line(5,16,27,20,28,23,27);
      oval(4,19,23,7,3);oval(6,17,23,4,2);
      flush();
      oval(3,18,17,7,6);oval(1,17,18,6,5);
      line(4,15,13,10,6,5,5);line(4,21,13,26,6,30,5);
      oval(5,5,5,1);oval(5,30,5,1);
      eye(14,18,false);eye(21,18,false);
      line(5,16,14,18,16,20,14);
      if (big) poly(5,15,13,18,6,21,13,18,11);
      break;
    }
  }
  flush();
  return canvas;
}

export function drawCreature(ctx,id,x,y,size,flip=false,frame=0) {
  const hovering=id>=15 || (id>=9 && id<=11);
  const pose=frame%46===39?2:Math.floor(frame/5)%2;
  const key=id*3+pose;
  if (!sprites.has(key)) sprites.set(key,sprite(id,pose));
  const w=Math.round(size), up=pose===1?Math.round(size*(hovering ? .05 : .018)):0;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.translate(Math.round(x)+(flip?w:0),Math.round(y)-up);
  if (flip) ctx.scale(-1,1);
  ctx.drawImage(sprites.get(key),0,0,w,w);
  ctx.restore();
}
