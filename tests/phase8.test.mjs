import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyRng } from '../shared/daily.js';
import { BastionEngine, ENEMY_SPECS, STAGES } from '../games/iron-bastion/engine.js';
import { TILE_STEEL, TILE_BRICK, TILE_WATER, BASE_FORTRESS_CELLS } from '../games/iron-bastion/maps.js';
import { blockedPads } from '../games/iron-bastion/tactics.js';

function battle(stage = 1, coop = false) {
  const engine = new BastionEngine({ rng: dailyRng('iron-bastion:events', '2026-12-21') });
  engine.startGame(stage, { skipIntro: true, coop });
  return engine;
}

test('daily input replay is independent of render frequency, including drops and destruction', () => {
  function replay(hz) {
    const g = battle(15);
    const trace = [];
    for (let second = 0; second < 24; second++) {
      if (second === 2) g.spawnPowerUp();
      const input = { dir: ['up','left','down','right'][second % 4], fire: true };
      for (let i = 0; i < hz; i++) g.advance(1 / hz, input);
      trace.push(structuredClone([g.getSnapshot(), g.player, g.enemies, g.grid, g.bullets, g.powerUps]));
    }
    assert.ok(trace[2][2].length);
    return trace;
  }
  const baseline = replay(60);
  assert.deepEqual(replay(30), baseline);
  assert.deepEqual(replay(120), baseline);
});

test('campaign keeps co-op pads clear and handles a shared last tank', () => {
  for (let stage = 1; stage <= STAGES.length; stage++) {
    const g = battle(stage, true);
    assert.equal(g.tankOverlapsTerrain(g.player2.x, g.player2.y), false);
    assert.equal(g.canTankOccupy(g.player2.x, g.player2.y, g.player.id), false);
  }
  const g = battle(1, true);
  g.grid.fill(0);
  g.advance(0.05, {dir:'left',fire:true,p2:{dir:'right',fire:true}});
  assert.ok(g.player.x < 64 && g.player2.x > 128);
  assert.equal(g.bullets.length, 2);
  g.spawnPowerUp('upgrade', g.player2);
  g.step(0.01);
  assert.deepEqual([g.player.tier, g.player2.tier], [2,2]);
  g.player2.shieldTimer = 0;
  const shot = { x:g.player2.x, y:194, dir:'right', alive:true, speed:128 };
  g.bullets = [{...shot,owner:'player'}];
  g.updateBullets(0.01, []);
  assert.ok(g.player2.alive);
  g.lives = 2;
  g.bullets = [{...shot,owner:'enemy'}];
  g.updateBullets(0.01, []);
  assert.equal(g.player2.alive, false);
  assert.equal(g.player.tier, 1);
  g.updatePlayer(1.5, {}, [], g.player2);
  assert.equal(g.player2.alive, false);
  g.applyPowerUp('life', []);
  g.step(0.01);
  assert.ok(g.player2.alive && g.player2.shieldTimer > 0);
  g.restartStage();
  assert.equal(g.score, 0);
  assert.equal(g.lives, 4);
  g.startGame(1);
  assert.equal(g.player2, null);
});

test('enemy routes respect steel and water, cut brick and track a moving player', () => {
  const g = battle();
  g.grid.fill(0);
  const tank = {x:96,y:64};
  g.player.x = 32;
  g.player.y = 64;
  assert.equal(g.planAttack({...tank,type:'gunner'}), 'left');
  g.player.x = 160;
  assert.equal(g.planAttack({...tank,type:'gunner'}), 'right');
  assert.equal(g.planAttack({...tank,type:'raider'}), 'down');
  g.setSubTile(12,10,TILE_BRICK);
  assert.equal(g.planAttack({...tank,type:'heavy'}), 'down');
  assert.notEqual(g.planAttack({...tank,type:'raider'}), 'down');
  for (const tile of [TILE_STEEL,TILE_WATER,TILE_BRICK]) {
    for (let x=0; x<26; x++) g.setSubTile(x,10,tile);
    assert.deepEqual(blockedPads(g.grid),tile === TILE_BRICK ? [] : [0,6,12]);
  }
});

test('shells cannot tunnel, and one shell cancels only one opposing shot', () => {
  const g = battle();
  g.grid.fill(0);
  const enemy = { x:64, y:80, dir:'left', speed:192, owner:'enemy', alive:true };
  g.bullets = [{...enemy,x:54,owner:'player',dir:'right'}, enemy, {...enemy}];
  g.updateBullets(0.05, []);
  assert.equal(g.bullets.length, 1);
  assert.equal(g.bullets[0].owner, 'enemy');
  g.player.x = 47;
  g.player.y = 64;
  g.player.dir = 'right';
  g.setSubTile(5,7,TILE_STEEL);
  g.setSubTile(8,7,TILE_STEEL);
  assert.equal(g.moveTank(g.player, 'up', 52, 1/120),true);
  assert.equal(g.player.x,48);
});

test('defence medals depend on actual damage and survive neither a lost tank nor a slow clear', () => {
  const g = battle();
  assert.deepEqual(g.medals(), []);
  g.phase = 'stage_clear';
  assert.deepEqual(g.medals(), ['Cover','Survival','Speed']);
  const [x,y] = BASE_FORTRESS_CELLS[1];
  g.handleBulletTerrainHit({x:x*8,y:y*8,alive:true,dir:'down'},[]);
  assert.deepEqual(g.medals(), ['Survival','Speed']);
  g.killPlayer([]);
  g.stageSeconds = 76;
  assert.deepEqual(g.medals(), []);
});

test('boss waves end in steel-piercing Siege, double-shot Viper and Titan', () => {
  for (const [stage,type] of [[10,'siege'],[15,'viper'],[20,'titan']]) {
    const g = battle(stage);
    assert.equal(g.enemyQueue.at(-1), type);
    assert.equal(ENEMY_SPECS[type].boss,true);
    g.spawnEffects = [{type, x:0,y:0,timer:0}];
    g.updateEnemySpawning(0.01);
    g.enemies[0].fireTimer = 0;
    g.updateEnemies(0.01,[]);
    assert.equal(g.bullets[0].steelPiercing, type === 'siege');
    if (type === 'viper') {
      for (let i=0; i<25; i++) g.updateEnemies(1/120,[]);
      assert.equal(g.bullets.length,2);
    }
  }
});
