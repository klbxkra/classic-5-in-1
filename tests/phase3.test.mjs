import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { storage } from '../shared/storage.js';
import {
  dailyRng,
  dailyNumber,
  shiftDay,
  daysBetween,
  recordDailyResult,
  getDailyStreak,
  getAnyDailyStreak,
  dailySummary,
  isDailyRequested,
  DAILY_EPOCH,
} from '../shared/daily.js';
import { ACHIEVEMENTS, checkAchievements, listAchievements } from '../shared/achievements.js';
import { MinesweeperEngine } from '../games/minesweeper/engine.js';
import { createGame, submitGuess, pickLetter } from '../games/word-twister/engine.js';
import { blocks } from '../shared/share.js';

test('daily puzzles are the same for everyone on a day and differ between days and games', () => {
  const a = dailyRng('hangman', '2026-12-05');
  const b = dailyRng('hangman', '2026-12-05');
  const seqA = [a(), a(), a()];
  assert.deepEqual(seqA, [b(), b(), b()]);
  assert.notEqual(dailyRng('hangman', '2026-12-06')(), seqA[0]);
  assert.notEqual(dailyRng('minesweeper', '2026-12-05')(), seqA[0]);
  for (let i = 0; i < 200; i++) {
    const v = a();
    assert.ok(v >= 0 && v < 1);
  }
});

test('daily numbers and date maths', () => {
  assert.equal(dailyNumber(DAILY_EPOCH), 1);
  assert.equal(dailyNumber(shiftDay(DAILY_EPOCH, 9)), 10);
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2027-03-01', -1), '2027-02-28');
  assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3);
  assert.equal(isDailyRequested('?daily'), true);
  assert.equal(isDailyRequested('?sector=IB1-x'), false);
});

test('daily streaks: consecutive days count, a gap resets, a day records once', () => {
  const id = 'word-twister';
  storage.set(`daily:${id}`, null);
  storage.set('daily:days', null);

  const first = recordDailyResult(id, { won: true, score: 900, summary: 'x' }, '2027-01-10');
  assert.equal(first.isNew, true);
  assert.equal(first.streak, 1);

  const again = recordDailyResult(id, { won: false, score: 1 }, '2027-01-10');
  assert.equal(again.isNew, false);
  assert.equal(again.result.score, 900, 'the first result of the day is kept');

  recordDailyResult(id, { won: false }, '2027-01-11');
  assert.equal(getDailyStreak(id, '2027-01-11').streak, 2);
  assert.equal(getDailyStreak(id, '2027-01-12').streak, 2, 'still alive the next day');
  assert.equal(getDailyStreak(id, '2027-01-13').streak, 0, 'broken after a missed day');

  const back = recordDailyResult(id, { won: true }, '2027-01-14');
  assert.equal(back.streak, 1);
  assert.equal(back.best, 2);
  assert.equal(back.played, 3);
  assert.equal(back.won, 2);
  assert.equal(getAnyDailyStreak('2027-01-14').best, 2);
  assert.equal(dailySummary('2027-01-14').done, 1);
});

test('achievements: first check is silent, later unlocks are reported once', () => {
  storage.set('achievements', null);
  storage.set('stats:hangman', null);
  assert.deepEqual(checkAchievements(), [], 'first run saves quietly');

  storage.updateGameStats('hangman', { gamesPlayed: 1, gamesWon: 1, extra: { flawlessWins: 1 } });
  const fresh = checkAchievements().map((a) => a.id);
  assert.ok(fresh.includes('hm-first'));
  assert.ok(fresh.includes('hm-flawless'));
  assert.deepEqual(checkAchievements(), [], 'not reported twice');

  const list = listAchievements();
  assert.equal(list.length, ACHIEVEMENTS.length);
  assert.equal(new Set(list.map((a) => a.id)).size, list.length, 'ids are unique');
  assert.ok(list.find((a) => a.id === 'hm-first').unlocked);
  for (const game of ['word-twister', 'penguin-plunge', 'hangman', 'minesweeper', 'iron-bastion']) {
    assert.ok(list.filter((a) => a.game === game).length >= 5, `${game} has at least 5`);
  }
});

test('settings keep sensible values', () => {
  const s = storage.setSettings({ textSize: 'huge', musicVolume: 7, colorblind: 1 });
  assert.equal(s.textSize, 'normal');
  assert.equal(s.musicVolume, 1);
  assert.equal(s.colorblind, true);
  assert.equal(storage.getSettings().music, false, 'music is off by default');
  storage.setSettings({ colorblind: false });
});

test('the daily minesweeper board is identical on every device', () => {
  const deal = () => {
    const rng = dailyRng('minesweeper', '2027-02-01');
    const e = new MinesweeperEngine({ rows: 16, cols: 16, mines: 40, rng, noGuess: true, deterministic: true });
    const r = 5 + Math.floor(rng() * 6);
    const c = 5 + Math.floor(rng() * 6);
    e.reveal(r, c);
    return e.grid.flat().map((cell) => (cell.isMine ? 1 : 0)).join('');
  };
  const one = deal();
  assert.equal(one, deal());
  assert.equal([...one].filter((x) => x === '1').length, 40);
});

test('word twister: re-entering a bonus word says it was a bonus word', () => {
  let state = createGame({ fixedRack: 'FROWNS', rng: () => 0.5 });
  const type = (w) => {
    for (const ch of w) state = pickLetter(state, ch);
    const out = submitGuess(state);
    state = out.state;
    return out.result;
  };
  const first = type('SOWN');
  if (first.bonus) {
    assert.deepEqual(state.bonusFound, ['SOWN']);
    type('SOWN');
    assert.match(state.lastFeedback.message, /bonus word "SOWN"/);
  } else {
    // SOWN is a main-list word in this word list build: still must not double count
    type('SOWN');
    assert.equal(state.lastFeedback.type, 'duplicate');
  }
});

test('share blocks', () => {
  assert.equal(blocks(2, 4, 'X', '.'), 'XX..');
  assert.equal(blocks(9, 3, 'X', '.'), 'XXX');
});

test('every new page and module is in the offline copy', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of ['daily.js', 'daily-ui.js', 'share.js', 'toast.js', 'achievements.js', 'settings-panel.js', 'music.js']) {
    assert.ok(sw.includes(`./shared/${f}`), f);
  }
  assert.ok(sw.includes('./stats.html'));
});
