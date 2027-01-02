# Classic Arcade

A retro-style collection of word, puzzle, card, RPG and arcade games that runs entirely in the browser. (It was called Classic 5-in-1 until it grew past five games; the web address and saved records are unchanged.) No build step, no dependencies, works offline once loaded (installable as a PWA), and plays on both mobile and desktop.

| # | Game | Genre | What you do |
|---|------|-------|-------------|
| 1 | **Word Twister** | Word | Unscramble 6- and 7-letter racks (2,361 racks, 28,231 accepted words). Find the full-length word to qualify. Bonus points for less common words, a Hint button, and Classic (timed/untimed), Rush, and 7-Letter Master modes. Bank or risk a bonus in Five Racks and practise missed words. The 24-stage Word trail sets length quotas and gives targeted hints. |
| 2 | **Penguin Plunge** | Phrase | Guess the hidden phrase letter by letter (775 phrases, 23 categories). Every miss cracks the ice; four misses and the penguin goes for a swim. Solve-it guesses, 10-round arcade, endless streak, and 2-player pass-and-play. Play 26 five-stage episodes with 130 additional phrases and a three-letter finale. Earn points with consonants and spend them on vowels in the eight Market stories. |
| 3 | **Hangman** | Word | Guess 1,410 words and phrases across 21 categories with three difficulties, hints, whole-word bets and private best-of-five matches. The 21-stage ladder saves each cleared category until a loss. Rescue carries strikes across four-word chapters with 32 stages in all. |
| 4 | **Minesweeper** | Logic | Beginner / Intermediate / Expert / Custom boards, verified no-guess openings with retry and standard-board options, per-board stats, safe first click, chord previews, flag mode and zoom. Ask the coach for a deduction or replay a lost board. Stats & drills includes 24 flag puzzles. |
| 5 | **Iron Bastion** | Arcade | Defend the Core solo or in local co-op through 30 sectors. Five bosses, four difficulty settings, medals, seeded daily battles, controller support and a sector editor with route checks and instant testing. |
| 6 | **Five Guess** | Word | Find a hidden 5-letter word in six guesses. Each guess marks letters as right (blue), in the word but elsewhere (orange with a dot) or absent. The game draws from 1,941 answers and accepts 11,378 guesses. Solve three different free-play words per stage in the 647-stage Word tour. Open Review to track progress and check repeated letters. Hard and Strict rules are optional. Review includes 36 single-solution endgames. |
| 7 | **Klondike** | Cards | Draw 1 and Draw 3, Standard and Vegas records, 36 challenges worth 108 stars, practice positions, shareable numbered deals, a five-hand Vegas series and visible-card or solver hints. Includes verified winnable deals by default and up to 300 turns of saved undo and redo. |
| 8 | **Sudoku Daily** | Logic | Freshly generated 9×9 puzzles in Easy, Medium, Hard and Expert, each with exactly one solution and graded by the techniques it needs. Notes (press and hold a number for a quick note), auto notes, staged hints, 36 practice deductions across six techniques, saved undo and redo, mistake marking that can be turned off, an optional 3-mistake limit, and per-difficulty best times. |
| 9 | **FreeCell** | Cards | Use four free cells to rearrange eight open columns. Practise group transfers, share numbered deals and beat your best move count. Open Deal → Cell tour for 24 verified stages with four, three, two or one open cell. Each rewards finishing, meeting par and avoiding hints and undo. |
| 10 | **Pixel Picnic** | Logic | Paint squares from row and column clues. Use the clue coach to collect 30 pictures across 5×5 and 10×10 puzzles with separate saves. |
| 11 | **Switchyard** | Logic | Push freight onto marked bays across 40 rooms. Match the minimum push count and solve without hints for all 120 stars. |
| 12 | **Prism Break** | Arcade | Steer angled rebounds through two ten-arena circuits. Overdrive adds Pierce capsules and separate records. The two circuits share a save slot. Shatter layered bricks, chain bursts and catch power-ups in a campaign, a daily score run or practice. |
| 13 | **Emberwild** | RPG | Restore Wickhaven’s lighthouse across ten areas. Catch and evolve 18 creature forms, solve two dungeon puzzles, earn three lens shards and challenge the champion. The ferry opens rare hunts and rotating Moonwell rematches. |

## Across the collection

