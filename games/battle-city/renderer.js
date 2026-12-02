// Battle City (Tank 1990) - Crisp 60 FPS Procedural Pixel-Art Canvas Renderer
// Renders the 208x208 logical NES battlefield at 2x integer scale (416x416).

import {
  TILE_BRICK,
  TILE_STEEL,
  TILE_WATER,
  TILE_FOREST,
  TILE_ICE,
  TILE_EAGLE,
  TILE_EAGLE_DEAD,
  SUB_GRID_SIZE,
  SUB_SIZE,
  TILE_SIZE,
  WORLD_SIZE,
  TANK_SIZE,
  BULLET_SIZE,
} from './engine.js';
import { getStageMeta } from './maps.js';

export const RENDER_SCALE = 2;
export const CANVAS_SIZE = WORLD_SIZE * RENDER_SCALE; // 416x416

export class BattleCityRenderer {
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

    // 1. Pitch-black NES battlefield backdrop
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

    // 2. Ground terrain (Ice, Water, Brick, Steel)
    this.drawGroundTerrain(ctx, engine);

    // 3. Base Eagle
    this.drawBaseEagle(ctx, engine.baseDestroyed, engine.time);

    // 4. Spawn Twinkles
    for (const sp of engine.spawnEffects) {
      this.drawSpawnEffect(ctx, sp);
    }

    // 5. Player Tank
    if (engine.player && engine.player.alive) {
      this.drawPlayerTank(ctx, engine.player, engine.time);
    }

    // 6. Enemy Tanks
    for (const enemy of engine.enemies) {
      this.drawEnemyTank(ctx, enemy, engine.time, engine.freezeTimer > 0);
    }

    // 7. Bullets
    for (const bullet of engine.bullets) {
      this.drawBullet(ctx, bullet);
    }

    // 8. Forest canopy OVER tanks and bullets (authentic Battle City cover!)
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

