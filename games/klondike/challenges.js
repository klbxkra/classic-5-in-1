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
];

export const CHAPTERS = ['Open the table', 'Control the waste', 'Keep a route open'];
export function chapterOf(i) {
  return i < 6 ? Math.floor(i / 2) : Math.floor((i - 6) / 4);
}

export function goalLabel(level) {
  if (level.flips) return `Flip ${level.flips} before recycling`;
  if (level.passes) return `Win in ≤ ${level.passes} passes`;
  return 'No hints or undo';
}

export function goalMet(game, level) {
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
