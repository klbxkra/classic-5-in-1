import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GAMES } from '../shared/catalogue.js';
import { DAILY_GAME_IDS } from '../shared/daily.js';
import { ACHIEVEMENTS, GAME_TITLES } from '../shared/achievements.js';
import { MUSIC_THEMES } from '../shared/music.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const gameDirs = readdirSync(join(root, 'games')).filter((d) => statSync(join(root, 'games', d)).isDirectory());

test('every game folder is a daily game with a title, music and at least 6 achievements', () => {
  assert.deepEqual([...gameDirs].sort(), [...DAILY_GAME_IDS].sort());
  for (const id of DAILY_GAME_IDS) {
    assert.ok(GAME_TITLES[id], `${id} has a title`);
    assert.ok(MUSIC_THEMES.includes(id), `${id} has a music loop`);
    assert.ok(ACHIEVEMENTS.filter((a) => a.game === id).length >= 6, `${id} has achievements`);
    assert.ok(ACHIEVEMENTS.some((a) => a.game === id && a.id.endsWith('-daily')), `${id} has a daily achievement`);
  }
});

test('every site file is saved for offline use', () => {
  const sw = read('sw.js');
  const listed = new Set([...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]));
  const files = [];
  for (const dir of gameDirs) {
    for (const f of readdirSync(join(root, 'games', dir))) {
      if (/\.(html|css|js)$/.test(f)) files.push(`games/${dir}/${f}`);
    }
  }
  for (const f of readdirSync(join(root, 'shared'))) files.push(`shared/${f}`);
  for (const f of files) assert.ok(listed.has(f), `${f} is listed in sw.js`);
});

test('the menu, stats page and manifest know every game', () => {
  const menu = read('index.html');
  const stats = read('stats.html');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const id of DAILY_GAME_IDS) {
    assert.ok(menu.includes(`data-game-id="${id}"`), `menu card for ${id}`);
    assert.ok(menu.includes(`data-stat-badge="${id}"`), `menu badge for ${id}`);
    assert.ok(stats.includes("import { GAMES } from './shared/catalogue.js'") && GAMES.some(g=>g.id===id), `stats entry for ${id}`);
    assert.ok(manifest.shortcuts.some((s) => s.url === `./games/${id}/index.html`), `manifest shortcut for ${id}`);
  }
  const shortcuts = [...menu.matchAll(/data-game-id="([^"]+)" data-key="([^"]+)"/g)].map(([,id,key])=>[id,key]);
  assert.deepEqual(shortcuts,GAMES.map(g=>[g.id,g.key]));
  assert.equal(new Set(GAMES.map(g=>g.key)).size,GAMES.length);
  const keys = [...menu.matchAll(/data-key="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(keys, [1,2,3,4,5,6,7,8,9,0], 'quick-launch keys stay stable');
});
