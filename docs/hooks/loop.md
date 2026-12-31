# Loop

> Mode `loop` · Page `src/pages/Loop.tsx` · Logic `src/lib/loop.ts` · How to play `src/lib/loopHowto.ts`

## The fun

Drawing strawberry rope from gumdrop to gumdrop, sweets cheering when their count is met, and the loop being scooped up and filling with candies.

## Why people stop

Players who love this kind of puzzle run out of big boards fast (the largest is 7×7), and every loop is a random blob.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| loop-1 | The loop draws a picture | reveal, collection | 📝 | |
| loop-2 | Bigger boards | ceiling | 💡 | |
| loop-3 | Daily loop | habit | 💡 | |

Shared systems that matter most here: G2, G5.

---

## loop-1 · The loop draws a picture

**Status:** 📝 · **Pull:** reveal, collection

**What the player sees.** Some boards hide a picture: when the loop closes, its inside is the outline of a fish, a cat, a star, a house, a heart. The inside fills with candies as now, and the picture's name pops up ("A fish!"). A gallery on the page collects them.

**Why it hooks.** The finished loop becomes a picture, so solving reveals something, and the gallery gives a reason to play the next one.

**Rules.** About 1 in 3 boards on Easy and up is a picture. Pictures must fit the board size.

**Fairness.** The board maker already starts from an inside region (`randomRegion`) and removes clues while the answer stays unique (`countSolutions`) and, below Hard, reachable by rules (`solvesByRules`). A picture is a hand-made inside region instead of a random one; everything else is the same, so every board still has exactly one answer. The picture must be a valid loop region (`isLoopRegion`: one connected piece with no holes, so the loop is a single closed curve).

**Where it goes.**
- `src/lib/loopPictures.ts`: pictures as cell masks per board size.
- `src/lib/loop.ts`: `generate` takes an optional region. Thresholds updated.
- `src/pages/Loop.tsx`: the name and gallery (`mathme:loop-gallery`). Look through `/prototype-mode`.

**Tests.** Every picture passes `isLoopRegion`; picture boards have exactly one answer and that answer's inside equals the picture; below Hard they're solved by rules; seeds locked in.

**Caution.** Recognisable pictures need room: 5×5 gives very blocky shapes. Probably start at 6×6 and pair this with `loop-2`.

**Open questions.** Picture list; whether to start at 6×6.

---

## loop-2 · Bigger boards

**Status:** 💡 · **Pull:** ceiling

8×8 and 10×10 levels. The exact answer counter needs to stay fast at these sizes (measure first), and the board needs pinch-zoom or scrolling on phones.

## loop-3 · Daily loop

**Status:** 💡 · **Pull:** habit

A seeded board a day through G2. This genre's players are used to a daily habit.

---

## Log

- 2026-12-31 · #184 · New look and ending (`docs/feel/games-2-lift.md`): the closed loop is scooped up off the tray. Good company for loop-1: a picture could show its name as the scoop lands.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
