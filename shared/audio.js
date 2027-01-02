/**
 * CLASSIC ARCADE — Zero-Dependency Web Audio API Synthesizer
 * - Cozy warm wooden/marimba/chime UI sounds (Stardew Valley / Minecraft inspired)
 * - Authentic classic SFX tailored to each game
 * - Safe automatic unlock on first user gesture (iOS Safari compatible)
 */

import { storage } from './storage.js';

let ctx = null;
let noiseBuffer = null;
let { muted, volume, sfxVolume } = storage.getSettings();
let primed = false;
let effects = null;
let master = null;
let unlockBound = false;

function getAudioContextClass() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function ensureContext() {
  if (ctx) return ctx;
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return null;
  try {
    ctx = new AudioCtx();
  } catch {
    return null;
  }
  // Every sound goes through one master gain, so the volume setting applies to all
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  effects = ctx.createGain();
  effects.gain.value = sfxVolume;
  effects.connect(master);
  master.connect(ctx.destination);
  return ctx;
}

const minInterval = { menuHover: .09, menuFilter: .045, menuLaunch: .12, uiHover: .07, step: .055, tankShoot: .042, tankBoom: .06,
  steelHit: .047, brickHit: .035, prism: .026, paddle: .042, cardReject: .1 };
const lastPlay = new Map();

function getNoiseBuffer(ac) {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ac.sampleRate * 1.0);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playTone(ac, {
  type = 'sine',
  freq = 440,
  endFreq = null,
  start = 0,
  duration = 0.12,
  gain = 0.18,
  attack = 0.008,
  filterFreq = null,
}) {
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const amp = ac.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
  }

  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(attack, duration * 0.4));
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  if (filterFreq) {
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    osc.connect(filter);
    filter.connect(amp);
  } else {
    osc.connect(amp);
  }

  amp.connect(effects);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Warm wooden marimba / kalimba voice (fundamental + gentle 2nd harmonic) */
function playMarimba(ac, freq, start = 0, duration = 0.16, gain = 0.16) {
  playTone(ac, {
    type: 'sine',
    freq,
    start,
    duration,
    gain,
    attack: 0.005,
  });
  playTone(ac, {
    type: 'triangle',
    freq: freq * 2,
    start,
    duration: duration * 0.45,
    gain: gain * 0.28,
    attack: 0.003,
    filterFreq: 2600,
  });
}

function playNoise(ac, {
  start = 0,
  duration = 0.1,
  gain = 0.15,
  filterType = 'bandpass',
  freq = 1200,
  endFreq = null,
  q = 1.2,
}) {
  const t0 = ac.currentTime + start;
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);

  const filter = ac.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, t0);
  if (endFreq !== null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
  }
  filter.Q.setValueAtTime(q, t0);

  const amp = ac.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.008, duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(effects);

  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

