import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STAGES,
  SUB_GRID_SIZE,
  TILE_EMPTY,
  TILE_BRICK,
  TILE_STEEL,
  TILE_WATER,
  TILE_FOREST,
  TILE_ICE,
  TILE_EAGLE,
  TILE_EAGLE_DEAD,
  BASE_FORTRESS_CELLS,
  BASE_EAGLE_CELLS,
  buildStageGrid,
} from '../games/battle-city/maps.js';

import {
  BattleCityEngine,
  SUB_SIZE,
  TILE_SIZE,
  MAX_ACTIVE_ENEMIES,
  ENEMY_SPECS,
  ENEMY_SPAWN_POINTS,
} from '../games/battle-city/engine.js';

function createDeterministicRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function stepSeconds(engine, seconds, input = {}, dt = 1 / 60) {
  const allEvents = [];
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const res = engine.step(dt, input);
    allEvents.push(...res.events);
  }
  return allEvents;
}

test('10 handcrafted stages have valid 26x26 grids, 20 enemies, clear spawns, and Base Eagle fortress', () => {
  assert.equal(STAGES.length, 10);
  for (let s = 1; s <= 10; s++) {
    const stage = STAGES[s - 1];
    assert.equal(stage.wave.length, 20, `Stage ${s} should have 20 enemies`);
    const grid = buildStageGrid(s);
    assert.equal(grid.length, SUB_GRID_SIZE * SUB_GRID_SIZE);

    // Base Eagle cells
    for (const [sx, sy] of BASE_EAGLE_CELLS) {
      assert.equal(grid[sy * SUB_GRID_SIZE + sx], TILE_EAGLE, `Stage ${s} eagle cell (${sx},${sy})`);
    }
    // Brick Fortress around Eagle
    for (const [sx, sy] of BASE_FORTRESS_CELLS) {
      assert.equal(grid[sy * SUB_GRID_SIZE + sx], TILE_BRICK, `Stage ${s} fortress cell (${sx},${sy})`);
    }
    // Enemy & Player spawns are clear
    for (const [tx, ty] of [[0, 0], [6, 0], [12, 0], [4, 12]]) {
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          assert.equal(
            grid[(ty * 2 + dy) * SUB_GRID_SIZE + (tx * 2 + dx)],
            TILE_EMPTY,
            `Stage ${s} spawn (${tx},${ty}) must be empty`
          );
        }
      }
    }
  }
});

test('Sub-tile brick destruction chips away a full 2x2 brick tile in halves', () => {
  const engine = new BattleCityEngine({ rng: createDeterministicRng(1) });
  engine.startGame(1, { skipIntro: true });
  engine.grid.fill(TILE_EMPTY);
  engine.enemyQueue = [];

  // Place a full 2x2 brick tile at tile (4, 6) -> sub-tiles (8..9, 12..13)
  engine.setSubTile(8, 12, TILE_BRICK);
  engine.setSubTile(9, 12, TILE_BRICK);
  engine.setSubTile(8, 13, TILE_BRICK);
  engine.setSubTile(9, 13, TILE_BRICK);

  // Position player directly below tile (4, 6) facing up
  engine.player.x = 4 * TILE_SIZE;
  engine.player.y = 8 * TILE_SIZE;
  engine.player.dir = 'up';

  // First single shot should destroy ONLY the bottom half (row 13), leaving top half (row 12) intact!
  const ev1 = [...engine.step(1 / 60, { fire: true }).events, ...stepSeconds(engine, 0.35, { fire: false })];
  assert.ok(ev1.includes('tankShoot'));
  assert.ok(ev1.includes('brickHit'));

  assert.equal(engine.getSubTile(8, 13), TILE_EMPTY, 'Bottom-left brick sub-tile destroyed');
  assert.equal(engine.getSubTile(9, 13), TILE_EMPTY, 'Bottom-right brick sub-tile destroyed');
  assert.equal(engine.getSubTile(8, 12), TILE_BRICK, 'Top-left brick sub-tile remains intact');
  assert.equal(engine.getSubTile(9, 12), TILE_BRICK, 'Top-right brick sub-tile remains intact');

  // Second single shot destroys the remaining top half (row 12)
  const ev2 = [...engine.step(1 / 60, { fire: true }).events, ...stepSeconds(engine, 0.35, { fire: false })];
  assert.ok(ev2.includes('brickHit'));
  assert.equal(engine.getSubTile(8, 12), TILE_EMPTY);
  assert.equal(engine.getSubTile(9, 12), TILE_EMPTY);
});

