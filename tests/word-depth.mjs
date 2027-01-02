import { playtest } from './driver.mjs';
import assert from 'node:assert/strict';

await playtest(async ({page, visit, read, errors}) => {
  const type = word => page.keyboard.type(word);
  const enter = () => page.keyboard.press('Enter');
  const checkWidth = async () => assert.ok(await page.evaluate(
    () => document.documentElement.scrollWidth <= innerWidth + 1
  ), page.url());

  await visit('hangman');
  await page.selectOption('#hm-category', 'rescue');
  await type('qxs');
  assert.equal(await page.textContent('#hm-lives-text'), '4/6');
  await page.reload();
  await page.selectOption('#hm-category', 'rescue');
  assert.equal(await page.textContent('#hm-lives-text'), '4/6');
  await type('qled');
  await page.click('#hm-next-btn');
  assert.equal(await page.textContent('#hm-lives-text'), '5/6');
  await checkWidth();
  await page.selectOption('#hm-category', 'all');
  assert.ok(await page.isEnabled('#hm-new-word-btn'));

  await visit('word-twister');
  await page.click('#wt-trail');
  await checkWidth();
  for (const word of ['arcade', 'ace', 'card']) {
    await type(word);
    await enter();
  }
  await page.click('#bannerPrimaryBtn');
  assert.equal(await page.textContent('#modePill'), 'Trail 2/24');
  await page.reload();
  await page.click('#wt-trail');
  assert.equal(await page.textContent('#modePill'), 'Trail 2/24');

  await visit('penguin-plunge');
  await page.selectOption('#categorySelect', 'Bazaar');
  const a = '#keyboard [data-key="A"]';
  assert.ok(await page.isDisabled(a));
  await type('as');
  assert.equal(await page.textContent('#scoreValue'), '100');
  await page.click(a);
  assert.equal(await page.textContent('#scoreValue'), '0');
  await checkWidth();

  await visit('five-guess');
  await type('te');
  await page.click('#fg-review');
  await page.click('#fg-endgame');
  await type('brick');
  await enter();
  await page.click('#fg-next');
  assert.equal(await read('five-guess:endgames'), 1);
  await checkWidth();
  await page.click('#fg-new');
  assert.equal((await page.locator('.fg-tile').allTextContents()).join(''), 'TE');
  assert.deepEqual(errors, []);
  console.log('Four word modes passed');
});
