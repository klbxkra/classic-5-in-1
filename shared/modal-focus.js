// Shared overlays are custom dialogs. Keep keyboard navigation inside the open
// one, accounting for disabled or hidden controls that may change while open.
export function containFocus(backdrop) {
  backdrop.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !backdrop.classList.contains('is-open')) return;
    const controls = [...backdrop.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')]
      .filter(el => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (!first || document.activeElement !== (event.shiftKey ? first : last)) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  });
}