test('Steel blocks Tier 1-3 bullets but is destroyed by Tier 4 (3-Star) bullets', () => {
  const engine = new BattleCityEngine({ rng: createDeterministicRng(2) });
  engine.startGame(1, { skipIntro: true });
  engine.grid.fill(TILE_EMPTY);
  engine.enemyQueue = [];

  // Place a 2x2 steel tile at tile (4, 6) -> sub-tiles (8..9, 12..13)
  engine.setSubTile(8, 12, TILE_STEEL);
  engine.setSubTile(9, 12, TILE_STEEL);
  engine.setSubTile(8, 13, TILE_STEEL);
  engine.setSubTile(9, 13, TILE_STEEL);

  engine.player.x = 4 * TILE_SIZE;
  engine.player.y = 8 * TILE_SIZE;
  engine.player.dir = 'up';

  // Tier 1 shot bounces off steel
  const ev1 = stepSeconds(engine, 0.4, { fire: true });
  assert.ok(ev1.includes('steelHit'));
  assert.equal(engine.getSubTile(8, 13), TILE_STEEL);
  assert.equal(engine.getSubTile(9, 13), TILE_STEEL);

  // Upgrade player to Tier 4 (3 Stars)
  engine.applyPowerUp('star', []);
  engine.applyPowerUp('star', []);
  engine.applyPowerUp('star', []);
  assert.equal(engine.player.tier, 4);

  // Tier 4 shot destroys the steel sub-tiles!
  const ev2 = stepSeconds(engine, 0.4, { fire: true });
  assert.ok(ev2.includes('brickHit'));
  assert.equal(engine.getSubTile(8, 13), TILE_EMPTY);
  assert.equal(engine.getSubTile(9, 13), TILE_EMPTY);
});

test('Water blocks tanks while bullets fly over; Ice gives slippery momentum', () => {
  const engine = new BattleCityEngine({ rng: createDeterministicRng(3) });
  engine.startGame(1, { skipIntro: true });
  engine.grid.fill(TILE_EMPTY);
  engine.enemyQueue = [];

  // Place water at tile (4, 6) and a brick behind it at tile (4, 4)
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 2; dx++) {
      engine.setSubTile(8 + dx, 12 + dy, TILE_WATER);
      engine.setSubTile(8 + dx, 8 + dy, TILE_BRICK);
    }
  }

  engine.player.x = 4 * TILE_SIZE;
  engine.player.y = 7 * TILE_SIZE;
  engine.player.dir = 'up';

  // Moving up into water must be blocked
  const startY = engine.player.y;
  stepSeconds(engine, 0.3, { up: true });
  assert.equal(engine.player.y, startY, 'Tank cannot drive onto Water');

  // Bullet flies right over water and destroys the brick behind it!
  stepSeconds(engine, 0.6, { fire: true });
  assert.equal(engine.getSubTile(8, 9), TILE_EMPTY, 'Bullet flew over water and destroyed brick');
  assert.equal(engine.getSubTile(8, 12), TILE_WATER, 'Water remains intact');

  // Ice momentum test
  engine.grid.fill(TILE_EMPTY);
  for (let sy = 10; sy <= 16; sy++) {
    for (let sx = 6; sx <= 12; sx++) {
      engine.setSubTile(sx, sy, TILE_ICE);
    }
  }
  engine.player.x = 4 * TILE_SIZE;
  engine.player.y = 6 * TILE_SIZE;
  stepSeconds(engine, 0.15, { right: true });
  const xAfterRelease = engine.player.x;
  // Release input — tank should continue sliding right on ice
  stepSeconds(engine, 0.2, {});
  assert.ok(engine.player.x > xAfterRelease, 'Player tank slides forward on Ice after releasing input');
});

