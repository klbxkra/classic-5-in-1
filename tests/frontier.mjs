import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';

await playtest(async ({ page, visit, read, errors }) => {
  const key = 'stats:iron-bastion';
  await visit('iron-bastion');
  async function resume(extra, expected) {
    await page.evaluate(([key,extra]) => {
      localStorage.setItem('classic5in1:' + key, JSON.stringify({extra}));
    }, [key,extra]);
    await page.reload();
    await page.waitForSelector('#btn-continue');
    assert.match(await page.textContent('#btn-continue'),new RegExp(expected+'$'));
  }
  await resume({ highestSector:20 },20);
  await resume({ highestSector:20, medals:{ 'team-normal-20':[] } },21);
  await resume({ highestSector:20, campaignClears:1 },21);
  await page.click('#btn-continue');
  assert.equal((await read(key)).extra.highestSector,21);
  console.log('Existing team and solo Titan wins unlock the Frontier');

  for (const [stage,type] of [[25,'sentinel'],[30,'tempest']]) {
    await resume({ highestSector:stage, campaignClears:1 }, stage);
    await page.evaluate(async () => {
      const { BastionEngine } = await import('./engine.js');
      const advance = BastionEngine.prototype.advance;
      BastionEngine.prototype.advance = function(dt,input) {
        window.battle = this;
        return advance.call(this,dt,input);
      };
    });
    await page.click('#btn-continue');
    await page.waitForFunction(() => window.battle?.phase === 'playing');
    // Skip to the last spawn. The engine and renderer handle the actual shots and tally.
    await page.evaluate(() => {
      const type = battle.enemyQueue.at(-1);
      battle.enemyQueue = [];
      battle.spawnEffects = [{type,x:0,y:0,timer:0}];
      battle.freezeTimer = 8;
      window.fire = () => {
        battle.bullets = [{owner:'player', x:6, y:14, dir:'up', speed:128, alive:true}];
        battle.updateBullets(1/120,[]);
      };
    });
    const hud = '#bc-status-badges';
    await page.waitForFunction(id => document.querySelector(id).textContent.includes('4 PLATES'),hud);
    assert.ok((await page.textContent(hud)).includes(type.toUpperCase()));
    await page.evaluate(() => window.fire());
    await page.waitForFunction(id => document.querySelector(id).textContent.includes('3 PLATES'),hud);
    await page.evaluate(() => {
      for (let i=0; i<20 && battle.enemies.length; i++) window.fire();
    });
    await page.waitForSelector('#overlay-clear:not(.hidden)');
    assert.ok((await page.textContent('#tally-boss')).includes(type.toUpperCase()));
    const stats = (await read(key)).extra;
    assert.equal(stats.frontierClears, Number(stage===30));
    assert.equal(stats.campaignClears,1);
    await page.click('#btn-next-stage');
    assert.equal(await page.evaluate(() => battle.stage),stage===30 ? 1 : stage+1);
  }
  assert.deepEqual(errors,[]);
  console.log('Frontier boss rendering, armor counters, tally, next sector and campaign wrap passed');
});
