// Iron Bastion - Crisp 60 FPS Procedural Pixel-Art Canvas Renderer
// Renders the 208x208 logical battlefield at 2x integer scale (416x416).

import {
  TILE_BRICK,
  TILE_STEEL,
  TILE_WATER,
  TILE_FOREST,
  TILE_ICE,
  TILE_CORE,
  TILE_CORE_DEAD,
  SUB_GRID_SIZE,
  SUB_SIZE,
  TILE_SIZE,
  WORLD_SIZE,
  TANK_SIZE,
  BULLET_SIZE,
  ENEMY_SPECS,
  DIR_VEC,
} from './engine.js';
import {
  getStageMeta,
  TILE_CONVEYOR_LEFT,
  TILE_CONVEYOR_RIGHT,
  TILE_CONVEYOR_UP,
  TILE_CONVEYOR_DOWN,
  TILE_MINE,
} from './maps.js';

export const RENDER_SCALE = 2;
export const CANVAS_SIZE = WORLD_SIZE * RENDER_SCALE; // 416x416

export class BastionRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = CANVAS_SIZE;
    this.canvas.height = CANVAS_SIZE;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
  }

  render(engine) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);

    // 1. Dark battlefield backdrop
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

    // 2. Ground terrain (Ice, Water, Brick, Steel)
    this.drawGroundTerrain(ctx, engine);

    // 3. Power Core
    this.drawPowerCore(ctx, engine.baseDestroyed, engine.time);

    // 4. Spawn Twinkles
    for (const sp of engine.spawnEffects) {
      this.drawSpawnEffect(ctx, sp);
    }

    // 5. Player Tank
    if (engine.player && engine.player.alive) {
      this.drawPlayerTank(ctx, engine.player, engine.time);
    }

    if (engine.player2?.alive) this.drawPlayerTank(ctx, engine.player2, engine.time);

    // 6. Enemy Tanks
    for (const enemy of engine.enemies) {
      this.drawEnemyTank(ctx, enemy, engine.time, engine.freezeTimer > 0);
    }

    // 7. Bullets
    for (const bullet of engine.bullets) {
      this.drawBullet(ctx, bullet);
    }

    // 8. Forest canopy drawn OVER tanks and bullets so it hides them
    this.drawForestLayer(ctx, engine);

    // 9. Power-Ups (drawn over forest so players can always spot them)
    for (const pu of engine.powerUps) {
      this.drawPowerUp(ctx, pu, engine.time);
    }

    // 10. Explosions
    for (const exp of engine.explosions) {
      this.drawExplosion(ctx, exp);
    }

    // 11. Floating Scores
    this.drawFloatingScores(ctx, engine.floatingScores);

    // 12. Rising "GAME OVER" banner
    if (engine.gameOverDelay > 0 || engine.phase === 'game_over') {
      this.drawGameOverBanner(ctx, engine.gameOverBannerY);
    }

    // 13. Sector intro overlay
    if (engine.phase === 'stage_intro') {
      this.drawStageIntroCurtain(ctx, engine);
    }

    ctx.restore();
  }

  drawGroundTerrain(ctx, engine) {
    const t = engine.time;
    const waterFrame = Math.floor(t * 2.5) % 2;

    for (let sy = 0; sy < SUB_GRID_SIZE; sy++) {
      for (let sx = 0; sx < SUB_GRID_SIZE; sx++) {
        const tile = engine.grid[sy * SUB_GRID_SIZE + sx];
        if (tile === 0 || tile === TILE_FOREST || tile === TILE_CORE || tile === TILE_CORE_DEAD) {
          continue;
        }
        const x = sx * SUB_SIZE;
        const y = sy * SUB_SIZE;

        if (tile === TILE_BRICK) {
          this.drawBrickSubTile(ctx, x, y, sx, sy);
        } else if (tile === TILE_STEEL) {
          this.drawSteelSubTile(ctx, x, y);
        } else if (tile === TILE_WATER) {
          this.drawWaterSubTile(ctx, x, y, waterFrame);
        } else if (tile === TILE_ICE) {
          this.drawIceSubTile(ctx, x, y);
        } else if (tile >= TILE_CONVEYOR_LEFT && tile <= TILE_CONVEYOR_DOWN) {
          this.drawConveyorSubTile(ctx, x, y, tile, t);
        } else if (tile === TILE_MINE) {
          this.drawMineSubTile(ctx, x, y, sx, sy, t);
        }
      }
    }
  }

  drawBrickSubTile(ctx, x, y, sx, sy) {
    // Terracotta brick base
    ctx.fillStyle = '#b44820';
    ctx.fillRect(x, y, 8, 8);

    // Fixed chips in the masonry keep the brick pattern from repeating.
    ctx.fillStyle = '#923516';
    ctx.fillRect(x + (sx * 3 + sy) % 6, y + 2, 2, 1);
    ctx.fillRect(x + (sy * 5 + sx) % 7, y + 6, 1, 1);
    // Highlight top edges of two brick courses
    ctx.fillStyle = '#d96b32';
    ctx.fillRect(x, y, 8, 1);
    ctx.fillRect(x, y + 4, 8, 1);

    // Dark mortar lines (staggered)
    ctx.fillStyle = '#4c2618';
    ctx.fillRect(x, y + 3, 8, 1);
    ctx.fillRect(x, y + 7, 8, 1);

    const stagger = (sx + sy) % 2 === 0;
    ctx.fillRect(x + (stagger ? 3 : 5), y, 1, 3);
    ctx.fillRect(x + (stagger ? 7 : 1), y + 4, 1, 3);
  }

  drawSteelSubTile(ctx, x, y) {
    // Outer metallic shadow
    ctx.fillStyle = '#5a636d';
    ctx.fillRect(x, y, 8, 8);
    // Top-left bevel highlight
    ctx.fillStyle = '#d8e0e8';
    ctx.fillRect(x, y, 7, 1);
    ctx.fillRect(x, y, 1, 7);
    // Mid plate
    ctx.fillStyle = '#9aa5b1';
    ctx.fillRect(x + 1, y + 1, 6, 6);
    // Bright inner plate
    ctx.fillStyle = '#eef2f6';
    ctx.fillRect(x + 2, y + 2, 4, 4);
    ctx.fillStyle = '#c5ced8';
    ctx.fillRect(x + 5, y + 2, 1, 4);
    ctx.fillRect(x + 2, y + 5, 4, 1);
  }

  drawWaterSubTile(ctx, x, y, frame) {
    ctx.fillStyle = '#1b4fa8';
    ctx.fillRect(x, y, 8, 8);

    ctx.fillStyle = '#4c8df6';
    const shift = frame * 2;
    ctx.fillRect(x + ((1 + shift) % 6), y + 1, 3, 1);
    ctx.fillRect(x + ((4 - shift + 6) % 5), y + 4, 3, 1);
    ctx.fillRect(x + ((2 + shift) % 5), y + 6, 2, 1);

    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(x + ((2 + shift) % 6), y + 1, 1, 1);
    ctx.fillRect(x + ((5 - shift + 6) % 5), y + 4, 1, 1);
  }

  drawIceSubTile(ctx, x, y) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x, y, 8, 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x + 1, y + 1, 6, 6);
    // Diagonal frosty glint lines
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 1, y + 2, 1, 1);
    ctx.fillRect(x + 2, y + 1, 1, 1);
    ctx.fillRect(x + 4, y + 5, 1, 1);
    ctx.fillRect(x + 5, y + 4, 1, 1);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 6, y + 6, 1, 1);
  }

  drawConveyorSubTile(ctx, x, y, tile, time) {
    // Dark belt with moving chevrons pointing the way it pushes
    ctx.fillStyle = '#27272a';
    ctx.fillRect(x, y, 8, 8);
    ctx.fillStyle = '#3f3f46';
    const phase = Math.floor(time * 8) % 4;
    ctx.save();
    ctx.translate(x + 4, y + 4);
    const angle = tile === TILE_CONVEYOR_RIGHT ? 0 : tile === TILE_CONVEYOR_DOWN ? Math.PI / 2 : tile === TILE_CONVEYOR_LEFT ? Math.PI : -Math.PI / 2;
    ctx.rotate(angle);
    ctx.fillStyle = '#a1a1aa';
    // Chevron ">" that slides along the belt
    const ox = -4 + phase * 2;
    ctx.fillRect(ox, -3, 1, 1);
    ctx.fillRect(ox + 1, -2, 1, 1);
    ctx.fillRect(ox + 2, -1, 1, 2);
    ctx.fillRect(ox + 1, 1, 1, 1);
    ctx.fillRect(ox, 2, 1, 1);
    ctx.restore();
    ctx.fillStyle = '#52525b';
    ctx.fillRect(x, y, 8, 1);
    ctx.fillRect(x, y + 7, 8, 1);
  }

  drawMineSubTile(ctx, x, y, sx, sy, time) {
    // One mine is drawn per 2x2 tile, from its top-left sub-tile
    if (sx % 2 !== 0 || sy % 2 !== 0) return;
    const cx = x + 8;
    const cy = y + 8;
    ctx.fillStyle = '#57534e';
    ctx.fillRect(cx - 4, cy - 3, 8, 6);
    ctx.fillRect(cx - 3, cy - 4, 6, 8);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 5, cy - 1, 1, 2);
    ctx.fillRect(cx + 4, cy - 1, 1, 2);
    ctx.fillRect(cx - 1, cy - 5, 2, 1);
    ctx.fillRect(cx - 1, cy + 4, 2, 1);
    // Blinking warning light
    ctx.fillStyle = Math.floor(time * 3) % 2 === 0 ? '#ef4444' : '#f97316';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  drawForestLayer(ctx, engine) {
    for (let sy = 0; sy < SUB_GRID_SIZE; sy++) {
      for (let sx = 0; sx < SUB_GRID_SIZE; sx++) {
        if (engine.grid[sy * SUB_GRID_SIZE + sx] !== TILE_FOREST) continue;
        const x = sx * SUB_SIZE;
        const y = sy * SUB_SIZE;

        // Dense foliage canopy with tiny dark/transparent peek-through gaps
        ctx.fillStyle = '#14532d';
        ctx.fillRect(x + 1, y, 6, 8);
        ctx.fillRect(x, y + 1, 8, 6);

        ctx.fillStyle = '#16a34a';
        ctx.fillRect(x + 1, y + 1, 3, 3);
        ctx.fillRect(x + 4, y + 2, 3, 3);
        ctx.fillRect(x + 2, y + 4, 4, 3);

        ctx.fillStyle = '#4ade80';
        ctx.fillRect(x + 1, y + 1, 2, 1);
        ctx.fillRect(x + 5, y + 2, 1, 2);
        ctx.fillRect(x + 2, y + 5, 2, 1);
      }
    }
  }

  drawPowerCore(ctx, destroyed, time) {
    const x = 6 * TILE_SIZE;
    const y = 12 * TILE_SIZE;

    // Reactor housing
    ctx.fillStyle = '#111827';
    ctx.fillRect(x, y, 16, 16);
    ctx.fillStyle = '#374151';
    ctx.fillRect(x + 1, y + 12, 14, 3);
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(x + 2, y + 13, 12, 1);

    if (destroyed) {
      // Shattered crystal shards and embers
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x + 3, y + 6, 10, 6);
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + 3, y + 9, 3, 3);
      ctx.fillRect(x + 10, y + 8, 3, 4);
      ctx.fillRect(x + 7, y + 10, 2, 2);
      ctx.fillStyle = Math.floor(time * 6) % 2 === 0 ? '#f97316' : '#b91c1c';
      ctx.fillRect(x + 6, y + 8, 2, 2);
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(x + 5, y + 3, 2, 2);
      ctx.fillRect(x + 9, y + 2, 2, 2);
      return;
    }

    // Pulsing energy crystal (diamond)
    const pulse = Math.floor(time * 3) % 2 === 0;
    ctx.fillStyle = pulse ? '#0e7490' : '#155e75';
    ctx.fillRect(x + 2, y + 2, 12, 10);
    const rows = [[7, 2], [6, 4], [5, 6], [4, 8], [3, 10], [4, 8], [5, 6], [6, 4], [7, 2]];
    ctx.fillStyle = '#22d3ee';
    rows.forEach(([ox, w], i) => {
      ctx.fillRect(x + ox, y + 2 + i, w, 1);
    });
    ctx.fillStyle = '#a5f3fc';
    ctx.fillRect(x + 6, y + 4, 2, 4);
    ctx.fillStyle = '#ecfeff';
    ctx.fillRect(x + 6, y + 4, 1, 2);

    // Side capacitors
    ctx.fillStyle = pulse ? '#facc15' : '#ca8a04';
    ctx.fillRect(x + 1, y + 5, 1, 3);
    ctx.fillRect(x + 14, y + 5, 1, 3);
  }

  drawTankSprite(ctx, x, y, dir, palette, treadFrame, variant = 'standard') {
    ctx.save();
    ctx.translate(Math.round(x) + 8, Math.round(y) + 8);
    let angle = 0;
    if (dir === 'right') angle = Math.PI / 2;
    else if (dir === 'down') angle = Math.PI;
    else if (dir === 'left') angle = -Math.PI / 2;
    ctx.rotate(angle);
    ctx.translate(-8, -8);

    const tShift = Math.floor(treadFrame) % 2;

    // Left & Right Treads
    ctx.fillStyle = palette.dark;
    ctx.fillRect(1, 2, 3, 13);
    ctx.fillRect(12, 2, 3, 13);

    // Animated tread cleats
    ctx.fillStyle = palette.tread;
    for (let ty = 2 + tShift; ty < 15; ty += 2) {
      ctx.fillRect(1, ty, 3, 1);
      ctx.fillRect(12, ty, 3, 1);
    }

    // Main Hull
    ctx.fillStyle = palette.mid;
    ctx.fillRect(4, 3, 8, 11);

    // Hull highlight & bevel
    ctx.fillStyle = palette.light;
    ctx.fillRect(4, 3, 8, 2);
    ctx.fillRect(4, 3, 2, 10);

    // Hull shadow
    ctx.fillStyle = palette.dark;
    ctx.fillRect(10, 4, 2, 10);
    ctx.fillRect(4, 13, 8, 1);

    // Turret (varies by class/tier)
    if (variant === 'heavy' || variant === 'tier4') {
      ctx.fillStyle = palette.light;
      ctx.fillRect(5, 5, 6, 7);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(6, 6, 4, 5);
    } else if (variant === 'raider') {
      ctx.fillStyle = palette.light;
      ctx.fillRect(6, 5, 4, 6);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(7, 6, 2, 4);
    } else {
      ctx.fillStyle = palette.light;
      ctx.fillRect(5, 6, 6, 5);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(6, 7, 4, 3);
    }

    // Cannon Barrel
    const barrelLen = variant === 'gunner' || variant === 'tier2' || variant === 'tier3' || variant === 'tier4' ? 7 : 6;
    ctx.fillStyle = palette.light;
    ctx.fillRect(7, 6 - barrelLen, 2, barrelLen);
    ctx.fillStyle = palette.dark;
    ctx.fillRect(8, 6 - barrelLen, 1, barrelLen);

    // Tier 3 / 4 extra armor stripes / glowing muzzle
    if (variant === 'tier3' || variant === 'tier4') {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(4, 11, 8, 1);
    }
    if (variant === 'tier4') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(7, 0, 2, 2);
    }

    ctx.restore();
  }

  drawPlayerTank(ctx, player, time) {
    const palette = player.second ? {
      light: '#fef3c7', mid: '#facc15', dark: '#92400e', tread: '#fff7ed', accent: '#a16207',
    } : {
      light: '#5eead4',
      mid: '#14b8a6',
      dark: '#115e59',
      tread: '#ccfbf1',
      accent: player.tier >= 4 ? '#f0abfc' : '#0f766e',
    };
    const variant = `tier${player.tier}`;
    this.drawTankSprite(ctx, player.x, player.y, player.dir, palette, player.treadFrame, variant);

    // Shield: a pulsing hexagonal force field
    if (player.shieldTimer > 0) {
      const pulse = Math.floor(time * 10) % 2 === 0;
      const cx = Math.round(player.x) + 8;
      const cy = Math.round(player.y) + 8;
      ctx.strokeStyle = pulse ? 'rgba(165, 243, 252, 0.95)' : 'rgba(34, 211, 238, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * 10.5;
        const py = cy + Math.sin(a) * 10.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  drawEnemyTank(ctx, enemy, time, isFrozen) {
    let palette;
    const boss = ENEMY_SPECS[enemy.type].boss;
    if (enemy.type === 'siege') {
      palette = { light: '#fed7aa', mid: '#78350f', dark: '#431407', tread: '#fdba74', accent: '#fb923c' };
    } else if (enemy.type === 'viper') {
      palette = { light: '#d9f99d', mid: '#365314', dark: '#142407', tread: '#bef264', accent: '#84cc16' };
    } else if (enemy.type === 'sentinel') {
      palette = { light: '#ccfbf1', mid: '#036979', dark: '#082f49', tread: '#67e8f9', accent: '#22d3ee' };
    } else if (enemy.type === 'tempest') {
      const hunting = enemy.hp <= enemy.maxHp / 2;
      palette = { light: '#fae8ff', mid: hunting ? '#be123c' : '#86198f', dark: '#310635',
        tread: '#f9a8d4', accent: hunting ? '#ffab45' : '#e879f9' };
    } else if (enemy.type === 'titan') {
      // Boss: black armour with gold trim, pulsing when hurt
      const hurt = enemy.hp <= enemy.maxHp / 3 && Math.floor(time * 6) % 2 === 0;
      palette = {
        light: hurt ? '#fca5a5' : '#fde68a',
        mid: '#27272a',
        dark: '#09090b',
        tread: '#facc15',
        accent: hurt ? '#ef4444' : '#eab308',
      };
    } else if (enemy.type === 'heavy') {
      // Heavy tanks fade from deep violet to pink as their plating is stripped
      const shades = {
        4: { light: '#c4b5fd', mid: '#7c3aed', dark: '#3b0764', tread: '#ddd6fe', accent: '#5b21b6' },
        3: { light: '#d8b4fe', mid: '#9333ea', dark: '#581c87', tread: '#e9d5ff', accent: '#7e22ce' },
        2: { light: '#f0abfc', mid: '#c026d3', dark: '#701a75', tread: '#fae8ff', accent: '#a21caf' },
        1: { light: '#fbcfe8', mid: '#db2777', dark: '#831843', tread: '#fce7f3', accent: '#be185d' },
      };
      palette = shades[Math.max(1, Math.min(4, enemy.hp))];
    } else if (enemy.type === 'raider') {
      palette = { light: '#fecaca', mid: '#f87171', dark: '#991b1b', tread: '#fee2e2', accent: '#dc2626' };
    } else if (enemy.type === 'gunner') {
      palette = { light: '#fdba74', mid: '#ea580c', dark: '#7c2d12', tread: '#ffedd5', accent: '#c2410c' };
    } else {
      palette = { light: '#d6d3d1', mid: '#a8a29e', dark: '#44403c', tread: '#e7e5e4', accent: '#78716c' };
    }

    if (enemy.hitTimer > 0) palette = { ...palette, mid: '#fff7ed', light: '#fff', tread: '#fda4af' };
    this.drawTankSprite(ctx, enemy.x, enemy.y, enemy.dir, palette, enemy.treadFrame, boss ? 'heavy' : enemy.type);

    if (enemy.plates) {
      const { x, y } = DIR_VEC[enemy.dir];
      const left = Math.round(enemy.x) + (x > 0 ? TANK_SIZE - 2 : 0);
      const top = Math.round(enemy.y) + (y > 0 ? TANK_SIZE - 2 : 0);
      ctx.fillStyle = '#67ffff';
      for (let i = 0; i < enemy.plates; i++) {
        ctx.fillRect(left + (y ? i * 4 : 0), top + (x ? i * 4 : 0), x ? 2 : 3, y ? 2 : 3);
      }
    }

    // Boss health bar above the tank
    if (boss) {
      const bx = Math.round(enemy.x) - 2;
      const by = Math.max(0, Math.round(enemy.y) - 5);
      const w = TANK_SIZE + 4;
      ctx.fillStyle = '#18181b';
      ctx.fillRect(bx, by, w, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx + 1, by + 1, Math.max(0, Math.round((w - 2) * (enemy.hp / enemy.maxHp))), 1);
    }

    // Power-up carriers wear a blinking gold beacon
    if (enemy.isBonus && Math.floor(time * 6) % 2 === 0) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(enemy.x) - 0.5, Math.round(enemy.y) - 0.5, TANK_SIZE + 1, TANK_SIZE + 1);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.round(enemy.x) + 7, Math.round(enemy.y) + 7, 2, 2);
    }

    // Frost tint while the Freeze power-up is active
    if (isFrozen) {
      ctx.fillStyle = 'rgba(165, 243, 252, 0.28)';
      ctx.fillRect(Math.round(enemy.x), Math.round(enemy.y), TANK_SIZE, TANK_SIZE);
    }
  }

  drawBullet(ctx, bullet) {
    const x = Math.round(bullet.x);
    const y = Math.round(bullet.y);
    ctx.fillStyle = bullet.steelPiercing ? '#fef08a' : '#ffffff';
    ctx.fillRect(x, y, BULLET_SIZE, BULLET_SIZE);
    ctx.fillStyle = bullet.owner === 'player' ? '#facc15' : '#f87171';
    ctx.fillRect(x + 1, y + 1, 2, 2);
  }

  drawSpawnEffect(ctx, sp) {
    const progress = 1 - sp.timer / sp.duration;
    const frame = Math.floor(progress * 8) % 4;
    const cx = sp.x + 8;
    const cy = sp.y + 8;
    // Chevron points into the lane before the tread appears.
    ctx.fillStyle = ({ raider: '#fb7185', gunner: '#fb923c', heavy: '#c4b5fd', scout: '#e7e5e4' })[sp.type] || '#facc15';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(cx - 5 + i, cy + 6 + i, 3, 2);
      ctx.fillRect(cx + 2 - i, cy + 6 + i, 3, 2);
    }
    const r = frame === 0 ? 2 : frame === 1 ? 5 : frame === 2 ? 7 : 4;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - r, cy - 1, r * 2, 2);
    ctx.fillRect(cx - 1, cy - r, 2, r * 2);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(cx - Math.floor(r / 2), cy - Math.floor(r / 2), r, r);
  }

  drawPowerUp(ctx, pu, time) {
    // Gentle hover bob, plus a blink when it is about to expire
    if (pu.timer < 3.0 && Math.floor(time * 10) % 2 === 1) return;
    const x = Math.round(pu.x);
    const y = Math.round(pu.y) + (Math.floor(time * 3) % 2 === 0 ? 0 : -1);

    // Rounded gold capsule frame
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x + 2, y, 12, 16);
    ctx.fillRect(x, y + 2, 16, 12);
    ctx.fillRect(x + 1, y + 1, 14, 14);
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(x + 2, y + 2, 12, 12);

    const px = (dx, dy, w = 1, h = 1) => ctx.fillRect(x + dx, y + dy, w, h);
    switch (pu.type) {
      case 'upgrade': // double chevron
        ctx.fillStyle = '#fde047';
        for (const oy of [3, 7]) {
          px(7, oy, 2, 1);
          px(6, oy + 1, 4, 1);
          px(5, oy + 2, 2, 1);
          px(9, oy + 2, 2, 1);
          px(4, oy + 3, 2, 1);
          px(10, oy + 3, 2, 1);
        }
        break;
      case 'shield': // crest
        ctx.fillStyle = '#22d3ee';
        px(4, 3, 8, 6);
        px(5, 9, 6, 2);
        px(6, 11, 4, 1);
        px(7, 12, 2, 1);
        ctx.fillStyle = '#cffafe';
        px(5, 4, 3, 4);
        break;
      case 'fortify': // stone wall with battlements
        ctx.fillStyle = '#cbd5e1';
        px(3, 4, 10, 8);
        px(3, 3, 2, 1);
        px(7, 3, 2, 1);
        px(11, 3, 2, 1);
        ctx.fillStyle = '#475569';
        px(3, 6, 10, 1);
        px(3, 9, 10, 1);
        px(5, 7, 1, 2);
        px(10, 7, 1, 2);
        px(8, 10, 1, 2);
        break;
      case 'freeze': // snowflake
        ctx.fillStyle = '#e0f2fe';
        px(7, 3, 2, 10);
        px(3, 7, 10, 2);
        px(4, 4, 2, 2);
        px(10, 4, 2, 2);
        px(4, 10, 2, 2);
        px(10, 10, 2, 2);
        ctx.fillStyle = '#38bdf8';
        px(7, 7, 2, 2);
        break;
      case 'emp': // lightning bolt
        ctx.fillStyle = '#facc15';
        px(8, 2, 3, 2);
        px(7, 4, 3, 2);
        px(6, 6, 5, 2);
        px(7, 8, 3, 2);
        px(6, 10, 3, 2);
        px(5, 12, 2, 2);
        break;
      case 'life': // heart
        ctx.fillStyle = '#f43f5e';
        px(4, 4, 3, 2);
        px(9, 4, 3, 2);
        px(3, 5, 10, 3);
        px(4, 8, 8, 2);
        px(5, 10, 6, 1);
        px(6, 11, 4, 1);
        px(7, 12, 2, 1);
        ctx.fillStyle = '#fecdd3';
        px(4, 5, 2, 1);
        break;
      default:
        break;
    }
  }

  drawExplosion(ctx, exp) {
    const p = exp.timer / exp.duration;
    const maxR = exp.size === 'base' ? 20 : exp.size === 'big' ? 13 : 6;
    const r = Math.max(2, Math.round(maxR * Math.sin(p * Math.PI)));
    const cx = Math.round(exp.x);
    const cy = Math.round(exp.y);

    // Embers travel outward then fall, independent of the battle RNG.
    ctx.fillStyle = p < 0.6 ? '#fde68a' : '#ea580c';
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 + 0.28;
      const dist = maxR * (0.3 + p * (1.4 + (i % 3) * 0.25));
      ctx.fillRect(cx + Math.round(Math.cos(angle) * dist),
        cy + Math.round(Math.sin(angle) * dist + p * p * 6), p < 0.65 ? 2 : 1, 1);
    }
    // Outer fiery burst
    ctx.fillStyle = p < 0.5 ? '#ef4444' : '#f97316';
    ctx.fillRect(cx - r, cy - Math.floor(r * 0.6), r * 2, Math.floor(r * 1.2));
    ctx.fillRect(cx - Math.floor(r * 0.6), cy - r, Math.floor(r * 1.2), r * 2);

    // Mid orange/gold
    const r2 = Math.max(1, Math.floor(r * 0.65));
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cx - r2, cy - r2, r2 * 2, r2 * 2);

    // Hot white core
    if (p < 0.6) {
      const r3 = Math.max(1, Math.floor(r * 0.35));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - r3, cy - r3, r3 * 2, r3 * 2);
    }
  }

  drawFloatingScores(ctx, scores) {
    if (scores.length === 0) return;
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const fs of scores) {
      ctx.fillStyle = '#000000';
      ctx.fillText(fs.text, Math.round(fs.x) + 1, Math.round(fs.y) + 1);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(fs.text, Math.round(fs.x), Math.round(fs.y));
    }
  }

  drawGameOverBanner(ctx, y) {
    const ry = Math.round(y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(WORLD_SIZE / 2 - 46, ry - 4, 92, 26);

    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#7f1d1d';
    ctx.fillText('GAME', WORLD_SIZE / 2 + 1, ry - 1);
    ctx.fillText('OVER', WORLD_SIZE / 2 + 1, ry + 11);
    ctx.fillStyle = '#ef4444';
    ctx.fillText('GAME', WORLD_SIZE / 2, ry - 2);
    ctx.fillText('OVER', WORLD_SIZE / 2, ry + 10);
  }

  drawStageIntroCurtain(ctx, engine) {
    // Radar-style intro: dark fade with a sweeping scan band and sector title
    const total = 1.6;
    const elapsed = total - engine.introTimer;
    const fadeIn = Math.min(1, elapsed / 0.25);
    const fadeOut = Math.min(1, Math.max(0, (total - elapsed) / 0.3));
    const alpha = Math.min(fadeIn, fadeOut);

    ctx.fillStyle = `rgba(3, 7, 18, ${0.88 * alpha})`;
    ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

    const scanY = Math.round((elapsed / total) * WORLD_SIZE);
    ctx.fillStyle = `rgba(45, 212, 191, ${0.35 * alpha})`;
    ctx.fillRect(0, scanY, WORLD_SIZE, 2);

    if (alpha > 0.6) {
      const meta = engine.stageMeta();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5eead4';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(meta.custom ? 'CUSTOM' : `SECTOR ${String(engine.stage).padStart(2, '0')}`, WORLD_SIZE / 2, WORLD_SIZE / 2 - 6);
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#ccfbf1';
      ctx.fillText(meta.name.toUpperCase(), WORLD_SIZE / 2, WORLD_SIZE / 2 + 10);
    }
  }

}
