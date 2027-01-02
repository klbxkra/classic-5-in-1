// Browser checks for the shared mixer, focus, game effects and word progression.
import assert from 'node:assert/strict';
import { GAMES } from '../shared/catalogue.js';
import { playtest } from './driver.mjs';

await playtest(async ({ page, visit, read, errors }) => {
  await visit('pixel-picnic');
  // Render the real synth into memory at a fixed sample rate. No output device needed.
  const peaks = await page.evaluate(async () => {
    const values = {};
    const original = window.AudioContext;
    try {
      window.AudioContext = class extends OfflineAudioContext {
        constructor() { super(1, 22050, 44100); }
      };
      for (const name of ['ink','cross','erase','line','step','crate','undo','redo','unflag',
        'wildCry','wildStrike','wildLight','prism','paddle','guard','phraseMiss','cardPick','tankShoot','brickHit']) {
        const { audio, getAudioGraph } = await import('../../shared/audio.js?render=' + name);
        const { ctx } = getAudioGraph();
        audio.play(name, { burst:true, docked:true, strikes:3 });
        const samples = (await ctx.startRendering()).getChannelData(0);
        values[name] = samples.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0);
      }
    } finally { window.AudioContext = original; }
    return values;
  });
  for (const [name, peak] of Object.entries(peaks)) assert.ok(peak > .002 && peak < 1, name + ' peak ' + peak);
  console.log(Object.keys(peaks).length, 'rendered effects, peak range', Math.min(...Object.values(peaks)), Math.max(...Object.values(peaks)));

  for (const { id } of GAMES) {
    await visit(id);
    const sound = page.locator('.shell-header [aria-label="Sound settings"]');
    await sound.click();
    await page.keyboard.press('Shift+Tab');
    assert.ok(await page.locator('.sound-pop-mute').evaluate(b => document.activeElement === b), id);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Effects volume', id);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Escape');
    assert.ok(await sound.evaluate(b => document.activeElement === b), id);
    await page.click('.shell-header [aria-label="How to Play"]');
    await page.waitForSelector('.is-open .play-tip');
    await page.keyboard.press('Escape');
  }
  const prefs = await read('settings');
  assert.equal(prefs.volume, .8);
  // Each game above moved the shared effects slider down one 5% step.
  const percent=Math.max(0,100-GAMES.length*5);
  assert.equal(prefs.sfxVolume, percent/100);
  await visit('switchyard');
  await page.click('.shell-header [aria-label="Settings"]');
  assert.equal(await page.inputValue('[data-set="sfxVolume"]'), String(percent));
  await page.keyboard.press('Escape');
  await page.click('.shell-header [aria-label="Sound settings"]');
  await page.click('.sound-pop-mute');
  await page.waitForFunction(async () => (await import('../../shared/audio.js')).getAudioGraph().master.gain.value < .001);
  await page.keyboard.press('ArrowRight');
  assert.equal((await read('settings')).muted, true);
  await page.click('.sound-pop-mute');
  await page.keyboard.press('Escape');
  await page.waitForFunction(async () => (await import('../../shared/audio.js')).getAudioGraph().master.gain.value > .7);
  const allocations = await page.evaluate(async () => {
    const { audio, getAudioGraph } = await import('../../shared/audio.js');
    const { ctx } = getAudioGraph();
    const original = ctx.createBuffer.bind(ctx);
    let n = 0;
    ctx.createBuffer = (...args) => { n++; return original(...args); };
    for (let i = 0; i < 100; i++) audio.unlock();
    ctx.createBuffer = original;
    return n;
  });
  assert.equal(allocations, 0);
  console.log('All headers, mixer focus, persisted effects volume, mute and repeated unlock passed');

  const monitor = () => page.evaluate(async () => {
    const { audio } = await import('../../shared/audio.js');
    const play = audio.play.bind(audio);
    window.cues = [];
    audio.play = (name, opts) => { window.cues.push(name); play(name, opts); };
  });
  const cues = () => page.evaluate(() => window.cues);
  await monitor();
  await page.tap('[data-tile="17"]');
  await page.tap('[data-tile="18"]');
  assert.ok((await cues()).includes('crate'));
  await visit('freecell','?deal=1');
  await monitor();
  await page.tap('[data-pile="0"] button:last-child');
  await page.tap('[data-pile="8"] button:last-child');
  await page.click('#undo');
  await page.click('#redo');
  assert.deepEqual(await cues(), ['cardPick','cardPlace','undo','redo']);
  await visit('pixel-picnic');
  await monitor();
  const first = page.locator('#grid button').first();
  await first.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('x');
  await page.keyboard.press('u');
  await page.keyboard.press('r');
  assert.deepEqual(await cues(), ['cross','undo','redo']);
  assert.match(await first.getAttribute('aria-label'), /crossed/);
  console.log('Switchyard, FreeCell and Pixel Picnic interaction cues passed');

  await visit('five-guess');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.type((await read('five-guess:current')).answer);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#fg-next');
    await page.click('#fg-next');
  }
  assert.equal(new Set(await read('five-guess:tour')).size, 3);
  await page.reload();
  await page.click('#fg-review');
  assert.match(await page.innerText('#fg-tour'), /Stage 2 of/);
  await visit('hangman');
  await page.selectOption('#hm-category', 'seaside');
  assert.match(await page.innerText('#hm-display-category'), /seaside/i);
  await page.evaluate(() => { Math.random = () => 0; });
  await page.selectOption('#hm-category','ladder');
  const animal = await page.evaluate(async () => (await import('./words.js')).WORD_BANK.animals.medium[0]);
  page.once('dialog', d => d.accept(animal));
  await page.click('#hm-bet');
  assert.equal((await read('stats:hangman')).extra.ladderStep, 1);
  await page.reload();
  await page.selectOption('#hm-category','ladder');
  assert.match(await page.innerText('#hm-display-category'), /countries/i);
  await visit('penguin-plunge');
  await page.selectOption('#categorySelect','Aurora');
  const phrases = await page.evaluate(async () => (await import('./engine.js')).episodes.Aurora);
  for (const [i, phrase] of phrases.entries()) {
    if (i === 2) await page.reload();
    await page.click('#solveBtn');
    await page.fill('#solveInput',phrase);
    await page.click('.solve-submit');
    if (i < 4) await page.click('#resultActionBtn');
  }
  await page.click('#resultActionBtn');
  await page.reload();
  assert.equal((await read('penguin-plunge:current')).episode, 'Harbor');
  assert.match(await page.textContent('option[value="Aurora"]'), /✓/);
  assert.deepEqual(errors, []);
  console.log('Word tour, saved category ladder and five-stage episode with mid-run reload passed');
});