const SOUNDS = {
  /* ---------------- UI / Cozy (Stardew / Minecraft inspired) ---------------- */
  // Short, non-looping effects. Keep repeatable actions softer than rewards.
  undo(ac) {
    playNoise(ac, { duration: .09, freq: 2400, endFreq: 550, gain: .09 });
    playTone(ac, { freq: 460, endFreq: 225, duration: .09, gain: .075 });
  },
  redo(ac) {
    playNoise(ac, { duration: .08, freq: 550, endFreq: 2400, gain: .09 });
    playTone(ac, { freq: 225, endFreq: 460, duration: .09, gain: .075 });
  },
  erase(ac) {
    playNoise(ac, { duration: .07, freq: 2100, endFreq: 680, gain: .10 });
  },
  ink(ac) {
    playTone(ac, { freq: 380, endFreq: 180, duration: .059, gain: .1 });
    playNoise(ac, { duration: .025, freq: 1050, gain: .07 });
  },
  cross(ac) {
    for (const start of [0, .034]) playNoise(ac, { start, duration: .045, freq: 2700, endFreq: 1800, gain: .1 });
  },
  line(ac) {
    playTone(ac, { freq: 620, endFreq: 1020, duration: .13, gain: .10 });
    playTone(ac, { freq: 1630, duration: .11, gain: .036 });
  },
  step(ac) {
    playNoise(ac, { duration: .055, freq: 620, gain: .13 });
    playTone(ac, { freq: 175, endFreq: 95, duration: .049, gain: .065 });
  },
  crate(ac, { docked }) {
    playNoise(ac, { duration: .15, freq: 780, endFreq: 310, gain: .2 });
    playTone(ac, { start: .07, freq: 195, endFreq: 85, duration: .13, gain: .16 });
    if (docked) playTone(ac, { start: .09, freq: 1040, duration: .23, gain: .105 });
  },
  wildCry(ac, { id=0 }) {
    const base=320+id%6*61;
    playTone(ac,{type:'triangle',freq:base,endFreq:base*2.4,duration:.13,gain:.085});
    playTone(ac,{type:'square',freq:base*1.8,endFreq:base*.74,start:.085,duration:.18,gain:.042,filterFreq:1600});
  },
  wildStrike(ac, { strong=false }) {
    playNoise(ac,{freq:3400,endFreq:350,duration:.19,gain:.18});
    playTone(ac,{type:'triangle',freq:strong?400:245,endFreq:45,start:.055,duration:.21,gain:.18});
    if (strong) playNoise(ac,{freq:1000,endFreq:120,start:.11,duration:.18,gain:.2});
  },
  wildLight(ac) {
    playNoise(ac,{freq:480,endFreq:3200,duration:.32,gain:.08});
    for (const [i,freq] of [690,1110,1795].entries())
      playTone(ac,{freq,endFreq:freq*1.06,start:i*.055,duration:.38,gain:.06});
  },
  prism(ac, { armored, burst, combo = 0 }) {
    const freq = armored ? 395 : 795 + Math.min(combo, 12) * 36;
    playTone(ac, { freq, duration: .145, gain: .104 });
    playTone(ac, { freq: freq * 2.61, duration: .094, gain: .046 });
    if (burst) playNoise(ac, { duration: .21, freq: 3500, endFreq: 180, gain: .17 });
  },
  paddle(ac) {
    playTone(ac, { freq: 250, endFreq: 390, duration: .075, gain: .11 });
  },
  guard(ac) {
    playNoise(ac, { duration: .14, freq: 800, endFreq: 3900, gain: .1 });
    playTone(ac, { freq: 430, endFreq: 1480, duration: .15, gain: .115 });
  },
  unflag(ac) {
    playTone(ac, { type: 'triangle', freq: 850, endFreq: 470, duration: .06, gain: .11 });
  },
  // Arcade menu. Short sweeps and clicks keep browsing quieter than launching.
  menuHover(ac) {
    playTone(ac, { type:'triangle', freq:900, endFreq:1190, duration:.043, gain:.035, attack:.003 });
  },
  menuFilter(ac) {
    playNoise(ac, { duration:.031, freq:2100, endFreq:950, gain:.05 });
    playTone(ac, { type:'square', freq:500, endFreq:770, duration:.086, gain:.074, filterFreq:1700, attack:.003 });
  },
  menuStar(ac) {
    playTone(ac, { type:'triangle', freq:620, endFreq:1470, duration:.14, gain:.12 });
    playTone(ac, { start:.049, freq:1530, endFreq:1570, duration:.23, gain:.087 });
    playTone(ac, { start:.056, freq:2380, duration:.12, gain:.023 });
  },
  menuOpen(ac) {
    playTone(ac, { type:'triangle', freq:300, endFreq:790, duration:.15, gain:.126 });
    playNoise(ac, { duration:.115, freq:480, endFreq:2250, gain:.085 });
    playTone(ac, { start:.053, type:'square', freq:850, endFreq:990, duration:.092, gain:.049, filterFreq:1670 });
  },
  menuClose(ac) {
    playTone(ac, { type:'triangle', freq:620, endFreq:230, duration:.105, gain:.096 });
    playNoise(ac, { duration:.043, freq:1550, endFreq:350, gain:.053 });
  },
  menuLaunch(ac) {
    playTone(ac, { type:'square', freq:365, endFreq:1220, duration:.115, gain:.102, attack:.002, filterFreq:2050 });
    playTone(ac, { type:'triangle', freq:185, endFreq:415, duration:.094, gain:.115, attack:.003 });
    playNoise(ac, { duration:.037, freq:1440, gain:.081 });
  },

  uiClick(ac) {
    playMarimba(ac, 523.25, 0, 0.08, 0.14);
    playTone(ac, { type: 'sine', freq: 784, endFreq: 660, start: 0, duration: 0.04, gain: 0.05 });
  },

  uiHover(ac) {
    playTone(ac, { type: 'sine', freq: 620, endFreq: 700, start: 0, duration: 0.035, gain: 0.04, attack: 0.004 });
  },

  cardSelect(ac) {
    playMarimba(ac, 523.25, 0, 0.14, 0.15);
    playMarimba(ac, 783.99, 0.055, 0.22, 0.16);
  },

  toggle(ac) {
    playTone(ac, { type: 'triangle', freq: 420, endFreq: 640, start: 0, duration: 0.065, gain: 0.12, filterFreq: 1800 });
  },

  win(ac) {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, i) => playMarimba(ac, n, i * 0.075, 0.34, 0.16));
  },

  lose(ac) {
    const notes = [392.0, 349.23, 329.63, 261.63];
    notes.forEach((n, i) => playMarimba(ac, n, i * 0.11, 0.28, 0.14));
  },

  /* ---------------- Text Twist ---------------- */
  tileTap(ac) {
    playMarimba(ac, 460, 0, 0.065, 0.15);
    playNoise(ac, { duration: 0.022, gain: 0.045, filterType: 'bandpass', freq: 1800, q: 2.0 });
  },

  twist(ac) {
    const notes = [440, 554.37, 659.25, 587.33];
    notes.forEach((n, i) => playMarimba(ac, n, i * 0.032, 0.09, 0.11));
  },

  correct(ac) {
    playMarimba(ac, 587.33, 0, 0.14, 0.16);
    playMarimba(ac, 880.0, 0.065, 0.24, 0.17);
  },

  pangram(ac) {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((n, i) => playMarimba(ac, n, i * 0.055, 0.42, 0.17));
  },

  wrong(ac) {
    playTone(ac, { type: 'triangle', freq: 210, endFreq: 165, start: 0, duration: 0.14, gain: 0.16, filterFreq: 900 });
    playTone(ac, { type: 'sine', freq: 155, endFreq: 125, start: 0.04, duration: 0.14, gain: 0.12 });
  },

  tick(ac) {
    playTone(ac, { type: 'triangle', freq: 920, endFreq: 680, start: 0, duration: 0.03, gain: 0.08, filterFreq: 2000 });
  },

  /* ---------------- Penguin Plunge ---------------- */
  phraseHit(ac) {
    playTone(ac, { type: 'sine', freq: 330, endFreq: 660, start: 0, duration: 0.13, gain: 0.15 });
    playMarimba(ac, 783.99, 0.07, 0.2, 0.15);
  },

  phraseMiss(ac, { strikes = 1 }) {
    playNoise(ac, { freq: 3600, endFreq: 400, duration: .08 + .04 * strikes, gain: .15 });
    playTone(ac, { type: 'triangle', freq: 340 - 40 * strikes, endFreq: 92, duration: .18, gain: .12 });
  },

  phraseWin(ac) {
    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.08, 0.16, 0.24, 0.34];
    notes.forEach((n, i) => playMarimba(ac, n, times[i], 0.3, 0.17));
  },

  phraseLose(ac) {
    const notes = [349.23, 329.63, 311.13, 261.63];
    notes.forEach((n, i) => {
      playTone(ac, {
        type: 'sawtooth',
        freq: n,
        endFreq: i === 3 ? n * 0.88 : n,
        start: i * 0.17,
        duration: i === 3 ? 0.42 : 0.16,
        gain: 0.09,
        filterFreq: 850,
      });
    });
  },

  /* ---------------- Hangman ---------------- */
  chalkWrite(ac) {
    playNoise(ac, { start: 0, duration: 0.09, gain: 0.09, filterType: 'bandpass', freq: 2600, endFreq: 3400, q: 2.4 });
    playMarimba(ac, 659.25, 0.03, 0.11, 0.11);
  },

  chalkWrong(ac) {
    playNoise(ac, { start: 0, duration: 0.08, gain: 0.07, filterType: 'lowpass', freq: 900 });
    playTone(ac, { type: 'triangle', freq: 220, endFreq: 145, start: 0, duration: 0.18, gain: 0.15, filterFreq: 700 });
  },

  hint(ac) {
    playMarimba(ac, 880, 0, 0.18, 0.13);
    playMarimba(ac, 1174.66, 0.08, 0.28, 0.13);
  },

  /* ---------------- Minesweeper ---------------- */
  mineReveal(ac) {
    playTone(ac, { type: 'sine', freq: 540, endFreq: 420, start: 0, duration: 0.045, gain: 0.12 });
  },

  mineCascade(ac) {
    const freqs = [523.25, 659.25, 783.99, 987.77];
    freqs.forEach((f, i) => {
      playTone(ac, { type: 'sine', freq: f, start: i * 0.032, duration: 0.09, gain: 0.09 });
    });
  },

  mineFlag(ac) {
    playTone(ac, { type: 'triangle', freq: 720, endFreq: 960, start: 0, duration: 0.045, gain: 0.13 });
    playNoise(ac, { duration: 0.025, gain: 0.05, filterType: 'highpass', freq: 2200 });
  },

  mineBoom(ac) {
    playNoise(ac, { start: 0, duration: 0.45, gain: 0.28, filterType: 'lowpass', freq: 950, endFreq: 110, q: 0.8 });
    playTone(ac, { type: 'sawtooth', freq: 130, endFreq: 32, start: 0, duration: 0.4, gain: 0.22, filterFreq: 400 });
  },

  mineWin(ac) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => playMarimba(ac, n, i * 0.085, 0.34, 0.16));
  },

  /* ---------------- Iron Bastion (8-bit square/noise) ---------------- */
  tankShoot(ac) {
    playTone(ac, { type: 'square', freq: 720, endFreq: 170, start: 0, duration: 0.085, gain: 0.11, attack: 0.002 });
    playNoise(ac, { start: 0, duration: 0.035, gain: 0.07, filterType: 'highpass', freq: 1600 });
  },

  brickHit(ac) {
    playNoise(ac, { start: 0, duration: 0.07, gain: 0.14, filterType: 'bandpass', freq: 950, endFreq: 420, q: 1.0 });
    playTone(ac, { type: 'square', freq: 220, endFreq: 95, start: 0, duration: 0.06, gain: 0.09, attack: 0.002 });
  },

  steelHit(ac) {
    playTone(ac, { type: 'square', freq: 1180, endFreq: 880, start: 0, duration: 0.055, gain: 0.1, attack: 0.001 });
    playTone(ac, { type: 'square', freq: 1560, start: 0.02, duration: 0.045, gain: 0.07, attack: 0.001 });
  },

  tankBoom(ac) {
    playNoise(ac, { start: 0, duration: 0.34, gain: 0.22, filterType: 'lowpass', freq: 1100, endFreq: 160, q: 0.9 });
    playTone(ac, { type: 'square', freq: 170, endFreq: 44, start: 0, duration: 0.28, gain: 0.13, attack: 0.002 });
  },

  powerup(ac) {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, i) => {
      playTone(ac, { type: 'square', freq: n, start: i * 0.048, duration: 0.07, gain: 0.1, attack: 0.002 });
    });
  },

  stageStart(ac) {
    // Short rising deployment fanfare
    const melody = [
      [293.66, 0.00, 0.10],
      [349.23, 0.11, 0.10],
      [440.0, 0.22, 0.10],
      [587.33, 0.33, 0.18],
      [523.25, 0.53, 0.10],
      [587.33, 0.65, 0.30],
    ];
    melody.forEach(([f, s, d]) => {
      playTone(ac, { type: 'square', freq: f, start: s, duration: d, gain: 0.11, attack: 0.003 });
      playTone(ac, { type: 'triangle', freq: f * 0.5, start: s, duration: d, gain: 0.09, attack: 0.003 });
    });
  },

  /* ---------------- Klondike ---------------- */
  cardFlip(ac) {
    playNoise(ac, { start: 0, duration: 0.05, gain: 0.08, filterType: 'bandpass', freq: 2400, endFreq: 1400, q: 1.4 });
    playTone(ac, { type: 'triangle', freq: 880, endFreq: 1180, start: 0.01, duration: 0.04, gain: 0.05 });
  },

  cardPlace(ac) {
    playNoise(ac, { start: 0, duration: 0.06, gain: 0.1, filterType: 'lowpass', freq: 1500, endFreq: 600, q: 0.8 });
    playMarimba(ac, 392, 0.01, 0.08, 0.08);
  },

  cardFound(ac) {
    playNoise(ac, { start: 0, duration: 0.05, gain: 0.08, filterType: 'lowpass', freq: 1700 });
    playMarimba(ac, 659.25, 0.02, 0.14, 0.14);
    playMarimba(ac, 987.77, 0.07, 0.2, 0.12);
  },

  cardPick(ac) {
    playNoise(ac, { start: 0, duration: 0.04, gain: 0.06, filterType: 'highpass', freq: 2600, q: 0.9 });
    playTone(ac, { type: 'sine', freq: 520, endFreq: 640, start: 0, duration: 0.035, gain: 0.05 });
  },

  cardReject(ac) {
    playNoise(ac, { start: 0, duration: 0.07, gain: 0.08, filterType: 'lowpass', freq: 700, endFreq: 300, q: 0.7 });
    playTone(ac, { type: 'sine', freq: 180, endFreq: 140, start: 0, duration: 0.08, gain: 0.08 });
  },

  /** A riffle: a quick run of soft card clicks */
  cardShuffle(ac) {
    for (let i = 0; i < 14; i++) {
      playNoise(ac, { start: i * 0.022, duration: 0.03, gain: 0.05 + (i % 3) * 0.012, filterType: 'bandpass', freq: 2200 + (i % 4) * 260, q: 1.6 });
    }
    playNoise(ac, { start: 0.32, duration: 0.09, gain: 0.08, filterType: 'lowpass', freq: 1400, endFreq: 500 });
  },

  /** Turning the waste back over onto the stock: one soft sweep */
  cardRecycle(ac) {
    playNoise(ac, { start: 0, duration: 0.18, gain: 0.08, filterType: 'bandpass', freq: 900, endFreq: 2600, q: 0.8 });
    playMarimba(ac, 392, 0.12, 0.1, 0.07);
  },

  /* ---------------- Five Guess ---------------- */
  /** One tile turning over; the pitch tells the result (opts.mark: hit | near | miss) */
  fgFlip(ac, { mark = 'miss' } = {}) {
    playNoise(ac, { start: 0, duration: 0.03, gain: 0.05, filterType: 'highpass', freq: 2000 });
    if (mark === 'hit') playMarimba(ac, 880, 0.01, 0.16, 0.13);
    else if (mark === 'near') playMarimba(ac, 659.25, 0.01, 0.14, 0.11);
    else playTone(ac, { type: 'triangle', freq: 300, endFreq: 260, start: 0.01, duration: 0.08, gain: 0.08, filterFreq: 1200 });
  },

  fgWin(ac) {
    const notes = [659.25, 783.99, 987.77, 1318.5];
    notes.forEach((n, i) => playMarimba(ac, n, i * 0.07, 0.3, 0.15));
    playMarimba(ac, 1567.98, 0.34, 0.5, 0.1);
  },

  /* ---------------- Sudoku ---------------- */
  sdSelect(ac) {
    playTone(ac, { type: 'sine', freq: 1240, endFreq: 1100, start: 0, duration: 0.025, gain: 0.05 });
  },

  sdNote(ac) {
    playNoise(ac, { start: 0, duration: 0.035, gain: 0.05, filterType: 'bandpass', freq: 3200, q: 2 });
  },

  /** A row, column or box finished; opts.step (0..) raises the pitch each time */
  sdUnit(ac, { step = 0 } = {}) {
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
    const base = scale[Math.min(scale.length - 1, Math.max(0, step))];
    playMarimba(ac, base, 0, 0.2, 0.14);
    playMarimba(ac, base * 1.5, 0.06, 0.26, 0.11);
  },

  gameOver(ac) {
    const notes = [
      [392.0, 0.00, 0.16],
      [349.23, 0.18, 0.16],
      [329.63, 0.36, 0.16],
      [261.63, 0.54, 0.42],
    ];
    notes.forEach(([f, s, d]) => {
      playTone(ac, { type: 'square', freq: f, start: s, duration: d, gain: 0.11, attack: 0.003 });
    });
  },
};

