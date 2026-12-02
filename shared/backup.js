/**
 * CLASSIC ARCADE — Save backup
 *
 * Everything the games remember lives in this browser's localStorage under the
 * "classic5in1:" prefix (scores, streaks, settings, editor drafts). A backup is a
 * small JSON file with all of it, so records can be moved to another browser or
 * device — including between Safari and the home-screen app on iOS, which keep
 * separate storage.
 */

const PREFIX = 'classic5in1:';
const APP_ID = 'classic-5-in-1';
const FORMAT_VERSION = 1;

function localStore() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** All saved data as a plain object (keys without the prefix). */
export function collectBackup() {
  const store = localStore();
  const data = {};
  if (store) {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key || !key.startsWith(PREFIX) || key.endsWith('__probe__')) continue;
      try {
        data[key.slice(PREFIX.length)] = JSON.parse(store.getItem(key));
      } catch {
        // Skip anything that isn't valid JSON
      }
    }
  }
  return { app: APP_ID, version: FORMAT_VERSION, exportedAt: new Date().toISOString(), data };
}

/** Saves the backup as a file: the share sheet on phones that support it, else a download. */
export async function saveBackupFile() {
  const backup = collectBackup();
  const text = JSON.stringify(backup, null, 2);
  const name = `classic-arcade-backup-${backup.exportedAt.slice(0, 10)}.json`;
  const blob = new Blob([text], { type: 'application/json' });

  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ files: [file], title: 'Classic Arcade backup' });
      return { ok: true, method: 'share', count: Object.keys(backup.data).length };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return { ok: false, cancelled: true };
    // Otherwise fall through to a normal download
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { ok: true, method: 'download', count: Object.keys(backup.data).length };
}

/**
 * Checks a backup file's text. Returns { ok, data, count } or { ok: false, error }.
 * Pure: does not touch storage.
 */
export function parseBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not a Classic Arcade backup (it is not valid JSON).' };
  }
  if (!parsed || parsed.app !== APP_ID || typeof parsed.data !== 'object' || parsed.data === null) {
    return { ok: false, error: 'That file is not a Classic Arcade backup.' };
  }
  if (parsed.version > FORMAT_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version. Update the app and try again.' };
  }
  const keys = Object.keys(parsed.data).filter((k) => /^[\w:.-]{1,80}$/.test(k));
  return { ok: true, data: parsed.data, keys, count: keys.length, exportedAt: parsed.exportedAt || null };
}

/** Writes a parsed backup into storage, replacing the same keys. Returns how many were restored. */
export function applyBackup(parsed) {
  const store = localStore();
  if (!store) throw new Error('Storage is not available in this browser.');
  let n = 0;
  for (const key of parsed.keys) {
    store.setItem(PREFIX + key, JSON.stringify(parsed.data[key]));
    n++;
  }
  return n;
}
