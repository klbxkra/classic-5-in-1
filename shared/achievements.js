/**
 * CLASSIC ARCADE — Achievements
 *
 * Each achievement is a test over the records already saved on this device (game
 * stats and daily results), so nothing extra has to be tracked to show progress.
 * Unlock dates are kept under the `achievements` key.
 */
import { storage } from './storage.js';
import { dailySummary, DAILY_GAME_IDS } from './daily.js';

import { GAMES } from './catalogue.js';
export const GAME_TITLES = Object.freeze({
  ...Object.fromEntries(GAMES.map(g=>[g.id,g.name])),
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

  // Five Guess
  { id: 'fg-first', game: 'five-guess', icon: '🟦', title: 'Word Found', desc: 'Solve a word.', test: (c) => n(c.stats['five-guess'].gamesWon) >= 1 },
  { id: 'fg-three', game: 'five-guess', icon: '🎯', title: 'Sharp Shooter', desc: 'Solve a word in 3 guesses or fewer.', test: (c) => { const d = c.stats['five-guess'].extra.dist || []; return n(d[0]) + n(d[1]) + n(d[2]) >= 1; } },
  { id: 'fg-two', game: 'five-guess', icon: '⚡', title: 'Lightning', desc: 'Solve a word in 2 guesses.', test: (c) => { const d = c.stats['five-guess'].extra.dist || []; return n(d[0]) + n(d[1]) >= 1; } },
  { id: 'fg-streak', game: 'five-guess', icon: '🔥', title: 'Word Streak', desc: 'Solve 10 words in a row.', test: (c) => n(c.stats['five-guess'].bestStreak) >= 10 },
  { id: 'fg-hard', game: 'five-guess', icon: '💪', title: 'Hard Liner', desc: 'Solve a word in hard mode.', test: (c) => n(c.stats['five-guess'].extra.hardWins) >= 1 },
  { id: 'fg-daily', game: 'five-guess', icon: '📅', title: 'Daily Guess', desc: 'Play the daily 3 days in a row.', test: dailyHabit('five-guess') },

  // Klondike
  { id: 'kl-first', game: 'klondike', icon: '🂡', title: 'Table Cleared', desc: 'Win a game.', test: (c) => n(c.stats.klondike.gamesWon) >= 1 },
  { id: 'kl-draw3', game: 'klondike', icon: '🃏', title: 'Three Up', desc: 'Win a Draw 3 game.', test: (c) => n(c.stats.klondike.extra.draw3Wins) >= 1 },
  { id: 'kl-fast', game: 'klondike', icon: '⏱️', title: 'Quick Deal', desc: 'Win in under 4 minutes.', test: (c) => { const t = c.stats.klondike.bestTime; return t != null && t < 240; } },
  { id: 'kl-clean', game: 'klondike', icon: '🧤', title: 'No Take-Backs', desc: 'Win without using Undo.', test: (c) => n(c.stats.klondike.extra.noUndoWins) >= 1 },
  { id: 'kl-streak', game: 'klondike', icon: '🔥', title: 'Hot Hand', desc: 'Win 3 games in a row.', test: (c) => n(c.stats.klondike.bestStreak) >= 3 },
  { id: 'kl-daily', game: 'klondike', icon: '📅', title: 'Daily Deal', desc: 'Play the daily 3 days in a row.', test: dailyHabit('klondike') },

  // Sudoku Daily
  { id: 'su-first', game: 'sudoku', icon: '🔢', title: 'Grid Filled', desc: 'Solve a puzzle.', test: (c) => n(c.stats.sudoku.gamesWon) >= 1 },
  { id: 'su-hard', game: 'sudoku', icon: '🧩', title: 'Hard Thinker', desc: 'Solve a Hard puzzle.', test: (c) => n(c.stats.sudoku.extra.wins?.hard) >= 1 },
  { id: 'su-expert', game: 'sudoku', icon: '🧠', title: 'Expert Mind', desc: 'Solve an Expert puzzle.', test: (c) => n(c.stats.sudoku.extra.wins?.expert) >= 1 },
  { id: 'su-fast', game: 'sudoku', icon: '⚡', title: 'Speed Solver', desc: 'Solve an Easy puzzle in under 5 minutes.', test: (c) => { const t = c.stats.sudoku.extra.bestTimes?.easy; return t != null && t < 300; } },
  { id: 'su-clean', game: 'sudoku', icon: '✨', title: 'Spotless', desc: 'Solve a puzzle with no mistakes and no hints.', test: (c) => n(c.stats.sudoku.extra.cleanWins) >= 1 },
  { id: 'su-daily', game: 'sudoku', icon: '📅', title: 'Daily Grid', desc: 'Play the daily 3 days in a row.', test: dailyHabit('sudoku') },

  ...['freecell','pixel-picnic'].flatMap((game,index) => {
    const prefix = index ? 'px' : 'fc';
    const awards = ['First clear','Triple play','Five clears','Ten clears'].map((title,i) => ({
      game, id:prefix+'-'+i, title, icon:index?'🍓':'♣', desc:'Complete '+[1,3,5,10][i]+(i?' puzzles.':' puzzle.'),
      test:c=>n(c.stats[game].gamesWon)>=[1,3,5,10][i],
    }));
    return [...awards, { game,id:prefix+'-goal',icon:'🏆',title:index?'Full basket':'Efficient',
      desc:index?'Collect 12 pictures.':'Clear a deal in 100 moves or fewer.',
      test:c=>index ? c.stats[game].extra?.collected?.length>=12 : c.stats[game].extra?.fewest<=100 },
      {game,id:prefix+'-daily',icon:'📅',title:index?'Daily picnic':'Daily cells',desc:'Play the daily 3 days in a row.',test:dailyHabit(game)}];
  }),

  ...[1,5,10,20].map((amount,i)=>({
    id:'sy-'+amount, game:'switchyard', icon:'🚂', title:['First freight','Yard hand','Dispatcher','Station master'][i],
    desc:'Clear '+amount+(i?' different rooms.':' room.'), test:c=>n(c.stats.switchyard.extra.cleared)>=amount,
  })),
  { id:'sy-stars', game:'switchyard', icon:'⭐', title:'Full steam', desc:'Earn 60 stars.', test:c=>n(c.stats.switchyard.extra.stars)>=60 },
  { id:'sy-daily', game:'switchyard', icon:'📅', title:'On schedule', desc:'Play the daily 3 days in a row.', test:dailyHabit('switchyard') },

  { id:'pb-clear', game:'prism-break', icon:'💠', title:'First light', desc:'Clear a campaign arena.', test:c=>n(c.stats['prism-break'].extra.furthest)>=1 },
  { id:'pb-combo', game:'prism-break', icon:'⚡', title:'Chain reaction', desc:'Reach 12 hits before a paddle return.', test:c=>n(c.stats['prism-break'].extra.peak)>=12 },
  { id:'pb-split', game:'prism-break', icon:'🔮', title:'Triple play', desc:'Activate multiball twice in one run.', test:c=>n(c.stats['prism-break'].extra.splits)>=2 },
  { id:'pb-score', game:'prism-break', icon:'🚀', title:'Stratosphere', desc:'Score 25,000 campaign points.', test:c=>n(c.stats['prism-break'].highScore)>=25000 },
  { id:'pb-win', game:'prism-break', icon:'🌈', title:'Full spectrum', desc:'Clear all ten arenas in one run.', test:c=>n(c.stats['prism-break'].extra.furthest)===10 },
  { id:'pb-daily', game:'prism-break', icon:'📅', title:'Light cycle', desc:'Play the daily 3 days in a row.', test:dailyHabit('prism-break') },

  { id:'sy-perfect', game:'switchyard', icon:'🏅', title:'Perfect dispatch', desc:'Earn all 120 stars.', test:c=>n(c.stats.switchyard.extra.stars)>=120 },
  { id:'pp-gallery', game:'pixel-picnic', icon:'🖼️', title:'Full gallery', desc:'Collect all 30 pictures.', test:c=>c.stats['pixel-picnic'].extra.collected?.length>=30 },
  { id:'fc-tour', game:'freecell', icon:'♣', title:'Last cell standing', desc:'Clear all 24 Cell tour deals.', test:c=>Object.keys(c.stats.freecell.extra.tour||{}).length>=24 },
  { id:'pb-overdrive', game:'prism-break', icon:'💥', title:'Overdrive', desc:'Clear the Overdrive circuit.', test:c=>n(c.stats['prism-break'].extra.overdriveFurthest)>=10 },
  { id:'ib-frontier', game:'iron-bastion', icon:'🌪️', title:'Storm chaser', desc:'Defeat Tempest in sector 30.', test:c=>n(c.stats['iron-bastion'].extra.frontierClears)>=1 },

  { id:'ew-catch', game:'emberwild', icon:'🏮', title:'Lantern light', desc:'Catch a wild creature.', test:c=>n(c.stats.emberwild.extra.catches)>0 },
  { id:'ew-evolve', game:'emberwild', icon:'🌱', title:'Growing up', desc:'Evolve a companion.', test:c=>n(c.stats.emberwild.extra.evolutions)>0 },
  { id:'ew-lens', game:'emberwild', icon:'🔭', title:'In focus', desc:'Collect all three lenses.', test:c=>n(c.stats.emberwild.extra.lenses)>=3 },
  { id:'ew-crown', game:'emberwild', icon:'👑', title:'Island legend', desc:'Defeat the champion.', test:c=>c.stats.emberwild.extra.champion===true },
  { id:'ew-guide', game:'emberwild', icon:'📖', title:'Naturalist', desc:'Collect all 18 forms.', test:c=>n(c.stats.emberwild.extra.discovered)>=18 },
  { id:'ew-daily', game:'emberwild', icon:'🌅', title:'Dawn patrol', desc:'Play the daily 3 days in a row.', test:dailyHabit('emberwild') },

  // Whole collection
  { id: 'all-explorer', game: 'collection', icon: '🧳', title: 'Explorer', desc: 'Play every game in the collection.', test: (c) => DAILY_GAME_IDS.every((id) => n(c.stats[id].gamesPlayed) >= 1 || c.daily[id].played >= 1) },
  { id: 'all-full', game: 'collection', icon: '🗓️', title: 'Full House', desc: 'Finish every daily in one day.', test: (c) => c.today.done >= DAILY_GAME_IDS.length },
  { id: 'all-week', game: 'collection', icon: '⭐', title: 'Weekly Regular', desc: 'Play a daily 7 days in a row.', test: (c) => c.days.best >= 7 },
]);

/** Everything the tests look at, read once. */
export function buildContext() {
  const today = dailySummary();
  const stats = {};
  const daily = {};
  for (const game of today.games) {
    stats[game.id] = storage.getGameStats(game.id);
    daily[game.id] = game;
  }
  return { stats, daily, days: today.any, today };
}

function getUnlocked() {
  const saved = storage.get('achievements', null);
  return saved && typeof saved === 'object' ? saved : null;
}

/** All achievements with their unlocked state (and date, if unlocked). */
export function listAchievements(ctx = buildContext()) {
  const unlocked = getUnlocked() || {};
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

export function countUnlocked(gameId = null, awards = listAchievements()) {
  const list = awards.filter((a) => !gameId || a.game === gameId);
  return { unlocked: list.filter((a) => a.unlocked).length, total: list.length };
}

/**
 * Save any newly met achievements and return them. The very first check (no saved
 * list yet) saves silently, so records from before achievements existed don't
 * produce a burst of notices.
 */
export function checkAchievements(ctx = buildContext()) {
  const saved = getUnlocked();
  const firstRun = saved === null;
  const unlocked = { ...(saved || {}) };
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
