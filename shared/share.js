/**
 * CLASSIC 5-IN-1 — Share a spoiler-free result
 * Uses the phone's share sheet where there is one, otherwise copies to the clipboard.
 */

function legacyCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/**
 * @returns {Promise<'shared'|'copied'|'cancelled'|'failed'>}
 */
export async function shareText(text) {
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Fall through to copying
    }
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      // Fall through to the old way
    }
  }
  return legacyCopy(text) ? 'copied' : 'failed';
}

/** A row of squares, e.g. misses ❌❌⬜⬜⬜⬜ */
export function blocks(filled, total, on = '🟥', off = '⬜') {
  const f = Math.max(0, Math.min(total, filled));
  return on.repeat(f) + off.repeat(Math.max(0, total - f));
}
