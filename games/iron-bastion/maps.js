// Iron Bastion - 10 Handcrafted Stages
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
    wave: buildWave({ scout: 14, raider: 2, gunner: 0, heavy: 0 }),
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
    wave: buildWave({ scout: 11, raider: 3, gunner: 0, heavy: 2 }),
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
    wave: buildWave({ scout: 11, raider: 3, gunner: 2, heavy: 0 }),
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
    wave: buildWave({ scout: 2, raider: 5, gunner: 4, heavy: 5 }),
  },
];

/**
 * Builds a 26x26 sub-tile grid (flat Uint8Array of length 676) for a given 1-based stage number.
 * Automatically clears spawn zones and places the Power Core + 8-subtile brick fortress.
 */
export function buildStageGrid(stageNumber) {
  const idx = ((stageNumber - 1) % STAGES.length + STAGES.length) % STAGES.length;
  const stage = STAGES[idx];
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
