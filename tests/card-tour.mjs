import assert from 'node:assert/strict';
import { playtest } from './driver.mjs';
import { deal, solve, tour } from '../games/freecell/engine.js';
import { challengeGame, route } from '../games/klondike/challenges.js';
import { solvePosition, replayPath } from '../games/klondike/engine.js';

await playtest(async ({page,visit,read,errors,base}) => {
  await visit('freecell','?deal=1');
  const original=await read('freecell:current');
  await page.tap('#choose');
  await page.locator('#tour button').last().tap();
  assert.equal(await page.locator('.locked').count(),3);
  await page.tap('#hint');
  await page.reload();
  assert.match(await page.innerText('#meta'),/Assisted/);
  await page.tap('#retry');
  const {seed,cells}=tour.at(-1);
  const path=solve(deal(seed,cells));
  const [from,to,count]=path[0];
  const card=(pile,n=1)=>page.locator('[data-pile="'+pile+'"] button:nth-last-child('+n+')');
  await card(from,count).tap();
  await card(to).tap();
  await page.goto(new URL('../index.html',base).href);
  await page.tap('.resumes a[href*="stage=24"]');
  await page.waitForURL('**/freecell/index.html?stage=24');
  assert.match(await page.innerText('#meta'),/1 moves?/);
  await page.evaluate(moves=>{
    const pile=i=>document.querySelector('[data-pile="'+i+'"]');
    for (const [a,b,n] of moves) {
      pile(a).querySelector('button:nth-last-child('+n+')').click();
      pile(b).lastElementChild.click();
    }
  },path.slice(1));
  assert.match(await page.innerText('#status'),/3\/3 stars/);
  assert.equal((await read('stats:freecell')).extra.tour[seed],3);
  assert.equal(await read('freecell:best:'+seed),null);
  assert.deepEqual(await read('freecell:current'),original);
  await page.tap('#choose');
  await page.tap('#return');
  assert.match(page.url(),/deal=1/);

  await visit('klondike','?challenge=389');
  await page.tap('#kl-stock');
  await page.reload();
  assert.equal(await page.innerText('#kl-pass'),'Draws 1/17');
  await page.goto(new URL('../index.html',base).href);
  await page.tap('.resumes a[href*="challenge=389"]');
  await page.waitForURL('**/klondike/index.html?challenge=389');
  assert.equal(await page.innerText('#kl-pass'),'Draws 1/17');
  await page.tap('#kl-undo');
  assert.equal(await page.innerText('#kl-pass'),'Draws 0/17');
  // A real solved route held one move short exercises auto-finish on resume.
  const g=challengeGame(route[18]);
  const solution=solvePosition(g);
  let last;
  const move=g.move.bind(g);
  g.move=(...args)=>{
    if (g.foundationCount()===51) last=structuredClone(g.toJSON());
    return move(...args);
  };
  assert.ok(replayPath(g,solution.path));
  await page.evaluate(data=>localStorage.setItem('classic5in1:klondike:challenge:331',JSON.stringify(data)),last);
  await page.setViewportSize({width:320,height:568});
  await visit('klondike','?challenge=331');
  await page.waitForSelector('#kl-next');
  assert.equal((await read('klondike:challenge:331:best')).stars,3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if (process.env.QA_SHOTS) await page.screenshot({path:'_downloads/qa/card-win.png'});
  await page.tap('#kl-next');
  assert.match(page.url(),/challenge=342/);
  assert.deepEqual(errors,[]);
  console.log('Cell tour, records, Klondike counters, automatic finish and next challenge passed');
});