    // 13. Classic NES gray Stage Intro curtain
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
        if (tile === 0 || tile === TILE_FOREST || tile === TILE_EAGLE || tile === TILE_EAGLE_DEAD) {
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
        }
      }
    }
  }

  drawBrickSubTile(ctx, x, y, sx, sy) {
    // Terracotta brick base
    ctx.fillStyle = '#b44820';
    ctx.fillRect(x, y, 8, 8);

    // Highlight top edges of two brick courses
    ctx.fillStyle = '#d96b32';
    ctx.fillRect(x, y, 8, 1);
    ctx.fillRect(x, y + 4, 8, 1);

    // Dark mortar lines (staggered like classic NES bricks)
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
    // Bright inner square (iconic NES steel tile look)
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

  drawBaseEagle(ctx, destroyed, time) {
    const x = 6 * TILE_SIZE;
    const y = 12 * TILE_SIZE;

    if (destroyed) {
      // Destroyed Base rubble + white surrender flag / cracked stone
      ctx.fillStyle = '#27272a';
      ctx.fillRect(x + 1, y + 1, 14, 14);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(x + 2, y + 9, 12, 5);
      ctx.fillRect(x + 4, y + 6, 8, 4);
      // Cracks & embers
      ctx.fillStyle = '#ef4444';
      const ember = Math.floor(time * 6) % 2 === 0;
      ctx.fillRect(x + 5, y + 8, 2, 2);
      if (ember) {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(x + 9, y + 10, 2, 2);
      }
      // Broken diagonal X
      ctx.fillStyle = '#a1a1aa';
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(x + 4 + i, y + 4 + i, 1, 1);
        ctx.fillRect(x + 11 - i, y + 4 + i, 1, 1);
      }
      return;
    }

    // Classic NES Phoenix / Eagle Emblem (16x16)
    ctx.fillStyle = '#18181b';
    ctx.fillRect(x, y, 16, 16);

    // Wings (metallic silver-gold)
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x + 1, y + 3, 4, 8);
    ctx.fillRect(x + 11, y + 3, 4, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 2, y + 5, 3, 7);
    ctx.fillRect(x + 11, y + 5, 3, 7);
    // Feather notches
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 1, y + 5, 2, 1);
    ctx.fillRect(x + 1, y + 8, 2, 1);
    ctx.fillRect(x + 13, y + 5, 2, 1);
    ctx.fillRect(x + 13, y + 8, 2, 1);

    // Center shield body
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x + 5, y + 4, 6, 9);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x + 6, y + 5, 4, 6);

    // Eagle head & crown
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 6, y + 1, 4, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + 9, y + 2, 2, 1); // beak
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 7, y + 2, 1, 1); // eye

    // Tail feathers
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x + 5, y + 13, 6, 2);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 6, y + 14, 4, 1);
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
    if (variant === 'armor' || variant === 'tier4') {
      ctx.fillStyle = palette.light;
      ctx.fillRect(5, 5, 6, 7);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(6, 6, 4, 5);
    } else if (variant === 'fast') {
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
    const barrelLen = variant === 'power' || variant === 'tier2' || variant === 'tier3' || variant === 'tier4' ? 7 : 6;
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
    const palette = {
      light: '#fde047',
      mid: '#eab308',
      dark: '#a16207',
      tread: '#fef08a',
      accent: player.tier >= 4 ? '#f97316' : '#ca8a04',
    };
    const variant = `tier${player.tier}`;
    this.drawTankSprite(ctx, player.x, player.y, player.dir, palette, player.treadFrame, variant);

    // Invulnerability Shield Ring
    if (player.shieldTimer > 0) {
      const pulse = Math.floor(time * 14) % 2 === 0;
      ctx.strokeStyle = pulse ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 1;
      const sx = Math.round(player.x) + 0.5;
      const sy = Math.round(player.y) + 0.5;
      ctx.strokeRect(sx, sy, TANK_SIZE - 1, TANK_SIZE - 1);
      if (pulse) {
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(Math.round(player.x) - 1, Math.round(player.y) + 7, 1, 2);
        ctx.fillRect(Math.round(player.x) + TANK_SIZE, Math.round(player.y) + 7, 1, 2);
      }
    }
  }

  drawEnemyTank(ctx, enemy, time, isFrozen) {
    const redFlash = enemy.isBonus && Math.floor(time * 8) % 2 === 0;
    let palette;

    if (redFlash) {
      palette = {
        light: '#fca5a5',
        mid: '#ef4444',
        dark: '#991b1b',
        tread: '#fecaca',
        accent: '#dc2626',
      };
    } else if (enemy.type === 'armor') {
      // Classic NES Armor tank palette shifts with remaining HP (4 -> 3 -> 2 -> 1)
      const shimmer = Math.floor(time * 10) % 2 === 0;
      if (enemy.hp >= 4) {
        palette = shimmer
          ? { light: '#86efac', mid: '#22c55e', dark: '#166534', tread: '#bbf7d0', accent: '#eab308' }
          : { light: '#fde047', mid: '#ca8a04', dark: '#713f12', tread: '#fef08a', accent: '#22c55e' };
      } else if (enemy.hp === 3) {
        palette = { light: '#fde047', mid: '#eab308', dark: '#854d0e', tread: '#fef08a', accent: '#a16207' };
      } else if (enemy.hp === 2) {
        palette = { light: '#bbf7d0', mid: '#4ade80', dark: '#15803d', tread: '#dcfce7', accent: '#16a34a' };
      } else {
        palette = { light: '#f8fafc', mid: '#cbd5e1', dark: '#475569', tread: '#ffffff', accent: '#94a3b8' };
      }
    } else if (enemy.type === 'fast') {
      palette = {
        light: '#e0f2fe',
        mid: '#7dd3fc',
        dark: '#0369a1',
        tread: '#f0f9ff',
        accent: '#0284c7',
      };
    } else if (enemy.type === 'power') {
      palette = {
        light: '#fed7aa',
        mid: '#fb923c',
        dark: '#9a3412',
        tread: '#ffedd5',
        accent: '#ea580c',
      };
    } else {
      // Basic silver enemy
      palette = {
        light: '#f1f5f9',
        mid: '#94a3b8',
        dark: '#334155',
        tread: '#e2e8f0',
        accent: '#64748b',
      };
    }

    this.drawTankSprite(ctx, enemy.x, enemy.y, enemy.dir, palette, enemy.treadFrame, enemy.type);

    // Subtle frost indicator when Clock power-up is active
    if (isFrozen) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(enemy.x) + 0.5, Math.round(enemy.y) + 0.5, TANK_SIZE - 1, TANK_SIZE - 1);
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
    const r = frame === 0 ? 2 : frame === 1 ? 5 : frame === 2 ? 7 : 4;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - r, cy - 1, r * 2, 2);
    ctx.fillRect(cx - 1, cy - r, 2, r * 2);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(cx - Math.floor(r / 2), cy - Math.floor(r / 2), r, r);
  }

  drawPowerUp(ctx, pu, time) {
    // Classic NES flashing power-up (faster blink when about to despawn)
    const blinkRate = pu.timer < 3.0 ? 12 : 5;
    if (Math.floor(time * blinkRate) % 2 === 1) return;

    const x = Math.round(pu.x);
    const y = Math.round(pu.y);

    // Retro dark beveled tile frame
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, y, 16, 16);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x + 1, y + 1, 14, 1);
    ctx.fillRect(x + 1, y + 1, 1, 14);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 14, y + 1, 1, 14);
    ctx.fillRect(x + 1, y + 14, 14, 1);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 2, y + 2, 12, 12);

    // Distinct pixel-art icon for each of the 6 classic power-ups
    switch (pu.type) {
      case 'star':
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 7, y + 3, 2, 10);
        ctx.fillRect(x + 3, y + 7, 10, 2);
        ctx.fillRect(x + 5, y + 5, 6, 6);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(x + 7, y + 6, 2, 3);
        break;
      case 'helmet':
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 4, y + 5, 8, 6);
        ctx.fillRect(x + 5, y + 4, 6, 2);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(x + 5, y + 5, 3, 2);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(x + 3, y + 10, 10, 2);
        break;
      case 'shovel':
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 5, y + 8, 6, 5);
        ctx.fillRect(x + 6, y + 12, 4, 1);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x + 7, y + 3, 2, 6);
        ctx.fillRect(x + 5, y + 3, 6, 1);
        break;
      case 'clock':
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + 4, y + 4, 8, 8);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x + 6, y + 2, 4, 2);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 5, y + 5, 6, 6);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 7, y + 6, 1, 3);
        ctx.fillRect(x + 7, y + 8, 3, 1);
        break;
      case 'grenade':
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x + 5, y + 6, 6, 7);
        ctx.fillRect(x + 4, y + 7, 8, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 7, y + 3, 2, 3);
        ctx.fillRect(x + 9, y + 3, 2, 2);
        ctx.fillStyle = '#fecaca';
        ctx.fillRect(x + 6, y + 7, 2, 2);
        break;
      case 'tank':
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 4, y + 6, 8, 7);
        ctx.fillRect(x + 7, y + 3, 2, 4);
        ctx.fillStyle = '#a16207';
        ctx.fillRect(x + 3, y + 6, 2, 7);
        ctx.fillRect(x + 11, y + 6, 2, 7);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x + 6, y + 7, 4, 4);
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
    const total = 1.6;
    const elapsed = total - engine.introTimer;
    let curtainProgress;
    if (elapsed < 0.35) {
      curtainProgress = elapsed / 0.35; // closing
    } else if (elapsed < 1.25) {
      curtainProgress = 1; // hold closed showing stage title
    } else {
      curtainProgress = Math.max(0, 1 - (elapsed - 1.25) / 0.35); // opening
    }

    const halfH = Math.ceil((WORLD_SIZE / 2) * curtainProgress);
    ctx.fillStyle = '#737373';
    ctx.fillRect(0, 0, WORLD_SIZE, halfH);
    ctx.fillRect(0, WORLD_SIZE - halfH, WORLD_SIZE, halfH);

    if (curtainProgress >= 0.95) {
      const stageStr = `STAGE ${String(engine.stage).padStart(2, '0')}`;
      const meta = getStageMeta(engine.stage);
      ctx.fillStyle = '#09090b';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stageStr, WORLD_SIZE / 2, WORLD_SIZE / 2 - 6);

      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#18181b';
      ctx.fillText(meta.name.toUpperCase(), WORLD_SIZE / 2, WORLD_SIZE / 2 + 10);
    }
  }
}
