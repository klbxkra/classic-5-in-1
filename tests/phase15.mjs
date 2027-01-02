import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';
import { preview, movesFor } from '../games/emberwild/battle.js';

await playtest(async ({page,visit,read,base,errors})=>{
  const current=()=>read('emberwild:current');
  const daily=()=>read('emberwild:daily');
  const home=new URL('../index.html',base).href;
  const tap=id=>page.tap('#'+id);
  const key=name=>page.keyboard.press(name);
  const shot=async name=>{
    if (process.env.QA_SHOTS) await page.screenshot({path:'_downloads/qa/ew-'+name+'.png'});
  };
  const sizes=async name=>{
    for (const [width,height] of [[320,568],[568,320],[390,844],[844,390],[768,1024],[1280,800]]) {
      await page.setViewportSize({width,height});
      for (const size of ['larger','normal']) {
        const bounds=await page.evaluate(async size=>{
          document.documentElement.dataset.textSize=size;
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
          const r=document.querySelector('main section:not([hidden])').getBoundingClientRect();
          const buttons=[...document.querySelectorAll('main button')].filter(b=>b.offsetWidth);
          return [r.right-innerWidth,r.bottom-innerHeight, ...buttons.map(b=>b.scrollWidth-b.clientWidth)];
        },size);
        assert.ok(Math.max(...bounds)<3,name+' '+[width,height,size]+' overflow '+bounds);
      }
    }
    await page.setViewportSize({width:390,height:844});
    await shot(name);
  };
  await page.goto(home);
  await page.waitForSelector('[data-game-id="emberwild"]');
  await key('e');
  await page.waitForURL('**/emberwild/index.html');
  await page.waitForSelector('#begin');
  await sizes('intro');
  await page.locator('#starters button').nth(2).tap();
  await tap('begin');
  assert.equal((await current()).party[0].id,6);
  await sizes('field');
  await tap('guide');
  assert.equal(await page.locator('.entry button').count(),18);
  await key('Escape');
  await tap('party');
  await page.click('#content summary');
  assert.match(await page.innerText('#content'),/spark/);
  await key('Escape');
  await page.tap('[data-dir=right]');
  assert.equal((await current()).world.steps,1);
  await key('ArrowLeft');
  assert.equal((await current()).world.steps,2);
  await tap('journal');
  await shot('journal');
  await page.tap('#content button');
  await page.waitForSelector('#fight');
  await sizes('battle');
  await tap('intent');
  assert.match(await page.innerText('#title'),/forecast/);
  await key('Escape');
  await key('1');
  const before=await current();
  assert.equal(before.battle.turn,1);
  await page.reload();
  assert.deepEqual(await current(),before);

  const finish=async readState=>{
    for (let i=0;i<40;i++) {
      const s=await readState(),b=s.battle;
      if (!b) return s.report;
      const ally=s.party[b.active],foe=b.enemies[b.foe];
      const attack=movesFor(ally).map((move,index)=>({index,
        dmg:move.cost<=ally.spark ? preview(ally,foe,move) : 0})).sort((a,b)=>b.dmg-a.dmg)[0];
      if (ally.hp<=preview(foe,ally,movesFor(foe)[b.intent]) && attack.dmg<foe.hp && s.tonics) await tap('heal');
      else await page.tap('[data-move="'+attack.index+'"]');
    }
    assert.fail('Battle failed to finish');
  };
  assert.equal((await finish(current)).status,'won');
  await page.reload();
  assert.equal((await read('stats:emberwild')).gamesWon,1);
  await shot('result');
  await tap('continue');
  await tap('journal');
  await page.tap('#content button');
  await page.waitForFunction(()=>document.querySelector('#place').textContent==='Whistlewood');
  // Whistlewood starts next to three brush tiles. Hunt by walking on the map.
  await tap('party');
  const heal=page.locator('#content button:enabled').filter({hasText:'Tonic'});
  if (await heal.count()) await heal.first().tap();
  await key('Escape');
  const map=await page.locator('#world').boundingBox();
  await page.touchscreen.tap(map.x+map.width*(11.5/17),map.y+map.height/2);
  await page.waitForSelector('#catch');
  await shot('wild');
  await key('2');
  await key('2');
  for (let attempt=0;attempt<5 && (await current()).battle;attempt++) await tap('catch');
  assert.equal((await current()).report.status,'caught');
  await tap('continue');
  const campaign=await current();
  assert.equal(campaign.party.length,2);
  assert.equal((await read('stats:emberwild')).extra.catches,1);
  console.log('Starter choice, tap and keyboard movement, party, guide, map and first rival clear passed');
  await visit('emberwild','?daily');
  await key('1');
  const trial=await daily();
  assert.equal(trial.battle.turn,1);
  assert.equal(await page.isVisible('#catch'),false);
  await page.reload();
  assert.deepEqual((await daily()).battle,trial.battle);
  await tap('swap');
  await page.tap('#content button:enabled');
  assert.equal((await daily()).battle.active,1);
  const report=await finish(daily);
  await page.waitForSelector('.daily-backdrop.is-open');
  assert.equal((await read('daily:emberwild')).won,Number(report.won));
  assert.deepEqual(await current(),campaign);
  await page.reload();
  await page.click('.daily-free');
  await page.waitForSelector('#field');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.goto(home);
  await page.tap('#continue a[href*="emberwild"]');
  await page.waitForSelector('#field');
  assert.deepEqual(await current(),campaign);
  await page.reload();
  assert.equal(await page.innerText('#place'),'Whistlewood');
  assert.deepEqual(errors,[]);
  console.log('Seeded daily battle, switching, result isolation, offline saves and launcher resume passed');
});
