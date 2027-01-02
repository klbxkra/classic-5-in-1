// Iron Bastion - 30 handcrafted sectors. The Frontier starts after Titan's Keep.
// 13x13 tile grid -> expanded to 26x26 sub-tile grid (each tile = 2x2 sub-tiles)
//
// Legend for 13x13 tile strings:
//   '.' = Empty
//   'B' = Brick (full 2x2 sub-tiles)
//   'S' = Steel (full 2x2 sub-tiles)
//   'W' = Water (full 2x2 sub-tiles)
//   'F' = Forest / Trees (full 2x2 sub-tiles)
//   'I' = Ice (full 2x2 sub-tiles)
//   'b' = Bottom half Brick (rows 1 of tile)
//   't' = Top half Brick (row 0 of tile)
//   'l' = Left half Brick (col 0 of tile)
//   'r' = Right half Brick (col 1 of tile)
//   'E' = Power Core (col 6, row 12 -> sub-tiles 12..13, 24..25)
//   '<' '>' '^' 'v' = Conveyor belt pushing tanks that way (full 2x2 sub-tiles)
//   'X' = Land mine: blows up the first tank that drives onto it (full 2x2 sub-tiles)
//
// Spawn points kept clear:
//   Enemy spawns: (0,0), (6,0), (12,0)
//   Player spawn: (4,12)
//   Power Core:   (6,12) with 8-subtile brick fortress around it

export const TILE_EMPTY = 0;
export const TILE_BRICK = 1;
export const TILE_STEEL = 2;
export const TILE_WATER = 3;
export const TILE_FOREST = 4;
export const TILE_ICE = 5;
export const TILE_CORE = 6;
export const TILE_CORE_DEAD = 7;
export const TILE_CONVEYOR_LEFT = 8;
export const TILE_CONVEYOR_RIGHT = 9;
export const TILE_CONVEYOR_UP = 10;
export const TILE_CONVEYOR_DOWN = 11;
export const TILE_MINE = 12;

/** Conveyor tile -> direction it pushes. */
export const CONVEYOR_DIRS = {
  [TILE_CONVEYOR_LEFT]: 'left',
  [TILE_CONVEYOR_RIGHT]: 'right',
  [TILE_CONVEYOR_UP]: 'up',
  [TILE_CONVEYOR_DOWN]: 'down',
};

/** Characters a sector layout may use (also the alphabet of editor share codes). */
export const TILE_CHARS = '.BSWFI<>^vXtblr';

export const TILE_GRID_SIZE = 13;
export const SUB_GRID_SIZE = 26;
export const ENEMIES_PER_STAGE = 16;

// Base fortress sub-tile coordinates (8 sub-tiles forming inverted U around Core at 12..13, 24..25)
export const BASE_FORTRESS_CELLS = [
  [11, 23], [12, 23], [13, 23], [14, 23],
  [11, 24],                     [14, 24],
  [11, 25],                     [14, 25],
];

export const BASE_CORE_CELLS = [
  [12, 24], [13, 24],
  [12, 25], [13, 25],
];

function buildWave(counts) {
  // Expand { scout, raider, gunner, heavy } into an interleaved enemy queue
  const queue = [];
  const entries = [
    ['scout', counts.scout || 0],
    ['raider', counts.raider || 0],
    ['gunner', counts.gunner || 0],
    ['heavy', counts.heavy || 0],
  ];
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  const remaining = Object.fromEntries(entries);
  const order = ['scout', 'raider', 'gunner', 'heavy'];
  let idx = 0;
  while (queue.length < total) {
    const type = order[idx % order.length];
    if (remaining[type] > 0) {
      queue.push(type);
      remaining[type]--;
    }
    idx++;
  }
  return queue;
}

// Give a new defender a few scouts to practice on before the first specialist.
// Spacing also puts the two specialists on different arrival pads.
function trainingWave(type) {
  const wave = Array(ENEMIES_PER_STAGE).fill('scout');
  wave[4] = wave[11] = type;
  return wave;
}

