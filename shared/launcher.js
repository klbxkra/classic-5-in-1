import { storage } from './storage.js';
import { audio } from './audio.js';
import { initDeviceProfile } from './device.js';
import { initUpdates } from './update.js';
import { attachSoundControl } from './sound-control.js';
import { attachSettingsButton } from './settings-panel.js';
import { watchAchievements, countUnlocked, buildContext, listAchievements } from './achievements.js';
import { showToast } from './toast.js';
import { initMusic } from './music.js';
import { GAME_META, resumable } from './catalogue.js';
import { todayKey, msUntilNextDaily, formatCountdown } from './daily.js';

const $ = id => document.getElementById(id);
const cards = [...document.querySelectorAll('.cartridge-card')];
const filters = [...document.querySelectorAll('[data-filter]')];
const dialog = $('challenges');
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const thumb = id => {
  const image = document.createElement('img');
  image.src = './icons/arcade/' + id + '.png';
  image.alt = '';
  return image;
};

initDeviceProfile();
storage.applySettings();
attachSoundControl($('menu-mute-btn'), (muted, volume) => icon(muted || !volume ? 'mute' : 'speaker'));
attachSettingsButton($('menu-settings-btn'));
$('menu-settings-btn').innerHTML = icon('settings');
watchAchievements(showToast);
initMusic('menu');
initUpdates({ showPrompt: true });

let currentDay, selected = 'All';
let favorites = new Set();
const favoriteKey = 'launcher:favorites';

function renderDaily(today) {
  currentDay = today.key;
  $('today-date').textContent = new Date().toLocaleDateString('en-US', {weekday:'short',month:'short',day:'numeric'});
  $('day-num').textContent = '#' + String(today.number).padStart(3,'0');
  $('completed').textContent = today.done + '/' + today.games.length + ' complete';
  $('segments').replaceChildren(...today.games.map((_,i) => {
    const segment = document.createElement('i');
    if (i < today.done) segment.className = 'done';
    return segment;
  }));
  const streak = today.any.streak ? ' · ' + today.any.streak + '-day streak' : '';
  $('daily-caption').textContent = $('completed').textContent + streak + ' · New challenges at midnight';
  const games = [...today.games].sort((a,b) => Number(!!a.result) - Number(!!b.result));
  $('daily-chips').replaceChildren(...games.map(({id, result, streak}) => {
    const game = GAME_META[id];
    const link = document.createElement('a');
    link.href = game.url + '?daily';
    link.classList.toggle('done', !!result);
    const name = document.createElement('span');
    name.textContent = game.name;
    const note = document.createElement('small');
    const state = result ? (result.won ? 'Won' : 'Finished') : 'Play daily';
    note.textContent = state + (streak ? ' · ' + streak + '-day streak' : '');
    name.append(note);
    link.append(thumb(id), name);
    return link;
  }));
}

$('open-daily').onclick = () => {
  if (currentDay !== todayKey()) refresh();
  audio.play('menuOpen');
  dialog.showModal();
  dialog.scrollTop = 0;
};
dialog.onclose = () => {
  audio.play('menuClose');
  $('open-daily').focus({ preventScroll: true });
};
dialog.onclick = e => {
  if (e.target !== dialog) return;
  const {left, top, right, bottom} = dialog.getBoundingClientRect();
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dialog.close();
};

