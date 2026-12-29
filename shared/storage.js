/**
 * CLASSIC ARCADE — Persistent LocalStorage Wrapper
 * Namespaces all keys under `classic5in1:` and degrades gracefully if storage is unavailable.
 */

const PREFIX = 'classic5in1:';
const memoryStore = new Map();

// Only failed writes live here. A full quota can block writes while existing
// records are still readable, so never test readability by writing a probe.
function localStore() {
  try { return typeof window === 'undefined' ? null : window.localStorage; }
  catch { return null; }
}

const DEFAULT_STATS = Object.freeze({
  highScore: 0,
  bestTime: null,
  gamesPlayed: 0,
  gamesWon: 0,
  bestStreak: 0,
  extra: {},
});

const DEFAULT_SETTINGS = Object.freeze({
  muted: false,
  crt: false,
  volume: 0.8,
  sfxVolume: 1,
  music: false,
  musicVolume: 0.5,
  reduceMotion: false,
  colorblind: false,
  leftHanded: false,
  textSize: 'normal',
  vibrate: false,
});

export const TEXT_SIZES = Object.freeze(['normal', 'large', 'larger']);

function normalizeVolume(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : DEFAULT_SETTINGS.volume;
}

function syncCrtClass(crtEnabled) {
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('crt-enabled', Boolean(crtEnabled));
  }
}

/** Mirror the comfort settings onto <html> so plain CSS can react to them. */
function syncRootAttributes(settings) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  const set = (name, on) => {
    if (on) root.setAttribute(name, on === true ? '' : String(on));
    else root.removeAttribute(name);
  };
  set('data-reduce-motion', settings.reduceMotion);
  set('data-colorblind', settings.colorblind);
  set('data-left-handed', settings.leftHanded);
  set('data-text-size', settings.textSize !== 'normal' ? settings.textSize : false);
}

function normalizeSettings(raw) {
  const next = { ...DEFAULT_SETTINGS, ...raw };
  next.muted = Boolean(next.muted);
  next.crt = Boolean(next.crt);
  next.volume = normalizeVolume(next.volume);
  next.music = Boolean(next.music);
  const fx = Number(next.sfxVolume);
  next.sfxVolume = Number.isFinite(fx) ? Math.max(0, Math.min(1, fx)) : DEFAULT_SETTINGS.sfxVolume;
  const mv = Number(next.musicVolume);
  next.musicVolume = Number.isFinite(mv) ? Math.max(0, Math.min(1, mv)) : DEFAULT_SETTINGS.musicVolume;
  next.reduceMotion = Boolean(next.reduceMotion);
  next.colorblind = Boolean(next.colorblind);
  next.leftHanded = Boolean(next.leftHanded);
  next.textSize = TEXT_SIZES.includes(next.textSize) ? next.textSize : 'normal';
  next.vibrate = Boolean(next.vibrate);
  return next;
}

function announce(type, detail) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

export const storage = {
  get(key, fallback = null) {
    const fullKey = PREFIX + key;
    let raw = memoryStore.get(fullKey);
    if (raw === undefined) {
      try { raw = localStore()?.getItem(fullKey); }
      catch { return fallback; }
    }

    if (raw === null || raw === undefined) {
      return fallback;
    }

    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  set(key, value) {
    const fullKey = PREFIX + key;
    const serialized = JSON.stringify(value);
    const local = localStore();
    if (local) {
      try {
        local.setItem(fullKey, serialized);
        memoryStore.delete(fullKey);
        return value;
      } catch {
        // Keep the newest value in this tab if storage is full or read-only.
      }
    }
    memoryStore.set(fullKey, serialized);
    return value;
  },

  getGameStats(gameId) {
    const saved = this.get(`stats:${gameId}`, null);
    if (!saved || typeof saved !== 'object') {
      return {
        ...DEFAULT_STATS,
        extra: {},
      };
    }
    return {
      ...DEFAULT_STATS,
      ...saved,
      extra: {
        ...(saved.extra && typeof saved.extra === 'object' ? saved.extra : {}),
      },
    };
  },

  updateGameStats(gameId, patch = {}) {
    const current = this.getGameStats(gameId);
    const next = {
      ...current,
      ...patch,
      extra: {
        ...current.extra,
        ...(patch.extra && typeof patch.extra === 'object' ? patch.extra : {}),
      },
    };

    if (typeof patch.highScore === 'number') {
      next.highScore = Math.max(current.highScore || 0, patch.highScore);
    }
    if (typeof patch.bestStreak === 'number') {
      next.bestStreak = Math.max(current.bestStreak || 0, patch.bestStreak);
    }
    if (typeof patch.bestTime === 'number' && Number.isFinite(patch.bestTime)) {
      next.bestTime =
        current.bestTime === null || current.bestTime === undefined
          ? patch.bestTime
          : Math.min(current.bestTime, patch.bestTime);
    }

    this.set(`stats:${gameId}`, next);
    announce('classic5in1:records', { gameId });
    return next;
  },

  getSettings() {
    const saved = this.get('settings', null);
    return normalizeSettings(saved && typeof saved === 'object' ? saved : {});
  },

  setSettings(patch = {}) {
    const current = this.getSettings();
    const next = normalizeSettings({ ...current, ...patch });

    this.set('settings', next);
    syncCrtClass(next.crt);
    syncRootAttributes(next);
    announce('classic5in1:settings', next);
    return next;
  },

  applySettings() {
    const settings = this.getSettings();
    syncCrtClass(settings.crt);
    syncRootAttributes(settings);
    return settings;
  },
};
