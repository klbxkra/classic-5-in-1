import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';
import { GAMES } from '../shared/catalogue.js';

await playtest(async ({page,visit,read,base,errors})=>{
  const home=()=>page.goto(new URL('../index.html',base).href);
  const tile=i=>page.locator('[data-tile="'+i+'"]');
  const choose=async i=>{
    await page.click('#rooms');
    await page.click('[data-room="'+i+'"]');
  };
  await home();
  await page.waitForSelector('[data-game-id="switchyard"]');
  await page.click('#menu-settings-btn');
  await page.waitForSelector('.settings-backdrop.is-open');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.evaluate(()=>document.activeElement.matches('.settings-backdrop a')));
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(()=>document.activeElement.id==='menu-settings-btn'));
  await page.keyboard.press('s');
  await page.waitForSelector('#yard .box');
  await tile(17).tap();
  await tile(18).tap();
  assert.equal(await page.innerText('#count'),'1');
  await page.click('#undo');
  await page.reload();
  await page.click('#redo');
  await page.click('#hint');
  await page.waitForSelector('.target');
  await page.locator('.target').tap();
  const stats=()=>read('stats:switchyard');
  assert.equal((await stats()).extra.stars,2);
  await page.reload();
  assert.equal((await stats()).gamesWon,1);
  await page.click('#retry');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal((await stats()).extra.stars,3);
  await page.click('#next');
  await tile(31).tap();
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.innerText('#count'),'1');
  const second=await read('switchyard:room:1');
  await choose(19);
  await page.click('#hint');
  await page.waitForSelector('.target');
  await page.locator('.target').tap();
  await choose(1);
  assert.equal(await page.innerText('#count'),'1');
  await home();
  await page.click('#continue a[href*="switchyard"]');
  await page.waitForSelector('#yard .box');
  assert.equal(await page.innerText('#name'),'Around the bend');
  assert.deepEqual((await read('switchyard:room:1')).actions,second.actions);
  await visit('switchyard','?daily');
  await page.evaluate(async ()=>{
    const {dispatch}=await import('./rooms.js');
    const {parse,solve}=await import('./engine.js');
    const n=Number(document.querySelector('#zone').textContent.split('#')[1]);
    for (const dir of solve(parse(dispatch(n).rows)).toUpperCase()) {
      document.querySelector('[data-dir="'+dir+'"]').click();
    }
  });
  await page.waitForSelector('.daily-backdrop.is-open');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.evaluate(()=>document.activeElement.matches('.daily-menu')));
  await page.click('.daily-free');
  await page.waitForFunction(()=>document.querySelector('#name').textContent==='Around the bend');
  assert.equal(await page.innerText('#count'),'1');
  assert.equal((await read('daily:switchyard')).won,1);
  assert.equal((await stats()).extra.stars,3);
  await visit('switchyard','?daily');
  await page.waitForSelector('.daily-backdrop.is-open');
  await page.keyboard.press('Escape');
  assert.equal((await read('daily:switchyard')).won,1);
  console.log('Switchyard touch, hints, replay, stars, room saves, daily isolation and resume passed');

  await home();
  await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active),null,{timeout:45000});
  await page.context().setOffline(true);
  const escaped=[];
  for (const game of GAMES) {
    await visit(game.id);
    const help=page.locator('[aria-label="How to Play"]');
    await help.click();
    await page.waitForSelector('[data-shell-help].is-open');
    await page.keyboard.press('Shift+Tab');
    if (!await page.evaluate(()=>!!document.activeElement.closest('[data-shell-help]'))) escaped.push(game.id);
    await page.keyboard.press('Escape');
    assert.ok(await help.evaluate(el=>document.activeElement===el),game.id+' focus return');
  }
  await visit('switchyard');
  await page.click('#hint');
  await page.waitForSelector('.target');
  await page.setViewportSize({width:568,height:320});
  await page.waitForFunction(()=>document.documentElement.dataset.layout==='short-landscape');
  await page.evaluate(()=>document.documentElement.dataset.textSize='larger');
  await page.waitForFunction(()=>{
    const h=document.querySelector('.shell-header').getBoundingClientRect().height;
    const room=parseInt(document.documentElement.style.getPropertyValue('--content-height'));
    return Math.abs(room+h-innerHeight)<1;
  });
  await choose(19);
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#yard,.actions button,.pad button')].every(el=>{
    const rect=el.getBoundingClientRect();
    return rect.top>=0 && rect.bottom<=innerHeight && rect.right<=innerWidth && rect.width>0;
  })));
  await visit('minesweeper');
  await page.click('#ms-mode-flag');
  await page.locator('#ms-viewport').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  const last=page.locator('.ms-cell').last();
  await last.tap();
  assert.match(await last.getAttribute('aria-label'),/flagged/);
  console.log('All games reopened offline and the offline hint worker returned a push');
  assert.deepEqual(escaped,[],'Focus escaped Help');
  assert.deepEqual(errors,[]);
});