function handleGestureUnlock() {
  audio.unlock();
}

function bindGestureUnlock() {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const opts = { capture: true, passive: true };
  window.addEventListener('pointerdown', handleGestureUnlock, opts);
  window.addEventListener('keydown', handleGestureUnlock, opts);
  window.addEventListener('touchstart', handleGestureUnlock, opts);
}

bindGestureUnlock();

/* ---------------- Vibration (Android; iPhone browsers ignore it) ---------------- */
const HAPTICS = {
  wrong: 30,
  chalkWrong: 30,
  phraseMiss: 40,
  cardReject: 20,
  lose: [60, 40, 60],
  phraseLose: [60, 40, 60],
  gameOver: [60, 40, 60],
  mineBoom: [80, 40, 120],
  win: [20, 40, 20, 40, 40],
  pangram: [20, 40, 20, 40, 40],
  phraseWin: [20, 40, 20, 40, 40],
  mineWin: [20, 40, 20, 40, 40],
  fgWin: [20, 40, 20, 40, 40],
};

export function canVibrate() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

function buzz(name) {
  const pattern = HAPTICS[name];
  if (!pattern || !canVibrate() || !storage.getSettings().vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some browsers refuse vibration without a recent tap
  }
}

export const audio = {
  isMuted() {
    return muted;
  },

  setMuted(value) {
    if (muted === Boolean(value)) return muted;
    muted = Boolean(value);
    if (master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, .005);
    storage.setSettings({ muted });
    return muted;
  },

  /** Volume from 0 (silent) to 1 (full). Saved with the other settings. */
  getVolume() {
    return volume;
  },

  setVolume(value) {
    const v = Math.max(0, Math.min(1, Number(value)));
    if (v === volume) return volume;
    volume = Number.isFinite(v) ? v : 0.8;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
    storage.setSettings({ volume });
    return volume;
  },

  getEffectsVolume() { return sfxVolume; },

  setEffectsVolume(value) {
    const v = Math.max(0, Math.min(1, Number(value)));
    if (!Number.isFinite(v) || v === sfxVolume) return;
    sfxVolume = v;
    if (effects) effects.gain.setTargetAtTime(v, ctx.currentTime, .01);
    storage.setSettings({ sfxVolume });
  },

  toggleMute() {
    return this.setMuted(!muted);
  },

  unlock() {
    if (muted) return false;
    if (primed && ctx?.state === 'running') return true;
    const ac = ensureContext();
    if (!ac) return false;
    if (ac.state === 'suspended' || ac.state === 'interrupted') {
      ac.resume().catch(() => {});
    }
    // iOS Safari silent buffer kick
    try {
      const buf = ac.createBuffer(1, 1, ac.sampleRate);
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.connect(ac.destination);
      src.start(0);
      primed = true;
    } catch {
      // Ignore if not yet permitted
    }
    return true;
  },

  /** @param {string} name @param {object} [opts] passed to sounds that take options (e.g. pitch) */
  play(name, opts) {
    buzz(name);
    if (muted || !volume || !sfxVolume) return;
    const synth = SOUNDS[name];
    if (!synth) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended' || ac.state === 'interrupted') {
      ac.resume().catch(() => {});
    }
    if (minInterval[name]) {
      if (ac.currentTime - lastPlay.get(name) < minInterval[name]) return;
      lastPlay.set(name, ac.currentTime);
    }
    try {
      synth(ac, opts || {});
    } catch {
      // Ignore synthesis errors in restricted environments
    }
  },
};

/** The shared AudioContext and master volume node (created on demand), for music. */
export function getAudioGraph() {
  const ac = ensureContext();
  if (!ac) return null;
  return { ctx: ac, master };
}

export function playSfx(name) {
  audio.play(name);
}
