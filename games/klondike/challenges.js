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
];

export function challengeGame(level) {
  return new KlondikeGame({ ...level, deck: shuffledDeck(mulberry32(level.seed)) });
}

export function starsFor(game, level) {
  if (game.status !== 'won') return 0;
  return 1 + Number(game.moves <= level.par) + Number(!game.undos && !game.hints);
}
