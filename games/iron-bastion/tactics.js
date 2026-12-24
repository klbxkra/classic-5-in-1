import { TILE_GRID_SIZE as N, SUB_GRID_SIZE, TILE_WATER, TILE_STEEL, TILE_BRICK, TILE_CORE, TILE_CORE_DEAD } from './maps.js';

const steps = [['down', 0, 1], ['left', -1, 0], ['right', 1, 0], ['up', 0, -1]];

// Check all four quadrants of a tank footprint, including half walls.
// Return the first move of a shortest route. The Core is a firing target only.
export function heading(grid, x, y, tx, ty, breach = true, pierce = false) {
  const queue = [y * N + x];
  const first = [];
  first[queue[0]] = null;
  const blocked = (t, end) => t === TILE_WATER || (t === TILE_STEEL && !pierce)
    || (t === TILE_BRICK && !breach) || (t === TILE_CORE && !end) || t === TILE_CORE_DEAD;
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    for (const [dir, dx, dy] of steps) {
      const nx = at % N + dx, ny = Math.floor(at / N) + dy;
      const next = ny * N + nx;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || first[next] !== undefined) continue;
      const end = nx === tx && ny === ty;
      const index = (ny * SUB_GRID_SIZE + nx) * 2;
      if (blocked(grid[index], end) || blocked(grid[index + 1], end)
          || blocked(grid[index + SUB_GRID_SIZE], end) || blocked(grid[index + SUB_GRID_SIZE + 1], end)) continue;
      first[next] = first[at] || dir;
      if (end) return first[next];
      queue.push(next);
    }
  }
  return null;
}

export function blockedPads(grid) {
  return [0, 6, 12].filter(x => !heading(grid, 4, 12, x, 0));
}
