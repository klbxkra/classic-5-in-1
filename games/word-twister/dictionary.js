/**
 * Word Twister dictionary.
 *
 * Words come from wordlist.js, generated from SCOWL by tools/build-wordlist.mjs:
 *   - CORE words are the common words a round can ask the player to find.
 *   - BONUS words are real but less common: accepted for extra points, never required.
 */
import { CORE_WORDS, BONUS_WORDS, RACK_WORDS_6, RACK_WORDS_7 } from './wordlist.js';

function letterCounts(str) {
  const counts = new Map();
  for (const ch of str) counts.set(ch, (counts.get(ch) || 0) + 1);
  return counts;
}

/** True when every letter of `word` is available in `rack` (respecting repeats). */
export function canFormFromRack(word, rack) {
  const have = letterCounts(rack);
  for (const [ch, need] of letterCounts(word)) {
    if ((have.get(ch) || 0) < need) return false;
  }
  return true;
}

export const DICTIONARY_WORDS = CORE_WORDS.map((w) => w.toUpperCase()).sort();
export const DICTIONARY_SET = new Set(DICTIONARY_WORDS);
export const BONUS_SET = new Set(BONUS_WORDS.map((w) => w.toUpperCase()));

/** True for a real word that is accepted for extra points but is not one of a round's slots. */
export function isBonusWord(word) {
  return BONUS_SET.has(String(word).toUpperCase());
}

/**
 * All CORE words (3+ letters) that can be formed from the rack,
 * sorted by length then alphabetically.
 */
export function getValidSubwords(rack) {
  const upperRack = String(rack).toUpperCase();
  const have = letterCounts(upperRack);
  const results = [];
  for (const word of DICTIONARY_WORDS) {
    if (word.length > upperRack.length) continue;
    let ok = true;
    for (const [ch, need] of letterCounts(word)) {
      if ((have.get(ch) || 0) < need) {
        ok = false;
        break;
      }
    }
    if (ok) results.push(word);
  }
  return results.sort((a, b) => a.length - b.length || a.localeCompare(b));
}

export const RACKS_6 = RACK_WORDS_6.map((w) => w.toUpperCase());
export const RACKS_7 = RACK_WORDS_7.map((w) => w.toUpperCase());
