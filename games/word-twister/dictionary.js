/**
 * Word Twister dictionary.
 *
 * Words come from wordlist.js, generated from SCOWL by tools/build-wordlist.mjs:
 *   - CORE words are the common words a round can ask the player to find.
 *   - BONUS words are less common. Only the new rack's own answer gets a required slot.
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

/** True for a real word that is eligible for bonus points when it isn't one of the round's slots. */
export function isBonusWord(word) {
  return BONUS_SET.has(String(word).toUpperCase());
}

// Index anagrams once. A seven-letter rack has at most 128 distinct
// subsets, including the empty one, regardless of dictionary size.
const families = new Map();
for (const word of DICTIONARY_WORDS) {
  const key = [...word].sort().join('');
  if (!families.has(key)) families.set(key, []);
  families.get(key).push(word);
}

export function getValidSubwords(rack) {
  const word = String(rack).toUpperCase();
  const sorted = [...word].sort();
  const results = [];
  function visit(key, start) {
    const group = families.get(key);
    if (group) results.push(...group);
    for (let i = start; i < sorted.length; i++) {
      if (i === start || sorted[i] !== sorted[i - 1]) visit(key + sorted[i], i + 1);
    }
  }
  visit('', 0);
  if (extraRacks.has(word)) results.push(word);
  return results.sort((a, b) => a.length - b.length || a.localeCompare(b));
}

export const RACKS_6 = RACK_WORDS_6.map((w) => w.toUpperCase());
export const RACKS_7 = RACK_WORDS_7.map((w) => w.toUpperCase());
const extraRacks = new Set([...RACKS_6, ...RACKS_7].filter(w => !DICTIONARY_SET.has(w)));
