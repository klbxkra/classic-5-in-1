import { KlondikeGame, cardLabel, isRed } from './engine.js';

export function updateRecords(records, game, won) {
  const key = game.scoring + game.drawCount;
  const row = { played: 0, wins: 0, ...records?.[key] };
  row.played++;
  if (won) {
    row.wins++;
    row.moves = Math.min(row.moves ?? Infinity, game.moves);
    row.time = Math.min(row.time ?? Infinity, game.elapsed);
  }
  return { ...records, [key]: row };
}

// The ledger and its active board are persisted together. A score can only
// close the hand at the end of the ledger, even if a result is delivered twice.
export function settle(series, hand, score) {
  if (hand !== series.scores.length || hand >= 5) return series;
  return { ...series, scores: [...series.scores, score], game: null };
}

export const balance = (series) => series.scores.reduce((total, value) => total + value, 0);

const lessons = [
  {
    prompt: 'Which king should take the empty column to reveal a card?',
    columns: [[12], [8, 25], []], hidden: 1,
    moves: [['K♠', 0, 2], ['K♥', 1, 2]], correct: 1,
    why: 'The heart king turns over the hidden nine. Moving the lone spade king just shifts the empty space.',
  },
  {
    prompt: 'How can you reach the covered ace before the next draw?',
    columns: [[6]], waste: [40, 13, 18],
    moves: [['Draw again', 'draw'], ['6♥ → 7♠', 'waste', 0]], correct: 1,
    why: 'Play the six first. The ace becomes the top waste card and can go straight home. Drawing covers it.',
  },
  {
    prompt: 'Where should the five go to make room for the black four?',
    columns: [[5], [3]], waste: [17], foundation: [13,14,15,16],
    moves: [['5♥ → home', 'waste', 'home'], ['5♥ → 6♠', 'waste', 0]], correct: 1,
    why: 'Keep the red five in play. It joins the six and gives the black four a landing place in the same run.',
  },
];

// Short positions only. No interaction with the live deal, clock or stats.
export function practice(el, index) {
  const lesson = lessons[index];
  const g = new KlondikeGame({ drawCount: 3 });
  g.tableau = lesson.columns.map((col, c) => col.map((id, i) => ({ id, up: c !== lesson.hidden || i > 0 })));
  g.waste = [...(lesson.waste || [])];
  g.fan = g.waste.length;
  g.stock = [31, 21, 43];
  g.foundations[1] = [...(lesson.foundation || [])];
  el.innerHTML = `<h3>Practice · ${index + 1}</h3><p>${lesson.prompt}</p>
    <div class="kl-mini"></div><div class="kl-choices"></div>
    <p role="status"></p><button class="kl-btn">Explain</button> <button class="kl-btn">Reset</button>`;
  const board = el.querySelector('.kl-mini');
  const feedback = el.querySelector('[role=status]');
  const [explain, reset] = el.querySelectorAll('button');
  explain.onclick = () => { feedback.textContent = lesson.why; };
  reset.onclick = () => practice(el, index);
  const paint = () => {
    const card = (id) => id == null ? '<b>◆</b>' : `<b class="${isRed(id) ? 'red' : ''}">${cardLabel(id)}</b>`;
    const column = (title, cards) => `<div>${title}${cards || '<b class="blank">·</b>'}</div>`;
    board.innerHTML = g.tableau.map((col, i) => column('Col ' + (i+1), col.map(c => card(c.up ? c.id : null)).join(''))).join('') +
      (g.waste.length ? column('Waste', g.waste.slice(-g.fan).map(card).join('')) : '') +
      (g.foundations[1].length ? column('Home', card(g.foundations[1].at(-1))) : '');
  };
  paint();
  lesson.moves.forEach(([label, from, to], i) => {
    const b = document.createElement('button');
    b.className = 'kl-btn';
    b.textContent = label;
    b.onclick = () => {
      const src = from === 'waste' ? { pile: 'waste' } : { pile: 'tableau', index: from };
      if (from === 'draw') g.draw();
      else g.move(src, to === 'home' ? { pile: 'foundation' } : { pile: 'tableau', index: to });
      paint();
      for (const choice of el.querySelectorAll('.kl-choices button')) choice.disabled = true;
      feedback.textContent = (i === lesson.correct ? 'Good move! ' : 'Try again. ') + lesson.why;
    };
    el.querySelector('.kl-choices').appendChild(b);
  });
}
