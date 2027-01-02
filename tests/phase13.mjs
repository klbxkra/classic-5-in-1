import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';
import { lastHit, lastMiss } from './prism-pilot.mjs';

await playtest(async ({page,visit,base,read,errors})=>{
  const id='prism-break';
  const current=id+':current';
  const phase=value=>page.waitForSelector('main[data-phase="'+value+'"]');
  const home=()=>page.goto(new URL('../index.html',base).href);
  const replace=async(key,state)=>{
    await page.evaluate(([key,state])=>{
      const k='classic5in1:'+key;
      localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),state}));
    },[key,state]);
    await page.reload();
    await phase('paused');
  };
  await home();
  await page.waitForSelector('[data-game-id="prism-break"]');
  await page.keyboard.press('p');
  await phase('ready');
  const box=await page.locator('#court').boundingBox();
  const session=await page.context().newCDPSession(page);
  const touch=(type,x)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[
    {x:box.x+box.width*x,y:box.y+box.height*.65}
  ]});
  await touch('touchStart',.45);
  await phase('playing');
  await page.evaluate(()=>{
    const canvas=document.querySelector('#court');
    // Time from a real browser touch move to a visible paddle at the new position.
    window.travel=new Promise(resolve=>{
      canvas.addEventListener('pointermove',()=>{
        const start=performance.now();
        const sample=()=>{
          const x=Math.floor(.784*canvas.width),y=Math.floor(486/540*canvas.height);
          const rgb=canvas.getContext('2d').getImageData(x,y,1,1).data;
          if (rgb[1]>150 && rgb[2]>160) resolve(performance.now()-start);
          else if (performance.now()-start>700) resolve(-1);
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      },{once:true});
    });
  });
  await touch('touchMove',.75);
  const latency=await page.evaluate(()=>Promise.race([window.travel,new Promise(r=>setTimeout(()=>r(-1),1000))]));
  await touch('touchEnd');
  assert.ok(latency>=0,'paddle visibly follows drag');
  await page.keyboard.press('p');
  await phase('paused');
  const moved=(await read(current)).state;
  assert.ok(Math.abs(moved.paddle-324)<2);
  assert.ok(moved.ticks>0);
  await page.reload();
  await phase('paused');
  assert.deepEqual((await read(current)).state,moved);
  await page.click('#action');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(150);
  await page.keyboard.up('ArrowLeft');
  await page.click('[aria-label="How to Play"]');
  await page.waitForSelector('[data-shell-help].is-open');
  await phase('paused');
  await page.keyboard.press('Escape');
  const pause=(await read(current)).state;
  assert.ok(pause.paddle<moved.paddle);
  await page.click('#choose');
  await page.click('[data-arena="9"]');
  assert.equal(await page.innerText('#arena'),'Event horizon');
  await page.click('#action');
  await page.waitForFunction(()=>document.querySelector('#score').textContent!=='0');
  await page.click('#choose');
  await page.click('#return');
  await phase('paused');
  assert.deepEqual((await read(current)).state,pause);
  assert.equal(await read('stats:'+id),null);
  await home();
  await page.click('#continue a[href*="prism-break"]');
  await phase('paused');
  page.once('dialog',d=>d.dismiss());
  await page.click('#restart');
  assert.deepEqual((await read(current)).state,pause);
  console.log('Touch, keyboard, pause, practice isolation and resume passed. Touch-to-canvas sample:',Math.round(latency),'ms');

  await visit(id,'?daily');
  await page.click('#action');
  await page.keyboard.press('p');
  await phase('paused');
  const daily=(await read(id+':daily')).state;
  const dailyFinish=lastHit({mode:'daily',seed:daily.seed},2);
  await replace(id+':daily',dailyFinish);
  await page.click('#action');
  await phase('won');
  await page.click('.daily-free');
  await phase('paused');
  assert.deepEqual((await read(current)).state,pause);
  assert.equal((await read('daily:'+id)).played,1);
  assert.equal((await read('stats:'+id)).highScore,0);
  await visit(id,'?daily');
  await page.waitForSelector('.daily-backdrop.is-open');
  await page.keyboard.press('Escape');
  assert.equal((await read('daily:'+id)).played,1);
  await page.click('#choose');
  await page.uncheck('#multi');
  page.once('dialog',d=>d.accept());
  await page.click('#fresh');
  await phase('ready');
  assert.equal((await read(current)).state.multi,false);
  await replace(current,lastHit({multi:false},0));
  await page.click('#action');
  await phase('cleared');
  await page.reload();
  await phase('cleared');
  await page.click('#action');
  await phase('ready');
  assert.equal(await page.innerText('#arena'),'Twin peaks');
  await replace(current,lastHit({multi:false},9));
  await page.click('#action');
  await phase('won');
  const stats=await read('stats:'+id);
  assert.equal(stats.gamesWon,2);
  assert.equal(stats.extra.furthest,10);
  assert.equal(stats.extra.soloBest,stats.highScore);
  assert.ok(stats.highScore>25000);
  await page.reload();
  await phase('ready');
  assert.deepEqual(await read('stats:'+id),stats);
  await replace(current,lastMiss());
  await page.click('#action');
  await phase('lost');
  assert.equal((await read('stats:'+id)).gamesPlayed,3);
  await page.click('#action');
  await phase('ready');
  assert.equal(await page.innerText('#score'),'0');
  assert.equal((await read(current)).state.lives,3);
  assert.equal((await read('stats:'+id)).highScore,stats.highScore);
  console.log('Seeded daily, campaign records, arena transitions, loss and retry passed');

  await page.click('#choose');
  assert.equal(await page.locator('[data-arena]').count(),20);
  await page.check('#multi');
  await page.click('#overdrive');
  assert.equal(await page.innerText('#arena'),'Borealis');
  assert.equal((await read(current)).state.overdrive,true);
  assert.ok(await page.isVisible('#pierce'));
  await page.click('#choose');
  await page.click('[data-arena="19"]');
  assert.equal(await page.innerText('#arena'),'Supernova');
  await page.click('#choose');
  await page.click('#return');
  assert.equal(await page.innerText('#arena'),'Borealis');
  await replace(current,lastHit({overdrive:true},9));
  await page.click('#action');
  await phase('won');
  const frontier=(await read('stats:'+id)).extra;
  assert.equal(frontier.overdriveFurthest,10);
  assert.ok(frontier.overdriveMultiBest>25000);
  assert.equal(frontier.soloBest,stats.extra.soloBest);
  await page.click('#action');
  assert.equal(await page.innerText('#arena'),'Borealis');
  console.log('Overdrive retry, separate records and all practice options passed');

  await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active),null,{timeout:45000});
  await page.context().setOffline(true);
  await visit(id);
  await phase('ready');
  for (const [width,height] of [[320,568],[568,320],[390,844],[844,390],[768,1024],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(w=>parseInt(document.documentElement.style.getPropertyValue('--app-width'))===w,width);
    for(const size of ['normal','larger']) {
      await page.evaluate(s=>{document.documentElement.dataset.textSize=s;},size);
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
      const outside=await page.evaluate(()=>[...document.querySelectorAll('main button,#court,.stats,#meter,#tip')].filter(el=>{
        const r=el.getBoundingClientRect();
        return !r.width || r.x<0 || r.right>innerWidth+1 || r.y<0 || r.bottom>innerHeight+1;
      }).map(el=>el.id||el.className));
      assert.deepEqual(outside,[],width+'×'+height+' '+size);
    }
  }
  await page.keyboard.press('Space');
  await phase('playing');
  await page.waitForFunction(()=>document.querySelector('#score').textContent!=='0');
  assert.deepEqual(errors,[]);
  console.log('Offline scoring, normal and large text at six viewport sizes passed');
});
