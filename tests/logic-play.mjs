import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';
import { lessons } from '../games/sudoku/engine.js';

await playtest(async ({page,visit,read,errors}) => {
  await page.setViewportSize({width:320,height:640});
  await visit('minesweeper');
  await page.setViewportSize({width:568,height:320});
  assert.ok(await page.evaluate(()=>document.getElementById('ms-zoom-in').getBoundingClientRect().bottom<=innerHeight));
  await page.setViewportSize({width:320,height:640});
  await page.tap('#ms-stats-btn');
  for (const i of [0,1]) await page.locator('#ms-strip button').nth(i).tap();
  await page.tap('#ms-check');
  assert.match(await page.textContent('#ms-feedback'), /Clue/);
  for (const i of [0,1,2,4]) await page.locator('#ms-strip button').nth(i).tap();
  await page.tap('#ms-check');
  assert.equal((await read('minesweeper:drills'))[0], true);
  await page.tap('#ms-next');
  assert.equal(await page.inputValue('#ms-drill'), '1');
  await page.selectOption('#ms-drill','23');
  assert.equal(await page.locator('#ms-strip button').count(),8);
  await page.reload();
  await page.tap('#ms-stats-btn');
  assert.equal(await page.inputValue('#ms-drill'), '1');

  await visit('sudoku');
  await page.tap('#sd-options');
  for (const index of [0,8,12,19,27,35]) {
    await page.selectOption('#sd-lessons select', String(index));
    const { choices, answer } = lessons[index];
    await page.locator('#sd-answers button').nth(choices.indexOf(answer)).tap();
    assert.match(await page.textContent('#sd-lessons [role=status]'), /Correct/);
    assert.equal((await read('sudoku:lessons'))[index], true);
  }
  await page.tap('#sd-next-lesson');
  assert.equal(await page.inputValue('#sd-lessons select'), '0');

  await visit('pixel-picnic');
  await page.tap('#album');
  assert.equal(await page.locator('#list button').count(),30);
  await page.locator('#list button').last().tap();
  await page.tap('#hint');
  assert.equal(await page.locator('#grid .hint').count(),1);
  assert.equal((await read('pixel-picnic:current')).moves,0);
  await visit('pixel-picnic', '?daily=1');
  assert.equal(await page.isVisible('#hint'),false);

  await visit('switchyard');
  await page.tap('#rooms');
  await page.tap('[data-room="39"]');
  await page.tap('#hint');
  await page.waitForSelector('.target');
  assert.deepEqual(errors,[]);
  console.log('Mobile drills, saved progress, album, daily isolation and room 40 passed');
});
