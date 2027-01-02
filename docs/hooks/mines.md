# Mines

> Mode `mines` · Page `src/pages/Mines.tsx` · Logic `src/lib/mines.ts`, one game in `src/lib/minesRound.ts` · Board `src/components/MinesStage.tsx` · How to play `src/lib/minesHowto.ts`

## The fun

Opening a region by pure logic, knowing a cell is safe before you tap it, and the proof replay afterwards. The candy bombs pop with a fuse and sprinkles.

## Why people stop

Each board stands alone: win it and it's over, with nothing carried to the next. Once Hard is cleared a few times there's no new goal.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| mines-1 | Sweep Run | run | 📝 | |
| mines-2 | Twist pairs on Expert | unlock, ceiling | 💡 | |
| mines-3 | Twist cards | collection | 💡 | |
| mines-4 | Flawless streak | near miss | 💡 | |

Shared systems that matter most here: G3, G2, G5.

---

## mines-1 · Sweep Run

**Status:** 📝 · **Pull:** run

**What the player sees.** A new **Run** choice in the level bar. Boards come one after another, getting harder. Your 3 hearts carry over between boards and don't refill. Between boards, a quick card (under a second, no button) says "Board 4 ✓" with the hearts left. When the last heart pops, the run ends on the results screen: boards cleared, your best, and the proof replay of the board that ended it.

**Why it hooks.** A run turns separate boards into one story with stakes: every heart matters because it's carried forward. It's the strongest "just one more" structure in games, and Mines suits it because every board is solvable with no guess, so every lost heart is the player's own mistake, never bad luck.

**Rules (proposed; confirm the numbers):**
- Board k of the run: boards 1–3 Easy, 4–7 Medium (twist picked in turn: plain, All mines touch, No mines touch, No three in a row), 8+ Hard (twists in turn).
- Hearts start at `HEARTS` (3). A pop costs one, as now. The board carries on after a pop as now; the run ends only at 0 hearts.
- Every 5 **flawless** boards in a row (no pops, no lucky guess, no last hint step) give back one heart, up to 5.
- A lucky guess (opening a cell that couldn't be proved) doesn't cost a heart but breaks the flawless count.
- Hints work as now; the last hint step breaks the flawless count.
- Score: boards cleared. Best kept as `best['mines:run']`.
- XP: 30 + 10 per board cleared + the usual 3-star bonus per flawless board, paid once at the end. *Proposed.*

**Fairness.** Boards come from the existing `generate(level, twist, rng)`, which only keeps boards the logic solver finishes from the opening without a guess (and, for twists, that need the twist). Nothing in the run adds chance. Hearts reward accuracy (principle 3).

**Where it goes.**
- `src/lib/minesRun.ts` (new, pure): `runSpec(k) → { level, twist }`, `type RunState = { board: number; hearts: number; flawless: number; cleared: number }`, `afterBoard(state, { pops, lucky, lastHint }) → RunState`, `afterPop(state)`, `isOver(state)`, `xpForRun(state)`. Add it to the coverage thresholds in `vite.config.ts`.
- `src/pages/Mines.tsx`: a Run entry in the `LevelBar`; keep hearts in run state instead of resetting; the between-board card; record the run with `completeOther('mines', { ..., tag: 'mines:run', score: cleared })` when it ends.
- README: the Mines row.

**Tests.** `runSpec` across k = 1…30 (levels never go down, twists cycle); hearts never exceed 5 or go below 0; a heart comes back exactly after every 5th flawless board and not after a lucky guess or last-step hint; `isOver` only at 0; XP for known states locked in.

**Done when.** A run can be played start to end on phone and keyboard; between-board card is under a second and skippable with any tap; best run shows on the Mines page and Stats; reduced motion shows the card without motion.

**Open questions.** The ramp and the heart-back rule above. Should a run be resumable after closing the app (it's easy to store `RunState`)?

---

## mines-2 · Twist pairs on Expert

**Status:** 💡 · **Pull:** unlock, ceiling

An **Expert** level (8×8) whose boards carry two twists at once (All mines touch *and* No three in a row; No mines touch *and* No three in a row). Unlocked after Gold (G3) or simply listed after Hard. **Approach:** `specFor` and `keepsTwist` take a list of twists; the generator keeps a board only if *each* twist is needed at least once. **Fairness:** the same no-guess check. **Open:** All mines touch and No mines touch can't pair.

## mines-3 · Twist cards

**Status:** 💡 · **Pull:** collection

The first time the solver's chain for one of *your* boards uses a twist, that twist's card goes into the Proof Book (G7) with a replay of that deduction. Feeds G7.

## mines-4 · Flawless streak

**Status:** 💡 · **Pull:** near miss

Boards in a row with no pops and no lucky guess, shown live as a candy chain on the page and kept as a best. Cheap; complements mines-1 for players who prefer single boards.

---

## Log

- 2027-01-01 · #216 · The board is a mole's garden in 3D. A round's moves are in `minesRound.ts` now, so hearts that carry over (mines-1) would start there.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
