/**
 * CLASSIC ARCADE — Daily challenge core
 *
 * One seeded puzzle per game per calendar day (the player's local date), so everyone
 * who plays on the same day gets the same puzzle. Results and streaks are kept on
 * this device only.
 */
import { storage } from './storage.js';

/** Daily #1 is this date. */
export const DAILY_EPOCH = '2026-12-02';

import { GAME_IDS as DAILY_GAME_IDS } from './catalogue.js';
export { DAILY_GAME_IDS };

/** How many past results to keep per game (streaks are stored separately). */
const KEEP_RESULTS = 60;

function pad(n) {
  return String(n).padStart(2, '0');
}

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function keyToUtcMs(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/** Whole days from a to b (b later = positive). */
export function daysBetween(a, b) {
  return Math.round((keyToUtcMs(b) - keyToUtcMs(a)) / 86400000);
}

export function shiftDay(key, delta) {
  const t = new Date(keyToUtcMs(key) + delta * 86400000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Daily number shown to players: #1 on DAILY_EPOCH. */
export function dailyNumber(key = todayKey()) {
  return Math.max(1, daysBetween(DAILY_EPOCH, key) + 1);
}

/** 32-bit string hash (xmur3-style). */
export function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** Small fast seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same random sequence for everyone playing `gameId` on `key`. */
export function dailyRng(gameId, key = todayKey()) {
  return mulberry32(hashString(`classic5in1|${gameId}|${key}`));
}

/** True when the page was opened as a daily challenge (…/index.html?daily). */
export function isDailyRequested(search = typeof location !== 'undefined' ? location.search : '') {
  return new URLSearchParams(search).has('daily');
}

function emptyRecord() {
  return { results: {}, streak: 0, best: 0, last: null, played: 0, won: 0 };
}

export function getDailyRecord(gameId) {
  const saved = storage.get(`daily:${gameId}`, null);
  if (!saved || typeof saved !== 'object') return emptyRecord();
  return {
    ...emptyRecord(),
    ...saved,
    results: saved.results && typeof saved.results === 'object' ? { ...saved.results } : {},
  };
}

export function getTodayResult(gameId, key = todayKey()) {
  return getDailyRecord(gameId).results[key] || null;
}

/** Streak still alive today: last finished today or yesterday. */
function liveStreak(streak, last, key) {
  if (!last) return 0;
  const gap = daysBetween(last, key);
  return gap === 0 || gap === 1 ? streak : 0;
}

export function getDailyStreak(gameId, key = todayKey()) {
  return streakInfo(getDailyRecord(gameId), key);
}

function streakInfo(rec, key) {
  return { streak: liveStreak(rec.streak, rec.last, key), best: rec.best, played: rec.played, won: rec.won };
}

/** Days on which at least one daily was finished. */
export function getAnyDailyStreak(key = todayKey()) {
  const rec = { streak: 0, best: 0, last: null, total: 0, ...(storage.get('daily:days', null) || {}) };
  return { streak: liveStreak(rec.streak, rec.last, key), best: rec.best, total: rec.total };
}

function bumpStreak(rec, key) {
  if (rec.last === key) return rec;
  const continues = rec.last && daysBetween(rec.last, key) === 1;
  const streak = continues ? rec.streak + 1 : 1;
  return { ...rec, streak, best: Math.max(rec.best || 0, streak), last: key };
}

/**
 * Save today's result. A day can only be recorded once; later calls return the
 * first result unchanged.
 * @param {{won:boolean, score?:number, summary?:string, share?:string}} result
 */
export function recordDailyResult(gameId, result, key = todayKey()) {
  let rec = getDailyRecord(gameId);
  if (rec.results[key]) {
    return { result: rec.results[key], ...getDailyStreak(gameId, key), isNew: false };
  }
  const saved = {
    won: Boolean(result.won),
    score: Number(result.score) || 0,
    summary: String(result.summary || ''),
    share: String(result.share || ''),
    at: Date.now(),
  };
  rec = bumpStreak(rec, key);
  rec.results[key] = saved;
  rec.played += 1;
  if (saved.won) rec.won += 1;

  // Keep only the most recent results
  const dates = Object.keys(rec.results).sort();
  for (const old of dates.slice(0, Math.max(0, dates.length - KEEP_RESULTS))) {
    delete rec.results[old];
  }
  storage.set(`daily:${gameId}`, rec);

  const days = { streak: 0, best: 0, last: null, total: 0, ...(storage.get('daily:days', null) || {}) };
  if (days.last !== key) {
    const next = bumpStreak(days, key);
    next.total = (days.total || 0) + 1;
    storage.set('daily:days', next);
  }

  notifyRecordsChanged(gameId);
  return { result: saved, ...getDailyStreak(gameId, key), isNew: true };
}

/** Today's progress across every game. */
export function dailySummary(key = todayKey()) {
  const games = DAILY_GAME_IDS.map((id) => {
    const rec = getDailyRecord(id);
    return { id, result: rec.results[key] || null, ...streakInfo(rec, key) };
  });
  return { key, number: dailyNumber(key), done: games.filter((g) => g.result).length, games, any: getAnyDailyStreak(key) };
}

/** Milliseconds until the next local midnight. */
export function msUntilNextDaily(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

export function formatCountdown(ms) {
  const mins = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Lets the achievement checker know that records changed. */
export function notifyRecordsChanged(gameId = '') {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('classic5in1:records', { detail: { gameId } }));
  }
}
