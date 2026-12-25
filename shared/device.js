/**
 * CLASSIC ARCADE — Device & Layout Auto-Detection
 *
 * Tags <html> with what kind of device and screen the page is running on so the
 * CSS can pick the best layout, and keeps CSS variables in sync with the space
 * that is really visible (iOS/Android browser bars change it as you scroll/rotate).
 *
 *   data-os      = ios | android | other
 *   data-input   = touch | mouse | hybrid   (hybrid = touch screen + mouse/trackpad)
 *   data-device  = phone | tablet | desktop
 *   data-orient  = portrait | landscape
 *   data-layout  = short-landscape | portrait | wide
 *   data-standalone present when launched as an installed app (PWA)
 *
 *   --app-height     visible viewport height in px
 *   --app-width      visible viewport width in px
 *   --header-height  height of the sticky game header (0 on the launcher)
 *   --content-height --app-height minus the header: the room a game has to fit in
 */

const SHORT_LANDSCAPE_MAX_HEIGHT = 540;

function mq(query) {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

function detectOs() {
  const ua = navigator.userAgent || '';
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  // iPadOS 13+ reports itself as a Mac; a touch-capable "Mac" is an iPad.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(platform) && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

function detectInput() {
  const coarse = mq('(pointer: coarse)');
  const anyFine = mq('(any-pointer: fine)');
  const anyCoarse = mq('(any-pointer: coarse)') || navigator.maxTouchPoints > 0;
  if (coarse) return anyFine ? 'hybrid' : 'touch';
  return anyCoarse ? 'hybrid' : 'mouse';
}

function detectDevice(os, input) {
  const shortSide = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  if (input === 'touch' || os === 'ios' || os === 'android') {
    return shortSide < 600 ? 'phone' : 'tablet';
  }
  return 'desktop';
}

let headerEl = null;
let headerObserver = null;
let rafId = 0;

function measure() {
  rafId = 0;
  const root = document.documentElement;
  const vv = window.visualViewport;
  // visualViewport tracks iOS Safari's collapsing toolbars; ignore it while pinch-zoomed.
  const zoomed = vv && vv.scale > 1.01;
  const h = Math.round(vv && !zoomed ? vv.height : window.innerHeight);
  const w = Math.round(vv && !zoomed ? vv.width : window.innerWidth);
  if (!headerEl || !headerEl.isConnected) headerEl = document.querySelector('.shell-header');
  const headerH = headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 0;

  root.style.setProperty('--app-height', `${h}px`);
  root.style.setProperty('--app-width', `${w}px`);
  root.style.setProperty('--header-height', `${headerH}px`);
  root.style.setProperty('--content-height', `${Math.max(0, h - headerH)}px`);

  const landscape = w > h;
  root.dataset.orient = landscape ? 'landscape' : 'portrait';
  root.dataset.layout = landscape && h <= SHORT_LANDSCAPE_MAX_HEIGHT
    ? 'short-landscape'
    : landscape ? 'wide' : 'portrait';

  // Input can change on hybrids (e.g. tablet keyboard attached), so re-check it too.
  const input = detectInput();
  root.dataset.input = input;
  root.dataset.device = detectDevice(root.dataset.os, input);

  window.dispatchEvent(new CustomEvent('layoutchange', {
    detail: { width: w, height: h, headerHeight: headerH, layout: root.dataset.layout },
  }));
}

function scheduleMeasure() {
  if (!rafId) rafId = requestAnimationFrame(measure);
}

let started = false;

/** Detect the device once and keep layout variables updated. Safe to call repeatedly. */
export function initDeviceProfile() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.os = detectOs();
  if (mq('(display-mode: standalone)') || navigator.standalone === true) {
    root.dataset.standalone = '';
  }
  // Attach before measure() caches the injected header. Otherwise changing text
  // size without resizing the window leaves the old board height in effect.
  const header = document.querySelector('.shell-header');
  if (header && header !== headerEl && typeof ResizeObserver === 'function') {
    headerObserver?.disconnect();
    headerEl = header;
    headerObserver = new ResizeObserver(scheduleMeasure);
    headerObserver.observe(header);
  }

  measure();
  if (started) return;
  started = true;
  window.addEventListener('resize', scheduleMeasure, { passive: true });
  window.addEventListener('orientationchange', () => {
    // Some mobile browsers report the old size during the event itself.
    scheduleMeasure();
    setTimeout(scheduleMeasure, 250);
  });
  window.visualViewport?.addEventListener('resize', scheduleMeasure, { passive: true });
  for (const query of ['(pointer: coarse)', '(any-pointer: fine)']) {
    window.matchMedia?.(query).addEventListener?.('change', scheduleMeasure);
  }
}

/** True when the page is currently in the short landscape (phone on its side) layout. */
export function isShortLandscape() {
  return document.documentElement.dataset.layout === 'short-landscape';
}

/** True when the main input is a touch screen. */
export function isTouchPrimary() {
  return document.documentElement.dataset.input === 'touch';
}
