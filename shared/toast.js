/**
 * CLASSIC ARCADE — Small notices (achievement unlocked, result copied, …)
 */

let stack = null;

function ensureStack() {
  if (stack && document.body.contains(stack)) return stack;
  stack = document.createElement('div');
  stack.className = 'c5-toast-stack';
  stack.setAttribute('role', 'status');
  stack.setAttribute('aria-live', 'polite');
  document.body.appendChild(stack);
  return stack;
}

/**
 * @param {string} title
 * @param {{ icon?: string, detail?: string, duration?: number }} [opts]
 */
export function showToast(title, { icon = '', detail = '', duration = 3600 } = {}) {
  if (typeof document === 'undefined' || !document.body) return;
  const host = ensureStack();
  const toast = document.createElement('div');
  toast.className = 'c5-toast';
  if (icon) {
    const i = document.createElement('span');
    i.className = 'c5-toast-icon';
    i.setAttribute('aria-hidden', 'true');
    i.textContent = icon;
    toast.appendChild(i);
  }
  const copy = document.createElement('div');
  copy.className = 'c5-toast-copy';
  const t = document.createElement('strong');
  t.textContent = title;
  copy.appendChild(t);
  if (detail) {
    const d = document.createElement('span');
    d.textContent = detail;
    copy.appendChild(d);
  }
  toast.appendChild(copy);
  host.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-in'));
  window.setTimeout(() => {
    toast.classList.remove('is-in');
    window.setTimeout(() => toast.remove(), 260);
  }, duration);
}
