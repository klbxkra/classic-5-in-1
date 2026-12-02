/**
 * CLASSIC 5-IN-1 — Achievements
 *
 * Each achievement is a test over the records already saved on this device (game
 * stats and daily results), so nothing extra has to be tracked to show progress.
 * Unlock dates are kept under the `achievements` key.
 */
import { storage } from './storage.js';
import { getDailyStreak, getAnyDailyStreak, dailySummary, DAILY_GAME_IDS } from './daily.js';

export const GAME_TITLES = Object.freeze({
  'word-twister': 'Word Twister',
  'penguin-plunge': 'Penguin Plunge',
  hangman: 'Hangman',
  minesweeper: 'Minesweeper',
  'iron-bastion': 'Iron Bastion',
  collection: 'Collection',
});

const n = (v) => Number(v) || 0;

/** Daily streak of 3 in a game (best ever counts). */
const dailyHabit = (gameId) => (ctx) => ctx.daily[gameId].best >= 3;

export const ACHIEVEMENTS = Object.freeze([
  // Word Twister
  { id: 'wt-first', game: 'word-twister', icon: '🔤', title: 'First Twist', desc: 'Clear a round.', test: (c) => n(c.stats['word-twister'].gamesWon) >= 1 },
  { id: 'wt-streak', game: 'word-twister', icon: '🔥', title: 'Hot Rack', desc: 'Clear 5 rounds in a row.', test: (c) => n(c.stats['word-twister'].bestStreak) >= 5 },
  { id: 'wt-perfect', game: 'word-twister', icon: '💯', title: 'Perfect Rack', desc: 'Find every word in a rack.', test: (c) => n(c.stats['word-twister'].extra.perfectRacks) >= 1 },
  { id: 'wt-bonus', game: 'word-twister', icon: '✨', title: 'Bonus Hunter', desc: 'Find 25 bonus words.', test: (c) => n(c.stats['word-twister'].extra.bonusWords) >= 25 },
  { id: 'wt-score', game: 'word-twister', icon: '🏅', title: 'Big Twister', desc: 'Score 25,000 in one game.', test: (c) => n(c.stats['word-twister'].highScore) >= 25000 },
  { id: 'wt-daily', game: 'word-twister', icon: '📅', title: 'Daily Twister', desc: 'Play the daily 3 days in a row.', test: dailyHabit('word-twister') },

  // Penguin Plunge
  { id: 'pp-first', game: 'penguin-plunge', icon: '🐧', title: 'Dry Feet', desc: 'Solve a phrase.', test: (c) => n(c.stats['penguin-plunge'].gamesWon) >= 1 },
  { id: 'pp-arcade', game: 'penguin-plunge', icon: '🏆', title: 'Arcade Champion', desc: 'Clear all 10 rounds of the Arcade.', test: (c) => n(c.stats['penguin-plunge'].extra.arcadeWins) >= 1 },
  { id: 'pp-streak', game: 'penguin-plunge', icon: '🧊', title: 'On Thin Ice', desc: 'Win 10 rounds in a row.', test: (c) => n(c.stats['penguin-plunge'].bestStreak) >= 10 },
  { id: 'pp-solve', game: 'penguin-plunge', icon: '🧠', title: 'Mind Reader', desc: 'Solve a phrase with "Solve it".', test: (c) => n(c.stats['penguin-plunge'].extra.solves) >= 1 },
  { id: 'pp-score', game: 'penguin-plunge', icon: '💦', title: 'Big Splash', desc: 'Score 10,000 in one game.', test: (c) => n(c.stats['penguin-plunge'].highScore) >= 10000 },
  { id: 'pp-daily', game: 'penguin-plunge', icon: '📅', title: 'Daily Dip', desc: 'Play the daily 3 days in a row.', test: dailyHabit('penguin-plunge') },

  // Hangman
  { id: 'hm-first', game: 'hangman', icon: '✏️', title: 'First Word', desc: 'Win a game.', test: (c) => n(c.stats.hangman.gamesWon) >= 1 },
  { id: 'hm-streak', game: 'hangman', icon: '🔥', title: 'Unstoppable', desc: 'Win 10 games in a row.', test: (c) => n(c.stats.hangman.bestStreak) >= 10 },
  { id: 'hm-flawless', game: 'hangman', icon: '🎯', title: 'Clean Sheet', desc: 'Win without a wrong guess.', test: (c) => n(c.stats.hangman.extra.flawlessWins) >= 1 },
  { id: 'hm-hard', game: 'hangman', icon: '💪', title: 'Hard Case', desc: 'Win on Hard.', test: (c) => n(c.stats.hangman.extra.hardWins) >= 1 },
  { id: 'hm-regular', game: 'hangman', icon: '📚', title: 'Regular', desc: 'Play 50 games.', test: (c) => n(c.stats.hangman.gamesPlayed) >= 50 },
  { id: 'hm-daily', game: 'hangman', icon: '📅', title: 'Daily Word', desc: 'Play the daily 3 days in a row.', test: dailyHabit('hangman') },

  // Minesweeper
  { id: 'ms-first', game: 'minesweeper', icon: '🚩', title: 'All Clear', desc: 'Clear any board.', test: (c) => n(c.stats.minesweeper.gamesWon) >= 1 },
  { id: 'ms-inter', game: 'minesweeper', icon: '🧭', title: 'Field Tested', desc: 'Clear an Intermediate board.', test: (c) => n(c.stats.minesweeper.extra.byPreset?.intermediate?.won) >= 1 },
  { id: 'ms-expert', game: 'minesweeper', icon: '💣', title: 'Bomb Expert', desc: 'Clear an Expert board.', test: (c) => n(c.stats.minesweeper.extra.byPreset?.expert?.won) >= 1 },
  { id: 'ms-fast', game: 'minesweeper', icon: '⚡', title: 'Speed Sweeper', desc: 'Clear Beginner in 30 seconds or less.', test: (c) => { const t = c.stats.minesweeper.extra.bestTimes?.beginner; return t != null && t <= 30; } },
  { id: 'ms-streak', game: 'minesweeper', icon: '🖐️', title: 'Steady Hands', desc: 'Win 5 games in a row.', test: (c) => n(c.stats.minesweeper.bestStreak) >= 5 },
  { id: 'ms-daily', game: 'minesweeper', icon: '📅', title: 'Daily Sweep', desc: 'Play the daily 3 days in a row.', test: dailyHabit('minesweeper') },

  // Iron Bastion
  { id: 'ib-first', game: 'iron-bastion', icon: '🛡️', title: 'First Defence', desc: 'Clear a sector.', test: (c) => n(c.stats['iron-bastion'].gamesWon) >= 1 },
  { id: 'ib-run', game: 'iron-bastion', icon: '🏃', title: 'Marathon', desc: 'Clear 5 sectors in one run.', test: (c) => n(c.stats['iron-bastion'].bestStreak) >= 5 },
  { id: 'ib-ten', game: 'iron-bastion', icon: '🗺️', title: 'Halfway There', desc: 'Reach sector 10.', test: (c) => n(c.stats['iron-bastion'].extra.highestSector) >= 10 },
  { id: 'ib-titan', game: 'iron-bastion', icon: '👑', title: 'Titan Slayer', desc: 'Clear sector 20.', test: (c) => n(c.stats['iron-bastion'].extra.campaignClears) >= 1 },
  { id: 'ib-score', game: 'iron-bastion', icon: '🎖️', title: 'Ace Commander', desc: 'Score 30,000 in one run.', test: (c) => n(c.stats['iron-bastion'].highScore) >= 30000 },
  { id: 'ib-daily', game: 'iron-bastion', icon: '📅', title: 'Daily Patrol', desc: 'Play the daily 3 days in a row.', test: dailyHabit('iron-bastion') },

  // Whole collection
  { id: 'all-explorer', game: 'collection', icon: '🧳', title: 'Explorer', desc: 'Play all five games.', test: (c) => DAILY_GAME_IDS.every((id) => n(c.stats[id].gamesPlayed) >= 1 || c.daily[id].played >= 1) },
  { id: 'all-full', game: 'collection', icon: '🗓️', title: 'Full House', desc: 'Finish all five dailies in one day.', test: (c) => c.today.done >= DAILY_GAME_IDS.length },
  { id: 'all-week', game: 'collection', icon: '⭐', title: 'Weekly Regular', desc: 'Play a daily 7 days in a row.', test: (c) => c.days.best >= 7 },
]);

