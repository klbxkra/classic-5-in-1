#!/usr/bin/env node
/**
 * Builds games/five-guess/words.js from Word Twister's SCOWL-based list.
 *
 *   node tools/build-five-guess.mjs [<path-to-scowl>/final]
 *
 * - ANSWERS: common 5-letter words (SCOWL levels 10–35), minus plurals, past tenses and
 *   a few unkind words, in a fixed shuffled order. Daily #n uses ANSWERS[n - 1], so the
 *   order must never change once released: new words may only be appended.
 * - GUESSES: every other 5-letter word the game accepts as a guess: Word Twister's CORE
 *   and BONUS words, plus SCOWL levels up to 80 (English, American and British
 *   spellings) when a SCOWL folder is given. Without one, the extra guesses already in
 *   words.js are kept, so the list never shrinks.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORE_WORDS, BONUS_WORDS } from '../games/word-twister/wordlist.js';
import { BLOCKLIST } from './blocklist.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'games', 'five-guess', 'words.js');
const scowlDir = process.argv[2];

// Accept guesses up to SCOWL's "obscure words" level, so common openers like ADIEU,
// SALET or OUIJA aren't turned away (answers stay common words).
const GUESS_LEVEL = 80;
const GUESS_LEVELS = [10, 20, 35, 40, 50, 55, 60, 70, 80].filter((n) => n <= GUESS_LEVEL);

const split = (rows) => rows.join(' ').split(/\s+/).filter(Boolean);
const five = (w) => /^[a-z]{5}$/.test(w);

// Fine as guesses, not as the word everyone gets for the day
const NOT_ANSWERS = new Set('bigot idiot drunk moron dummy devil cynic satan hitch gipsy loony nutty'.split(' '));

const isPlural = (w) => /[^s]s$/.test(w) && !/(us|is)$/.test(w);
const isPast = (w) => /ed$/.test(w);

const core = [...new Set(split(CORE_WORDS).filter(five))].sort();
const bonus = [...new Set(split(BONUS_WORDS).filter(five))].sort();

const avoid = new Set(`
  abler apter awing axing barer baser bawdy booty bosom bowel buxom cigar cocky coyer cuing
  dimer direr dopey dumpy dunce dunno enema erect fagot fatty fetid gayer genii gimme gonna
  groin grope haler halon harem huger kinda kinky lamer laxer lemme leper liker loser lusty
  lynch mamma manic maria muter nappy ninny noose nuder obese opium ovary paler penis purer
  rawer retch rifer riper ruder ruing sager saner shyer sissy sizer slier sorer sorta spank
  sperm spook surer thong tramp truer trump unman urine uteri viler vodka wanna weest wryer
`.trim().split(/\s+/));
const expanded = [...core];
if (scowlDir && !fs.existsSync(path.join(scowlDir, 'english-words.10'))) {
  console.error('Usage: node tools/build-five-guess.mjs [<scowl>/final]');
  process.exit(1);
}
if (scowlDir) {
  for (const variant of ['english', 'american']) {
    const file = path.join(scowlDir, variant + '-words.35');
    if (!fs.existsSync(file)) continue;
    for (const w of fs.readFileSync(file, 'latin1').split(/\s+/)) {
      if (five(w) && !avoid.has(w) && !BLOCKLIST.has(w)) expanded.push(w);
    }
  }
}
const answers = [...new Set(expanded)].sort().filter((w) => !isPlural(w) && !isPast(w) && !NOT_ANSWERS.has(w));

// Keep the released order: existing answers stay where they are, new ones go at the end
let previous = [];
if (fs.existsSync(outFile)) {
  const text = fs.readFileSync(outFile, 'utf8');
  const m = text.match(/export const ANSWERS = \[([\s\S]*?)\];/);
  if (m) previous = split(m[1].replace(/['",]/g, ' ').split('\n'));
}

// Extra guesses: from SCOWL when given, otherwise the ones already in words.js
let extra = [];
if (scowlDir) {
  for (const level of GUESS_LEVELS) {
    for (const variant of ['english', 'american', 'british', 'canadian', 'australian', 'variant_1', 'variant_2', 'variant_3', 'british_variant_1', 'american_variant_1']) {
      const file = path.join(scowlDir, `${variant}-words.${level}`);
      if (!fs.existsSync(file)) continue;
      for (const raw of fs.readFileSync(file, 'latin1').split(/\r?\n/)) {
        const w = raw.trim();
        if (five(w) && !BLOCKLIST.has(w)) extra.push(w);
      }
    }
  }
} else if (fs.existsSync(outFile)) {
  const m = fs.readFileSync(outFile, 'utf8').match(/export const GUESSES = \[([\s\S]*?)\];/);
  if (m) extra = split(m[1].replace(/['",]/g, ' ').split('\n'));
}

// Fixed-seed shuffle (mulberry32) so a fresh build is reproducible
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(0x5f1e55);
const fresh = answers.filter((w) => !previous.includes(w));
for (let i = fresh.length - 1; i > 0; i--) {
  const j = Math.floor(rng() * (i + 1));
  [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
}
const ordered = [...previous, ...fresh];
const answerSet = new Set(ordered);
const guesses = [...new Set([...core, ...bonus, ...extra])].filter((w) => !answerSet.has(w) && !BLOCKLIST.has(w)).sort();

function rows(words, perRow = 14) {
  const out = [];
  for (let i = 0; i < words.length; i += perRow) out.push(`  '${words.slice(i, i + perRow).join(' ')}',`);
  return out.join('\n');
}

const body = `/**
 * GENERATED by tools/build-five-guess.mjs from SCOWL.
 * Do not edit by hand. Daily #n uses ANSWERS[n - 1], so never reorder ANSWERS.
 * SCOWL is Copyright 2000-2018 Kevin Atkinson (see CREDITS.md).
 *
 * ANSWERS: ${ordered.length} common words. GUESSES: ${guesses.length} more words accepted as guesses.
 */

export const ANSWERS = [
${rows(ordered)}
];

export const GUESSES = [
${rows(guesses)}
];
`;

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, body);
console.log(`Wrote ${path.relative(root, outFile)}: ${ordered.length} answers, ${guesses.length} extra guesses.`);
