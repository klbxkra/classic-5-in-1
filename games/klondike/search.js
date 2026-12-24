import { dailyRng } from '../../shared/daily.js';
import { KlondikeGame, solvePosition, winnableDeck } from './engine.js';
import { CHALLENGES, challengeGame } from './challenges.js';

export function search({ position, date, drawCount, scoring }) {
  if (position) {
    const result = solvePosition(KlondikeGame.fromJSON(position));
    return result.path?.[0] ?? null;
  }
  const rng = date ? dailyRng('klondike', date) : Math.random;
  const result = winnableDeck(rng, drawCount, { budget: 25000, maxTries: date ? 60 : 40, scoring });
  if (result.proven) return result.deck;
  // Never silently substitute an unverified deal when the search runs out.
  const fallback = CHALLENGES.find((c) => c.drawCount === drawCount && c.scoring === scoring);
  return challengeGame(fallback).deck;
}
