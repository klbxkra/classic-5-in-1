import { generatePuzzle } from './engine.js';
import { dailyRng } from '../../shared/daily.js';

self.onmessage = ({ data: { difficulty, date } }) => {
  self.postMessage(generatePuzzle(difficulty, date ? dailyRng('sudoku', date) : Math.random));
};