function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return null;
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${String(rem).padStart(2, '0')}s` : `${rem}s`;
}

function formatStatBadge(id, stats) {
  if (id === 'emberwild' && stats.extra?.discovered) return {text:'Guide · '+stats.extra.discovered+'/18',hasRecord:true};
  if (id === 'switchyard' && stats.extra?.cleared) {
    return {text:stats.extra.cleared+'/40 rooms · '+stats.extra.stars+'/120 ★',hasRecord:true};
  }
  if (id === 'freecell' && stats.extra?.tour) return {text:'Cell tour · '+Object.keys(stats.extra.tour).length+'/24',hasRecord:true};
  if (id === 'freecell' && Number.isFinite(stats.extra?.fewest)) return {text:'Best: '+stats.extra.fewest+' moves',hasRecord:true};
  if (id === 'pixel-picnic' && Array.isArray(stats.extra?.collected)) return {text:'Collected: '+stats.extra.collected.length+'/30',hasRecord:true};
  if (id === 'minesweeper') {
    if (stats.bestTime !== null && stats.bestTime !== undefined) {
      return { text: `Best: ${formatTime(stats.bestTime)}`, hasRecord: true };
    }
    if (stats.gamesWon > 0) {
      return { text: `Wins: ${stats.gamesWon}`, hasRecord: true };
    }
  } else if (id === 'klondike') {
    if (stats.gamesWon > 0 && stats.bestTime !== null && stats.bestTime !== undefined) {
      return { text: `Wins: ${stats.gamesWon} • Best ${formatTime(stats.bestTime)}`, hasRecord: true };
    }
  } else if (id === 'five-guess' || id === 'sudoku') {
    if (stats.gamesWon > 0) {
      const streakPart = stats.bestStreak > 1 ? ` • ${stats.bestStreak} streak` : '';
      return { text: `Solved: ${stats.gamesWon}${streakPart}`, hasRecord: true };
    }
  } else if (id === 'hangman') {
    if (stats.bestStreak > 0) {
      return { text: `Best Streak: ${stats.bestStreak}`, hasRecord: true };
    }
    if (stats.gamesWon > 0) {
      return { text: `Wins: ${stats.gamesWon}`, hasRecord: true };
    }
  } else {
    if (stats.highScore > 0) {
      const streakPart = stats.bestStreak > 1 ? ` • ${stats.bestStreak} streak` : '';
      return { text: `Best: ${stats.highScore.toLocaleString()}${streakPart}`, hasRecord: true };
    }
    if (stats.bestStreak > 0) {
      return { text: `Best Streak: ${stats.bestStreak}`, hasRecord: true };
    }
  }

  if (stats.gamesPlayed > 0) {
    return { text: `Played: ${stats.gamesPlayed}`, hasRecord: true };
  }
  return { text: 'Ready to play', hasRecord: false };
}

function refresh() {
  const ctx = buildContext();
  const awards = listAchievements(ctx);
  const saves = resumable(storage);
  $('continue').hidden = !saves.length;
  document.querySelector('.resumes').replaceChildren(...saves.map(game => {
    const link = document.createElement('a');
    link.href = game.url;
    const title = document.createElement('strong');
    title.textContent = game.name;
    link.append(thumb(game.id), title, game.progress);
    return link;
  }));
  const saved = storage.get(favoriteKey, []);
  favorites = new Set(Array.isArray(saved) ? saved.filter(id => Object.hasOwn(GAME_META, id)) : []);
  let plays = 0, wins = 0;
  for (const card of cards) {
    const id = card.dataset.gameId;
    const stats = ctx.stats[id];
    plays += stats.gamesPlayed || 0;
    wins += stats.gamesWon || 0;
    const badge = card.querySelector('[data-stat-badge]');
    const {text,hasRecord} = formatStatBadge(id,stats);
    badge.dataset.description ??= badge.textContent;
    badge.textContent = hasRecord ? text : badge.dataset.description;
    card.nextElementSibling.setAttribute('aria-pressed', String(favorites.has(id)));
  }
  const all = countUnlocked(null, awards);
  $('totals').textContent = `${plays} played · ${wins} wins · ${all.unlocked}/${all.total} awards`;
  renderDaily(ctx.today);
  updateFilter(selected);
  updateClock();
}

function updateClock() {
  if (document.hidden) return;
  if (currentDay !== todayKey()) return refresh();
  $('countdown').textContent = 'Resets in ' + formatCountdown(msUntilNextDaily());
}

function updateFilter(value) {
  selected = value;
  for (const tab of filters) tab.setAttribute('aria-pressed', String(tab.dataset.filter === selected));
  let visible = 0;
  for (const card of cards) {
    const item = card.parentElement;
    const show = selected === 'All' || selected === item.dataset.genre ||
      (selected === 'Favorites' && favorites.has(card.dataset.gameId));
    item.hidden = !show;
    if (show) visible++;
  }
  $('results').textContent = visible + (visible === 1 ? ' game' : ' games') + ' shown';
  $('random').disabled = !visible;
  document.querySelector('.empty').hidden = visible > 0;
}

for (const tab of filters) tab.onclick = () => {
  if (selected === tab.dataset.filter) return;
  updateFilter(tab.dataset.filter);
  tab.scrollIntoView({block:'nearest',inline:'nearest'});
  audio.play('menuFilter');
};
$('show-all').onclick = () => {
  filters[0].click();
  filters[0].focus();
};
$('random').onclick = () => {
  const choices = cards.filter(card => !card.parentElement.hidden);
  choices[Math.floor(Math.random() * choices.length)]?.click();
};
for (const card of cards) {
  const id = card.dataset.gameId;
  const button = card.nextElementSibling;
  button.onclick = () => {
    const add = !favorites.has(id);
    if (add) favorites.add(id);
    else favorites.delete(id);
    storage.set(favoriteKey, [...favorites]);
    button.setAttribute('aria-pressed', String(add));
    audio.play(add ? 'menuStar' : 'menuClose');
    if (selected === 'Favorites') {
      updateFilter(selected);
      const next = document.querySelector('article:not([hidden]) .favorite');
      (next || $('show-all')).focus({preventScroll:true});
    }
  };
  card.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && navigator.userActivation?.hasBeenActive) audio.play('menuHover');
  });
  card.addEventListener('focus', () => {
    if (card.matches(':focus-visible')) audio.play('menuHover');
  });
}

// Start mouse feedback on press. Touch waits for a confirmed tap, so scrolling stays quiet.
for (const container of [document.querySelector('.library'), $('continue'), dialog, document.querySelector('nav'), document.querySelector('footer')]) {
  container.addEventListener('pointerdown', e => {
    if (e.button === 0 && e.pointerType === 'mouse' && e.target.closest('a')) audio.play('menuLaunch');
  });
  container.addEventListener('click', e => {
    if ((!e.detail || e.pointerType !== 'mouse') && e.target.closest('a')) audio.play('menuLaunch');
  });
}
window.addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
  if (dialog.open || document.querySelector('.shell-modal-backdrop.is-open,.sound-pop.is-open')) return;
  cards.find(card => card.dataset.key === e.key.toLowerCase())?.click();
});

refresh();
window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateClock(); });
window.addEventListener('storage', e => { if (e.key?.endsWith(favoriteKey)) refresh(); });
setInterval(updateClock, 30000);
