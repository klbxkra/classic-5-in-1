# Real-device test checklist

The layouts are checked automatically at phone, tablet and desktop sizes, but some
things only show up on a real device. Run through this on an **iPhone (Safari and the
home-screen app)**, an **Android phone (Chrome)** and, if you have one, an **iPad**.
It takes about 15 minutes per device.

Live site: <https://klbxkra.github.io/classic-5-in-1/>

## Automated checks

Run `node --test tests/*.test.mjs` from the repository root. This includes campaign solutions, Sudoku grade and uniqueness checks, no-guess exhaustion, co-op collisions and a seeded Iron Bastion replay at 30, 60 and 120 Hz.

For browser checks, install the optional test driver with `npm install --no-save --no-package-lock playwright-core@1.66.1`. Point `BROWSER_CHANNEL` at an installed `chrome` or `msedge` and run `node tests/browser.mjs`. With no channel set, install Chromium first using `npx playwright-core install chromium`. The test starts a local server in an isolated browser profile. Set `TEST_PAGES=1` to check the deployed site instead. The test simulates two controllers and a no-guess timeout, then reopens games offline.

Run `node tests/expansion.mjs` with the same browser setup for Phases 9–11. It plays through a FreeCell deal, checks the launcher and album, exercises both logic coaches and the four word games, then reopens the two new games offline.

Run `node tests/phase12.mjs` for Switchyard, settings, keyboard focus and offline reopening of all games. Set `QA_MOTION=1` to exercise normal animations. The default test requests reduced motion.

Run `node tests/phase13.mjs` to check Prism Break. The test measures one browser touch move through the first sampled paddle repaint. This excludes physical touchscreen and display latency. The browser resumes checkpoints created by the engine pilot to test scoring and end-of-run behavior. The engine suite also plays both campaigns from the start.

The collection expansion uses four additional browser runs. Run each with the same setup as the other browser checks.

- `node tests/card-tour.mjs` completes a one-cell deal, checks save isolation and advances to the next Klondike challenge.
- `node tests/logic-play.mjs` checks Sudoku deductions, Minesweeper flag drills, Pixel Picnic coaching and later Switchyard rooms by touch.
- `node tests/word-depth.mjs` covers the four new word modes, including reloads.
- `node tests/frontier.mjs` checks previous Titan wins, Frontier bosses, plate counts and sector transitions.

Run `node tests/collection-play.mjs` to render 19 effects with Web Audio, test sound controls and keyboard focus in all games, and play through the new word progression. Use `QA_MOTION=1` to exercise the full Five Guess reveal.

## Emberwild

Run `node tests/phase15.mjs` for touch and keyboard play, six viewport sizes, the first duel, a wild capture, a daily battle and offline resume. The engine tests play each starter through the championship and Moonwell, restoring a save after every combat turn.

- On a phone, hold each direction and release it. Check that walking stops on release or at a landmark. Tap a path, open Journal, and try a longer route from the map.
- Check the battle forecast and use the second move against a wild creature. Spend a lantern and reload to verify the result persists. Fill four slots and trade in a reserve companion.
- Try a daily duel during a campaign. Return to the adventure offline and verify that the party, supplies and current objective are unchanged.

## Collection and word expansion

- Open the speaker panel with a keyboard. Tab between master volume, effects volume and mute. Arrow keys should adjust the slider without moving a game piece. Escape should return focus to the speaker.
- With music on, turn effects down to zero. Check music continues and a move is silent. Mute everything during a win effect. Reload and verify the levels persist.
- Complete three free-play words in Five Guess. Open Review to see stage two. Check the daily has its own progress.
- Clear one Hangman ladder word and reopen the ladder from the category menu. Finish a Penguin Plunge episode, check the completion mark and continue to the next story.
- Try Word Twister in both rack sizes, including a rack with repeated letters. A bonus guess should leave the standard slots alone.
- In short landscape, check all nine rows of the starter Minesweeper board. Check arrow navigation at the edges of Pixel Picnic and undo a dragged stroke.

## Phase 13

- [ ] Launch from the edge of the court and drag without lifting. Check the paddle follows a finger even above the bricks. Switch apps and rotate the phone during play. Resume when ready.
- [ ] Check the paddle edges send the ball in opposite directions. Catch Wide, Guard and Split. Verify only the last ball costs a life and a clear restores at most one life.
- [ ] Open an arena for practice, return to the campaign, play a daily and reopen the campaign offline. Confirm the same bricks, score and lives. Compare single-ball and multiball records.
- [ ] Try large text and reduced motion. Check all controls fit, the ball stays visible and the trail switches off.

## Phase 12

