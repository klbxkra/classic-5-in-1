import test from 'node:test';
import assert from 'node:assert/strict';

import { parseBackup } from '../shared/backup.js';

test('backup files are validated before anything is restored', () => {
  assert.equal(parseBackup('not json').ok, false);
  assert.equal(parseBackup('{"app":"something-else","data":{}}').ok, false);
  assert.equal(parseBackup('{"app":"classic-5-in-1","version":99,"data":{}}').ok, false);

  const good = parseBackup(JSON.stringify({
    app: 'classic-5-in-1',
    version: 1,
    exportedAt: '2026-12-02T10:00:00.000Z',
    data: { 'stats:hangman': { gamesPlayed: 3 }, settings: { muted: true }, 'bad key with spaces': 1 },
  }));
  assert.equal(good.ok, true);
  assert.deepEqual(good.keys.sort(), ['settings', 'stats:hangman']);
  assert.equal(good.count, 2);
  assert.equal(good.exportedAt, '2026-12-02T10:00:00.000Z');
});