test('Base Eagle hit by enemy bullet OR player bullet triggers Game Over', () => {
  // Case 1: Enemy bullet hits Base Eagle
  const e1 = new BattleCityEngine({ rng: createDeterministicRng(4) });
  e1.startGame(1, { skipIntro: true });
  e1.enemyQueue = [];
  // Clear top brick fortress above Eagle
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    e1.setSubTile(sx, sy, TILE_EMPTY);
  }
  e1.bullets.push({
    id: 999,
    owner: 'enemy',
    ownerId: 888,
    x: 6 * TILE_SIZE + 6,
    y: 11 * TILE_SIZE,
    dir: 'down',
    speed: 140,
    steelPiercing: false,
    alive: true,
  });

  const ev1 = stepSeconds(e1, 2.0);
  assert.equal(e1.baseDestroyed, true);
  assert.equal(e1.getSubTile(12, 24), TILE_EAGLE_DEAD);
  assert.ok(ev1.includes('gameOver'));
  assert.equal(e1.phase, 'game_over');

  // Case 2: Player bullet hits Base Eagle
  const e2 = new BattleCityEngine({ rng: createDeterministicRng(5) });
  e2.startGame(1, { skipIntro: true });
  e2.enemyQueue = [];
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    e2.setSubTile(sx, sy, TILE_EMPTY);
  }
  e2.player.x = 4 * TILE_SIZE;
  e2.player.y = 12 * TILE_SIZE;
  e2.player.dir = 'right';
  const ev2 = stepSeconds(e2, 2.2, { fire: true });
  assert.equal(e2.baseDestroyed, true);
  assert.ok(ev2.includes('gameOver'));
  assert.equal(e2.phase, 'game_over');
});

test('Enemy spawning respects MAX_ACTIVE_ENEMIES (4), spawn points, Armor 4 HP, and Bonus power-up drop', () => {
  const engine = new BattleCityEngine({ rng: createDeterministicRng(6) });
  engine.startGame(1, { skipIntro: true });
  engine.grid.fill(TILE_EMPTY);

  // Step 12 seconds so spawning fills up to MAX_ACTIVE_ENEMIES
  stepSeconds(engine, 12.0, {});
  assert.equal(engine.enemies.length + engine.spawnEffects.length, MAX_ACTIVE_ENEMIES);
  assert.equal(engine.enemyQueue.length, 20 - MAX_ACTIVE_ENEMIES);

  // Verify Armor tank takes 4 hits and awards 400 pts, and bonus flag spawns a power-up
  engine.enemies = [{
    id: 500,
    type: 'armor',
    x: 4 * TILE_SIZE,
    y: 4 * TILE_SIZE,
    dir: 'down',
    hp: ENEMY_SPECS.armor.hp,
    maxHp: ENEMY_SPECS.armor.hp,
    isBonus: true,
    treadFrame: 0,
    aiTurnTimer: 99,
    fireTimer: 99,
  }];
  engine.freezeTimer = 20; // hold still for deterministic shooting
  engine.powerUps = [];
  engine.player.x = 4 * TILE_SIZE;
  engine.player.y = 7 * TILE_SIZE;
  engine.player.dir = 'up';
  const scoreBefore = engine.score;

  // Hit 1: spawns power-up, Armor drops to 3 HP
  stepSeconds(engine, 0.45, { fire: true });
  assert.equal(engine.powerUps.length, 1, 'Hitting bonus tank spawns a power-up');
  assert.equal(engine.enemies.length, 1);
  assert.equal(engine.enemies[0].hp, 3);
  assert.equal(engine.enemies[0].isBonus, false);

  // Hits 2, 3, 4 destroy Armor tank
  stepSeconds(engine, 2.5, { fire: true });
  assert.equal(engine.enemies.length, 0);
  assert.equal(engine.score - scoreBefore, ENEMY_SPECS.armor.points);
});