export const STAGES = [
  {
    id: 1,
    name: 'Outer Wall',
    grid: [
      '.............',
      '..B..B.B..B..',
      '..B..B.B..B..',
      '..BBBB.BBBB..',
      '.............',
      '.SS..BBB..SS.',
      '.....B.B.....',
      'BBB.......BBB',
      '..B..S.S..B..',
      '..B.......B..',
      '..B.BB.BB.B..',
      '.............',
      '......E......',
    ],
    wave: trainingWave('raider'),
  },
  {
    id: 2,
    name: 'Steel Bastion',
    grid: [
      '.............',
      '..S..B.B..S..',
      '.B.B.B.B.B.B.',
      '.B.S.F.F.S.B.',
      '.B...B.B...B.',
      'F.B.BSBSB.B.F',
      'F.B.......B.F',
      '..B.B.S.B.B..',
      '.S..B...B..S.',
      '.B.BB.B.BB.B.',
      '.B.B..B..B.B.',
      '.............',
      '......E......',
    ],
    wave: trainingWave('heavy'),
  },
  {
    id: 3,
    name: 'River Crossing',
    grid: [
      '.............',
      '.B.F.....F.B.',
      '.B.F.BBB.F.B.',
      '...F.B.B.F...',
      'WW...B.B...WW',
      'WW.S.....S.WW',
      '..BB.WWW.BB..',
      '..BB..S..BB..',
      '.B..B.B.B..B.',
      '.B.BB...BB.B.',
      '.B...BBB...B.',
      '.............',
      '......E......',
    ],
    wave: trainingWave('gunner'),
  },
  {
    id: 4,
    name: 'Frozen Outpost',
    grid: [
      '.............',
      '.B.II.B.II.B.',
      '.B.II.S.II.B.',
      '....BB.BB....',
      '.SS.IIIII.SS.',
      '.BB.I.B.I.BB.',
      '....I.S.I....',
      '.BB.IIIII.BB.',
      '.B.B..B..B.B.',
      '.B..BBBBB..B.',
      '..B..B.B..B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 6, raider: 4, gunner: 4, heavy: 2 }),
  },
  {
    id: 5,
    name: 'Forest Ambush',
    grid: [
      '.............',
      '.FF.B.S.B.FF.',
      '.FF.B...B.FF.',
      '..B.FF.FF.B..',
      'S.B.FFBFF.B.S',
      '..B..FFF..B..',
      '.BB.S...S.BB.',
      '.FF.BB.BB.FF.',
      '.FF..B.B..FF.',
      '..BB.B.B.BB..',
      '..B.......B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 6, raider: 4, gunner: 3, heavy: 3 }),
  },
  {
    id: 6,
    name: 'Iron Corridor',
    grid: [
      '.............',
      '.S.B.S.S.B.S.',
      '.B.B..B..B.B.',
      '.B.SS.B.SS.B.',
      '....B...B....',
      'BB.BS.W.SB.BB',
      '....B.W.B....',
      '.S.BB...BB.S.',
      '.B..B.S.B..B.',
      '.B.BB.B.BB.B.',
      '.B....B....B.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 5, raider: 5, gunner: 4, heavy: 2 }),
  },
  {
    id: 7,
    name: 'Twin Islands',
    grid: [
      '.............',
      '.B.WW.B.WW.B.',
      '.B.WW.B.WW.B.',
      '...F.BBB.F...',
      '.S.F.B.B.F.S.',
      '.B...S.S...B.',
      '.B.WW...WW.B.',
      '.B.WW.B.WW.B.',
      '...B.BBB.B...',
      '.B.B..B..B.B.',
      '.B..B...B..B.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 4, raider: 5, gunner: 4, heavy: 3 }),
  },
  {
    id: 8,
    name: 'Glacier Blitz',
    grid: [
      '.............',
      '.I.B.S.S.B.I.',
      '.I.B.III.B.I.',
      '.II..I.I..II.',
      'B.SS.III.SS.B',
      'B.FF..S..FF.B',
      '..FF.BBB.FF..',
      '.I.B.B.B.B.I.',
      '.I.B..I..B.I.',
      '..BB.III.BB..',
      '..B..B.B..B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 3, raider: 6, gunner: 4, heavy: 3 }),
  },
  {
    id: 9,
    name: 'Citadel Walls',
    grid: [
      '.............',
      '.B.S.B.B.S.B.',
      '.B.B.B.B.B.B.',
      '.S.BBB.BBB.S.',
      '...W.S.S.W...',
      '.B.W.BBB.W.B.',
      '.B.F.B.B.F.B.',
      '.S.F.S.S.F.S.',
      '.B...B.B...B.',
      '.B.BBB.BBB.B.',
      '.B.B.....B.B.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 3, raider: 5, gunner: 4, heavy: 4 }),
  },
  {
    id: 10,
    name: 'Final Fortress',
    grid: [
      '.............',
      '.S.B.S.S.B.S.',
      '.B.B.III.B.B.',
      '.B.S.B.B.S.B.',
      'WW.F.S.S.F.WW',
      '.B.F.BBB.F.B.',
      '.B.S.B.B.S.B.',
      '.S.B.III.B.S.',
      '.B.B.B.B.B.B.',
      '.B.SS.B.SS.B.',
      '.B.B..B..B.B.',
      '.............',
      '......E......',
    ],
    boss: true,
    wave: [...buildWave({ scout: 2, raider: 5, gunner: 4, heavy: 4 }), 'siege'],
  },
  {
    id: 11,
    name: "Conveyor Yard",
    grid: [
      '.............',
      '.BB.>>>>>.BB.',
      '.BB.......BB.',
      '....S...S....',
      '.<<<<...>>>>.',
      '.....BBB.....',
      '.SS..B.B..SS.',
      '.....B.B.....',
      '.>>>>...<<<<.',
      '..B.......B..',
      '..B.BB.BB.B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 4, raider: 5, gunner: 4, heavy: 3 }),
  },
  {
    id: 12,
    name: "Minefield",
    grid: [
      '.............',
      '..X...X...X..',
      '.B.B.B.B.B.B.',
      '.....X.X.....',
      '.SS.......SS.',
      '..X.BBBBB.X..',
      '.....X.X.....',
      '.B.B.....B.B.',
      '.B.B.X.X.B.B.',
      '..X.......X..',
      '..B.BB.BB.B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 4, raider: 5, gunner: 4, heavy: 3 }),
  },
  {
    id: 13,
    name: "Frozen Belts",
    grid: [
      '.............',
      '.III.SSS.III.',
      '.III.....III.',
      '..vv.BBB.vv..',
      '..vv.B.B.vv..',
      '.....III.....',
      '.>>>.III.<<<.',
      '.B.........B.',
      '.B.SS.X.SS.B.',
      '..I.......I..',
      '..IIBB.BBII..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 3, raider: 6, gunner: 4, heavy: 3 }),
  },
  {
    id: 14,
    name: "River Mines",
    grid: [
      '.............',
      '.B.B.WWW.B.B.',
      '.B.B.WWW.B.B.',
      '.....X.X.....',
      'WW.SS...SS.WW',
      'WW....F....WW',
      '...BB.F.BB...',
      '.X..B.F.B..X.',
      '.WW.......WW.',
      '.WW.BB.BB.WW.',
      '..X.......X..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 3, raider: 5, gunner: 5, heavy: 3 }),
  },
  {
    id: 15,
    name: "Assembly Line",
    grid: [
      '.............',
      '.>>>>>.<<<<<.',
      '.SBBBS.SBBBS.',
      '.............',
      '.<<<<<.>>>>>.',
      '.B...B.B...B.',
      '.B.X.B.B.X.B.',
      '.B...B.B...B.',
      '.>>>>...<<<<.',
      '..SS.....SS..',
      '..B.BB.BB.B..',
      '.............',
      '......E......',
    ],
    boss: true,
    wave: [...buildWave({ scout: 2, raider: 6, gunner: 5, heavy: 2 }), 'viper'],
  },
  {
    id: 16,
    name: "Steel Maze",
    grid: [
      '.............',
      '.S.SSSSSSS.S.',
      '.S.........S.',
      '.S.SSS.SSS.S.',
      '...S.....S...',
      '.B.S.BXB.S.B.',
      '.B...B.B...B.',
      '.BSS.....SSB.',
      '.....S.S.....',
      '.BB.SS.SS.BB.',
      '..B.......B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 2, raider: 5, gunner: 5, heavy: 4 }),
  },
  {
    id: 17,
    name: "Forest Traps",
    grid: [
      '.............',
      '.FFF.FFF.FFF.',
      '.FXF.FBF.FXF.',
      '.FFF.....FFF.',
      '.....FXF.....',
      '.BB..FFF..BB.',
      '..B.......B..',
      '.FF.BB.BB.FF.',
      '.FX.......XF.',
      '.FF.SS.SS.FF.',
      '..B.......B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 2, raider: 5, gunner: 4, heavy: 5 }),
  },
  {
    id: 18,
    name: "Twin Rivers",
    grid: [
      '.............',
      '.B.WW...WW.B.',
      '.B.WW.S.WW.B.',
      '...vv...vv...',
      '.S.vv.B.vv.S.',
      '...WW.B.WW...',
      '.X.WW...WW.X.',
      '.....>.<.....',
      '.BB.BB.BB.BB.',
      '..X.......X..',
      '..B.BB.BB.B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 1, raider: 5, gunner: 5, heavy: 5 }),
  },
  {
    id: 19,
    name: "Gauntlet",
    grid: [
      '.............',
      '.>>>>>>>>>>>.',
      '.B.B.B.B.B.B.',
      '.X.........X.',
      '.S.SBBSBBS.S.',
      '.....X.X.....',
      '.<<<<<.<<<<<.',
      '.B.B.S.S.B.B.',
      '..X.......X..',
      '.SS.BB.BB.SS.',
      '..B.......B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 1, raider: 4, gunner: 6, heavy: 5 }),
  },
  {
    id: 20,
    name: "Titan's Keep",
    boss: true,
    grid: [
      '.............',
      '.S.S.....S.S.',
      '.S.S.BBB.S.S.',
      '.....B.B.....',
      '.SSS.....SSS.',
      '.B.........B.',
      '.B.X.SSS.X.B.',
      '.B.........B.',
      '.>>>.....<<<.',
      '..BB.S.S.BB..',
      '..B.BB.BB.B..',
      '.............',
      '......E......',
    ],
    wave: [...buildWave({ scout: 2, raider: 4, gunner: 4, heavy: 5 }), 'titan'],
  },
  {
    id: 21,
    name: 'Floodgates',
    grid: [
      '.............',
      '.BB..v.v..BB.',
      '.WW..S.S..WW.',
      '..W.FF.FF.W..',
      '.X..BB.BB..X.',
      'FFF..S.S..FFF',
      '...>>>.<<<...',
      '.SS..F.F..SS.',
      '.B..ltBtr..B.',
      '...WW...WW...',
      '.bb...B...bb.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 3, raider: 5, gunner: 5, heavy: 3 }),
  },
  {
    id: 22,
    name: 'Switchyard',
    grid: [
      '.............',
      '.v.BB...BB.v.',
      '.v..SS.SS..v.',
      '.>>..X.X..<<.',
      '...F.....F...',
      '.S.F.SSS.F.S.',
      '.S.>>>F<<<.S.',
      '.B...FFF...B.',
      '...X.B.B.X...',
      '.^^.SS.SS.^^.',
      '.B..ttBtt..B.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 1, raider: 7, gunner: 4, heavy: 4 }),
  },
  {
    id: 23,
    name: 'Thaw Line',
    grid: [
      '.............',
      '.SS..III..SS.',
      '.B..IIII...B.',
      '...II.S..X...',
      '.FII.SSS.BB..',
      '.IIX..S..III.',
      '...S....III..',
      '.BB..X.III.F.',
      '..F...III..S.',
      '.FF.BB.BB.FF.',
      '.S..tt.tt..S.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 2, raider: 5, gunner: 6, heavy: 3 }),
  },
  {
    id: 24,
    name: 'Blind Turn',
    grid: [
      '.............',
      '.FF..BBB..FF.',
      '.FFF..B..FFF.',
      '..XF.S.S.FX..',
      '.S...S.S...S.',
      '.S.BB...BB.S.',
      '.F..FFFFF..F.',
      '.FF.S.X.S.FF.',
      '..B..v.v..B..',
      '.lt..S.S..tr.',
      '....BB.BB....',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 2, raider: 4, gunner: 6, heavy: 4 }),
  },
  {
    id: 25,
    name: 'Shield Wall',
    boss: true,
    hint: 'Flank the cyan plates',
    grid: [
      '.............',
      '.....BBB.....',
      '.SS...S...SS.',
      '.B..X...X..B.',
      '....r...l....',
      '.>..SS.SS..<.',
      '.>.........<.',
      '.B.FF.B.FF.B.',
      '.S..F...F..S.',
      '...X.S.S.X...',
      '..BB..B..BB..',
      '.............',
      '......E......',
    ],
    wave: [...buildWave({ scout: 2, raider: 4, gunner: 5, heavy: 4 }), 'sentinel'],
  },
  {
    id: 26,
    name: 'Icebreaker',
    grid: [
      '.............',
      '..II..S..II..',
      '.SIIB...BIIS.',
      '.SII.BBB.IIS.',
      '...I.F.F.I...',
      '.W..X.F.X..W.',
      '.W.SS...SS.W.',
      '.W..II.II..W.',
      '.FF.II.II.FF.',
      '....r...l....',
      '..B..BSB..B..',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 1, raider: 6, gunner: 4, heavy: 5 }),
  },
  {
    id: 27,
    name: 'Backdraft',
    grid: [
      '.............',
      '.BB.S...S.BB.',
      '.F..S.B.S..F.',
      '.F.>>.X.<<.F.',
      '...B.....B...',
      '.S.B.FFF.B.S.',
      '.S...F.F...S.',
      '.B.X.S.S.X.B.',
      '..>>>...<<<..',
      '..F.S.B.S.F..',
      '.BB..t.t..BB.',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 2, raider: 4, gunner: 4, heavy: 6 }),
  },
  {
    id: 28,
    name: 'Sluice Run',
    grid: [
      '.............',
      '.WW..FFF..WW.',
      '..W.SS.SS.W..',
      '.vW..B.B..Wv.',
      '.v.X.....X.v.',
      '.v...WWW...v.',
      '.>>.W...W.<<.',
      '...FW.X.WF...',
      '.S.F..B..F.S.',
      '.S.BB...BB.S.',
      '....II.II....',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 1, raider: 6, gunner: 5, heavy: 4 }),
  },
  {
    id: 29,
    name: 'Crossfire',
    grid: [
      '.............',
      '...S..F..S...',
      '.B.S.IFI.S.B.',
      '.B..II.II..B.',
      '..X.I.S.I.X..',
      '.FF..r.l..FF.',
      '.S.>>...<<.S.',
      '.S..B.X.B..S.',
      '.F....F....F.',
      '.F.BBS.SBB.F.',
      '...X..B..X...',
      '.............',
      '......E......',
    ],
    wave: buildWave({ scout: 1, raider: 4, gunner: 6, heavy: 5 }),
  },
  {
    id: 30,
    name: 'Storm Crown',
    boss: true,
    hint: 'At half HP, dodge pairs',
    grid: [
      '.............',
      '..B..FFF..B..',
      '.SS..F.F..SS.',
      '....X...X....',
      '.S.l.SSS.r.S.',
      '.S.B..F..B.S.',
      '...F..F..F...',
      '.X..>>.<<..X.',
      '.BB.......BB.',
      '...S.B.B.S...',
      '..F..S.S..F..',
      '.............',
      '......E......',
    ],
    wave: [...buildWave({ scout: 1, raider: 4, gunner: 5, heavy: 5 }), 'tempest'],
  },
];

/**
 * Builds a 26x26 sub-tile grid (flat Uint8Array of length 676) for a given 1-based stage number.
 * Automatically clears spawn zones and places the Power Core + 8-subtile brick fortress.
 */
export function buildStageGrid(stageNumber) {
  const idx = ((stageNumber - 1) % STAGES.length + STAGES.length) % STAGES.length;
  return buildGridFromLayout(STAGES[idx].grid);
}

/**
 * Builds the 26x26 sub-tile grid for any 13-row layout (built-in sectors and
 * editor-made ones). Spawn points, the Power Core and its fortress are always
 * forced into place, so no layout can block them.
 */
export function buildGridFromLayout(layout) {
  const stage = { grid: layout };
  const grid = new Uint8Array(SUB_GRID_SIZE * SUB_GRID_SIZE);

  const setSub = (sx, sy, val) => {
    if (sx >= 0 && sx < SUB_GRID_SIZE && sy >= 0 && sy < SUB_GRID_SIZE) {
      grid[sy * SUB_GRID_SIZE + sx] = val;
    }
  };

  const setTile = (tx, ty, val) => {
    const sx = tx * 2;
    const sy = ty * 2;
    setSub(sx, sy, val);
    setSub(sx + 1, sy, val);
    setSub(sx, sy + 1, val);
    setSub(sx + 1, sy + 1, val);
  };

  for (let ty = 0; ty < TILE_GRID_SIZE; ty++) {
    const row = stage.grid[ty] || '.............';
    for (let tx = 0; tx < TILE_GRID_SIZE; tx++) {
      const ch = row[tx] || '.';
      switch (ch) {
        case 'B': setTile(tx, ty, TILE_BRICK); break;
        case 'S': setTile(tx, ty, TILE_STEEL); break;
        case 'W': setTile(tx, ty, TILE_WATER); break;
        case 'F': setTile(tx, ty, TILE_FOREST); break;
        case 'I': setTile(tx, ty, TILE_ICE); break;
        case '<': setTile(tx, ty, TILE_CONVEYOR_LEFT); break;
        case '>': setTile(tx, ty, TILE_CONVEYOR_RIGHT); break;
        case '^': setTile(tx, ty, TILE_CONVEYOR_UP); break;
        case 'v': setTile(tx, ty, TILE_CONVEYOR_DOWN); break;
        case 'X': setTile(tx, ty, TILE_MINE); break;
        case 't':
          setSub(tx * 2, ty * 2, TILE_BRICK);
          setSub(tx * 2 + 1, ty * 2, TILE_BRICK);
          break;
        case 'b':
          setSub(tx * 2, ty * 2 + 1, TILE_BRICK);
          setSub(tx * 2 + 1, ty * 2 + 1, TILE_BRICK);
          break;
        case 'l':
          setSub(tx * 2, ty * 2, TILE_BRICK);
          setSub(tx * 2, ty * 2 + 1, TILE_BRICK);
          break;
        case 'r':
          setSub(tx * 2 + 1, ty * 2, TILE_BRICK);
          setSub(tx * 2 + 1, ty * 2 + 1, TILE_BRICK);
          break;
        default:
          break;
      }
    }
  }

  // Ensure enemy spawn tiles (0,0), (6,0), (12,0) and player spawn (4,12) are clear
  setTile(0, 0, TILE_EMPTY);
  setTile(6, 0, TILE_EMPTY);
  setTile(12, 0, TILE_EMPTY);
  setTile(4, 12, TILE_EMPTY);

  // Place Power Core at tile (6,12) -> sub-tiles 12..13, 24..25
  for (const [sx, sy] of BASE_CORE_CELLS) {
    setSub(sx, sy, TILE_CORE);
  }
  // Place Brick Fortress around Power Core
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    setSub(sx, sy, TILE_BRICK);
  }

  return grid;
}

export function getStageMeta(stageNumber) {
  const idx = ((stageNumber - 1) % STAGES.length + STAGES.length) % STAGES.length;
  return STAGES[idx];
}

/* ---------------- Sector editor share codes ----------------
 * A code is "IB1-" + base64url of the 169 tile characters, 4 bits each
 * (index into TILE_CHARS). 85 bytes -> 114 characters. Cells the game always
 * overrides (spawns, Power Core, fortress) are stored as '.'.
 */
const CODE_PREFIX = 'IB1-';

/** Tile positions the editor may not change: enemy spawns, player spawn, the core row block. */
export function isLockedTile(tx, ty) {
  if (ty === 0 && (tx === 0 || tx === 6 || tx === 12)) return true;
  if (ty === 12 && (tx === 4 || tx === 5 || tx === 6 || tx === 7)) return true;
  if (ty === 11 && (tx === 5 || tx === 6 || tx === 7)) return true;
  return false;
}

/** An empty 13x13 layout with only the Power Core marker. */
export function emptyLayout() {
  return Array.from({ length: TILE_GRID_SIZE }, (_, ty) =>
    ty === 12 ? '......E......' : '.'.repeat(TILE_GRID_SIZE)
  );
}

function toBase64Url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('binary');
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

/** Layout (13 strings of 13 chars) -> share code. */
export function encodeSectorCode(layout) {
  const nibbles = [];
  for (let ty = 0; ty < TILE_GRID_SIZE; ty++) {
    for (let tx = 0; tx < TILE_GRID_SIZE; tx++) {
      const ch = isLockedTile(tx, ty) ? '.' : (layout[ty] || '')[tx] || '.';
      const v = TILE_CHARS.indexOf(ch);
      nibbles.push(v < 0 ? 0 : v);
    }
  }
  const bytes = new Uint8Array(Math.ceil(nibbles.length / 2));
  for (let i = 0; i < nibbles.length; i += 2) {
    bytes[i / 2] = (nibbles[i] << 4) | (nibbles[i + 1] || 0);
  }
  return CODE_PREFIX + toBase64Url(bytes);
}

/** Share code -> layout, or null when the code is not valid. */
export function decodeSectorCode(code) {
  const text = String(code || '').trim();
  if (!text.startsWith(CODE_PREFIX)) return null;
  let bytes;
  try {
    bytes = fromBase64Url(text.slice(CODE_PREFIX.length));
  } catch {
    return null;
  }
  const cells = TILE_GRID_SIZE * TILE_GRID_SIZE;
  if (bytes.length !== Math.ceil(cells / 2)) return null;
  const chars = [];
  for (let i = 0; i < cells; i++) {
    const b = bytes[i >> 1];
    const v = i % 2 === 0 ? b >> 4 : b & 0x0f;
    if (v >= TILE_CHARS.length) return null;
    chars.push(TILE_CHARS[v]);
  }
  const layout = [];
  for (let ty = 0; ty < TILE_GRID_SIZE; ty++) {
    layout.push(chars.slice(ty * TILE_GRID_SIZE, (ty + 1) * TILE_GRID_SIZE).join(''));
  }
  layout[12] = layout[12].slice(0, 6) + 'E' + layout[12].slice(7);
  return layout;
}

/** Enemy wave used for editor-made sectors. */
export function customWave() {
  return buildWave({ scout: 5, raider: 4, gunner: 4, heavy: 3 });
}