- **Daily challenge:** one shared puzzle per game per day (a Word Twister rack, a Penguin Plunge phrase, a Hangman word, a no-guess 16×16 Minesweeper board that opens itself, an Iron Bastion sector on Normal, a Five Guess word, a winnable Draw 1 Klondike deal, a verified FreeCell deal, a rotating Pixel Picnic picture, a Switchyard dispatch, a three-arena Prism Break run, a three-on-three Emberwild duel and a Sudoku whose difficulty follows the weekday: Easy Monday–Tuesday, Medium Wednesday–Thursday, Hard Friday–Saturday, Expert Sunday). Everyone gets the same puzzle on the same date. Results, day streaks and a countdown to the next one are shown after each daily, with a **Share result** button that copies a spoiler-free summary.
- **Continue playing** shows up to three recent unfinished free-play saves on the launcher.
- **Achievements:** 86 in all, at least six per game plus three for the whole collection. Unlocking one shows a notice; counts appear on each game's card.
- **Stats & awards page** (`stats.html`): every game's records, daily streaks and achievements in one place, plus **Back up records** / **Restore…** to move everything to another browser or device.
- **Settings** (⚙ in every header): sound and volume, optional chiptune music (off by default), text size, colour-blind friendly colours, reduce motion, CRT scanlines, left-handed touch controls, and vibration on Android phones.

Everything is saved in this browser's `localStorage`.

**Privacy:** no accounts, ads, analytics or tracking. Nothing leaves the device.

## Controls

- **Launcher:** press <kbd>1</kbd>–<kbd>9</kbd> for the first nine games, <kbd>0</kbd> for Pixel Picnic, <kbd>S</kbd> for Switchyard, <kbd>P</kbd> for Prism Break and <kbd>E</kbd> for Emberwild.
- **Word games:** type letters on a physical keyboard or tap the on-screen keys.
- **Minesweeper:** left-click/tap to dig, right-click or long-press (touch) to flag, <kbd>F</kbd> toggles flag mode, <kbd>R</kbd> restarts. Keyboard only: Tab to the board, arrow keys to move, <kbd>Enter</kbd>/<kbd>Space</kbd> to dig, <kbd>X</kbd> to flag.
- **Iron Bastion:** arrows/WASD to move, <kbd>Space</kbd>/<kbd>Z</kbd> to fire, <kbd>P</kbd>/<kbd>Esc</kbd> to pause. Touch devices get a D-pad and fire button; game controllers work too (D-pad/stick, A/B/triggers, Start).
  - Select **2P CO-OP** on the campaign screen. Teal uses WASD and Space. Gold uses the arrows and the slash key. Two standard gamepads also work. Players share upgrades, lives and score. Shells pass through teammates and can damage the Core. Team records are separate.
  - Earn **Cover** by preserving the Core walls, **Survival** by losing no tanks and **Speed** by clearing within 75 seconds. Blitz quickens enemy arrivals. Siege, Viper and Titan guard sectors 10, 15 and 20. After Titan, enter the Frontier. Break the armor on Sentinel (25) and Tempest (30) or flank them.
- **Klondike** — Tap a card for a quick move, drag a run, or enable **Choose destination** in Options to pick a highlighted pile. When the deck runs out, tap **↻ Recycle** or an unplayable top waste card. Vegas allows one pass in Draw 1 and three in Draw 3. Use <kbd>D</kbd> to draw or recycle, <kbd>U</kbd> to undo, <kbd>R</kbd> to redo, <kbd>H</kbd> for a hint, and <kbd>N</kbd> for a new deal or to return from a challenge. Use <kbd>Tab</kbd> and <kbd>Enter</kbd> to play cards.
  - **★ Challenges** saves each deal separately from free play and daily results. Earn a star for a win, a second for meeting par, and another for winning without hints or undo. Every draw, recycle, move, undo, redo and automatic move counts toward par. Use **Options → Restart this deal** to retry.
  - Open **★ Challenges** for the three campaign chapters, practice, records and more deals. Numbered deals use a repeatable random shuffle and may be unwinnable. The Vegas series uses points only. Each hand costs 52 and pays 5 per card home. Choose **Bank** to settle early.
  - Turn off **Solver hints** for advice based only on visible cards. The solver may look ahead at hidden cards. Only a verified continuation is labelled **Winning path**.