test('All 6 classic power-ups work accurately (Star, Helmet, Shovel, Clock, Grenade, Tank)', () => {
  const engine = new BattleCityEngine({ rng: createDeterministicRng(7) });
  engine.startGame(1, { skipIntro: true });
  engine.enemyQueue = [];

  // 1. Star: upgrades tier up to 4 and enables 2 simultaneous bullets at Tier 3+
  assert.equal(engine.player.tier, 1);
  engine.applyPowerUp('star', []);
  assert.equal(engine.player.tier, 2);
  engine.applyPowerUp('star', []);
  assert.equal(engine.player.tier, 3);
  engine.applyPowerUp('star', []);
  assert.equal(engine.player.tier, 4);
  engine.applyPowerUp('star', []);
  assert.equal(engine.player.tier, 4, 'Tier caps at 4');

  // 2. Helmet: grants 10s invulnerability shield
  engine.player.shieldTimer = 0;
  engine.applyPowerUp('helmet', []);
  assert.equal(engine.player.shieldTimer, 10.0);

  // 3. Shovel: fortifies all 8 Base Fortress cells with Steel for 15s, then reverts to Brick
  // Keep 1 frozen enemy active so stage_clear doesn't interrupt the 15s timer
  engine.enemies = [{
    id: 699,
    type: 'basic',
    x: 0,
    y: 0,
    dir: 'down',
    hp: 1,
    maxHp: 1,
    isBonus: false,
    treadFrame: 0,
    aiTurnTimer: 99,
    fireTimer: 99,
  }];
  engine.freezeTimer = 20;
  engine.applyPowerUp('shovel', []);
  assert.equal(engine.shovelTimer, 15.0);
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    assert.equal(engine.getSubTile(sx, sy), TILE_STEEL);
  }
  stepSeconds(engine, 15.5, {});
  assert.equal(engine.shovelTimer, 0);
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    assert.equal(engine.getSubTile(sx, sy), TILE_BRICK, 'Fortress reverts to Brick after 15s');
  }

  // 4. Clock: freezes all enemies for 10s
  engine.enemies = [{
    id: 700,
    type: 'fast',
    x: 2 * TILE_SIZE,
    y: 2 * TILE_SIZE,
    dir: 'right',
    hp: 1,
    maxHp: 1,
    isBonus: false,
    treadFrame: 0,
    aiTurnTimer: 5,
    fireTimer: 0.01,
  }];
  engine.applyPowerUp('clock', []);
  assert.equal(engine.freezeTimer, 10.0);
  const frozenX = engine.enemies[0].x;
  stepSeconds(engine, 1.0, {});
  assert.equal(engine.enemies[0].x, frozenX, 'Frozen enemy does not move');
  assert.equal(engine.bullets.length, 0, 'Frozen enemy does not shoot');

  // 5. Grenade: destroys all active enemies on screen and awards points
  engine.enemies.push({
    id: 701,
    type: 'power',
    x: 8 * TILE_SIZE,
    y: 2 * TILE_SIZE,
    dir: 'down',
    hp: 1,
    maxHp: 1,
    isBonus: false,
    treadFrame: 0,
    aiTurnTimer: 5,
    fireTimer: 5,
  });
  const scoreBeforeGrenade = engine.score;
  const grenadeEvents = [];
  engine.applyPowerUp('grenade', grenadeEvents);
  assert.equal(engine.enemies.length, 0, 'Grenade wipes all active enemies');
  assert.ok(grenadeEvents.includes('tankBoom'));
  assert.equal(
    engine.score - scoreBeforeGrenade,
    500 + ENEMY_SPECS.fast.points + ENEMY_SPECS.power.points
  );

  // 6. Tank: +1 extra life
  const livesBefore = engine.lives;
  engine.applyPowerUp('tank', []);
  assert.equal(engine.lives, livesBefore + 1);
});

test('Stage Intro transitions to playing, and clearing all enemies triggers stage_clear', () => {
  const engine = new BattleCityEngine({ rng: createDeterministicRng(8) });
  const startEvents = engine.startGame(1);
  assert.equal(engine.phase, 'stage_intro');
  assert.ok(startEvents.includes('stageStart'));

  stepSeconds(engine, 1.7, {});
  assert.equal(engine.phase, 'playing');

  // Clear all enemies
  engine.enemyQueue = [];
  engine.enemies = [];
  engine.spawnEffects = [];
  stepSeconds(engine, 1.8, {});
  assert.equal(engine.phase, 'stage_clear');
  assert.equal(engine.stagesCleared, 1);
});
