// Run with the same browser setup as tests/browser.mjs.
import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';
import { GAMES } from '../shared/catalogue.js';

await playtest(async ({ page, base, read, errors }) => {
  const url = new URL('../index.html',base).href;
  const home = async () => {
    await page.goto(url);
    await page.waitForSelector('#completed:not(:empty)');
  };
  const filter = name => page.locator('[data-filter="' + name + '"]');
  const game = name => page.locator('[data-game-id="' + name + '"]');
  const favorite = name => page.locator('article:has([data-game-id="' + name + '"]) .favorite');
  const visible = page.locator('article:visible');
  await home();
  for (const [group, count] of [['Arcade',3],['Logic',4],['Cards',2],['Word',4],['All',13]]) {
    await filter(group).tap();
    assert.equal(await visible.count(),count);
  }
  await favorite('freecell').tap();
  await favorite('prism-break').tap();
  assert.deepEqual(await read('launcher:favorites'), ['freecell','prism-break']);
  await home();
  await filter('Favorites').tap();
  assert.equal(await visible.count(),2);
  await favorite('freecell').tap();
  await page.tap('#random');
  await page.waitForURL('**/prism-break/index.html');
  await home();
  await filter('Favorites').tap();
  await favorite('prism-break').tap();
  assert.ok(await page.isVisible('.empty'));
  assert.ok(await page.isDisabled('#random'));
  await page.click('#show-all');
  assert.equal(await visible.count(),GAMES.length);
  console.log('Genre filters, stored favorites, empty state and filtered random launch passed');

  await page.click('#open-daily');
  assert.equal(await page.locator('#daily-chips a').count(),GAMES.length);
  for (const {id} of GAMES) {
    const selector = '#daily-chips a[href*="/' + id + '/"]';
    assert.ok((await page.getAttribute(selector, 'href')).endsWith('?daily'));
  }
  await page.keyboard.press('1');
  assert.equal(page.url(),url);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.id === 'open-daily');
  await page.click('#menu-mute-btn');
  await page.keyboard.press('p');
  assert.equal(page.url(),url);
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const { audio } = await import('./shared/audio.js');
    const play = audio.play.bind(audio);
    audio.play = (name, opts) => {
      if (name === 'menuLaunch') sessionStorage.launches = 1 + Number(sessionStorage.launches || 0);
      play(name, opts);
    };
  });
  await page.keyboard.press('7');
  await page.waitForURL('**/klondike/index.html');
  assert.equal(await page.evaluate(() => sessionStorage.launches), '1');
  console.log('Daily links, modal focus, shortcut isolation and single launch cue passed');

  await home();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await home();
  assert.ok(await game('switchyard').isVisible());
  await page.waitForFunction(() => [...document.images].every(image => image.naturalWidth));
  for (const [width,height] of [[320,568],[390,844],[568,320],[820,1024],[1440,900]]) {
    await page.setViewportSize({width,height});
    for (const large of [false,true]) {
      const layout = await page.evaluate(large => {
        document.documentElement.dataset.textSize = large ? 'larger' : 'normal';
        const cards = [...document.querySelectorAll('article')];
        return document.body.scrollWidth <= innerWidth && cards.every(a =>
          a.scrollWidth <= a.clientWidth + 1 && a.getBoundingClientRect().right <= innerWidth);
      },large);
      assert.ok(layout, 'Library overflow at ' + width + ', large ' + large);
    }
  }
  await page.click('#open-daily');
  await page.click('#daily-chips a[href*="five-guess"]');
  await page.waitForURL('**/five-guess/index.html?daily');
  await page.waitForSelector('#fg-board .fg-row');
  assert.deepEqual(errors, []);
  console.log('Offline artwork and daily play, 5 layouts at normal and larger type passed');
});
