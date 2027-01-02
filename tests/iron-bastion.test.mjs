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
  TILE_CORE,
  TILE_CORE_DEAD,
  BASE_FORTRESS_CELLS,
  BASE_CORE_CELLS,
  buildStageGrid,
  ENEMIES_PER_STAGE,
} from '../games/iron-bastion/maps.js';

import {
  BastionEngine,
  SUB_SIZE,
  TILE_SIZE,
  MAX_ACTIVE_ENEMIES,
  ENEMY_SPECS,
  ENEMY_SPAWN_POINTS,
  DIFFICULTY,
  BOSS_BLAST_DAMAGE,
  CONVEYOR_SPEED,
  TILE_MINE,
} from '../games/iron-bastion/engine.js';
import { encodeSectorCode, decodeSectorCode, emptyLayout, isLockedTile } from '../games/iron-bastion/maps.js';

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

test('30 handcrafted sectors have valid 26x26 grids, 16 enemies, clear spawns, and Power Core fortress', () => {
  assert.equal(STAGES.length, 30);
  assert.equal(new Set(STAGES.map(stage => stage.grid.join(''))).size, STAGES.length);
  for (let s = 1; s <= STAGES.length; s++) {
    const stage = STAGES[s - 1];
    assert.equal(stage.id, s);
    assert.equal(stage.grid.length, 13);
    assert.ok(stage.grid.every(row => row.length === 13));
    assert.ok(stage.wave.every(type => ENEMY_SPECS[type]));
    assert.equal(stage.wave.length, ENEMIES_PER_STAGE, `Stage ${s} should have ${ENEMIES_PER_STAGE} enemies`);
    const grid = buildStageGrid(s);
    assert.equal(grid.length, SUB_GRID_SIZE * SUB_GRID_SIZE);

    // Power Core cells
    for (const [sx, sy] of BASE_CORE_CELLS) {
      assert.equal(grid[sy * SUB_GRID_SIZE + sx], TILE_CORE, `Stage ${s} core cell (${sx},${sy})`);
    }
    // Brick Fortress around Core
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
  const engine = new BastionEngine({ rng: createDeterministicRng(1) });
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
  const engine = new BastionEngine({ rng: createDeterministicRng(2) });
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
  engine.applyPowerUp('upgrade', []);
  engine.applyPowerUp('upgrade', []);
  engine.applyPowerUp('upgrade', []);
  assert.equal(engine.player.tier, 4);

  // Tier 4 shot destroys the steel sub-tiles!
  const ev2 = stepSeconds(engine, 0.4, { fire: true });
  assert.ok(ev2.includes('brickHit'));
  assert.equal(engine.getSubTile(8, 13), TILE_EMPTY);
  assert.equal(engine.getSubTile(9, 13), TILE_EMPTY);
});

test('Water blocks tanks while bullets fly over; Ice gives slippery momentum', () => {
  const engine = new BastionEngine({ rng: createDeterministicRng(3) });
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

test('Power Core hit by enemy bullet OR player bullet triggers Game Over', () => {
  // Case 1: Enemy bullet hits Power Core
  const e1 = new BastionEngine({ rng: createDeterministicRng(4) });
  e1.startGame(1, { skipIntro: true });
  e1.enemyQueue = [];
  // Clear top brick fortress above Core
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
  assert.equal(e1.getSubTile(12, 24), TILE_CORE_DEAD);
  assert.ok(ev1.includes('gameOver'));
  assert.equal(e1.phase, 'game_over');

  // Case 2: Player bullet hits Power Core
  const e2 = new BastionEngine({ rng: createDeterministicRng(5) });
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
  const engine = new BastionEngine({ rng: createDeterministicRng(6) });
  engine.startGame(1, { skipIntro: true });
  engine.grid.fill(TILE_EMPTY);

  // Step 12 seconds so spawning fills up to MAX_ACTIVE_ENEMIES
  stepSeconds(engine, 12.0, {});
  assert.equal(engine.enemies.length + engine.spawnEffects.length, MAX_ACTIVE_ENEMIES);
  assert.equal(engine.enemyQueue.length, ENEMIES_PER_STAGE - MAX_ACTIVE_ENEMIES);

  // Verify Armor tank takes 4 hits and awards 400 pts, and bonus flag spawns a power-up
  engine.enemies = [{
    id: 500,
    type: 'heavy',
    x: 4 * TILE_SIZE,
    y: 4 * TILE_SIZE,
    dir: 'down',
    hp: ENEMY_SPECS.heavy.hp,
    maxHp: ENEMY_SPECS.heavy.hp,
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
  assert.equal(engine.score - scoreBefore, ENEMY_SPECS.heavy.points);
});

test('All 6 classic power-ups work accurately (Star, Helmet, Shovel, Clock, Grenade, Tank)', () => {
  const engine = new BastionEngine({ rng: createDeterministicRng(7) });
  engine.startGame(1, { skipIntro: true });
  engine.enemyQueue = [];

  // 1. Star: upgrades tier up to 4 and enables 2 simultaneous bullets at Tier 3+
  assert.equal(engine.player.tier, 1);
  engine.applyPowerUp('upgrade', []);
  assert.equal(engine.player.tier, 2);
  engine.applyPowerUp('upgrade', []);
  assert.equal(engine.player.tier, 3);
  engine.applyPowerUp('upgrade', []);
  assert.equal(engine.player.tier, 4);
  engine.applyPowerUp('upgrade', []);
  assert.equal(engine.player.tier, 4, 'Tier caps at 4');

  // 2. Helmet: grants 10s invulnerability shield
  engine.player.shieldTimer = 0;
  engine.applyPowerUp('shield', []);
  assert.equal(engine.player.shieldTimer, 10.0);

  // 3. Shovel: fortifies all 8 Base Fortress cells with Steel for 15s, then reverts to Brick
  // Keep 1 frozen enemy active so stage_clear doesn't interrupt the 15s timer
  engine.enemies = [{
    id: 699,
    type: 'scout',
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
  engine.applyPowerUp('fortify', []);
  assert.equal(engine.fortifyTimer, 15.0);
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    assert.equal(engine.getSubTile(sx, sy), TILE_STEEL);
  }
  stepSeconds(engine, 15.5, {});
  assert.equal(engine.fortifyTimer, 0);
  for (const [sx, sy] of BASE_FORTRESS_CELLS) {
    assert.equal(engine.getSubTile(sx, sy), TILE_BRICK, 'Fortress reverts to Brick after 15s');
  }

  // 4. Clock: freezes all enemies for 10s
  engine.enemies = [{
    id: 700,
    type: 'raider',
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
  engine.applyPowerUp('freeze', []);
  assert.equal(engine.freezeTimer, 10.0);
  const frozenX = engine.enemies[0].x;
  stepSeconds(engine, 1.0, {});
  assert.equal(engine.enemies[0].x, frozenX, 'Frozen enemy does not move');
  assert.equal(engine.bullets.length, 0, 'Frozen enemy does not shoot');

  // 5. Grenade: destroys all active enemies on screen and awards points
  engine.enemies.push({
    id: 701,
    type: 'gunner',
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
  const empEvents = [];
  engine.applyPowerUp('emp', empEvents);
  assert.equal(engine.enemies.length, 0, 'Grenade wipes all active enemies');
  assert.ok(empEvents.includes('tankBoom'));
  assert.equal(
    engine.score - scoreBeforeGrenade,
    500 + ENEMY_SPECS.raider.points + ENEMY_SPECS.gunner.points
  );

  // 6. Tank: +1 extra life
  const livesBefore = engine.lives;
  engine.applyPowerUp('life', []);
  assert.equal(engine.lives, livesBefore + 1);
});

test('Stage Intro transitions to playing, and clearing all enemies triggers stage_clear', () => {
  const engine = new BastionEngine({ rng: createDeterministicRng(8) });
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

test('Tanks that spawn on top of each other can still drive apart', () => {
  const engine = new BastionEngine({ rng: createDeterministicRng(9) });
  engine.startGame(1, { skipIntro: true });
  engine.enemyQueue = [];
  engine.spawnEffects = [];
  // Enemy parked exactly on the player spawn
  engine.enemies = [{
    id: 9999, type: 'scout', x: engine.player.x, y: engine.player.y, dir: 'down',
    hp: 1, maxHp: 1, isBonus: false, treadFrame: 0, aiTurnTimer: 99, fireTimer: 99,
  }];
  engine.freezeTimer = 20;
  const startX = engine.player.x;
  stepSeconds(engine, 0.5, { dir: 'left' });
  assert.ok(engine.player.x < startX - 15, 'player escapes the overlapping enemy');
  // Driving back into the enemy is blocked again once separated
  stepSeconds(engine, 0.5, { dir: 'right' });
  assert.ok(engine.player.x <= engine.enemies[0].x - 15, 'cannot drive back through the enemy');
});

function quietEngine(seed, options = {}) {
  const engine = new BastionEngine({ rng: createDeterministicRng(seed), ...options });
  return engine;
}

function layoutWith(cells) {
  const rows = emptyLayout().map((r) => r.split(''));
  for (const [tx, ty, ch] of cells) rows[ty][tx] = ch;
  return rows.map((r) => r.join(''));
}

test('difficulty sets lives, enemy speed and fire rate', () => {
  for (const id of ['easy', 'normal', 'hard']) {
    const engine = quietEngine(11, { difficulty: id });
    engine.startGame(1, { skipIntro: true });
    assert.equal(engine.lives, DIFFICULTY[id].lives);
  }
  assert.ok(DIFFICULTY.easy.enemySpeed < 1 && DIFFICULTY.hard.enemySpeed > 1);
  const engine = quietEngine(12);
  assert.equal(engine.difficulty, 'normal');
  engine.setDifficulty('hard');
  assert.equal(engine.lives, DIFFICULTY.hard.lives);
});

test('conveyor belts push a standing tank without turning it', () => {
  const engine = quietEngine(13);
  // Player spawns at tile (4,12); put a right-moving belt under it
  engine.startCustom(layoutWith([[4, 12, '>'], [3, 12, '>'], [2, 12, '>']]), { skipIntro: true });
  // The spawn tile is always cleared, so start the tank one tile left, on the belt
  engine.player.x = 2 * TILE_SIZE;
  engine.enemyQueue = [];
  const x0 = engine.player.x;
  stepSeconds(engine, 0.5, {});
  assert.ok(engine.player.x > x0 + CONVEYOR_SPEED * 0.3, 'pushed to the right');
  assert.equal(engine.player.dir, 'up', 'facing is unchanged');
});

test('mines destroy an unshielded player and are used up', () => {
  const engine = quietEngine(14);
  engine.startCustom(layoutWith([[2, 12, 'X']]), { skipIntro: true });
  engine.enemyQueue = [];
  engine.player.shieldTimer = 0;
  const lives = engine.lives;
  // Drive left from the spawn (tile 4) onto the mine (tile 2)
  stepSeconds(engine, 1.2, { dir: 'left' });
  assert.equal(engine.lives, lives - 1);
  assert.notEqual(engine.getSubTile(4, 24), TILE_MINE);
  assert.notEqual(engine.getSubTile(5, 25), TILE_MINE);
});

test('the boss survives an EMP with heavy damage and is the last tank of sector 20', () => {
  assert.equal(STAGES[19].wave.at(-1), 'titan');
  assert.equal(STAGES[19].wave.length, ENEMIES_PER_STAGE);
  const engine = quietEngine(15);
  engine.startGame(20, { skipIntro: true });
  engine.enemyQueue = [];
  engine.enemies = [
    { id: 501, type: 'titan', x: 0, y: 0, dir: 'down', hp: ENEMY_SPECS.titan.hp, maxHp: ENEMY_SPECS.titan.hp, isBonus: false, treadFrame: 0, aiTurnTimer: 9, fireTimer: 9 },
    { id: 502, type: 'scout', x: 96, y: 0, dir: 'down', hp: 1, maxHp: 1, isBonus: false, treadFrame: 0, aiTurnTimer: 9, fireTimer: 9 },
  ];
  engine.applyPowerUp('emp', []);
  assert.equal(engine.enemies.length, 1);
  assert.equal(engine.enemies[0].type, 'titan');
  assert.equal(engine.enemies[0].hp, ENEMY_SPECS.titan.hp - BOSS_BLAST_DAMAGE);
  assert.ok(engine.getSnapshot().boss);
});

test('expired effects and shots leave live entries in the same order', () => {
  const g = new BastionEngine({ rng:createDeterministicRng() });
  g.startGame(21,{skipIntro:true});
  g.explosions = [1,0,1,0].map((timer,id) => ({id,timer,duration:1}));
  g.floatingScores = [0,1,0,1].map((timer,id) => ({id,timer,y:40}));
  g.powerUps = [0,1,0,1].map((timer,id) => ({id,timer}));
  g.bullets = [false,true,false,true].map((alive,id) => ({id,alive,owner:'player',dir:'right',speed:128,x:0,y:4}));
  g.updateExplosions(1/120);
  g.updateFloatingScores(1/120);
  g.updatePowerUps(1/120);
  g.updateBullets(1/120,[]);
  for (const list of [g.explosions,g.floatingScores,g.powerUps,g.bullets]) {
    assert.deepEqual(list.map(item => item.id),[1,3]);
  }
});

test('the Frontier connects both pads to every enemy spawn without mines or blasting walls', () => {
  const g = new BastionEngine({ rng: createDeterministicRng() });
  g.startGame(20, { skipIntro: true, coop: true });
  for (let stage = 21; stage <= 30; stage++) {
    g.nextStage({ skipIntro: true });
    assert.equal(g.stage, stage);
    const queue = [[4,12]], reached = new Set();
    for (const [x,y] of queue) {
      if (x<0 || x>=13 || y<0 || y>=13 || reached.has(y*13+x)) continue;
      if (g.tankOverlapsTerrain(x*TILE_SIZE, y*TILE_SIZE) || g.getSubTile(x*2,y*2) === TILE_MINE) continue;
      reached.add(y*13+x);
      queue.push([x+1,y], [x-1,y], [x,y+1], [x,y-1]);
    }
    for (const target of [0,6,12,12*13+8]) assert.ok(reached.has(target), 'Blocked path on sector '+stage);
  }
  g.nextStage();
  assert.equal(g.stage, 1);
});

test('Frontier boss plates face the gun and tier four or flanking bypasses them', () => {
  for (const [stage,type] of [[25,'sentinel'],[30,'tempest']]) {
    const g = new BastionEngine({ rng:createDeterministicRng() });
    g.startGame(stage,{skipIntro:true});
    assert.equal(g.enemyQueue.at(-1), type);
    g.enemyQueue = [];
    g.spawnEffects = [{ type, x:0, y:0, timer:0 }];
    g.updateEnemySpawning(0.01);
    const boss = g.enemies[0];
    function hit(dir,steelPiercing=false) {
      g.bullets = [{ x:6, y:6, dir, steelPiercing, owner:'player', alive:true, speed:128 }];
      g.updateBullets(1/120, []);
      assert.equal(g.bullets.length,0);
    }
    hit('up');
    assert.equal(g.getSnapshot().boss.plates,3);
    assert.equal(boss.hp,boss.maxHp);
    hit('left');
    hit('up',true);
    boss.dir = 'right';
    hit('up');
    assert.equal(boss.hp,boss.maxHp-3);
    assert.equal(boss.plates,3);
    for (let i=0;i<3;i++) hit('left');
    assert.equal(boss.plates,0);
    assert.equal(boss.hp,boss.maxHp-3);
    for (let i=0;i<boss.maxHp-3;i++) hit('left');
    assert.equal(g.getSnapshot().boss,null);
    assert.equal(g.stageKills[type],1);
    assert.equal(g.score,ENEMY_SPECS[type].points);
    stepSeconds(g,3);
    assert.equal(g.phase,'stage_clear');
  }
});

test('Tempest switches from Core pressure to paired shots at half health', () => {
  const g = new BastionEngine({ rng:createDeterministicRng() });
  g.startGame(30,{skipIntro:true});
  g.spawnEffects = [{ type:'tempest', x:0, y:0, timer:0 }];
  g.updateEnemySpawning(0.01);
  const boss = g.enemies[0];
  boss.fireTimer = 0;
  for (let i=0;i<26;i++) g.updateEnemies(1/120,[]);
  assert.equal(g.bullets.length,1);
  g.bullets = [];
  boss.hp = boss.maxHp / 2;
  boss.fireTimer = 0;
  for (let i=0;i<26;i++) g.updateEnemies(1/120,[]);
  assert.equal(g.bullets.length,2);
});

test('sector share codes round-trip and keep locked cells clear', () => {
  for (const stage of STAGES) {
    const code = encodeSectorCode(stage.grid);
    assert.match(code, /^IB1-[A-Za-z0-9_-]+$/);
    const back = decodeSectorCode(code);
    for (let ty = 0; ty < 13; ty++) {
      for (let tx = 0; tx < 13; tx++) {
        if (isLockedTile(tx, ty)) continue;
        assert.equal(back[ty][tx], stage.grid[ty][tx], `${stage.name} (${tx},${ty})`);
      }
    }
  }
  assert.equal(decodeSectorCode('IB1-!!!'), null);
  assert.equal(decodeSectorCode('hello'), null);
  assert.equal(decodeSectorCode('IB1-AAAA'), null);
});
