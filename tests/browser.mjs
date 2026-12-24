// Optional browser regressions. See TESTING.md for setup.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = resolve('.' + (url.pathname === '/' ? '/index.html' : url.pathname));
  const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' }[extname(file)];
  if (!file.startsWith(resolve('.') + sep) || !mime) return res.writeHead(404).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, {'content-type': mime}).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.TEST_PAGES ? 'https://klbxkra.github.io/classic-5-in-1/games/' : 'http://127.0.0.1:' + server.address().port + '/games/';
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', viewport: { width:390, height:844 } });
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  const read = key => page.evaluate(k => JSON.parse(localStorage.getItem('classic5in1:' + k)), key);
  const visit = async (id, query = '') => {
    await page.goto(base + id + '/index.html' + query);
    await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
  };

  for (const id of ['five-guess', 'sudoku']) {
    await visit(id);
    const key = id + ':current';
    if (id === 'five-guess') {
      await page.keyboard.type((await read(key)).answer === 'TRAIN' ? 'APPLE' : 'TRAIN');
      await page.keyboard.press('Enter');
    } else {
      for (let i=0; i<3; i++) await page.click('#sd-hint');
    }
    const before = await read(key);
    assert.equal(before.guesses?.length ?? before.hintsUsed, 1);
    await visit(id, '?daily');
    const { game } = await read(id + ':daily');
    if (id === 'five-guess') {
      await page.keyboard.type(game.answer);
      await page.keyboard.press('Enter');
    } else {
      for (const value of game.values) if (value === '0') {
        for (let i=0; i<3; i++) await page.keyboard.press('h');
      }
    }
    await page.click('.daily-free');
    await page.reload();
    const after = await read(key);
    for (const field of ['answer','guesses','hardMode','puzzle','values','notes','hintsUsed']) {
      assert.deepEqual(after[field], before[field], id + ' restored ' + field);
    }
    const totals = await read('stats:' + id);
    await visit(id, '?daily');
    await page.click('.daily-backdrop .shell-modal-close');
    assert.deepEqual(await read('stats:' + id), totals);
    console.log(id, 'daily return and record checks passed');
  }
  page.once('dialog', d => d.accept());
  await page.click('#sd-new');
  await page.click('#sd-auto');
  const notes = await read('sudoku:current');
  assert.ok(notes.notes.some(Boolean));
  let prompts = 0;
  page.once('dialog', d => { prompts++; d.dismiss(); });
  await page.click('#sd-new');
  assert.equal(prompts, 1);
  assert.deepEqual((await read('sudoku:current')).notes, notes.notes);
  await visit('minesweeper');
  await page.click('#ms-noguess-btn');
  // Force a proof failure without depending on device speed or a random board.
  await page.evaluate(async () => {
    const { MinesweeperEngine } = await import('./engine.js');
    const place = MinesweeperEngine.prototype.placeMines;
    MinesweeperEngine.prototype.placeMines = function (...args) {
      return this.noGuess ? false : place.apply(this, args);
    };
  });
  await page.locator('.ms-cell').nth(10).tap();
  await page.click('#ms-retry [value=retry]');
  await page.click('#ms-retry [value=standard]');
  await page.waitForFunction(() => document.querySelector('#ms-noguess-btn').textContent === 'Standard');
  assert.equal(await page.getAttribute('#ms-noguess-btn', 'aria-pressed'), 'false');
  console.log('Minesweeper verification timeout and standard opt-in passed');

  const stock = page.locator('#kl-stock');
  const waste = page.locator('.kl-card[aria-label$=", waste"]');
  const draw = async n => { for (let i = 0; i < n; i++) await stock.tap(); };
  await visit('klondike', '?challenge=116');
  await draw(24);
  await waste.tap();
  assert.equal(await page.textContent('#kl-count'), '24');
  await page.click('#kl-undo');
  await page.reload();
  await page.click('#kl-redo');
  await page.click('#kl-undo');
  await stock.tap();
  assert.equal(await page.textContent('#kl-count'), '24');
  await visit('klondike','?challenge=115');
  await draw(8);
  await waste.tap();
  assert.equal(await page.textContent('#kl-home'), '1/52');
  await draw(9);
  assert.equal((await read('klondike:challenge:115')).fan, 2);
  await visit('klondike','?challenge=165');
  await draw(25);
  assert.equal(await page.textContent('#kl-count'), 'Limit');
  await page.click('#kl-challenges');
  assert.equal(await page.locator('#kl-level-list .kl-level').count(),18);
  await page.click('[data-view=learn]');
  for (let i=0; i<3; i++) {
    await page.locator('#kl-lessons button').nth(i).click();
    await page.locator('.kl-choices button').last().click();
    assert.match(await page.textContent('#kl-practice [role=status]'), /Good move/);
  }
  await page.click('[data-view=extra]');
  await page.click('#kl-series');
  await draw(1);
  await page.reload();
  assert.equal(await page.textContent('#kl-count'),'21');
  await page.click('#kl-challenges');
  for (let i=0; i<5; i++) {
    if (i) {
      await page.click('#kl-series');
      await page.click('#kl-challenges');
    }
    page.once('dialog', d => d.accept());
    await page.click('#kl-bank');
    assert.equal((await read('klondike:series')).scores.length,i+1);
  }
  await page.fill('#kl-number','9931');
  await page.click('#kl-number-form button');
  await draw(1);
  await page.reload();
  assert.equal(await page.textContent('#kl-count'),'23');
  page.once('dialog', d => d.dismiss());
  await visit('klondike', '?deal=9876');
  assert.equal((await read('klondike:numbered')).seed,9931);
  assert.equal(await page.textContent('#kl-count'),'23');
  await page.click('#kl-hint');
  await page.waitForSelector('.is-target');
  console.log('Klondike campaign, recycling, practice, series and numbered deals passed');
  await visit('iron-bastion');
  await page.click('[data-diff=blitz]');
  await page.click('#btn-coop');
  assert.match(await page.textContent('#title-note'), /P2/);
  await page.evaluate(async () => {
    const { BastionEngine } = await import('./engine.js');
    const advance = BastionEngine.prototype.advance;
    BastionEngine.prototype.advance = function (dt, input) {
      window.battle = this;
      return advance.call(this, dt, input);
    };
  });
  await page.click('#btn-start');
  await page.waitForFunction(() => window.battle?.phase === 'playing');
  await page.keyboard.down('w');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => battle.player.y < 191 && battle.player2.y < 191);
  await page.keyboard.up('w');
  await page.keyboard.up('ArrowUp');
  await page.evaluate(() => {
    const pad = dir => ({
      connected: true, axes: [dir, 0],
      buttons: Array.from({length: 16}, (_, i) => ({ pressed: i === 0 })),
    });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad(-1), pad(1)] });
  });
  await page.waitForFunction(() => [battle.player, battle.player2].every((p,i) =>
    p.dir === ['left','right'][i] && p.fireCooldown > 0));
  await page.keyboard.press('p');
  await page.click('#btn-restart-stage');
  assert.equal(await page.evaluate(() => battle.score), 0);
  await page.waitForFunction(() => battle.phase === 'playing');
  await page.evaluate(() => {
    battle.enemyQueue = [];
    battle.spawnEffects = [];
    battle.enemies = [];
    battle.stageClearDelay = 0.01;
  });
  await page.waitForSelector('#overlay-clear:not(.hidden)');
  assert.match(await page.textContent('#clear-medals'), /Survival/);
  assert.equal((await read('stats:iron-bastion')).extra.medals['team-blitz-1'].length, 3);
  await visit('iron-bastion', '?daily');
  assert.equal(await page.isVisible('#btn-coop'), false);
  await page.goto(base + 'iron-bastion/editor.html');
  await page.waitForSelector('#ed-route:not(:empty)');
  const code = await page.inputValue('#ed-code');
  await page.click('#ed-play');
  await page.waitForURL(/test=1/);
  await page.waitForFunction(() => document.querySelector('#bc-status-badges').textContent.includes('2s'));
  await page.keyboard.press('p');
  await page.click('#overlay-pause .edit-return');
  await page.waitForSelector('#ed-route:not(:empty)');
  assert.equal(await page.inputValue('#ed-code'), code);
  console.log('Iron Bastion co-op, two simulated gamepads, medals, daily and editor passed');
  await page.goto(new URL('../index.html', base).href);
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active), null, {timeout:45000});
  await page.context().setOffline(true);
  await visit('klondike','?challenge=202');
  await page.click('#kl-challenges');
  assert.equal(await page.locator('#kl-level-list .kl-level').count(), 18);
  await visit('iron-bastion');
  await page.click('#btn-coop');
  assert.equal(await page.getAttribute('#btn-coop', 'aria-pressed'), 'true');
  await visit('sudoku');
  page.once('dialog', d => d.accept());
  await page.click('#sd-new');
  await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
  assert.equal((await read('sudoku:current')).notes.some(Boolean),false);
  console.log('Offline restart, campaign, co-op and new Sudoku passed');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
