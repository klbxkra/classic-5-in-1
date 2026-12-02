# Classic 5-in-1

A retro-style arcade and word game collection that runs entirely in the browser. No build step, no dependencies, works offline once loaded (installable as a PWA), and plays on both mobile and desktop.

| # | Game | Genre | What you do |
|---|------|-------|-------------|
| 1 | **Word Twister** | Word | Unscramble 6- and 7-letter racks (1,375 of them, about 6,000 common words). Find the full-length word to qualify. Bonus points for less common words, a Hint button, and Classic (timed/untimed), Rush, and 7-Letter Master modes. |
| 2 | **Penguin Plunge** | Phrase | Guess the hidden phrase letter by letter (415 phrases, 11 categories). Every miss cracks the ice; four misses and the penguin goes for a swim. Solve-it guesses, 10-round arcade, endless streak, and 2-player pass-and-play. |
| 3 | **Hangman** | Word | Classic six-strike word guessing: 675 words and phrases in 10 categories, difficulty levels, hints, and 2-player pass-and-play. |
| 4 | **Minesweeper** | Logic | Beginner / Intermediate / Expert / Custom boards, optional no-guess boards (always solvable by logic), per-board stats, safe first click, chording, flag mode, and zoom. |
| 5 | **Iron Bastion** | Arcade | Top-down tank defense. Protect the Power Core through 20 sectors (conveyor belts and land mines from sector 11, a boss in sector 20), three difficulty levels, continue, game controller support, and a sector editor with shareable codes. |

Scores, streaks, best times, and settings (volume, CRT) are saved in this browser's `localStorage`. Use **Back up records** on the menu to save them to a file and **Restore…** to load them on another browser or device.

**Privacy:** no accounts, ads, analytics or tracking. Nothing leaves the device.

## Controls

- **Launcher:** press <kbd>1</kbd>–<kbd>5</kbd> to jump into a game.
- **Word games:** type letters on a physical keyboard or tap the on-screen keys.
- **Minesweeper:** left-click/tap to dig, right-click or long-press (touch) to flag, <kbd>F</kbd> toggles flag mode, <kbd>R</kbd> restarts. Keyboard only: Tab to the board, arrow keys to move, <kbd>Enter</kbd>/<kbd>Space</kbd> to dig, <kbd>X</kbd> to flag.
- **Iron Bastion:** arrows/WASD to move, <kbd>Space</kbd>/<kbd>Z</kbd> to fire, <kbd>P</kbd>/<kbd>Esc</kbd> to pause. Touch devices get a D-pad and fire button; game controllers work too (D-pad/stick, A/B/triggers, Start).

Every game has a **?** button with full rules. The header's sound button opens a volume slider.

## Testing on real devices

See [TESTING.md](TESTING.md) for a 15-minute checklist per phone or tablet.

## Run locally

Any static file server works. ES modules don't load from `file://`, so use a server:

```bash
npx serve .
# or
python -m http.server 8000
```

Then open `http://localhost:8000` (or the port `serve` prints).

## Word list

Word Twister's list is generated from [SCOWL](http://wordlist.aspell.net/) (see [CREDITS.md](CREDITS.md)). To rebuild it, download and unpack a SCOWL release, then run:

```bash
node tools/build-wordlist.mjs <path-to-scowl>/final
```

## Tests

The game engines are plain ES modules with no DOM dependencies, tested with Node's built-in runner (Node 18+):

```bash
node --test tests/*.test.mjs
```

## Deploying to GitHub Pages

The site is fully static and uses relative paths, so it works from a project subpath. In the repository's **Settings → Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, and save. The `.nojekyll` file keeps Pages from running Jekyll on the files.

### Shipping an update

**Bump `CACHE_NAME` in `sw.js`** (e.g. `classic-5in1-v5` → `v6`) in the same commit as any change to the site. The test workflow fails if you forget.

How players get it:

- **Online:** pages, scripts and styles always load fresh from the server, so a page never mixes new and old files. The offline copy is only used when there's no connection (or the server takes over 4 seconds).
- **Installed / home-screen copies:** players never need to re-add the app. The app checks for a new version on launch, when it comes back to the foreground, and every 30 minutes. It downloads the new version in the background, then waits:
  - on the **menu screen** an *Update ready – Refresh* notice appears;
  - **during a game nothing happens**; the notice shows up the next time they're on the menu;
  - if they close the app instead, the new version starts on the next launch.
- iOS keeps the home-screen name and icon from when the app was added, so only a name/icon change needs a re-add there.

## Project layout

```
index.html              Launcher
shared/                 Theme, audio synth, storage, game shell/HUD, device detection, update checker
games/<game>/           index.html + style.css + engine.js (pure logic) + app.js (UI)
tests/                  node:test suites for each engine
sw.js                   Offline service worker (bump CACHE_NAME on every update)
manifest.webmanifest    PWA manifest
```

## License

[MIT](LICENSE). The Word Twister word list comes from SCOWL under its own permissive licence; see [CREDITS.md](CREDITS.md).
