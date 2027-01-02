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
  ['Cat','1100000011/1110000111/1111111111/1111111111/1100110011/1100110011/1111111111/0111001110/0011111100/0000000000','#f5af77'],
  ['Acorn','0000011000/0000110000/0111111110/1111111111/1111111111/0111011110/0111011110/0111111110/0011111100/0000110000','#fb923c'],
  ['Padlock','0001111000/0011111100/0110000110/0110000110/1111111111/1111001111/1111001111/1111001111/1111111111/0111111110','#f9dc68'],
  ['Fish','0000000000/0000111000/0001111101/0111111111/1101111110/1111111111/0111111101/0001111000/0000110000/0000000000','#5fd6ef'],
  ['Camera','0001111000/0011111100/1111111111/1111001111/1110000111/1100110011/1100110011/1110000111/1111001111/1111111111','#d8b4fe'],
  ['House','0000110000/0001111000/0011111100/0111111110/1111111111/0111111110/0111001110/0111001110/0111001110/0111001110','#fb7185'],
  ['Cactus','0000110000/0001111000/0101111000/1101111011/1101111011/1111111111/0111111110/0001111000/0001111000/0001111000','#96da7e'],
  ['Anchor','0000110000/0001001000/0000110000/0011111100/0000110000/0000110000/1000110001/1100110011/0111111110/0001111000','#6dbdf4'],
  ['Ghost','0001111000/0011111100/0111111110/0110110110/0110110110/0111111110/0111111110/0111111110/0111111110/0100110010','#c4b5fd'],
  ['Crown','0000000000/1000110001/1101111011/1111111111/1111111111/0100110010/0111111110/0000000000/0111111110/0000000000','#fcd34d'],
  ['Umbrella','0000110000/0011111100/0111111110/1111111111/1100110011/0000110000/0000110000/0000110110/0000111110/0000011100','#38bdf8'],
  ['Flower','0001111000/0001111000/0111111110/1111001111/1111001111/0111111110/0001111000/1100110000/0111110000/0000110000','#f9a8d4'],
  ['Candle','0000010000/0000110000/0001111000/0000110000/0000000000/0011111100/0011011100/0011011100/0011111100/0111111110','#fda470'],
  ['Moon','0011111100/0111100000/1111000000/1110000000/1110000000/1110000000/1111000001/0111110011/0011111110/0001111100','#fef08a'],
  ['Robot','0000110000/0000110000/0111111110/1111111111/1100110011/1100110011/1111111111/1100000011/0111111110/0000000000','#60a5fa'],
  ['Duck','0000111000/0001111100/0001101111/0001111000/1001111000/1111111100/1111111110/0111111110/0011111100/0000000000','#fde68a'],
  ['Apple','0000011100/0000111000/0111011110/1111111111/1101111111/1101111111/1111111111/0111111110/0111111110/0011001100','#f87171'],
  ['Whale','0001110000/0000100000/0000000000/0011110011/0111111011/1111111110/1101111110/1111111100/0111111000/0000000000','#7dd3fc'],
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
function lineOptions(size,key) {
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

// All three original rotations stay intact before introducing the new pictures.
export function dailyPicture(day) {
  return day<=36 ? (day-1)%12 : (day-37+12)%30;
}

// A hint uses only visible clues and current marks. An impossible line takes
// priority over deductions so we never suggest following a local contradiction.
function directHint({size,rows,cols},board) {
  let hint;
  for (const axis of ['Row','Column']) {
    for (let i=0;i<size;i++) {
      const row=axis==='Row';
      const line=Array.from({length:size},(_,j)=>row ? i*size+j : j*size+i);
      const choices=lineOptions(size,(row?rows:cols)[i]).filter(pattern=>
        line.every((index,j)=>!board[index] || (board[index]===1)===(pattern[j]==='1')));
      if (!choices.length) {
        const conflict=axis.toLowerCase()+' '+(i+1);
        return {line,conflict,reason:axis+' '+(i+1)+' cannot fit its clues. Check your marks.'};
      }
      if (hint) continue;
      const j=line.findIndex((index,j)=>!board[index] && choices.every(p=>p[j]===choices[0][j]));
      if (j>=0) {
        const value=choices[0][j]==='1'?1:2;
        hint={index:line[j],value,reason:axis+' '+(i+1)+' · '+choices.length+' possible '+
          (choices.length===1?'pattern':'patterns')+'. '+(value===1?'Fill':'Cross')+' the outlined square.'};
      }
    }
  }
  return hint;
}

// When runs only constrain each other across several lines, try each mark
// and follow single-line deductions. Never reveal from the stored artwork.
export function lineHint(puzzle,board) {
  const hint=directHint(puzzle,board);
  if (hint) return hint;
  for (let index=0;index<board.length;index++) {
    if (board[index]) continue;
    for (const guess of [1,2]) {
      const trial=board.slice();
      trial[index]=guess;
      let deduction;
      while ((deduction=directHint(puzzle,trial))) {
        if (deduction.line) {
          const value=3-guess;
          return {index,value,reason:(value===1?'Fill':'Cross')+' the outlined square. The opposite leads to a conflict in '+
            deduction.conflict+'.'};
        }
        trial[deduction.index]=deduction.value;
      }
    }
  }
}

export function countPictures({rows,cols,size},limit=2) {
  let count=0;
  function search(i,remaining) {
    if (i===size) {count++;return;}
    for (const line of lineOptions(size,rows[i])) {
      const next=remaining.map((col,x)=>col.filter(c=>c[i]===line[x]));
      if (next.every(col=>col.length)) search(i+1,next);
      if (count>=limit) return;
    }
  }
  search(0,cols.map(key=>lineOptions(size,key)));
  return count;
}
