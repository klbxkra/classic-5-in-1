// Each bit row is an original picture. Keep IDs stable across gallery updates.
export const gallery = [
  ['Berry','00100/01110/11111/11111/01110','#fb7185'],
  ['Mug','00000/11111/11101/11111/11100','#38bdf8'],
  ['Sprout','10001/11011/01110/00100/00100','#a3e635'],
  ['Sunrise','00000/00100/01110/11111/00000','#facc15'],
  ['Heart','01010/11111/11111/01110/00100','#f472b6'],
  ['Kite','00100/01110/11111/01110/00100','#c4b5fd'],
  ['Pear','0000010000/0000100000/0001110000/0001110000/0011111000/0111111100/1111111110/1111111110/0111111100/0011111000','#bef264'],
  ['Toadstool','0001111000/0011111100/0110011110/0110011110/1111111111/1111111111/0000110000/0001111000/0001111000/0011111100','#fb923c'],
  ['Sailboat','0000100000/0001101000/0011101100/0111101110/1111101111/0000100000/1111111111/0111111110/0011111100/0000000000','#67e8f9'],
  ['Tea time','0010001000/0010001000/0000000000/1111111100/1111111111/1111111001/1111111111/0111111000/0000000000/1111111111','#fbbf24'],
  ['Butterfly','1100000011/1110000111/1111001111/1111111111/0111111110/0011111100/0111111110/1111001111/0110000110/0000000000','#e879f9'],
  ['Pine','0000110000/0001111000/0011111100/0001111000/0011111100/0111111110/0011111100/0111111110/1111111111/0000110000','#34d399'],
].map(([name,bits,color],id) => {
  const rows=bits.split('/');
  const size=rows.length;
  const cols=rows.map((_,i)=>rows.map(row=>row[i]).join(''));
  return {id,name,size,color,rows:rows.map(clue),cols:cols.map(clue),picture:rows.join('')};
});

export function clue(line) {
  return (line.match(/1+/g)||[]).map(s=>s.length).join(' ') || '0';
}

const patterns = new Map();
export function countPictures({rows,cols,size},limit=2) {
  function options(key) {
    if (!patterns.has(size)) {
      const groups=new Map();
      for (let n=0;n<2**size;n++) {
        const row=n.toString(2).padStart(size,'0'), k=clue(row);
        if (!groups.has(k)) groups.set(k,[]);
        groups.get(k).push(row);
      }
      patterns.set(size,groups);
    }
    return patterns.get(size).get(key) || [];
  }
  let count=0;
  function search(i,remaining) {
    if (i===size) {count++;return;}
    for (const line of options(rows[i])) {
      const next=remaining.map((col,x)=>col.filter(c=>c[i]===line[x]));
      if (next.every(col=>col.length)) search(i+1,next);
      if (count>=limit) return;
    }
  }
  search(0,cols.map(options));
  return count;
}
