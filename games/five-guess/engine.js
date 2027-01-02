/**
 * FIVE GUESS — pure game logic (no DOM).
 *
 * Find a hidden 5-letter word in 6 guesses. Each guess marks every letter:
 *   'hit'  right letter, right spot
 *   'near' the word has this letter, but in another spot
 *   'miss' not in the word (or every copy of it is already accounted for)
 */
import { ANSWERS, GUESSES } from './words.js';

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

const split = (rows) => rows.join(' ').split(/\s+/).filter(Boolean).map((w) => w.toUpperCase());

export const ANSWER_LIST = split(ANSWERS);
const VALID = new Set([...ANSWER_LIST, ...split(GUESSES)]);

export function isValidWord(word) {
  return VALID.has(String(word).toUpperCase());
}

/** Marks for one guess. Repeated letters only score as many times as the answer has them. */
export function scoreGuess(guess, answer) {
  const g = String(guess).toUpperCase();
  const a = String(answer).toUpperCase();
  const marks = new Array(g.length).fill('miss');
  const left = new Map();
  for (let i = 0; i < a.length; i++) {
    if (g[i] === a[i]) marks[i] = 'hit';
    else left.set(a[i], (left.get(a[i]) || 0) + 1);
  }
  for (let i = 0; i < g.length; i++) {
    if (marks[i] === 'hit') continue;
    const n = left.get(g[i]) || 0;
    if (n > 0) {
      marks[i] = 'near';
      left.set(g[i], n - 1);
    }
  }
  return marks;
}

const RANK = { miss: 1, near: 2, hit: 3 };

/** Today's answer: one word per daily number, in the fixed list order. */
export function dailyAnswer(dailyNumber) {
  const n = Math.max(1, Math.floor(dailyNumber));
  return ANSWER_LIST[(n - 1) % ANSWER_LIST.length];
}

export function randomAnswer(rng = Math.random, avoid = []) {
  const skip = new Set(avoid.map((w) => String(w).toUpperCase()));
  for (let i = 0; i < 20; i++) {
    const w = ANSWER_LIST[Math.floor(rng() * ANSWER_LIST.length)];
    if (!skip.has(w)) return w;
  }
  return ANSWER_LIST[Math.floor(rng() * ANSWER_LIST.length)];
}

// Each stage collects three distinct solves. The final stage can be shorter
// if future dictionary releases append another batch of answers.
export function tourProgress(collection) {
  const total = ANSWER_LIST.length;
  const count = collection.size;
  const stages = Math.ceil(total / 3);
  const stage = Math.min(stages, Math.floor(count / 3) + 1);
  const start = (stage - 1) * 3;
  return { stage, stages, count, total, filled: count - start, goal: Math.min(3, total - start) };
}

export function tourAnswer(collection, recent, rng = Math.random) {
  if (collection.size >= ANSWER_LIST.length) return randomAnswer(rng, recent);
  const skip = new Set(recent);
  const remaining = ANSWER_LIST.filter(w => !collection.has(w));
  const fresh = remaining.filter(w => !skip.has(w));
  const pool = fresh.length ? fresh : remaining;
  return pool[Math.floor(rng() * pool.length)];
}

// Every quartet of opening rows has a unique solution across *all* legal guesses.
// The opening set gradually removes exact matches and introduces repeated letters.
export const ENDGAMES = `
BRICK CROOK URBAN ALLOT GENIE
SHORE LOWER SWISH SLICE TORCH
HOLLY DOLLY ABODE BRAKE AHEAD
MILKY APTLY MAIZE HUFFY CHESS
APPLE TALON VILLA SPRAY STRAP
SLEEP SWING CLOUD CHIMP WHICH
SHARK FREAK LEAPT ASKEW DEPTH
BREAD BUGLE SNACK EXCEL PEDAL
GLASS JEWEL SLOSH TIMER TOUGH
BERRY WAIVE PRISM ENTER BUMPY
THREE MERCY JAUNT POISE GAUNT
ALLEY STEAL MOUTH WORDY CLEAT
TOWER SHINE DRIFT PROWL WIDEN
OCEAN HYENA SKATE PANDA HOUND
PULSE PSALM SWEEP UNIFY TIMER
QUART COUCH TRIPE ROTOR SCALD
HELLO GLOSS SWIFT TEETH SLUNK
LABEL FIRST BELCH MOVER FLAKE
SWIFT OUTDO SHAKE PRAWN TIMER
TRAIN GAMMA WEIRD SNIDE PROBE
SIGHT CHOIR BATHE BASIS TRIPE
STILL DIRTY USUAL GAUZE OCEAN
ALLOW CROWD HELLO CINCH PARKA
DREAM TEMPO THING ABIDE SAVOR
GREEN CLOVE ADAGE STING STAIR
RIGHT WHOSE SMILE FLOCK TORSO
STUFF WHICH FUSSY BEGAN TULIP
LIGHT MODEL ULTRA UTTER USAGE
PIANO STRUM OASIS DRIFT METAL
MERRY ROUGH UNDID SMOTE RULER
SHEEP HUTCH APING NEWLY ARMOR
YOUTH SHREW VICAR CHEWY ABODE
CIVIC SMELT CHILI NYMPH GRAPE
KAYAK TRICK BERRY JEWEL CLUMP
GEESE LIGHT PICKY GROOM DEIGN
COCOA BRICK THANK SLUMP PARKA
`.trim().split('\n').map(row => row.split(' '));

