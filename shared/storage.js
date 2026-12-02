/**
 * CLASSIC 5-IN-1 — Persistent LocalStorage Wrapper
 * Namespaces all keys under `classic5in1:` and degrades gracefully if storage is unavailable.
 */

const PREFIX = 'classic5in1:';
const memoryStore = new Map();

function hasLocalStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probe = `${PREFIX}__probe__`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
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
});

function normalizeVolume(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : DEFAULT_SETTINGS.volume;
}

function syncCrtClass(crtEnabled) {
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('crt-enabled', Boolean(crtEnabled));
  }
}

export const storage = {
  get(key, fallback = null) {
    const fullKey = PREFIX + key;
    let raw = null;

    if (hasLocalStorage()) {
      try {
        raw = window.localStorage.getItem(fullKey);
      } catch {
        raw = memoryStore.has(fullKey) ? memoryStore.get(fullKey) : null;
      }
    } else if (memoryStore.has(fullKey)) {
      raw = memoryStore.get(fullKey);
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
    memoryStore.set(fullKey, serialized);

    if (hasLocalStorage()) {
      try {
        window.localStorage.setItem(fullKey, serialized);
      } catch {
        // Quota exceeded or private browsing — keep in memoryStore
      }
    }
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
    return next;
  },

  getSettings() {
    const saved = this.get('settings', null);
    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_SETTINGS };
    }
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      muted: Boolean(saved.muted),
      crt: Boolean(saved.crt),
      volume: normalizeVolume(saved.volume ?? DEFAULT_SETTINGS.volume),
    };
  },

  setSettings(patch = {}) {
    const current = this.getSettings();
    const next = {
      ...current,
      ...patch,
    };
    next.muted = Boolean(next.muted);
    next.crt = Boolean(next.crt);
    next.volume = normalizeVolume(next.volume);

    this.set('settings', next);
    syncCrtClass(next.crt);
    return next;
  },

  applySettings() {
    const settings = this.getSettings();
    syncCrtClass(settings.crt);
    return settings;
  },
};