- **Sudoku:** arrow keys move, <kbd>1</kbd>–<kbd>9</kbd> place, <kbd>Shift</kbd>+number or <kbd>N</kbd> for notes, <kbd>Backspace</kbd> erase, <kbd>U</kbd> undo, <kbd>H</kbd> advances the hint one step.
- **FreeCell** accepts any card in an empty column. Tap the start of a run and then its destination, drag, or use Tab and Enter. U undoes and R redoes.
- **Pixel Picnic** supports drag painting and right-click crosses. Use arrows to move, Space to paint, X to cross and U to undo a stroke.
- **Switchyard** supports arrows, WASD and touch. Tap a floor tile to walk, or tap a crate and choose a push direction. U undoes the whole action, Y redoes it and H suggests a push. Retry starts a fresh attempt. Rooms retain separate progress and bests. From day 41 the daily cycles through four orientations of 40 rooms over 160 days.
- **Emberwild** supports arrows, WASD, a touch pad and tap-to-walk. Bump into landmarks or press Space. Open Journal (J) for the local map and the next objective, Party (P) to manage four active creatures and reserves, or Guide (G) to review forms and strengths.
  - In a duel, use 1–4 to choose a move. The first two build spark. Tap the forecast to see what each attack does. The second move always spares wild creatures. C spends a lantern on a catch attempt, T uses a tonic, P switches companions and F flees a wild encounter.
  - Healthy teammates share experience. They evolve at levels 9 and 16. Rest at a heart-marked lodge for free healing and basic supplies. The campaign saves after each move or turn, separately from the daily duel.
- **Prism Break** uses mouse, touch drag, arrows or A and D. Tap the court or press Space to launch. Press P to pause or resume. Hit near either end of the paddle for a sharper angle. Catch ↔ for 14 seconds of wider reach, ◇ for a one-miss guard or Ⅲ for extra balls. Choose Arenas for practice or to start a single-ball campaign. Daily and campaign saves are independent. Opening a saved rally leaves it paused until you resume.

Every game has a **?** button with a playing tip and full rules. The speaker button controls master volume, effects volume and mute. Open ⚙ for music volume and other preferences. Open any game with `?daily` on the end of its address to play that day's daily.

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

## Word lists and icons

Word Twister's list is generated from [SCOWL](http://wordlist.aspell.net/) (see [CREDITS.md](CREDITS.md)). To rebuild it, download and unpack a SCOWL release, then run:

```bash
node tools/build-wordlist.mjs <path-to-scowl>/final
```

Word Twister keeps the original core board slots, adds full-length answers from level 35 for new racks and accepts bonus words through level 60. Five Guess uses filtered levels 10–35 for answers and accepts guesses through level 80. Rebuild it with `node tools/build-five-guess.mjs <path-to-scowl>/final`. Without the SCOWL path the script keeps the guesses already in the file. Daily #n uses answer number n, so the script keeps the released order and only appends new words.

December 2026 dailies in Word Twister, Penguin Plunge and Hangman use the previous pools. Their expanded pools enter daily rotation on January 1, 2027. Free play uses them immediately.

The home-screen icons are drawn by `python tools/build-icons.py` (needs Pillow and the Windows fonts it names).

## Tests

The game engines are plain ES modules with no DOM dependencies, tested with Node's built-in runner (Node 18+):

```bash
node --test tests/*.test.mjs
```

## Deploying to GitHub Pages

The site is fully static and uses relative paths, so it works from a project subpath. In the repository's **Settings → Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, and save. The `.nojekyll` file keeps Pages from running Jekyll on the files.

### Shipping an update

**Bump `CACHE_NAME` in `sw.js`** (e.g. `classic-arcade-v9` → `v10`) in the same commit as any change to the site. The test workflow fails if you forget.

How players get it:

- **Online:** pages, scripts and styles always load fresh from the server, so a page never mixes new and old files. The offline copy is only used when there's no connection (or the server takes over 4 seconds).
- **Installed / home-screen copies:** players never need to re-add the app. The app checks for a new version on launch, when it comes back to the foreground, and every 30 minutes. It downloads the new version in the background, then waits:
  - on the **menu screen** an *Update ready – Refresh* notice appears;
  - **during a game nothing happens**; the notice shows up the next time they're on the menu;
  - if they close the app instead, the new version starts on the next launch.
- iOS keeps the home-screen name and icon from when the app was added, so only a name/icon change needs a re-add there. (The rename to Classic Arcade is one: iPhone players keep the old name and icon until they re-add the app; their records are kept either way.)

## Project layout

```
index.html              Launcher (with today's dailies)
stats.html              Stats, achievements, backup and restore
shared/                 Theme, audio synth, music, storage, game shell/HUD, device detection, update checker,
                        daily challenge (daily.js, daily-ui.js), achievements, settings dialog, share, toasts
tools/                  Word list and icon builders
games/<game>/           index.html + style.css + engine.js (pure logic) + app.js (UI)
tests/                  node:test suites for each engine
sw.js                   Offline service worker (bump CACHE_NAME on every update)
manifest.webmanifest    PWA manifest
```

## License

[MIT](LICENSE). The Word Twister and Five Guess word lists come from SCOWL under its own permissive licence; see [CREDITS.md](CREDITS.md).
