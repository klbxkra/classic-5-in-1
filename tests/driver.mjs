// Optional browser regressions. See TESTING.md for setup.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright-core');
export async function playtest(run) {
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
    const page = await browser.newPage({ hasTouch: true, reducedMotion: process.env.QA_MOTION ? 'no-preference' : 'reduce', viewport: { width:390, height:844 } });
    page.setDefaultTimeout(8500);
    const errors = [];
    page.on('pageerror', e => { console.error(e); errors.push(e.message); });
    const read = key => page.evaluate(k => JSON.parse(localStorage.getItem('classic5in1:' + k)), key);
    const visit = async (id, query = '') => {
      await page.goto(base + id + '/index.html' + query);
      await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
    };
    await run({page,visit,read,base,errors});
  } finally {
    await browser?.close();
    server.close();
  }
}
