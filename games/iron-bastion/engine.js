// Iron Bastion - Pure Deterministic Simulation Engine
// Zero DOM / Canvas references. Driven by step(dt, input) -> { events, state }.

import { heading } from './tactics.js';
import {
  TILE_EMPTY,
  TILE_BRICK,
  TILE_STEEL,
  TILE_WATER,
  TILE_FOREST,
  TILE_ICE,
  TILE_CORE,
  TILE_CORE_DEAD,
  TILE_MINE,
  CONVEYOR_DIRS,
  SUB_GRID_SIZE,
  BASE_FORTRESS_CELLS,
  BASE_CORE_CELLS,
  STAGES,
  buildStageGrid,
  buildGridFromLayout,
  customWave,
  getStageMeta,
} from './maps.js';

export {
  TILE_EMPTY,
  TILE_BRICK,
  TILE_STEEL,
  TILE_WATER,
  TILE_FOREST,
  TILE_ICE,
  TILE_CORE,
  TILE_CORE_DEAD,
  TILE_MINE,
  SUB_GRID_SIZE,
  BASE_FORTRESS_CELLS,
  BASE_CORE_CELLS,
  STAGES,
};

export const SUB_SIZE = 8;
export const TILE_SIZE = 16;
export const WORLD_SIZE = SUB_GRID_SIZE * SUB_SIZE; // 208x208 logical pixels
export const TANK_SIZE = 16;
export const BULLET_SIZE = 4;
export const MAX_ACTIVE_ENEMIES = 4;

export const DIRECTIONS = ['up', 'down', 'left', 'right'];
export const DIR_VEC = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const ENEMY_SPECS = {
  scout: { hp: 1, speed: 36, bulletSpeed: 120, points: 100, fireMin: 1.1, fireMax: 2.2 },
  raider:  { hp: 1, speed: 62, bulletSpeed: 135, points: 200, fireMin: 0.9, fireMax: 1.9 },
  gunner: { hp: 1, speed: 40, bulletSpeed: 192, points: 300, fireMin: 0.8, fireMax: 1.6 },
  heavy: { hp: 4, speed: 36, bulletSpeed: 130, points: 400, fireMin: 1.0, fireMax: 2.0 },
  siege: { hp: 10, speed: 23, bulletSpeed: 144, points: 1600, fireMin: 0.7, fireMax: 1.1, boss: true },
  viper: { hp: 8, speed: 56, bulletSpeed: 185, points: 2200, fireMin: 1.1, fireMax: 1.5, maxBullets: 2, boss: true },
  // Sector 20 boss: slow, heavily armoured, two shells in flight, shrugs off EMP and mines
  titan: { hp: 16, speed: 28, bulletSpeed: 175, points: 3000, fireMin: 0.45, fireMax: 0.9, maxBullets: 2, boss: true },
  sentinel: { hp: 12, plates: 4, speed: 32, bulletSpeed: 165, points: 3200, fireMin: 0.6, fireMax: 1, boss: true },
  tempest: { hp: 14, plates: 4, speed: 40, bulletSpeed: 175, points: 4000, fireMin: 0.85, fireMax: 1.3, maxBullets: 2, boss: true },
};

/** Damage an EMP or a mine deals to a boss instead of destroying it outright. */
export const BOSS_BLAST_DAMAGE = 4;

/**
 * Difficulty settings. enemyFire multiplies the time between enemy shots
 * (higher = slower fire); enemySpeed multiplies enemy movement speed.
 */
export const DIFFICULTY = {
  easy: { id: 'easy', label: 'Easy', lives: 5, enemySpeed: 0.85, enemyFire: 1.4 },
  normal: { id: 'normal', label: 'Normal', lives: 3, enemySpeed: 1, enemyFire: 1 },
  blitz: { id: 'blitz', label: 'Blitz', lives: 3, enemySpeed: 1.1, enemyFire: 0.9, spawnInterval: 1.25 },
  hard: { id: 'hard', label: 'Hard', lives: 2, enemySpeed: 1.15, enemyFire: 0.75 },
};

/** Conveyor belts push tanks at this speed (logical px per second). */
export const CONVEYOR_SPEED = 26;

function emptyKills() {
  return Object.fromEntries(Object.keys(ENEMY_SPECS).map(type => [type, 0]));
}

export const POWERUP_TYPES = ['upgrade', 'shield', 'fortify', 'freeze', 'emp', 'life'];
export const BONUS_ENEMY_INDICES = new Set([4, 9, 14]); // every 5th enemy carries a power-up
export const EXTRA_LIFE_EVERY = 15000;

export const ENEMY_SPAWN_POINTS = [
  { x: 0, y: 0 },
  { x: 6 * TILE_SIZE, y: 0 },
  { x: 12 * TILE_SIZE, y: 0 },
];

export const PLAYER_SPAWN = { x: 4 * TILE_SIZE, y: 12 * TILE_SIZE };

export const PLAYER_TIERS = {
  1: { bulletSpeed: 128, maxBullets: 1, steelPiercing: false },
  2: { bulletSpeed: 185, maxBullets: 1, steelPiercing: false },
  3: { bulletSpeed: 185, maxBullets: 2, steelPiercing: false },
  4: { bulletSpeed: 196, maxBullets: 2, steelPiercing: true },
};

function aabbOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class BastionEngine {
  constructor(options = {}) {
    this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
    this.nextId = 1;
    this.highScore = options.highScore || 0;
    this.difficulty = DIFFICULTY[options.difficulty] ? options.difficulty : 'normal';
    this.customLayout = null;
    this.resetToTitle(1);
  }

  get difficultySpec() {
    return DIFFICULTY[this.difficulty] || DIFFICULTY.normal;
  }

  setDifficulty(id) {
    if (DIFFICULTY[id]) this.difficulty = id;
    if (this.phase === 'title') this.lives = this.difficultySpec.lives;
    return this.difficulty;
  }

  /** Name and wave of the current sector (built-in or editor-made). */
  stageMeta() {
    if (this.customLayout) return { name: 'Custom Sector', wave: customWave(), custom: true };
    return getStageMeta(this.stage);
  }

  resetToTitle(selectedStage = 1) {
    this.phase = 'title'; // 'title' | 'stage_intro' | 'playing' | 'paused' | 'stage_clear' | 'game_over'
    this.selectedStage = clamp(selectedStage, 1, STAGES.length);
    this.stage = this.selectedStage;
    this.customLayout = null;
    this.score = 0;
    this.lives = this.difficultySpec.lives;
    this.nextExtraLifeScore = EXTRA_LIFE_EVERY;
    this.playerTier = 1;
    this.stagesCleared = 0;
    this.baseDestroyed = false;
    this.grid = buildStageGrid(this.stage);
    this.coop = false;
    this.player = null;
    this.player2 = null;
    this.remainder = this.stageSeconds = 0;
    this.lostTank = this.coverHit = false;
    this.enemies = [];
    this.bullets = [];
    this.powerUps = [];
    this.explosions = [];
    this.spawnEffects = [];
    this.floatingScores = [];
    this.enemyQueue = [];
    this.enemiesSpawnedCount = 0;
    this.spawnPointIndex = 0;
    this.spawnCooldown = 0;
    this.freezeTimer = 0;
    this.fortifyTimer = 0;
    this.introTimer = 0;
    this.stageClearDelay = 0;
    this.gameOverDelay = 0;
    this.gameOverBannerY = WORLD_SIZE;
    this.time = 0;
    this.stageKills = emptyKills();
    this.totalKills = 0;
  }

  startGame(stageNumber = this.selectedStage, options = {}) {
    this.customLayout = null;
    this.coop = Boolean(options.coop);
    this.score = 0;
    this.lives = this.difficultySpec.lives + Number(this.coop);
    this.nextExtraLifeScore = EXTRA_LIFE_EVERY;
    this.playerTier = 1;
    this.stagesCleared = 0;
    this.totalKills = 0;
    this.selectedStage = clamp(stageNumber, 1, STAGES.length);
    return this.startStage(this.selectedStage, options);
  }

  /** Play an editor-made sector (13 layout rows). Replaying it keeps the layout. */
  startCustom(layout, options = {}) {
    this.score = 0;
    this.lives = this.difficultySpec.lives;
    this.nextExtraLifeScore = EXTRA_LIFE_EVERY;
    this.playerTier = 1;
    this.stagesCleared = 0;
    this.totalKills = 0;
    this.coop = false;
    this.customLayout = layout.slice();
    return this.startStage(0, options);
  }

  startStage(stageNumber, options = {}) {
    const events = [];
    this.stage = stageNumber;
    const { score, lives, playerTier, totalKills, nextExtraLifeScore } = this;
    this.checkpoint = { score, lives, playerTier, totalKills, nextExtraLifeScore };
    this.remainder = this.stageSeconds = this.time = 0;
    this.coverHit = this.lostTank = false;
    this.grid = this.customLayout ? buildGridFromLayout(this.customLayout) : buildStageGrid(stageNumber);
    this.baseDestroyed = false;
    this.enemies = [];
    this.bullets = [];
    this.powerUps = [];
    this.explosions = [];
    this.spawnEffects = [];
    this.floatingScores = [];
    this.freezeTimer = 0;
    this.fortifyTimer = 0;
    this.stageClearDelay = 0;
    this.gameOverDelay = 0;
    this.gameOverBannerY = WORLD_SIZE;
    this.stageKills = emptyKills();

    const meta = this.stageMeta();
    this.enemyQueue = [...meta.wave];
    this.enemiesSpawnedCount = 0;
    this.spawnPointIndex = 0;
    this.spawnCooldown = 0.25;

    this.player2 = null;
    this.spawnPlayer(true);
    if (this.coop) {
      for (let y = 24; y < 26; y++) {
        for (let x = 16; x < 18; x++) this.setSubTile(x, y, TILE_EMPTY);
      }
      this.spawnPlayer(true, true);
      if (this.lives < 2) this.player2.alive = false;
    }

    if (options.skipIntro) {
      this.phase = 'playing';
      this.introTimer = 0;
    } else {
      this.phase = 'stage_intro';
      this.introTimer = 1.6;
      events.push('stageStart');
    }

    return events;
  }

  restartStage() {
    Object.assign(this, this.checkpoint);
    return this.startStage(this.stage);
  }

  medals() {
    if (this.phase !== 'stage_clear') return [];
    return [
      ...(!this.coverHit ? ['Cover'] : []),
      ...(!this.lostTank ? ['Survival'] : []),
      ...(this.stageSeconds <= 75 ? ['Speed'] : []),
    ];
  }

  nextStage(options = {}) {
    if (this.customLayout) return this.startStage(0, options);
    const next = this.stage >= STAGES.length ? 1 : this.stage + 1;
    return this.startStage(next, options);
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      return true;
    }
    if (this.phase === 'paused') {
      this.phase = 'playing';
      return true;
    }
    return false;
  }

  spawnPlayer(initial = false, second = false) {
    this[second ? 'player2' : 'player'] = {
      second,
      id: this.nextId++,
      x: second ? 8 * TILE_SIZE : PLAYER_SPAWN.x,
      y: PLAYER_SPAWN.y,
      dir: 'up',
      tier: this.playerTier,
      alive: true,
      respawnTimer: 0,
      shieldTimer: initial ? 3.0 : 3.5,
      fireCooldown: 0,
      treadFrame: 0,
      slideTimer: 0,
      slideDir: 'up',
    };
  }

  getSubTile(sx, sy) {
    if (sx < 0 || sx >= SUB_GRID_SIZE || sy < 0 || sy >= SUB_GRID_SIZE) {
      return TILE_STEEL;
    }
    return this.grid[sy * SUB_GRID_SIZE + sx];
  }

  setSubTile(sx, sy, val) {
    if (sx >= 0 && sx < SUB_GRID_SIZE && sy >= 0 && sy < SUB_GRID_SIZE) {
      this.grid[sy * SUB_GRID_SIZE + sx] = val;
    }
  }

  isSolidForTank(tile) {
    return (
      tile === TILE_BRICK ||
      tile === TILE_STEEL ||
      tile === TILE_WATER ||
      tile === TILE_CORE ||
      tile === TILE_CORE_DEAD
    );
  }

  tankOverlapsTerrain(x, y) {
    if (x < 0 || y < 0 || x + TANK_SIZE > WORLD_SIZE || y + TANK_SIZE > WORLD_SIZE) {
      return true;
    }
    const eps = 0.05;
    const minSx = Math.floor((x + eps) / SUB_SIZE);
    const maxSx = Math.floor((x + TANK_SIZE - eps) / SUB_SIZE);
    const minSy = Math.floor((y + eps) / SUB_SIZE);
    const maxSy = Math.floor((y + TANK_SIZE - eps) / SUB_SIZE);

    for (let sy = minSy; sy <= maxSy; sy++) {
      for (let sx = minSx; sx <= maxSx; sx++) {
        if (this.isSolidForTank(this.getSubTile(sx, sy))) {
          return true;
        }
      }
    }
    return false;
  }

  isTankOnIce(tank) {
    const eps = 1;
    const minSx = Math.floor((tank.x + eps) / SUB_SIZE);
    const maxSx = Math.floor((tank.x + TANK_SIZE - eps) / SUB_SIZE);
    const minSy = Math.floor((tank.y + eps) / SUB_SIZE);
    const maxSy = Math.floor((tank.y + TANK_SIZE - eps) / SUB_SIZE);
    for (let sy = minSy; sy <= maxSy; sy++) {
      for (let sx = minSx; sx <= maxSx; sx++) {
        if (this.getSubTile(sx, sy) === TILE_ICE) return true;
      }
    }
    return false;
  }

  tankOverlapsOtherTank(x, y, excludeId, from = null) {
    const pad = 0.5;
    const size = TANK_SIZE - pad * 2;
    const blocks = (other) => {
      if (!aabbOverlap(x + pad, y + pad, size, size, other.x + pad, other.y + pad, size, size)) {
        return false;
      }
      // Tanks that already overlap (e.g. a respawn on top of an enemy) may still
      // move apart; otherwise both would be stuck forever.
      if (from && aabbOverlap(from.x + pad, from.y + pad, size, size, other.x + pad, other.y + pad, size, size)) {
        const before = Math.hypot(from.x - other.x, from.y - other.y);
        const after = Math.hypot(x - other.x, y - other.y);
        return after <= before;
      }
      return true;
    };
    if (this.player2?.alive && this.player2.id !== excludeId && blocks(this.player2)) return true;
    if (this.player && this.player.alive && this.player.id !== excludeId && blocks(this.player)) {
      return true;
    }
    for (const enemy of this.enemies) {
      if (enemy.id === excludeId) continue;
      if (blocks(enemy)) return true;
    }
    return false;
  }

  canTankOccupy(x, y, excludeId, from = null) {
    return !this.tankOverlapsTerrain(x, y) && !this.tankOverlapsOtherTank(x, y, excludeId, from);
  }

  addScore(points, x = null, y = null) {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    while (this.score >= this.nextExtraLifeScore) {
      this.lives += 1;
      this.nextExtraLifeScore += EXTRA_LIFE_EVERY;
    }
    if (x !== null && y !== null) {
      this.floatingScores.push({
        x,
        y,
        text: String(points),
        timer: 0.75,
      });
    }
  }

  addExplosion(x, y, size = 'small') {
    this.explosions.push({
      x,
      y,
      size, // 'small' | 'big' | 'base'
      timer: 0,
      duration: size === 'base' ? 0.85 : size === 'big' ? 0.42 : 0.22,
    });
  }

  spawnPowerUp(forcedType = null, forcedPos = null) {
    const type = forcedType || POWERUP_TYPES[Math.floor(this.rng() * POWERUP_TYPES.length)];
    let px, py;

    if (forcedPos) {
      px = forcedPos.x;
      py = forcedPos.y;
    } else {
      // Pick a clear position on the 13x13 tile grid avoiding water, core, and player
      let chosen = null;
      for (let attempt = 0; attempt < 40; attempt++) {
        const tx = 1 + Math.floor(this.rng() * 11);
        const ty = 1 + Math.floor(this.rng() * 10);
        const cx = tx * TILE_SIZE;
        const cy = ty * TILE_SIZE;
        if (this.tankOverlapsTerrain(cx, cy) || this.player2?.alive && Math.hypot(cx - this.player2.x, cy - this.player2.y) < 24) continue;
        if (this.player && this.player.alive && Math.hypot(cx - this.player.x, cy - this.player.y) < 24) {
          continue;
        }
        chosen = { x: cx, y: cy };
        break;
      }
      if (!chosen) {
        // An open spawn pad is guaranteed even on a dense editor map.
        chosen = PLAYER_SPAWN;
      }
      px = chosen.x;
      py = chosen.y;
    }

    // Only one power-up on the field at a time: a new drop replaces any uncollected one
    this.powerUps = [{
      id: this.nextId++,
      type,
      x: px,
      y: py,
      timer: 14.0,
    }];
    return this.powerUps[0];
  }

  applyPowerUp(type, events, collector = this.player) {
    events.push('powerup');
    const px = collector ? collector.x + TANK_SIZE / 2 : WORLD_SIZE / 2;
    const py = collector ? collector.y + TANK_SIZE / 2 : WORLD_SIZE / 2;
    this.addScore(500, px, py);

    switch (type) {
      case 'upgrade': {
        this.playerTier = Math.min(4, this.playerTier + 1);
        if (this.player2) this.player2.tier = this.playerTier;
        if (this.player) {
          this.player.tier = this.playerTier;
        }
        break;
      }
      case 'shield': {
        if (this.player2) this.player2.shieldTimer = 10;
        if (this.player) {
          this.player.shieldTimer = 10.0;
        }
        break;
      }
      case 'fortify': {
        this.fortifyTimer = 15.0;
        for (const [sx, sy] of BASE_FORTRESS_CELLS) {
          this.setSubTile(sx, sy, TILE_STEEL);
        }
        break;
      }
      case 'freeze': {
        this.freezeTimer = 10.0;
        break;
      }
      case 'emp': {
        // Bosses survive an EMP with heavy damage; everything else is destroyed
        const survivors = [];
        for (const enemy of this.enemies) {
          if (ENEMY_SPECS[enemy.type].boss) {
            enemy.hp -= BOSS_BLAST_DAMAGE;
            this.addExplosion(enemy.x + TANK_SIZE / 2, enemy.y + TANK_SIZE / 2, 'small');
            if (enemy.hp > 0) survivors.push(enemy);
          }
        }
        const toDestroy = this.enemies.filter((e) => !survivors.includes(e));
        this.enemies = survivors;
        for (const enemy of toDestroy) {
          const spec = ENEMY_SPECS[enemy.type];
          this.stageKills[enemy.type] = (this.stageKills[enemy.type] || 0) + 1;
          this.totalKills += 1;
          this.addScore(spec.points, enemy.x + TANK_SIZE / 2, enemy.y + TANK_SIZE / 2);
          this.addExplosion(enemy.x + TANK_SIZE / 2, enemy.y + TANK_SIZE / 2, 'big');
        }
        if (toDestroy.length > 0) {
          events.push('tankBoom');
        }
        break;
      }
      case 'life': {
        this.lives += 1;
        break;
      }
      default:
        break;
    }
  }

  fireTankBullet(tank, owner, events) {
    let activeByOwner = 0;
    for (const bullet of this.bullets) if (bullet.ownerId === tank.id) activeByOwner++;
    if (owner === 'player') {
      const spec = PLAYER_TIERS[tank.tier] || PLAYER_TIERS[1];
      if (activeByOwner >= spec.maxBullets || tank.fireCooldown > 0) return false;
      const vec = DIR_VEC[tank.dir];
      const bx = tank.x + TANK_SIZE / 2 + vec.x * (TANK_SIZE / 2) - BULLET_SIZE / 2;
      const by = tank.y + TANK_SIZE / 2 + vec.y * (TANK_SIZE / 2) - BULLET_SIZE / 2;
      this.bullets.push({
        id: this.nextId++,
        owner: 'player',
        ownerId: tank.id,
        x: bx,
        y: by,
        dir: tank.dir,
        speed: spec.bulletSpeed,
        steelPiercing: spec.steelPiercing,
        alive: true,
      });
      tank.fireCooldown = 0.14;
      events.push('tankShoot');
      return true;
    } else {
      const spec = ENEMY_SPECS[tank.type];
      if (activeByOwner >= (spec.maxBullets || 1)) return false;
      const vec = DIR_VEC[tank.dir];
      const bx = tank.x + TANK_SIZE / 2 + vec.x * (TANK_SIZE / 2) - BULLET_SIZE / 2;
      const by = tank.y + TANK_SIZE / 2 + vec.y * (TANK_SIZE / 2) - BULLET_SIZE / 2;
      this.bullets.push({
        id: this.nextId++,
        owner: 'enemy',
        ownerId: tank.id,
        x: bx,
        y: by,
        dir: tank.dir,
        speed: spec.bulletSpeed,
        steelPiercing: tank.type === 'siege',
        alive: true,
      });
      return true;
    }
  }

  // Accumulate render time, retaining fractional ticks across frames.
  advance(dt, input = {}) {
    const events = [];
    const tick = 1 / 120;
    this.remainder += clamp(dt, 0, 0.1);
    while (this.remainder + 1e-10 >= tick) {
      this.remainder -= tick;
      events.push(...this.step(tick, input).events);
    }
    return { events, phase: this.phase };
  }

  /**
   * Main deterministic simulation tick.
   * @param {number} dt - Delta time in seconds (clamped internally to <= 0.05s for stability).
   * @param {{ up?: boolean, down?: boolean, left?: boolean, right?: boolean, dir?: string|null, fire?: boolean }} input
   * @returns {{ events: string[], phase: string }}
   */
  step(dt, input = {}) {
    const safeDt = clamp(dt, 0, 0.05);
    const events = [];
    if (this.phase !== 'paused') this.time += safeDt;

    if (this.phase === 'title' || this.phase === 'paused' || this.phase === 'stage_clear' || this.phase === 'game_over') {
      return { events, phase: this.phase };
    }

    if (this.phase === 'stage_intro') {
      this.introTimer -= safeDt;
      if (this.introTimer <= 0) {
        this.introTimer = 0;
        this.phase = 'playing';
      }
      return { events, phase: this.phase };
    }

    // Playing phase
    this.updateTimers(safeDt);
    this.updateExplosions(safeDt);
    this.updateFloatingScores(safeDt);
    this.updatePowerUps(safeDt);

    // If game over sequence is already triggered (e.g. Base destroyed or 0 lives), let explosions finish and scroll banner
    if (this.gameOverDelay > 0) {
      this.gameOverDelay -= safeDt;
      this.gameOverBannerY = Math.max(WORLD_SIZE / 2 - 12, this.gameOverBannerY - 75 * safeDt);
      this.updateBullets(safeDt, events);
      if (this.gameOverDelay <= 0) {
        this.gameOverDelay = 0;
        this.phase = 'game_over';
      }
      return { events, phase: this.phase };
    }

    this.stageSeconds += safeDt;
    this.updatePlayer(safeDt, input, events);
    if (this.player2) this.updatePlayer(safeDt, input.p2 || {}, events, this.player2);
    this.updateEnemySpawning(safeDt);
    this.updateEnemies(safeDt, events);
    this.updateBullets(safeDt, events);
    this.checkPowerUpPickup(events);
    if (this.player2) this.checkPowerUpPickup(events, this.player2);
    this.checkStageClear(safeDt);

    return { events, phase: this.phase };
  }

  updateTimers(dt) {
    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    }
    if (this.fortifyTimer > 0) {
      this.fortifyTimer = Math.max(0, this.fortifyTimer - dt);
      if (this.fortifyTimer === 0) {
        for (const [sx, sy] of BASE_FORTRESS_CELLS) {
          this.setSubTile(sx, sy, TILE_BRICK);
        }
      } else if (this.fortifyTimer <= 3.0) {
        // Warning flash between steel and brick in the final 3 seconds
        const flashSteel = Math.floor(this.fortifyTimer * 6) % 2 === 0;
        const tile = flashSteel ? TILE_STEEL : TILE_BRICK;
        for (const [sx, sy] of BASE_FORTRESS_CELLS) {
          this.setSubTile(sx, sy, tile);
        }
      }
    }
  }

  updateExplosions(dt) {
    // Compact transient effects in place so the 120 Hz step doesn't allocate
    // replacement arrays while preserving draw and pickup order.
    let live = 0;
    for (const exp of this.explosions) {
      exp.timer += dt;
      if (exp.timer < exp.duration) this.explosions[live++] = exp;
    }
    this.explosions.length = live;
  }

  updateFloatingScores(dt) {
    let live = 0;
    for (const fs of this.floatingScores) {
      fs.timer -= dt;
      fs.y -= 10 * dt;
      if (fs.timer > 0) this.floatingScores[live++] = fs;
    }
    this.floatingScores.length = live;
  }

  updatePowerUps(dt) {
    let live = 0;
    for (const p of this.powerUps) {
      p.timer -= dt;
      if (p.timer > 0) this.powerUps[live++] = p;
    }
    this.powerUps.length = live;
  }

  resolveInputDir(input) {
    if (input.dir && DIR_VEC[input.dir]) return input.dir;
    if (input.up) return 'up';
    if (input.down) return 'down';
    if (input.left) return 'left';
    if (input.right) return 'right';
    return null;
  }

  moveTank(tank, dir, speed, dt) {
    const prevDir = tank.dir;
    tank.dir = dir;

    // Sub-tile alignment assist when turning 90 degrees (prevents corner snagging)
    const prevHorizontal = prevDir === 'left' || prevDir === 'right';
    const nextHorizontal = dir === 'left' || dir === 'right';
    if (prevHorizontal !== nextHorizontal) {
      if (nextHorizontal) {
        const snappedY = Math.round(tank.y / SUB_SIZE) * SUB_SIZE;
        if (Math.abs(tank.y - snappedY) <= 4 && this.canTankOccupy(tank.x, snappedY, tank.id, tank)) {
          tank.y = snappedY;
        }
      } else {
        const snappedX = Math.round(tank.x / SUB_SIZE) * SUB_SIZE;
        if (Math.abs(tank.x - snappedX) <= 4 && this.canTankOccupy(snappedX, tank.y, tank.id, tank)) {
          tank.x = snappedX;
        }
      }
    }

    const vec = DIR_VEC[dir];
    const dist = speed * dt;
    const nx = tank.x + vec.x * dist;
    const ny = tank.y + vec.y * dist;

    if (this.canTankOccupy(nx, ny, tank.id, tank)) {
      tank.x = nx;
      tank.y = ny;
      tank.treadFrame = (tank.treadFrame + dist * 0.6) % 2;
      return true;
    }

    // Try partial step up to wall edge so tanks sit flush against tiles
    const steps = 4;
    let moved = false;
    for (let i = steps - 1; i >= 1; i--) {
      const px = tank.x + vec.x * (dist * (i / steps));
      const py = tank.y + vec.y * (dist * (i / steps));
      if (this.canTankOccupy(px, py, tank.id, tank)) {
        tank.x = px;
        tank.y = py;
        tank.treadFrame = (tank.treadFrame + (dist * i / steps) * 0.6) % 2;
        moved = true;
        break;
      }
    }
    return moved;
  }

  updatePlayer(dt, input, events, p = this.player) {
    if (!p) return;

    if (!p.alive) {
      p.respawnTimer -= dt;
      const other = p.second ? this.player : this.player2;
      if (p.respawnTimer <= 0 && this.lives > (other?.alive ? 1 : 0)) {
        const x = p.second ? 8 * TILE_SIZE : PLAYER_SPAWN.x;
        if (this.canTankOccupy(x, PLAYER_SPAWN.y, -1)) this.spawnPlayer(false, p.second);
      }
      return;
    }

    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    const moveDir = this.resolveInputDir(input);
    const playerSpeed = 52;
    const onIce = this.isTankOnIce(p);

    if (moveDir) {
      this.moveTank(p, moveDir, playerSpeed, dt);
      if (onIce) {
        p.slideDir = moveDir;
        p.slideTimer = 0.28;
      } else {
        p.slideTimer = 0;
      }
    } else if (p.slideTimer > 0 && onIce) {
      p.slideTimer = Math.max(0, p.slideTimer - dt);
      const slid = this.moveTank(p, p.slideDir, playerSpeed * 0.72, dt);
      if (!slid) p.slideTimer = 0;
    } else {
      p.slideTimer = 0;
    }

    this.applyConveyor(p, dt);
    if (this.checkMine(p, events)) return;

    if (input.fire) {
      this.fireTankBullet(p, 'player', events);
    }
  }

  /** Conveyor under the tank's centre pushes it along, without turning it. */
  applyConveyor(tank, dt) {
    const sx = Math.floor((tank.x + TANK_SIZE / 2) / SUB_SIZE);
    const sy = Math.floor((tank.y + TANK_SIZE / 2) / SUB_SIZE);
    const dir = CONVEYOR_DIRS[this.getSubTile(sx, sy)];
    if (!dir) return false;
    const vec = DIR_VEC[dir];
    const dist = CONVEYOR_SPEED * dt;
    const nx = tank.x + vec.x * dist;
    const ny = tank.y + vec.y * dist;
    if (this.canTankOccupy(nx, ny, tank.id, tank)) {
      tank.x = nx;
      tank.y = ny;
      return true;
    }
    return false;
  }

  /**
   * Land mines: the first tank whose body touches one sets it off. The mine's
   * whole tile is cleared. Returns true when the tank was destroyed.
   */
  checkMine(tank, events) {
    const eps = 2;
    const minSx = Math.floor((tank.x + eps) / SUB_SIZE);
    const maxSx = Math.floor((tank.x + TANK_SIZE - eps) / SUB_SIZE);
    const minSy = Math.floor((tank.y + eps) / SUB_SIZE);
    const maxSy = Math.floor((tank.y + TANK_SIZE - eps) / SUB_SIZE);
    for (let sy = minSy; sy <= maxSy; sy++) {
      for (let sx = minSx; sx <= maxSx; sx++) {
        if (this.getSubTile(sx, sy) !== TILE_MINE) continue;
        const tx = Math.floor(sx / 2) * 2;
        const ty = Math.floor(sy / 2) * 2;
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          if (this.getSubTile(tx + ox, ty + oy) === TILE_MINE) this.setSubTile(tx + ox, ty + oy, TILE_EMPTY);
        }
        this.addExplosion((tx + 1) * SUB_SIZE, (ty + 1) * SUB_SIZE, 'big');
        events.push('tankBoom');
        if (tank === this.player || tank === this.player2) {
          if (tank.shieldTimer > 0) return false;
          this.killPlayer(events, tank);
          return true;
        }
        // Enemies: bosses take damage, others are destroyed (no points for the player)
        if (ENEMY_SPECS[tank.type].boss) {
          tank.hp -= BOSS_BLAST_DAMAGE;
          if (tank.hp > 0) return false;
        }
        this.enemies = this.enemies.filter((e) => e !== tank);
        this.addExplosion(tank.x + TANK_SIZE / 2, tank.y + TANK_SIZE / 2, 'big');
        return true;
      }
    }
    return false;
  }

  killPlayer(events, p = this.player) {
    if (!p || !p.alive) return;
    p.alive = false;
    this.addExplosion(p.x + TANK_SIZE / 2, p.y + TANK_SIZE / 2, 'big');
    events.push('tankBoom');
    this.lostTank = true;
    this.lives -= 1;
    if (this.player) this.player.tier = 1;
    if (this.player2) this.player2.tier = 1;
    this.playerTier = 1;
    if (this.lives <= 0) {
      this.triggerGameOver(events);
    } else {
      p.respawnTimer = 1.0;
    }
  }

  updateEnemySpawning(dt) {
    // Advance active spawn twinkles
    const finished = [];
    for (const sp of this.spawnEffects) {
      sp.timer -= dt;
      if (sp.timer <= 0) {
        if (this.canTankOccupy(sp.x, sp.y, -1)) finished.push(sp);
        else sp.timer = 0.2;
      }
    }
    if (finished.length) this.spawnEffects = this.spawnEffects.filter((sp) => sp.timer > 0);

    for (const sp of finished) {
      const spec = ENEMY_SPECS[sp.type];
      this.enemies.push({
        id: this.nextId++,
        type: sp.type,
        x: sp.x,
        y: sp.y,
        dir: 'down',
        hp: spec.hp,
        maxHp: spec.hp,
        plates: spec.plates || 0,
        isBonus: sp.isBonus,
        treadFrame: 0,
        aiTurnTimer: 1.0 + this.rng() * 1.8,
        fireTimer: (spec.fireMin + this.rng() * (spec.fireMax - spec.fireMin)) * this.difficultySpec.enemyFire,
      });
    }

    // Queue next spawn if slots available
    const activeCount = this.enemies.length + this.spawnEffects.length;
    if (this.enemyQueue.length === 0 || activeCount >= MAX_ACTIVE_ENEMIES) {
      return;
    }

    this.spawnCooldown -= dt;
    if (this.spawnCooldown > 0) return;

    // Try spawn points in rotation
    for (let offset = 0; offset < ENEMY_SPAWN_POINTS.length; offset++) {
      const idx = (this.spawnPointIndex + offset) % ENEMY_SPAWN_POINTS.length;
      const pt = ENEMY_SPAWN_POINTS[idx];
      const occupiedByEffect = this.spawnEffects.some((e) => e.x === pt.x && e.y === pt.y);
      if (!occupiedByEffect && this.canTankOccupy(pt.x, pt.y, -1)) {
        const type = this.enemyQueue.shift();
        const isBonus = BONUS_ENEMY_INDICES.has(this.enemiesSpawnedCount);
        this.enemiesSpawnedCount += 1;
        this.spawnPointIndex = (idx + 1) % ENEMY_SPAWN_POINTS.length;
        this.spawnEffects.push({
          x: pt.x,
          y: pt.y,
          type,
          isBonus,
          timer: 0.65,
          duration: 0.65,
        });
        this.spawnCooldown = this.difficultySpec.spawnInterval || 2.4;
        break;
      }
    }
  }

  pickEnemyDirection(enemy, blocked) {
    // Prefer directions that are not immediately blocked
    const valid = DIRECTIONS.filter((d) => {
      const v = DIR_VEC[d];
      return this.canTankOccupy(enemy.x + v.x * 2, enemy.y + v.y * 2, enemy.id, enemy);
    });

    if (valid.length === 0) {
      return DIRECTIONS[Math.floor(this.rng() * DIRECTIONS.length)];
    }

    // Slight downward / toward-base bias so enemies actively push toward the Core
    const roll = this.rng();
    if (roll < 0.35 && valid.includes('down')) {
      return 'down';
    }
    if (roll < 0.55) {
      const towardBase = enemy.x < 6 * TILE_SIZE ? 'right' : 'left';
      if (valid.includes(towardBase)) return towardBase;
    }

    if (blocked && valid.length > 1) {
      const others = valid.filter((d) => d !== enemy.dir);
      if (others.length > 0) {
        return others[Math.floor(this.rng() * others.length)];
      }
    }
    return valid[Math.floor(this.rng() * valid.length)];
  }

  planAttack(enemy) {
    const hunter = enemy.type === 'gunner' || enemy.type === 'viper' ||
      (enemy.type === 'tempest' && enemy.hp <= enemy.maxHp / 2);
    const target = hunter && [this.player, this.player2].filter(p => p?.alive)
      .sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y))[0];
    const x = Math.round(enemy.x / TILE_SIZE), y = Math.round(enemy.y / TILE_SIZE);
    const tx = target ? Math.round(target.x / TILE_SIZE) : 6;
    const ty = target ? Math.round(target.y / TILE_SIZE) : 12;
    const direct = enemy.type === 'heavy' || enemy.type === 'siege';
    return (!direct && heading(this.grid, x, y, tx, ty, false))
      || heading(this.grid, x, y, tx, ty, true, enemy.type === 'siege');
  }

  updateEnemies(dt, events) {
    if (this.freezeTimer > 0) return;

    for (const enemy of this.enemies.slice()) {
      const spec = ENEMY_SPECS[enemy.type];
      const speed = spec.speed * this.difficultySpec.enemySpeed;
      enemy.hitTimer = Math.max(0, (enemy.hitTimer || 0) - dt);
      // Decide once at each junction. Keep aiming through destructible walls.
      const x = Math.round(enemy.x / TILE_SIZE) * TILE_SIZE;
      const y = Math.round(enemy.y / TILE_SIZE) * TILE_SIZE;
      const junction = x + y * WORLD_SIZE;
      if (enemy.type !== 'scout' && enemy.junction !== junction &&
          Math.hypot(x - enemy.x, y - enemy.y) <= speed * dt * 0.75 && this.canTankOccupy(x, y, enemy.id)) {
        enemy.x = x;
        enemy.y = y;
        enemy.junction = junction;
        enemy.dir = this.planAttack(enemy) || this.pickEnemyDirection(enemy, false);
        enemy.aiTurnTimer = 3;
      }
      const moved = this.moveTank(enemy, enemy.dir, speed, dt);
      this.applyConveyor(enemy, dt);
      if (this.checkMine(enemy, events)) continue;

      enemy.aiTurnTimer -= dt;
      const v = DIR_VEC[enemy.dir];
      const front = this.getSubTile(Math.floor((enemy.x + 8 + v.x * 10) / SUB_SIZE),
        Math.floor((enemy.y + 8 + v.y * 10) / SUB_SIZE));
      const breaching = !moved && enemy.type !== 'scout' &&
        (front === TILE_BRICK || front === TILE_STEEL && enemy.type === 'siege' || front === TILE_CORE);
      if ((!moved && !breaching) || enemy.aiTurnTimer <= 0) {
        enemy.dir = this.pickEnemyDirection(enemy, !moved);
        enemy.aiTurnTimer = 1.2 + this.rng() * 2.2;
      }

      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        const shot = this.fireTankBullet(enemy, 'enemy', events);
        const enraged = enemy.type === 'titan' && enemy.hp <= spec.hp / 2;
        enemy.fireTimer = (spec.fireMin + this.rng() * (spec.fireMax - spec.fireMin))
          * this.difficultySpec.enemyFire * (enraged || breaching ? 0.7 : 1);
        if (shot && (enemy.type === 'viper' || (enemy.type === 'tempest' && enemy.hp <= spec.hp / 2))) {
          enemy.burst = !enemy.burst;
          if (enemy.burst) enemy.fireTimer = 0.19;
        }
      }
    }
  }

  triggerGameOver(events) {
    if (this.gameOverDelay > 0 || this.phase === 'game_over') return;
    this.gameOverDelay = 1.6;
    this.gameOverBannerY = WORLD_SIZE;
    events.push('gameOver');
  }

  destroyBase(events) {
    if (this.baseDestroyed) return;
    this.baseDestroyed = true;
    for (const [sx, sy] of BASE_CORE_CELLS) {
      this.setSubTile(sx, sy, TILE_CORE_DEAD);
    }
    this.addExplosion(6 * TILE_SIZE + TILE_SIZE / 2, 12 * TILE_SIZE + TILE_SIZE / 2, 'base');
    events.push('tankBoom');
    this.triggerGameOver(events);
  }

  handleBulletTerrainHit(bullet, events) {
    // World boundary check
    if (
      bullet.x < 0 ||
      bullet.y < 0 ||
      bullet.x + BULLET_SIZE > WORLD_SIZE ||
      bullet.y + BULLET_SIZE > WORLD_SIZE
    ) {
      bullet.alive = false;
      this.addExplosion(
        clamp(bullet.x + BULLET_SIZE / 2, 2, WORLD_SIZE - 2),
        clamp(bullet.y + BULLET_SIZE / 2, 2, WORLD_SIZE - 2),
        'small'
      );
      if (bullet.owner === 'player') events.push('steelHit');
      return true;
    }

    const minSx = Math.floor(bullet.x / SUB_SIZE);
    const maxSx = Math.floor((bullet.x + BULLET_SIZE - 0.01) / SUB_SIZE);
    const minSy = Math.floor(bullet.y / SUB_SIZE);
    const maxSy = Math.floor((bullet.y + BULLET_SIZE - 0.01) / SUB_SIZE);

    let hitBrick = false;
    let hitSteel = false;
    let hitCore = false;
    const hitCoords = [];

    for (let sy = minSy; sy <= maxSy; sy++) {
      for (let sx = minSx; sx <= maxSx; sx++) {
        const tile = this.getSubTile(sx, sy);
        if (tile === TILE_CORE) {
          hitCore = true;
        } else if (tile === TILE_BRICK) {
          hitBrick = true;
          hitCoords.push([sx, sy]);
        } else if (tile === TILE_STEEL) {
          hitSteel = true;
          hitCoords.push([sx, sy]);
        }
      }
    }

    if (hitCore) {
      bullet.alive = false;
      this.destroyBase(events);
      return true;
    }

    if (!hitBrick && !hitSteel) return false;

    bullet.alive = false;
    const cx = bullet.x + BULLET_SIZE / 2;
    const cy = bullet.y + BULLET_SIZE / 2;
    this.addExplosion(cx, cy, 'small');

    // Expand carve perpendicular to bullet travel direction (classic 2-subtile-wide chip)
    const vertical = bullet.dir === 'up' || bullet.dir === 'down';
    const cellsToCarve = new Map();
    const addCarve = (sx, sy) => {
      if (sx >= 0 && sx < SUB_GRID_SIZE && sy >= 0 && sy < SUB_GRID_SIZE) {
        cellsToCarve.set(`${sx},${sy}`, [sx, sy]);
      }
    };

    for (const [sx, sy] of hitCoords) {
      addCarve(sx, sy);
      if (vertical) {
        // Align perpendicular pair to the 2-subtile tile boundary around bullet center
        const tileLeft = Math.floor(cx / TILE_SIZE) * 2;
        addCarve(tileLeft, sy);
        addCarve(tileLeft + 1, sy);
      } else {
        const tileTop = Math.floor(cy / TILE_SIZE) * 2;
        addCarve(sx, tileTop);
        addCarve(sx, tileTop + 1);
      }
    }

    let destroyedAny = false;
    for (const [sx, sy] of cellsToCarve.values()) {
      const t = this.getSubTile(sx, sy);
      if ((t === TILE_BRICK || t === TILE_STEEL && bullet.steelPiercing)
          && BASE_FORTRESS_CELLS.some(([x, y]) => x === sx && y === sy)) this.coverHit = true;
      if (t === TILE_BRICK) {
        this.setSubTile(sx, sy, TILE_EMPTY);
        destroyedAny = true;
      } else if (t === TILE_STEEL && bullet.steelPiercing) {
        this.setSubTile(sx, sy, TILE_EMPTY);
        destroyedAny = true;
      }
    }

    if (destroyedAny) {
      events.push('brickHit');
    } else if (hitSteel) {
      events.push('steelHit');
    }

    return true;
  }

  updateBullets(dt, events) {
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < steps; i++) this.moveBullets(dt / steps, events);
  }

  moveBullets(dt, events) {
    // Move bullets
    for (const b of this.bullets) {
      if (!b.alive) continue;
      const vec = DIR_VEC[b.dir];
      b.x += vec.x * b.speed * dt;
      b.y += vec.y * b.speed * dt;
    }

    // Bullet vs Bullet (opposing sides cancel each other)
    for (let i = 0; i < this.bullets.length; i++) {
      const a = this.bullets[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.bullets.length; j++) {
        const b = this.bullets[j];
        if (!b.alive || a.owner === b.owner) continue;
        if (aabbOverlap(a.x - 1, a.y - 1, BULLET_SIZE + 2, BULLET_SIZE + 2,
                        b.x - 1, b.y - 1, BULLET_SIZE + 2, BULLET_SIZE + 2)) {
          a.alive = false;
          b.alive = false;
          this.addExplosion((a.x + b.x) / 2 + 2, (a.y + b.y) / 2 + 2, 'small');
          break;
        }
      }
    }

    // Bullet vs Terrain & Tanks
    for (const b of this.bullets) {
      if (!b.alive) continue;

      if (this.handleBulletTerrainHit(b, events)) continue;

      if (b.owner === 'player') {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const enemy = this.enemies[i];
          if (aabbOverlap(b.x, b.y, BULLET_SIZE, BULLET_SIZE, enemy.x, enemy.y, TANK_SIZE, TANK_SIZE)) {
            b.alive = false;
            if (enemy.isBonus) {
              enemy.isBonus = false;
              this.spawnPowerUp();
            }
            // The plates face the gun. A flank or a tier-four shot bypasses them.
            const front = DIR_VEC[enemy.dir];
            const incoming = DIR_VEC[b.dir];
            if (enemy.plates && !b.steelPiercing && front.x === -incoming.x && front.y === -incoming.y) {
              enemy.plates--;
            } else {
              enemy.hp--;
            }
            enemy.hitTimer = 0.12;
            if (enemy.hp <= 0) {
              const spec = ENEMY_SPECS[enemy.type];
              this.enemies.splice(i, 1);
              this.stageKills[enemy.type] = (this.stageKills[enemy.type] || 0) + 1;
              this.totalKills += 1;
              this.addScore(spec.points, enemy.x + TANK_SIZE / 2, enemy.y + TANK_SIZE / 2);
              this.addExplosion(enemy.x + TANK_SIZE / 2, enemy.y + TANK_SIZE / 2, 'big');
              events.push('tankBoom');
            } else {
              this.addExplosion(b.x + 2, b.y + 2, 'small');
              events.push('steelHit');
            }
            break;
          }
        }
      } else if (b.owner === 'enemy') {
        const p = [this.player, this.player2].find(t => t?.alive &&
          aabbOverlap(b.x, b.y, BULLET_SIZE, BULLET_SIZE, t.x, t.y, TANK_SIZE, TANK_SIZE));
        if (p) {
          b.alive = false;
          if (p.shieldTimer > 0) {
            this.addExplosion(b.x + 2, b.y + 2, 'small');
            events.push('steelHit');
          } else {
            this.killPlayer(events, p);
          }
        }
      }
    }

    let live = 0;
    for (const b of this.bullets) if (b.alive) this.bullets[live++] = b;
    this.bullets.length = live;
  }

  checkPowerUpPickup(events, p = this.player) {
    if (!p || !p.alive || this.powerUps.length === 0) return;

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      if (aabbOverlap(p.x, p.y, TANK_SIZE, TANK_SIZE, pu.x, pu.y, TILE_SIZE, TILE_SIZE)) {
        this.powerUps.splice(i, 1);
        this.applyPowerUp(pu.type, events, p);
      }
    }
  }

  checkStageClear(dt) {
    if (this.baseDestroyed || this.gameOverDelay > 0) return;
    const remaining = this.enemyQueue.length + this.enemies.length + this.spawnEffects.length;
    if (remaining === 0) {
      if (this.stageClearDelay === 0) {
        this.stageClearDelay = 1.6;
      } else {
        this.stageClearDelay -= dt;
        if (this.stageClearDelay <= 0) {
          this.stageClearDelay = 0;
          this.stagesCleared += 1;
          this.phase = 'stage_clear';
        }
      }
    }
  }

  getRemainingEnemyCount() {
    return this.enemyQueue.length + this.enemies.length + this.spawnEffects.length;
  }

  getSnapshot() {
    return {
      phase: this.phase,
      stage: this.stage,
      selectedStage: this.selectedStage,
      stageName: this.stageMeta().name,
      custom: Boolean(this.customLayout),
      difficulty: this.difficulty,
      boss: (() => {
        const b = this.enemies.find((e) => ENEMY_SPECS[e.type].boss);
        return b ? { type: b.type, hp: b.hp, maxHp: b.maxHp, plates: b.plates || 0 } : null;
      })(),
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      playerTier: this.playerTier,
      remainingEnemies: this.getRemainingEnemyCount(),
      queuedEnemies: this.enemyQueue.length,
      stagesCleared: this.stagesCleared,
      baseDestroyed: this.baseDestroyed,
      freezeTimer: this.freezeTimer,
      fortifyTimer: this.fortifyTimer,
      stageKills: { ...this.stageKills },
      totalKills: this.totalKills,
    };
  }
}
