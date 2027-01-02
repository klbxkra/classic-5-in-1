/**
 * CLASSIC ARCADE — Optional chiptune music (off by default)
 *
 * Each screen has a short original loop: a chord progression played as a square-wave
 * arpeggio over a triangle bass, scheduled ahead with the Web Audio clock. It goes
 * through the shared master volume, stops while muted, and pauses when the tab is
 * hidden.
 */
import { getAudioGraph, audio } from './audio.js';
import { storage } from './storage.js';

const C = 60; // middle C

// Chords as semitone offsets from middle C (root, third, fifth[, seventh])
const THEMES = {
  menu: { bpm: 112, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], arp: [0, 1, 2, 1, 0, 2, 1, 2] },
  'word-twister': { bpm: 98, chords: [[2, 5, 9, 12], [-5, -1, 2, 5], [0, 4, 7, 11], [-3, 0, 4, 7]], arp: [0, 2, 1, 3, 2, 1, 3, 2] },
  'penguin-plunge': { bpm: 126, chords: [[5, 9, 12], [0, 4, 7], [2, 5, 9], [-2, 2, 5]], arp: [0, 1, 2, 1, 2, 1, 0, 1] },
  hangman: { bpm: 92, chords: [[-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-5, -1, 2]], arp: [0, 1, 2, 0, 1, 2, 1, 0] },
  minesweeper: { bpm: 118, chords: [[4, 7, 11], [0, 4, 7], [2, 6, 9], [-1, 3, 6]], arp: [0, 2, 1, 2, 0, 2, 1, 2] },
  'five-guess': { bpm: 104, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [2, 5, 9, 12]], arp: [0, 2, 1, 3, 0, 2, 3, 1] },
  klondike: { bpm: 88, chords: [[-5, -1, 2, 5], [0, 4, 7], [-3, 0, 4], [2, 5, 9]], arp: [0, 1, 2, 1, 3, 1, 2, 1] },
  sudoku: { bpm: 96, chords: [[-3, 0, 4, 7], [-8, -5, -1, 2], [-5, -1, 2], [0, 4, 7, 11]], arp: [0, 2, 1, 2, 3, 2, 1, 2] },
  'iron-bastion': { bpm: 140, chords: [[-3, 0, 4], [-5, -1, 2], [-7, -3, 0], [-8, -4, -1]], arp: [0, 0, 2, 1, 0, 0, 2, 1] },
};

// Reuse the collection's existing settings for the corresponding game genres.
THEMES['prism-break'] = THEMES['iron-bastion'];
THEMES.emberwild = THEMES.sudoku;
THEMES.switchyard = THEMES.sudoku;
THEMES.freecell = THEMES.klondike;
THEMES['pixel-picnic'] = THEMES.sudoku;

const STEPS_PER_BAR = 8; // eighth notes
const LOOKAHEAD_MS = 40;
const SCHEDULE_AHEAD = 0.18;

let theme = THEMES.menu;
let bus = null;
let timer = null;
let step = 0;
let nextTime = 0;
let wanted = false;

const freq = (semi) => 440 * Math.pow(2, (C + semi - 69) / 12);

function voice(ctx, type, f, t, dur, gain) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(gain, t + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp);
  amp.connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function scheduleStep(ctx, s, t) {
  const stepDur = 60 / theme.bpm / 2;
  const bar = Math.floor(s / STEPS_PER_BAR) % theme.chords.length;
  const chord = theme.chords[bar];
  const inBar = s % STEPS_PER_BAR;
  // Lead: arpeggio an octave up, every other bar a little higher for movement
  const tone = chord[theme.arp[inBar] % chord.length] + 12 + (Math.floor(s / (STEPS_PER_BAR * theme.chords.length)) % 2 ? 12 : 0);
  voice(ctx, 'square', freq(tone), t, stepDur * 0.9, 0.035);
  // Bass: chord root on beats 1 and 3
  if (inBar % 4 === 0) voice(ctx, 'triangle', freq(chord[0] - 24), t, stepDur * 3.6, 0.11);
}

function tick() {
  const graph = getAudioGraph();
  if (!graph || !bus) return;
  const { ctx } = graph;
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + SCHEDULE_AHEAD) {
    scheduleStep(ctx, step, nextTime);
    nextTime += 60 / theme.bpm / 2;
    step += 1;
  }
}

function start() {
  if (timer) return;
  const graph = getAudioGraph();
  if (!graph) return;
  const { ctx, master } = graph;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  bus = ctx.createGain();
  bus.gain.value = storage.getSettings().musicVolume;
  bus.connect(master);
  step = 0;
  nextTime = ctx.currentTime + 0.08;
  timer = window.setInterval(tick, LOOKAHEAD_MS);
  tick();
}

function stop() {
  if (timer) window.clearInterval(timer);
  timer = null;
  if (bus) {
    const graph = getAudioGraph();
    const old = bus;
    bus = null;
    if (graph) {
      old.gain.setTargetAtTime(0.0001, graph.ctx.currentTime, 0.05);
      window.setTimeout(() => old.disconnect(), 400);
    } else {
      old.disconnect();
    }
  }
}

function shouldPlay() {
  const s = storage.getSettings();
  return wanted && s.music && !s.muted && document.visibilityState !== 'hidden';
}

function sync() {
  if (shouldPlay()) start();
  else stop();
  if (bus) {
    const graph = getAudioGraph();
    if (graph) bus.gain.setTargetAtTime(storage.getSettings().musicVolume, graph.ctx.currentTime, 0.05);
  }
}

/**
 * Start this page's loop when music is switched on. Browsers only allow sound after
 * a tap or key press, so the first one starts it.
 * @param {keyof THEMES | string} themeId
 */
export function initMusic(themeId = 'menu') {
  theme = THEMES[themeId] || THEMES.menu;
  const kick = () => {
    wanted = true;
    audio.unlock();
    sync();
  };
  window.addEventListener('pointerdown', kick, { once: true, capture: true, passive: true });
  window.addEventListener('keydown', kick, { once: true, capture: true, passive: true });
  window.addEventListener('classic5in1:settings', () => {
    // Settings change after a tap, so sound is allowed by now
    wanted = true;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
}

export const MUSIC_THEMES = Object.keys(THEMES);
