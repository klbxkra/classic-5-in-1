# Classic Arcade roadmap

Reviewed against [357c1b4](https://github.com/klbxkra/classic-5-in-1/commit/357c1b45d5d9dce8e4849160cd803c2bf23c9e17). The findings and design targets below describe that baseline. The release sequence tracks what has shipped since then.

[Release sequence](#suggested-delivery-sequence) · [New games](#5-new-games-in-recommended-order) · [Klondike](#2-give-klondike-a-progression-worth-replaying) · [Other games](#3-deepen-the-other-seven-games) · [Arcade UI](#4-make-the-arcade-easier-to-use-as-it-grows)

## Progress through Phase 13

- **Phase 6** protects free-play saves and pencil marks, verifies Minesweeper openings and Sudoku grades, and awards full Rush credit to bonus anagrams. The five cases below are covered by [engine tests](tests/phase6.test.mjs) and [browser tests](tests/browser.mjs).
- **Phase 7** expands Klondike to three chapters and 54 stars, with three playable lessons, visible-card and solver hints, numbered deals, a five-hand Vegas ledger, rule-specific records and new table options. The [campaign tests](tests/klondike.test.mjs) replay a three-star solution on every deal.
- **Phase 8** adds Iron Bastion role training, three bosses, Blitz, medals, same-screen co-op, editor route checks and seeded fixed-step battles. [Replay tests](tests/phase8.test.mjs) compare the same input sequence at three frame rates. The editor treats brick as removable and checks tank-width lanes. It does not prove that a sector can be won.
- **Phase 9** adds staged Sudoku hints, four practice exercises and persistent undo and redo. Minesweeper adds chord previews, visible-clue coaching and same-board retries with separate records.
- **Phase 10** adds FreeCell with numbered deals, verified dailies, a transfer lesson and fewest-move records. The launcher uses a shared catalogue and offers three recent saves.
- **Phase 11** covers the variety milestone. Word Twister adds five-rack runs, Penguin Plunge adds two episodes, Hangman adds private matches and Five Guess adds Strict play and guess review. Pixel Picnic brings the collection to ten games. The [engine suite](tests/expansion.test.mjs) checks picture uniqueness and replays FreeCell solutions as single moves. The [browser suite](tests/expansion.mjs) exercises saves, game modes and offline play.
- **Phase 12** adds Switchyard with 20 rooms, 60 stars, daily dispatches and hints that run in a worker. The [room tests](tests/phase12.test.mjs) replay the recorded routes, check the minimum push count and cover the daily orientations. The collection now shares one set of records per render and keeps keyboard focus inside its dialogs.
- **Phase 13** adds Prism Break. Ten arenas support single-ball and multiball campaigns, separate practice and a seeded three-arena daily. [Engine checks](tests/prism-break.test.mjs) cover high-speed collisions, power-ups, checkpoint replay and full campaign playthroughs. [Browser checks](tests/phase13.mjs) cover touch response, saves, scoring, retry, rotation and offline launch.

## 1. Fix progress and rules before adding modes

These are small enough to review independently. Each fix should include a regression test, with the reported scenario as the first test case.

| Order | What I found | What players should experience | How to verify |
| --- | --- | --- | --- |
| 1 | **Five Guess and Sudoku** replace a saved free-play game when a player completes a daily and chooses **Keep playing**. I reproduced both in an isolated Edge session. | Resume the previous free-play game. Offer **New** separately. The daily result stays recorded once. | Save a guess or a Sudoku entry, finish the daily, choose Keep playing and reload. Check the original puzzle, work, options and records. Repeat with the dialog’s close button. |
| 2 | **Sudoku** checks only entered values for progress. I filled 53 cells with automatic notes, pressed New and lost them without a prompt. | Treat pencil marks as progress. Cancel leaves every mark intact. A deliberate reset clears them. | Test one manual note, Auto notes, and a difficulty change. Include a board with no edited values. |
| 3 | **Minesweeper** can exhaust its search and start an unverified board while No-guess remains on. | Show **Verified** only for a successful proof. If search runs out, offer Retry, lower density, or explicit acceptance of a standard board. Use a verified deterministic fallback for dailies. | Force a search timeout. Check mode labels, first-click safety and record category. An unverified board may still be solvable. |
| 4 | **Word Twister** accepts GREASE on the AGREES rack in Rush but gives no extra time or new rack. AGREES gives both. | Any accepted word using all tiles advances exactly once and adds 30 seconds in Rush. Keep bonus words optional for clearing the board. Explain scoring before the next rack appears. | Submit both anagrams separately from the same starting state. Check time, points, rack transition and the qualification indicator. |
| 5 | **Sudoku** can return the closest available grade under the requested label. In a 400-puzzle sample, 23 of 100 Hard boards graded as singles only and one Expert graded below Expert. | Generate in the background until the grade matches, with a bounded retry and a verified fallback. Preserve saved boards. Describe the techniques the grader actually recognizes. | Recheck grade and uniqueness for every seed. Check that lower-grade boards cannot set a higher-grade record. |

### Reproducing the findings

- The daily return paths are in [Five Guess](games/five-guess/app.js) and [Sudoku](games/sudoku/app.js). Compare `startFree()` with `startFree({ restore: true })` and `newPuzzle()` with `resumeOrNew()`. Check Sudoku’s `hasProgress()` as well.
- In the [Minesweeper engine](games/minesweeper/engine.js), create a 16×16 board with 110 mines, `noGuess: true`, `deterministic: true` and `rng: mulberry32(1)`. Calling `reveal(8, 8)` returned a playing board with `lastDealNoGuess === false`. This stress case uses the attempt limit, independent of device speed.
- In [Word Twister](games/word-twister/engine.js), use `mode: 'lightning'` and `fixedRack: 'AGREES'`. I found a full-length bonus anagram on 133 of the 514 six-letter racks. Review which common words belong on the main board too.
- For [Sudoku](games/sudoku/engine.js), call `generatePuzzle(difficulty, mulberry32(seed))` with a fresh generator for each seed from 1 through 100 for each difficulty. Compare the returned level against `DIFFICULTIES`. Hard seed 9 and Expert seed 59 reproduce the mismatch. These sample counts measure this generator and grader, not human difficulty.

## 2. Give Klondike a progression worth replaying

Keep the current quick tap, deliberate placement, drag controls and waste recycling. Give experienced players reasons to revisit a deal after winning it.

### First release — a better table

- **Separate records by rules.** Track wins, attempts, best time and moves for each Draw 1 or Draw 3 and Standard or Vegas combination. Keep historical totals where their original rules are unknown. Keep challenge retries outside free-play streaks.
- **Make a decision readable.** In Draw 3, show the current packet clearly, dim covered cards, and show the recycle cost or remaining Vegas passes before a tap. Keep the stock count clear of the card face. Test long stacks in both orientations with large text and four-colour suits.
- **Offer two kinds of help.** A player-view hint explains a visible opportunity such as moving a run to expose a face-down card. A solver hint can use hidden information and should say so. Distinguish a suggested move from a verified route to victory. A search timeout should never declare a loss.
- **Protect the recent fix.** Automate the actual taps on the empty stock and unplayable waste. Include a playable last card, a short Draw 3 packet, an exhausted Vegas pass, and undo followed by reload and redo.

### Second release — 18 deals and a practice table

Build on the [six fixed deals](games/klondike/challenges.js). Keep all six seeds, targets and earned stars stable. Add twelve tested deals, with a map showing best moves, missing stars and a one-tap retry.

| Chapter | What the player learns | Example objective |
| --- | --- | --- |
| Open the table | Choose which hidden card to expose and when to leave space for a king | Uncover five hidden cards before recycling |
| Control the waste | Change which card surfaces in Draw 3 by playing from a packet | Win within three passes |
| Keep a route open | Delay a foundation move or bring a card back to create a landing place | Clear a deal with a tight move target |

Introduce each idea through a short, hand-authored position with **Try**, **Explain** and **Reset**. For example, offer a five that can go to its foundation or onto a six. Let the player discover why keeping it on the table can free a four. Keep practice separate from ranked attempts.

**Release check.** Replay a legal winning sequence for every objective within its budget, including automatic moves. Display how stars were earned. Test that restarting a challenge leaves free play, the daily and previous bests untouched.

**Later option.** A five-deal Vegas series with a running balance, explicit entry cost per deal and a final scorecard. Persist the balance and settle each deal once, including after reload. Use points only.

## 3. Deepen the other seven games

The [project’s early design changes](https://github.com/klbxkra/classic-5-in-1/commit/af06700f88ab0f45e289e7d0120ce1264d88fef1) identify Text Twist, Hangaroo and Battle City as references for Word Twister, Penguin Plunge and Iron Bastion respectively. Use the familiar decisions and timing as design targets. Keep the arcade’s own art, characters, stages, writing and scoring choices. For games with several common rule sets, label the chosen variant in Help and keep existing defaults available.

**How to test mechanic parity.** Record the starting position, input, expected outcome and visible feedback for each familiar interaction. Run it with touch and keyboard. Where the arcade deliberately differs, document that choice and test it too. For example, Iron Bastion can keep its 16-enemy sectors while a turn into a narrow lane, a shot through damaged brick and two colliding shells each get their own repeatable test.

### Iron Bastion — make defending the Core more tactical

- **Preserve** four-way movement, assisted turns, shell cancellation, chipped cover and the choice between protecting the Core and collecting an upgrade.
- **Build next** a fixed simulation step with seeded daily events. The current daily selects a common sector, while the engine still uses unseeded randomness for enemy decisions and drops. Replay the same inputs at 30, 60 and 120 Hz and compare outcomes.
- **Add depth** with three visibly different enemy behaviours. A breacher opens walls, a raider heads for the Core, and a hunter pressures the player. Introduce each in isolation before mixing them. Show spawn direction, shield expiry and a brief warning when the Core is threatened.
- **Then** add sector medals for protecting cover, surviving and clearing quickly. Give editor authors a route check and instant test/retry. Prototype same-screen co-op after two controllers, spawn space and friendly-fire rules are tested.

### Minesweeper — help players trust their deductions

- **Preserve** safe openings, fast flagging and the risk of chording with misplaced flags. Correct Help so players know a matching flag count can still hide a mistake.
- **Build next** a press-and-hold chord preview that outlines affected tiles. Release to open, slide away to cancel. Keep long-press flagging on covered tiles and prevent scrolling from digging a cell.
- **Add depth** with a logic coach using the [existing solver](games/minesweeper/solver.js). Highlight the numbers behind a deduction, then explain it, then offer the move. Separate assisted and standard records. Test that the explanation uses only visible clues and flags.
- **Then** offer a replay of the same board after a loss, with the fatal chord or mine marked. Preserve the first-click position and keep retries out of personal bests.

### Sudoku Daily — teach the next step

- **Preserve** unique solutions, optional mistake feedback, notes and the three-mistake variant. Save undo history and add redo with note restoration.
- **Build next** a three-stage hint. Highlight the relevant row, box or column, explain a single or elimination, then offer to enter the value. A player should be able to stop after the explanation.
- **Add depth** with a practice library for hidden singles, locked candidates, pairs and triples. Show the hardest technique used in a completed puzzle. Add diagonal Sudoku only after generation, notes, conflict checks and hints understand both diagonals.
- **Release check.** With mistake feedback off, notes, highlighting and cell locks must not give away whether an entry matches the solution.

### Word Twister — improve the rhythm between racks

- **Preserve** typing, Twist, Recall, the full-rack qualification goal, optional bonus words and the choice to advance or pursue a clear.
- **Build next** a compact progress line for words found by length. Show **Qualified** and **Next rack** together. Keep the keyboard ready after every submission, with distinct responses for duplicate, bonus and invalid words.
- **Add depth** with a missed-word practice list and a five-rack run where players can bank a clear bonus or push for another rack. Keep a separate score table for each clock and rack size.
- **Release check.** Expiry and an accepted last-second submission resolve only once. Pause consistently during help and interruptions. Keep the entire rack reachable on a small phone.

### Penguin Plunge — make the phrase show feel like a show

- **Preserve** the four cracks, category clue, ten-round difficulty ramp, streak multiplier and risk of solving the whole phrase.
- **Build next** a visible ten-stop journey, purposeful penguin reactions and a clear preview of the points at stake for **Solve it**. Keep a text equivalent for each ice state. Save the solo run between rounds.
- **Add depth** with themed episodes using original phrases, a category choice between rounds, and a final bonus phrase with a limited set of chosen letters. Keep the original ten-round rules selectable.
- **Release check.** A wrong solve costs exactly one crack. An empty input costs none. Long phrases stay readable above the phone keyboard. Test apostrophes, hyphens and repeated letters.

### Hangman — make short matches and local rivalry its strengths

- **Preserve** six strikes, reveal-all matching letters, the chalkboard, optional hints and private pass-and-play entry.
- **Build next** a best-of-five match that alternates the setter and guesser, with a handoff screen, optional clues and a match score. Keep typed secrets out of persistent saves and share text.
- **Add depth** with a solo category ladder and an optional whole-word bet costing two strikes on a miss. Show that cost before submission. Separate custom matches from solo records.
- **Release check.** Duplicate guesses never cost a strike, a successful hint can end the round only once, and the next player cannot see the setter’s input.

### Five Guess — improve deduction and the post-game review

- **Preserve** six guesses, exact matches before misplaced letters, strongest keyboard marks and the current Hard rules. Keep the released daily answer order stable.
- **Build next** a review that explains duplicate-letter feedback using the player’s own guesses. Add a shape or pattern for each state and accessible announcements for the whole row.
- **Add depth** with optional **Strict** practice. Every new guess must be consistent with all previous feedback, including upper bounds on duplicate letters and excluded positions. A simple test is to score each earlier guess against the proposed new word and compare its marks.
- **Release check.** Invalid guesses consume no turn. Keep Strict separate from Hard. Test a letter marked both correct and surplus in the same row, and confirm share text contains no answer.

## 4. Make the arcade easier to use as it grows

1. **Continue playing.** Show up to three resumable games above the catalogue. Use actual state such as “Klondike · 21 home” or “Sudoku · Hard · 14:08”. Keep daily, practice and free-play saves separate. Add save versions and migration tests before changing record formats.
2. **Use consistent actions.** Reserve Resume for the same position, Retry for the same starting layout, and New for a different puzzle. Warn when a choice costs progress or a streak. Return keyboard focus after a dialog. Keep the board usable at the largest text setting.
3. **Keep the visual identity.** Use the shared shell for navigation, help and results. Keep each game’s own board, typography accents and animation style. Prioritize readable numbers, cards and input states. Respect reduced motion and make every critical cue understandable without sound or colour.
4. **Improve the daily screen.** Show unfinished games first, let players pin favourites and add a practice archive. Replaying yesterday’s puzzle should never change today’s result. Store a content or rules version with archived challenges so a dictionary or generator update cannot silently change the board.
5. **Make adding games predictable.** Consolidate repeated game IDs, titles, colours and routes into a shared catalogue. Preserve keys 1–8, give game nine key 9, and plan key 0 or a searchable picker for game ten. The current launcher computes `Number(e.key) - 1`. Check [collection tests](tests/collection.test.mjs), manifest shortcuts, daily totals, existing awards and offline assets together.
6. **Test the interactions.** Keep the existing Node suite. Add a small browser suite in CI for stock recycling, drag cancellation, dialog focus, a completed daily returning to free play, and offline reload after an update. Give slow generators a cancel action. Measure time to first input and frame stalls locally on a midrange phone before optimizing. Preserve offline play, local saves and the absence of analytics.

## 5. New games, in recommended order

Effort is relative to this codebase and assumes an offline daily, help, accessibility, saves, stats and tests. These are working titles and design proposals.

| Rank | Game | First playable version | Replay hook and main risk | Effort |
| --- | --- | --- | --- | --- |
| 1 | **FreeCell** | Eight open columns, four cells, four suit foundations. Show exactly how many cards can move as a group. | Numbered deals, a verified daily and a fewest-moves challenge. Test that every group move can be performed as legal single-card moves. | Medium |
| 2 | **Pixel Picnic** · Nonograms | Original 5×5 and 10×10 picture puzzles, fill/cross gestures, row clues and undo. | Reveal a collectible pixel picture. Start with hand-checked puzzles and verify uniqueness before expanding to 15×15. | Medium |
| 3 | **Switchyard** · crate puzzles | Push crates onto marked bays in 20 original rooms. Tap to walk, undo, reset and count pushes. | Aim for par pushes. Teach corners and deadlocks with short rooms. Verify every room with a recorded solution. | Medium |
| 4 | **Prism Break** · brick arcade | Paddle, angled rebounds, layered bricks and ten original arenas. | A seeded daily score run and optional multiball. Test high-speed collisions and touch latency first. | Medium |
| 5 | **Loop Lines** · logic | Draw one closed loop around a grid of numbered clues. Mark excluded edges and undo strokes. | A daily deduction and optional reasoning hints. Edge selection and unique generation are the hard parts. | Medium–large |
| 6 | **Spider Solitaire** | Start with one suit, ten columns and full descending runs. | Progress to two and four suits. Validate stock deals and mixed-suit runs, and solve the ten-column phone layout early. | Large |
| 7 | **Circuit Duel** · local strategy | Two players join dots to claim squares. Completing a box grants another turn. | Pass-and-play first, then an offline opponent and daily endgame puzzles. Late-game chain strategy needs careful testing. | Small for local play, medium with AI |

**Why FreeCell first.** All cards are visible, so the central decision is how much temporary space to spend to uncover a buried card. Start with one tutorial deal where filling the final free cell blocks a useful transfer. Let the player undo, free a column and try again. This makes the difference from Klondike clear within the first minute.

**Implementation boundary.** Share card faces, suit helpers, movement feedback and input handling only where the two games need the same behaviour. Keep a separate FreeCell rules engine, solver, records and save keys. Prototype on the smallest supported phone before extracting a shared renderer. For a broader genre mix, move Pixel Picnic ahead of FreeCell.

## Suggested delivery sequence

| Milestone | Scope | Ready to ship when |
| --- | --- | --- |
| 6 · Complete | Save protection, Rush, no-guess fallback, Sudoku grading | The five findings above have passing regressions, including browser tests for the save paths |
| 7 · Complete | Rules-based records, clearer table, player-view hints, then a challenge pack | All 18 deals have verified targets and existing stars survive an upgrade |
| 8 · Complete | Iron Bastion tactics, campaign and co-op | Matching input replays, independent controls and repeatable editor tests |
| 9 · Complete | Sudoku and Minesweeper coaching | Hints explain legal deductions |
| 10 · Complete | Continue row, catalogue cleanup and FreeCell | A numbered deal survives reload, works offline and can be completed by touch and keyboard |
| 11 · Complete | Four word-game upgrades and Pixel Picnic | The four word games reward different skills and every released picture has a unique solution |
| 12 · Complete | Switchyard, storage efficiency, keyboard and small-screen fixes | Each par has a recorded solution, daily saves stay separate and all 11 games reopen offline |
| 13 · Complete | Prism Break, paddle controls and collision testing | Both campaigns clear all ten arenas, daily results stay separate and touch, keyboard and offline play pass browser tests |
| 14 · Complete | New challenges in all 12 games | Both card tours have replayable solutions. Logic exercises explain deductions. The four word games add 132 stages. Frontier and Overdrive expand arcade play. |
| 15 · Complete | Emberwild, an original monster-catching RPG | Three starters can reach the championship and postgame. Battles and travel resume offline, and daily duels use a separate team and save. |

For every release, run `node --test tests/*.test.mjs`, check [real devices](TESTING.md), test an old save and a fresh install, and update the service worker cache version when site files change. Verify the deployed game and an offline reopening. Keep the launcher and existing deep links working throughout.