export function startEndgame(index) {
  const [answer, ...clues] = ENDGAMES[index];
  const game = new FiveGuessGame({answer});
  for (const word of clues) game.guess(word);
  return game;
}

export class FiveGuessGame {
  constructor({ answer, hardMode = false, strict = false } = {}) {
    this.answer = String(answer || randomAnswer()).toUpperCase();
    this.strict = Boolean(strict);
    this.hardMode = !this.strict && Boolean(hardMode);
    this.guesses = []; // [{ word, marks }]
    this.status = 'playing'; // playing | won | lost
  }

  get current() {
    return this.guesses.length;
  }

  /** Best mark seen so far for each letter (for the keyboard). */
  letterStates() {
    const states = {};
    for (const { word, marks } of this.guesses) {
      for (let i = 0; i < word.length; i++) {
        const prev = states[word[i]];
        if (!prev || RANK[marks[i]] > RANK[prev]) states[word[i]] = marks[i];
      }
    }
    return states;
  }

  /** In hard mode, every hit must stay in place and every near letter must be reused. */
  hardModeProblem(word) {
    const w = word.toUpperCase();
    for (const { word: prev, marks } of this.guesses) {
      for (let i = 0; i < prev.length; i++) {
        if (marks[i] === 'hit' && w[i] !== prev[i]) {
          return `Letter ${i + 1} must be ${prev[i]}`;
        }
      }
      const need = new Map();
      for (let i = 0; i < prev.length; i++) {
        if (marks[i] !== 'miss') need.set(prev[i], (need.get(prev[i]) || 0) + 1);
      }
      for (const [ch, count] of need) {
        const have = [...w].filter((c) => c === ch).length;
        if (have < count) return `Guess must contain ${ch}`;
      }
    }
    return null;
  }

  /**
   * @returns {{ok:true, marks:string[], status:string} | {ok:false, error:string}}
   */
  guess(word) {
    if (this.status !== 'playing') return { ok: false, error: 'Round is over' };
    const w = String(word || '').toUpperCase();
    if (w.length !== WORD_LENGTH) return { ok: false, error: 'Not enough letters' };
    if (!/^[A-Z]+$/.test(w)) return { ok: false, error: 'Letters only' };
    if (!isValidWord(w)) return { ok: false, error: 'Not in word list' };
    if (this.strict) {
      for (const [i,old] of this.guesses.entries()) {
        const expected = scoreGuess(old.word,w);
        if (expected.some((mark,j)=>mark!==old.marks[j])) {
          return {ok:false,error:'Conflicts with row '+(i+1)+' · review its marks'};
        }
      }
    }
    if (this.hardMode) {
      const problem = this.hardModeProblem(w);
      if (problem) return { ok: false, error: problem };
    }
    const marks = scoreGuess(w, this.answer);
    this.guesses.push({ word: w, marks });
    if (w === this.answer) this.status = 'won';
    else if (this.guesses.length >= MAX_GUESSES) this.status = 'lost';
    return { ok: true, marks, status: this.status };
  }

  review() {
    return this.guesses.map(({word,marks})=>{
      const notes=[];
      for (const c of new Set(word)) {
        const letters=marks.filter((_,i)=>word[i]===c);
        if (letters.length<2) continue;
        const used=letters.filter(m=>m!=='miss').length;
        notes.push(c+' · '+(used<letters.length?'exactly ':'at least ')+used+
          (used<letters.length && used ? ' (extra copies grey)' : ''));
      }
      return word+' '+marks.map(m=>({hit:'✓',near:'●',miss:'×'})[m]).join(' ')+(notes.length?' — '+notes.join(', '):'');
    });
  }

  /** Spoiler-free grid of the guesses so far. */
  shareGrid() {
    const icon = { hit: '🟦', near: '🟧', miss: '⬛' };
    return this.guesses.map((g) => g.marks.map((m) => icon[m]).join('')).join('\n');
  }

  toJSON() {
    return { answer: this.answer, strict:this.strict, hardMode: this.hardMode, guesses: this.guesses.map((g) => g.word), status: this.status };
  }

  static fromJSON(data) {
    const game = new FiveGuessGame({ answer: data.answer, hardMode: data.hardMode, strict:data.strict });
    for (const w of data.guesses || []) {
      const marks = scoreGuess(w, game.answer);
      game.guesses.push({ word: String(w).toUpperCase(), marks });
      if (String(w).toUpperCase() === game.answer) game.status = 'won';
      else if (game.guesses.length >= MAX_GUESSES) game.status = 'lost';
    }
    return game;
  }
}