- [ ] In Switchyard use a crate arrow, undo, reload and redo. Use a hint to finish at par, retry unaided and verify the third star. Change rooms and return to an unfinished one.
- [ ] Complete a daily dispatch, press Keep playing and confirm the campaign room returns. Reopen the completed daily and check the win count.
- [ ] Open Help, Settings and daily results. Tab and Shift+Tab should stay inside each dialog until closed. Repeat with reduced motion.
- [ ] Rotate a phone to landscape, then increase text size. Check that all directional controls remain visible. In Minesweeper, scroll the board within its frame to reach the last row.

## Phases 9–11

- [ ] In Sudoku, add a note, place a number, reload and undo. Check that the note returns. Step through a hint and dismiss it before applying.
- [ ] On a Minesweeper number with matching flags, press and slide away. Verify that covered tiles stay closed. Replay a loss and compare the opening.
- [ ] Try a queen on an empty column in both card games. Only FreeCell should accept it. Rotate the phone with a long run selected.
- [ ] Drag across a Pixel Picnic row, undo the stroke and redo it. Switch pictures and return. Check that the album preserves both boards.
- [ ] Review duplicate letters in Five Guess, pass a private Hangman match between players, resume an episode and bank a Word Twister bonus.

## Install and update
- [ ] Add to Home Screen. The icon shows the "ARCADE / CLASSIC" artwork (not a screenshot) and the name reads "Classic Arcade".
- [ ] Open it from the home screen: no browser bars; the top bar sits below the notch/camera.
- [ ] Android: long-press the icon; the five game shortcuts appear.
- [ ] Turn on airplane mode, close and reopen the app: the menu and every game still load.

## Every game, held upright and on its side
- [ ] Nothing is cut off, and the page doesn't scroll during play.
- [ ] Rotating mid-game keeps the game going and re-fits the layout.
- [ ] Sounds play after the first tap; the Sound button's slider changes the volume.
- [ ] Tapping a text box (Hangman 2-Player, Penguin Plunge "Solve it" / 2 Players) does not zoom the page.

## Phases 6–8

- [ ] Save Five Guess and Sudoku progress, complete each daily, then return to free play and reload. Cancel a Sudoku difficulty change with only pencil marks on the board.
- [ ] Open a previous Klondike campaign save. Check stars and moves, play a new challenge, then return to free play. Try both hint settings, tall runs and a short Draw 3 packet in portrait and landscape.
- [ ] With two controllers, deploy in co-op, fire both cannons, collect a shield and lose one tank. Confirm the other player keeps control. Check solo and team records separately.
- [ ] In the editor, block a lane with steel, reopen it with brick and test the sector. Pause and return to the same draft.

## Game-specific
- [ ] **Word Twister:** tiles are easy to tap; HINT and the 6-letter row are visible without scrolling.
- [ ] **Penguin Plunge:** "Solve it" opens the answer box; the phone keyboard doesn't hide it.
- [ ] **Minesweeper:** long-press flags a tile; a quick tap digs; Expert scrolls inside its frame.
- [ ] **Iron Bastion:** the D-pad and FIRE respond instantly with two thumbs; AUTO-FIRE works; no page bounce while steering.
- [ ] **Sector editor:** dragging paints tiles; "Copy link" opens the custom sector on another device.

## The three newest games
- [ ] **Five Guess:** the on-screen keyboard is easy to hit; a wrong word shakes the row; after a daily guess, closing and reopening the app keeps your guesses.
- [ ] **Klondike** — Tap cards, drag runs and try Options → Choose destination. Check that highlighted cards and empty piles accept a second tap. Rotate the screen and check the ranks and suits in a long run.
- [ ] **Stock and waste** — In ★ Challenges → First steps, draw 24 times without moving cards. Tap the top waste card to recycle. Undo, reload, redo and check the deck order. Undo again and tap ↻ Recycle. In Three at a time, draw eight times and tap the exposed ace to play it. In One pass, check that the deck stops after 24 draws.
- [ ] **Challenges** — Switch between challenges and free play and check that each board resumes separately. Restart a challenge, try a hint and finish. Check the star rating, best moves and saved free-play board.
- [ ] **Sudoku:** tapping a square then a number places it; Notes puts small numbers in; the number pad and board both fit held upright and on its side.

## Daily, achievements and settings
- [ ] Menu → Daily Challenge: each game opens today's puzzle; when it ends, the result dialog appears and **Share result** opens the share sheet (phone) or copies the text.
- [ ] Reopening a finished daily shows the result again instead of a new puzzle; the menu chip shows ✅/❌.
- [ ] Unlocking an achievement shows a notice at the bottom of the screen.
- [ ] ⚙ Settings: Music plays after a tap and stops when switched off or muted; text size A++ stays readable; left-handed puts Iron Bastion's FIRE on the left.

## Records
- [ ] Stats & awards → "Back up records" saves a file (or opens the share sheet); "Restore…" on another device brings the scores, dailies and achievements back.

Note anything odd (device, browser, what you did, what happened) and it can be fixed in the next update.
