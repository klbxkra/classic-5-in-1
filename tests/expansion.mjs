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


  const snap = async name=>{
    if (process.env.QA_SHOTS) await page.screenshot({path:'_downloads/qa/'+name+'.png'});
  };
  const check = async () => assert.deepEqual(errors,[]);
  await visit('freecell','?deal=1');
  await snap('freecell');
  const path = await page.evaluate(async ()=>{
    const { solve,deal }=await import('./engine.js');
    return solve(deal(1));
  });
  const card = (i,n=1)=>page.locator('[data-pile="'+i+'"] button:nth-last-child('+n+')');
  for (let j=0;j<path.length;j++) {
    const [a,b,n]=path[j];
    if (j===0) {
      await card(a,n).tap();
      await card(b).tap();
      await page.reload();
      assert.equal((await read('freecell:current')).actions.length,1);
      await page.click('#undo');
      await page.reload();
      await page.click('#redo');
    } else if (j===1) {
      for (const el of [card(a,n),card(b)]) { await el.focus(); await page.keyboard.press('Enter'); }
    } else {
      await page.evaluate(([a,b,n])=>{
        const target=i=>document.querySelector('[data-pile="'+i+'"]');
        target(a).querySelector('button:nth-last-child('+n+')').click();
        target(b).lastElementChild.click();
      },[a,b,n]);
    }
  }
  assert.equal((await read('freecell:current')).won,true);
  await page.click('#choose');
  await page.click('#lesson');
  await card(0,3).tap();
  await card(1).tap();
  assert.match(await page.innerText('#status'),/Solved/);
  assert.equal((await read('freecell:current')).won,true);
  await visit('freecell','?daily');
  assert.ok((await read('freecell:daily')).seed);
  await visit('pixel-picnic');
  await snap('picnic');
  await page.locator('#grid button').nth(2).tap();
  await page.click('#undo');
  await page.reload();
  await page.click('#redo');
  await page.evaluate(async()=>{
    const {gallery}=await import('./engine.js');
    document.querySelectorAll('#grid button').forEach((b,i)=>{ if (i!==2 && gallery[0].picture[i]==='1') b.click(); });
  });
  assert.equal((await read('pixel-picnic:current')).done,true);
  await page.click('#album');
  await page.locator('#list button').nth(8).click();
  await snap('ten');
  await page.locator('#grid button').nth(4).tap();
  await page.goto(new URL('../index.html',base).href);
  await page.waitForSelector('#continue a');
  assert.equal(await page.locator('.cartridge-card').count(),10);
  await page.keyboard.press('0');
  await page.waitForSelector('#grid .ink');
  await page.goto(new URL('../stats.html',base).href);
  await page.waitForSelector('#games a[href*="freecell"]');
  await check();
  console.log('Numbered deal completed, touch and keyboard, redo, daily, album, stats and quick launch passed');
  await visit('sudoku');
  await page.click('#sd-auto');
  await page.click('#sd-undo');
  await page.reload();
  await page.click('#sd-redo');
  await page.click('#sd-hint');
  await page.click('#sd-hint');
  assert.ok((await read('sudoku:current')).notes.some(Boolean));
  assert.equal((await read('sudoku:current')).hintsUsed,0);
  await snap('coach');
  await page.click('#sd-hint');
  assert.equal((await read('sudoku:current')).hintsUsed,1);
  await visit('minesweeper');
  // A reproducible layout with a safe first move, and a known mine for retry.
  await page.evaluate(async()=>{
    const {MinesweeperEngine}=await import('./engine.js');
    MinesweeperEngine.prototype.placeMines=function(){
      this.setMines([[0,0],[0,2],[0,4],[1,7],[3,5],[3,1],[5,2],[6,7],[7,1],[8,5]]);
      return true;
    };
  });
  const tile=(r,c)=>page.locator('.ms-cell[data-row="'+r+'"][data-col="'+c+'"]');
  await tile(4,4).tap();
  await tile(3,5).click({button:'right'});
  await page.click('#ms-coach');
  await page.click('#ms-coach');
  await snap('mines');
  await page.waitForSelector('.ms-cell.target');
  await tile(0,0).tap();
  await page.click('#ms-replay');
  await page.waitForSelector('.ms-cell.fatal');
  assert.equal((await read('stats:minesweeper')).extra.assisted.played,1);
  console.log('Coaching, undo persistence and mine replay passed');
  await visit('five-guess');
  await page.click('#fg-strict');
  const answer=(await read('five-guess:current')).answer;
  await page.keyboard.type(answer==='APPLE'?'SHEEP':'APPLE');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#fg-strict:disabled');
  await snap('five');
  await page.click('#fg-review');
  assert.match(await page.textContent('#fg-analysis div'),/exactly|at least/);
  await page.keyboard.press('Escape');
  await visit('hangman');
  await page.click('#hm-mode-2p');
  for(let round=0;round<3;round++){
    await page.fill('#hm-p1-word','JAZZY');
    await page.click('.hm-start-2p-btn');
    assert.equal(await page.inputValue('#hm-p1-word'),'');
    await page.click('#hm-pass button');
    if (!round) await snap('hang');
    if (round===1) await page.keyboard.type('BCDEFG');
    else await page.keyboard.type('JAZY');
    if (round<2) await page.click('#hm-next-btn');
  }
  assert.match(await page.textContent('#hm-play-area'),/Player 2 wins/);
  assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('JAZZY'));
  await visit('penguin-plunge');
  await page.selectOption('#categorySelect','Harbor');
  for(let round=1;round<=5;round++){
    if(round===1) {
      await page.keyboard.press('t');
      await page.reload();
      await snap('penguin');
    }
    if(round===5) {
      await page.keyboard.type('ABCD');
      assert.equal((await read('penguin-plunge:current')).guessedLetters.length,3);
    }
    const phrase=await page.evaluate(async i=>(await import('./engine.js')).episodes.Harbor[i],round-1);
    await page.click('#solveBtn');
    await page.fill('#solveInput',phrase);
    await page.click('.solve-submit');
    if(round<5) await page.click('#resultActionBtn');
  }
  assert.match(await page.textContent('#resultBanner'),/EPISODE COMPLETE/);
  await visit('word-twister');
  await page.click('#wt-run');
  const fullRack=async()=>{
    const word=await page.evaluate(async()=>{
      const letters=document.querySelector('#rackTray').textContent.trim();
      const key=s=>[...s].sort().join('');
      return (await import('./dictionary.js')).RACKS_6.find(w=>key(w)===key(letters));
    });
    assert.ok(word);
    await page.keyboard.type(word);
    await page.keyboard.press('Enter');
    await page.click('#roundEndBtn');
  };
  await fullRack();
  await page.click('#bannerPrimaryBtn');
  await fullRack();
  await snap('twist');
  await page.click('#wt-bank');
  assert.ok((await read('word-twister:records')).five>=1500);
  await page.click('#bannerModesBtn');
  await page.click('#wt-practice');
  assert.ok(await page.isVisible('#wt-test'));
  console.log('Strict review, best-of-five privacy, full episode, push and bank passed');
  await page.goto(new URL('../index.html',base).href);
  await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active),null,{timeout:45000});
  await page.context().setOffline(true);
  await visit('freecell','?deal=1');
  await page.waitForSelector('#table .card');
  await visit('pixel-picnic');
  await page.waitForSelector('#grid .ink');
  console.log('FreeCell numbered deal and Pixel Picnic progress reopened offline');
  await check();
} finally { await browser?.close();server.close(); }
