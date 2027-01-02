import { mulberry32 } from '../../shared/daily.js';
import { KlondikeGame, shuffledDeck } from './engine.js';

// Fixed seeds keep each challenge replayable across releases. Tests replay a
// winning line under par, including all draws, recycles and auto-finish moves.
export const CHALLENGES = [
  { seed: 116, name: 'First steps', drawCount: 1, scoring: 'standard', par: 130 },
  { seed: 104, name: 'Second wind', drawCount: 1, scoring: 'standard', par: 135 },
  { seed: 115, name: 'Three at a time', drawCount: 3, scoring: 'standard', par: 125 },
  { seed: 121, name: 'Changing order', drawCount: 3, scoring: 'standard', par: 120 },
  { seed: 165, name: 'One pass', drawCount: 1, scoring: 'vegas', par: 115 },
  { seed: 111, name: 'Last chance', drawCount: 3, scoring: 'vegas', par: 100 },
  { seed: 202, name: 'Clear a path', drawCount: 1, scoring: 'standard', par: 145, flips: 5 },
  { seed: 205, name: 'Dig deeper', drawCount: 1, scoring: 'standard', par: 145, flips: 8 },
  { seed: 207, name: 'King’s landing', drawCount: 1, scoring: 'standard', par: 135, flips: 12 },
  { seed: 211, name: 'Excavation', drawCount: 1, scoring: 'standard', par: 135, flips: 15 },
  { seed: 223, name: 'Loose change', drawCount: 3, scoring: 'standard', par: 145, passes: 5 },
  { seed: 225, name: 'Packet shift', drawCount: 3, scoring: 'standard', par: 135, passes: 4 },
  { seed: 123, name: 'Third time', drawCount: 3, scoring: 'vegas', par: 120, passes: 3 },
  { seed: 151, name: 'Double take', drawCount: 3, scoring: 'vegas', par: 110, passes: 2 },
  { seed: 218, name: 'A spare column', drawCount: 1, scoring: 'standard', par: 128 },
  { seed: 221, name: 'Hold the ace', drawCount: 1, scoring: 'standard', par: 125 },
  { seed: 142, name: 'Side door', drawCount: 3, scoring: 'vegas', par: 108 },
  { seed: 145, name: 'Photo finish', drawCount: 3, scoring: 'vegas', par: 102 },
  { seed: 331, name: 'First string', drawCount: 3, scoring: 'standard', par: 155, run: 5 },
  { seed: 342, name: 'Lantern chain', drawCount: 1, scoring: 'standard', par: 135, run: 6 },
  { seed: 372, name: 'High stakes', drawCount: 1, scoring: 'vegas', par: 130, run: 7 },
  { seed: 341, name: 'Ribbon road', drawCount: 3, scoring: 'standard', par: 130, run: 8 },
  { seed: 354, name: 'Long haul', drawCount: 1, scoring: 'standard', par: 135, run: 9 },
  { seed: 394, name: 'Royal parade', drawCount: 3, scoring: 'standard', par: 130, run: 11 },
  { seed: 328, name: 'Opening bid', drawCount: 3, scoring: 'vegas', par: 120, home: 4 },
  { seed: 343, name: 'Fast start', drawCount: 3, scoring: 'standard', par: 125, home: 5 },
  { seed: 349, name: 'Lucky seven', drawCount: 3, scoring: 'standard', par: 120, home: 7 },
  { seed: 353, name: 'Early harvest', drawCount: 3, scoring: 'standard', par: 115, home: 8 },
  { seed: 358, name: 'Double digits', drawCount: 3, scoring: 'standard', par: 120, home: 10 },
  { seed: 365, name: 'Dozen roses', drawCount: 3, scoring: 'standard', par: 120, home: 12 },
  { seed: 330, name: 'Count the turns', drawCount: 1, scoring: 'standard', par: 145, draws: 40 },
  { seed: 346, name: 'Packet budget', drawCount: 3, scoring: 'standard', par: 130, draws: 30 },
  { seed: 379, name: 'Narrow window', drawCount: 3, scoring: 'standard', par: 135, draws: 25 },
  { seed: 393, name: 'Single file', drawCount: 1, scoring: 'standard', par: 125, draws: 33 },
  { seed: 352, name: 'Last bet', drawCount: 3, scoring: 'vegas', par: 115, draws: 18 },
  { seed: 389, name: 'Thread the needle', drawCount: 3, scoring: 'standard', par: 115, draws: 17 },
];

export const CHAPTERS = ['Open the table', 'Control the waste', 'Keep a route open',
  'Build a long run', 'Race the first recycle', 'Budget your draws'];
export function chapterOf(i) {
  if (i >= 18) return Math.floor(i / 6);
  return i < 6 ? Math.floor(i / 2) : Math.floor((i - 6) / 4);
}

export const route = CHAPTERS.flatMap((_, n) => CHALLENGES.filter((_, i) => chapterOf(i) === n));
export const firstHome = game => game.passes ? game.challengeStats.home : game.foundationCount();

export function goalLabel(level) {
  if (level.run) return `Move ≥ ${level.run} cards together`;
  if (level.home) return `Have ≥ ${level.home} home at first recycle`;
  if (level.draws) return `Draw ≤ ${level.draws} times, excluding recycles`;
  if (level.flips) return `Flip ${level.flips} before recycling`;
  if (level.passes) return `Win in ≤ ${level.passes} passes`;
  return 'No hints or undo';
}

export function goalMet(game, level) {
  if (level.run) return game.challengeStats.run >= level.run;
  if (level.home) return firstHome(game) >= level.home;
  if (level.draws) return game.challengeStats.draws <= level.draws;
  if (level.flips) return game.firstFlips >= level.flips;
  if (level.passes) return game.passes + 1 <= level.passes;
  return !game.undos && !game.hints;
}

export function challengeGame(level) {
  return new KlondikeGame({ ...level, deck: shuffledDeck(mulberry32(level.seed)) });
}

export function starsFor(game, level) {
  if (game.status !== 'won') return 0;
  return 1 + Number(game.moves <= level.par) + Number(goalMet(game, level));
}