/** Everything the tests look at, read once. */
export function buildContext() {
  const stats = {};
  const daily = {};
  for (const id of DAILY_GAME_IDS) {
    stats[id] = storage.getGameStats(id);
    daily[id] = getDailyStreak(id);
  }
  return { stats, daily, days: getAnyDailyStreak(), today: dailySummary() };
}

function getUnlocked() {
  const saved = storage.get('achievements', null);
  return saved && typeof saved === 'object' ? saved : null;
}

/** All achievements with their unlocked state (and date, if unlocked). */
export function listAchievements() {
  const unlocked = getUnlocked() || {};
  const ctx = buildContext();
  return ACHIEVEMENTS.map((a) => {
    let met = false;
    try {
      met = Boolean(a.test(ctx));
    } catch {
      met = false;
    }
    const at = unlocked[a.id] || null;
    return { id: a.id, game: a.game, icon: a.icon, title: a.title, desc: a.desc, unlocked: Boolean(at) || met, at };
  });
}

export function countUnlocked(gameId = null) {
  const list = listAchievements().filter((a) => !gameId || a.game === gameId);
  return { unlocked: list.filter((a) => a.unlocked).length, total: list.length };
}

/**
 * Save any newly met achievements and return them. The very first check (no saved
 * list yet) saves silently, so records from before achievements existed don't
 * produce a burst of notices.
 */
export function checkAchievements() {
  const saved = getUnlocked();
  const firstRun = saved === null;
  const unlocked = { ...(saved || {}) };
  const ctx = buildContext();
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (unlocked[a.id]) continue;
    let met = false;
    try {
      met = Boolean(a.test(ctx));
    } catch {
      met = false;
    }
    if (met) {
      unlocked[a.id] = Date.now();
      fresh.push(a);
    }
  }
  if (firstRun || fresh.length > 0) storage.set('achievements', unlocked);
  return firstRun ? [] : fresh;
}

/**
 * Show a notice whenever saved records unlock something. Call once per page.
 * @param {(title:string, opts:object)=>void} notify
 */
export function watchAchievements(notify) {
  checkAchievements();
  if (typeof window === 'undefined') return;
  window.addEventListener('classic5in1:records', () => {
    for (const a of checkAchievements()) {
      notify('Achievement unlocked', { icon: a.icon, detail: `${a.title}: ${a.desc}`, duration: 4200 });
    }
  });
}
