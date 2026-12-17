# Slide

> Mode `slide` · Page `src/pages/Slide.tsx` · Logic `src/lib/slide.ts` · How to play: none yet

## The fun

Dragging whole lines that follow your finger, rows clicking into place, shining and hopping, and the last tile dropping in.

## Why people stop

No par, so no stars and no "one move off" pull. A 4×4 solve is long with no sense of getting better inside it.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| slide-1 | Row splits | personal best | 💡 |  |
| slide-2 | Exact par on 3×3 | near miss | 💡 |  |
| slide-3 | Picture tiles | reveal, collection | 💡 |  |
| slide-4 | Other goal shapes | variety | 💡 |  |

Shared systems that matter most here: G5, G3, G1 (once slide-2 ships) (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## slide-1 · Row splits

**Status:** 💡 · **Pull:** personal best

**What the player sees.** A time for each row as it finishes ("Row 1 · 0:07"), shown green or red against your best split for that row, popping out of the row's existing shine-and-hop. The end screen lists every split against your best.

**Why it hooks.** Splits are what keep speedrunners on sliding-tile puzzles: improvement shows inside every solve, not just at the end.

**Fairness.** Pure timing of the player's own moves; boards stay backward shuffles, always solvable.

**Approach.** `src/lib/slide.ts` already detects finished rows; add `splits(times)` and best-split storage per size and mode (`mathme:slide-splits`). The page records a timestamp when each row first finishes (and stays finished).

**Open questions.** Does a row count as finished if it's broken again later? (Proposed: the split is the first time it finished.)

---

## slide-2 · Exact par on 3×3

**Status:** 💡 · **Pull:** near miss

**What the player sees.** 3×3 boards show par and stars like every other puzzle, and get G1's retry.

**Fairness.** 3×3 has 181,440 reachable boards, the same size Wrap already searches with a breadth-first search, so par is exact. 4×4 and 5×5 stay without par (no exact solver is fast enough) and say so.

**Approach.** A BFS from the solved board over moves as Slide counts them (a whole-line slide is one move), cached once. Test against brute force on 2×3 and 3×3 samples.

---

## slide-3 · Picture tiles

**Status:** 💡 · **Pull:** reveal, collection

**What the player sees.** Tiles carry pieces of a picture (Pi at the beach, a candy shop) instead of numbers, with the number small in a corner. The picture only comes together at the end. Pictures unlock with medals.

**Fairness.** Same boards, same rules; only the faces change.

**Approach.** A tile-face option in the page; pictures as SVG cut into a grid. Keep the number visible for accessibility.

---

## slide-4 · Other goal shapes

**Status:** 💡 · **Pull:** variety

**What the player sees.** Levels whose goal isn't reading order: a spiral, a snake, columns. The goal is shown as a ghost grid.

**Fairness.** Shuffles walk backwards from the goal, so every board is solvable.

**Approach.** `slide.ts` takes a goal permutation; shuffles start from it; row-finished detection becomes "line finished" for the goal's lines.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
