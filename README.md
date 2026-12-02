# Classic 5-in-1

A retro-style arcade and word game collection that runs entirely in the browser. No build step, no dependencies, works offline once loaded (installable as a PWA), and plays on both mobile and desktop.

| # | Game | Genre | What you do |
|---|------|-------|-------------|
| 1 | **Word Twister** | Word | Unscramble 6- and 7-letter racks. Find the full-length word to qualify for the next round. Classic (timed/untimed), Rush, and 7-Letter Master modes. |
| 2 | **Penguin Plunge** | Phrase | Guess the hidden phrase letter by letter. Every miss cracks the ice; four misses and the penguin goes for a swim. 10-round arcade or endless streak. |
| 3 | **Hangman** | Word | Classic six-strike word guessing with categories, difficulty levels, hints, and 2-player pass-and-play. |
| 4 | **Minesweeper** | Logic | Beginner / Intermediate / Expert / Custom boards, safe first click, chording, flag mode, and zoom. |
| 5 | **Iron Bastion** | Arcade | Top-down tank defense. Protect the Power Core through 10 sectors of destructible walls, water, ice, and forest, with six power-ups. |

Scores, streaks, best times, and the Sound/CRT settings are saved in `localStorage`.

## Controls

- **Launcher:** press <kbd>1</kbd>–<kbd>5</kbd> to jump into a game.
- **Word games:** type letters on a physical keyboard or tap the on-screen keys.
- **Minesweeper:** left-click/tap to dig, right-click or long-press (touch) to flag, <kbd>F</kbd> toggles flag mode, <kbd>R</kbd> restarts.
- **Iron Bastion:** arrows/WASD to move, <kbd>Space</kbd>/<kbd>Z</kbd> to fire, <kbd>P</kbd>/<kbd>Esc</kbd> to pause. Touch devices get a D-pad and fire button.

Every game has a **?** button with full rules.

## Run locally

Any static file server works. ES modules don't load from `file://`, so use a server:

```bash
npx serve .
# or
python -m http.server 8000
```

Then open `http://localhost:8000` (or the port `serve` prints).

## Tests

The game engines are plain ES modules with no DOM dependencies, tested with Node's built-in runner (Node 18+):

```bash
node --test tests/*.test.mjs
```

## Deploying to GitHub Pages

The site is fully static and uses relative paths, so it works from a project subpath. In the repository's **Settings → Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, and save. The `.nojekyll` file keeps Pages from running Jekyll on the files.

## Project layout

```
index.html              Launcher
shared/                 Theme, audio synth (Web Audio, no sound files), storage, game shell/HUD
games/<game>/           index.html + style.css + engine.js (pure logic) + app.js (UI)
tests/                  node:test suites for each engine
sw.js                   Offline service worker (bump CACHE_NAME when files change)
manifest.webmanifest    PWA manifest
```
