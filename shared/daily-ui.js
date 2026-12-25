/**
 * CLASSIC ARCADE — Daily challenge screens shared by every game
 *
 * A game opened as …/index.html?daily asks for a session, plays today's seeded
 * puzzle, then calls finishDaily() with the result. The dialog shows the result,
 * the streak, a Share button and a countdown to tomorrow's puzzle.
 */
import { containFocus } from './modal-focus.js';
import { audio } from './audio.js';
import {
  todayKey,
  dailyNumber,
  dailyRng,
  isDailyRequested,
  getTodayResult,
  recordDailyResult,
  getDailyStreak,
  dailySummary,
  DAILY_GAME_IDS,
  msUntilNextDaily,
  formatCountdown,
} from './daily.js';
import { shareText } from './share.js';
import { showToast } from './toast.js';

const SITE_URL = new URL('../', import.meta.url).href;

/**
 * @returns {null | {gameId:string,title:string,key:string,number:number,rng:()=>number,existing:object|null,finished:boolean}}
 */
export function createDailySession(gameId, title) {
  if (!isDailyRequested()) return null;
  const key = todayKey();
  return {
    gameId,
    title,
    key,
    number: dailyNumber(key),
    rng: dailyRng(gameId, key),
    existing: getTodayResult(gameId, key),
    finished: false,
  };
}

/** Drop ?daily from the address so a reload starts normal play. */
export function leaveDailyUrl() {
  if (typeof history === 'undefined' || !isDailyRequested()) return;
  const url = new URL(location.href);
  url.searchParams.delete('daily');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}

/** Header label while a daily is in play, e.g. "DAILY #12". */
export function dailyLabel(session) {
  return `DAILY #${session.number}`;
}

/**
 * Record the result (first finish of the day only) and show the result dialog.
 * @param {object} session from createDailySession
 * @param {{won:boolean, score?:number, headline:string, summary:string, grid?:string}} result
 */
export function finishDaily(session, result, { onFreePlay } = {}) {
  if (!session || session.finished) return;
  session.finished = true;
  const share = [
    `Classic Arcade · ${session.title} Daily #${session.number}`,
    `${result.won ? '✅' : '❌'} ${result.summary}`,
    result.grid || '',
    SITE_URL,
  ].filter(Boolean).join('\n');
  const saved = recordDailyResult(session.gameId, {
    won: result.won,
    score: result.score,
    summary: `${result.headline} · ${result.summary}`,
    share,
  }, session.key);
  session.existing = saved.result;
  // Let the game's own end sound finish before the dialog opens
  window.setTimeout(() => showDailyDialog(session, { onFreePlay }), 900);
}

/** Show today's result for this game (used again if the daily is reopened). */
export function showDailyDialog(session, { onFreePlay } = {}) {
  const saved = session.existing || getTodayResult(session.gameId, session.key);
  if (!saved) return;
  const { streak, best } = getDailyStreak(session.gameId, session.key);
  const summary = dailySummary(session.key);
  const [headline, ...rest] = String(saved.summary).split(' · ');

  document.querySelector('.daily-backdrop')?.remove();
  const backdrop = document.createElement('div');
  backdrop.className = 'shell-modal-backdrop daily-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'daily-title');
  backdrop.innerHTML = `
    <div class="shell-modal daily-modal">
      <div class="shell-modal-header">
        <h2 class="shell-modal-title" id="daily-title"></h2>
        <button type="button" class="shell-modal-close" aria-label="Close">×</button>
      </div>
      <div class="shell-modal-body daily-body">
        <p class="daily-headline ${saved.won ? 'is-win' : 'is-loss'}"></p>
        <p class="daily-summary"></p>
        <pre class="daily-grid" aria-hidden="true"></pre>
        <div class="daily-stats">
          <div><strong class="daily-streak"></strong><span>Day streak</span></div>
          <div><strong class="daily-best"></strong><span>Best streak</span></div>
          <div><strong class="daily-done"></strong><span>Dailies today</span></div>
        </div>
        <p class="daily-next"></p>
      </div>
      <div class="shell-modal-footer daily-actions">
        <button type="button" class="btn btn-primary daily-share">Share result</button>
        <button type="button" class="btn daily-free">Keep playing</button>
        <a class="btn daily-menu" href="${new URL('../index.html', import.meta.url).href}">Menu</a>
      </div>
    </div>`;

  backdrop.querySelector('#daily-title').textContent = `${session.title} Daily #${session.number}`;
  backdrop.querySelector('.daily-headline').textContent = `${saved.won ? '✅' : '❌'} ${headline}`;
  backdrop.querySelector('.daily-summary').textContent = rest.join(' · ');
  // The share text's third line onward (before the link) is the emoji grid, if any
  const shareLines = String(saved.share).split('\n');
  const grid = shareLines.slice(2, -1).join('\n');
  const gridEl = backdrop.querySelector('.daily-grid');
  gridEl.textContent = grid;
  gridEl.hidden = !grid;
  backdrop.querySelector('.daily-streak').textContent = `🔥 ${streak}`;
  backdrop.querySelector('.daily-best').textContent = String(best);
  backdrop.querySelector('.daily-done').textContent = `${summary.done}/${DAILY_GAME_IDS.length}`;

  const nextEl = backdrop.querySelector('.daily-next');
  const renderNext = () => {
    nextEl.textContent = `Next daily in ${formatCountdown(msUntilNextDaily())}`;
  };
  renderNext();
  const timer = window.setInterval(renderNext, 30000);

  const previous = document.activeElement;
  const close = () => {
    window.clearInterval(timer);
    backdrop.classList.remove('is-open');
    window.setTimeout(() => backdrop.remove(), 170);
    document.removeEventListener('keydown', onKey, true);
  };
  const freePlay = () => {
    close();
    leaveDailyUrl();
    if (typeof onFreePlay === 'function') onFreePlay();
    if (previous?.isConnected && !previous.disabled) previous.focus({preventScroll:true});
    if (backdrop.contains(document.activeElement) || document.activeElement===document.body) {
      document.querySelector('.shell-header a, .shell-header button')?.focus({preventScroll:true});
    }
  };
  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      freePlay();
    }
  }

  backdrop.querySelector('.shell-modal-close').addEventListener('click', freePlay);
  backdrop.querySelector('.daily-free').addEventListener('click', () => {
    audio.play('uiClick');
    freePlay();
  });
  backdrop.querySelector('.daily-share').addEventListener('click', async () => {
    audio.play('uiClick');
    const how = await shareText(saved.share);
    if (how === 'copied') showToast('Result copied', { icon: '📋', detail: 'Paste it anywhere to share.' });
    else if (how === 'failed') showToast('Could not copy', { icon: '⚠️', detail: 'Your browser blocked the clipboard.' });
  });
  document.addEventListener('keydown', onKey, true);

  containFocus(backdrop);
  document.body.appendChild(backdrop);
  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
    backdrop.querySelector('.daily-share').focus();
  });
}
