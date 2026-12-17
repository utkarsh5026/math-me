# Wrap

> Mode `wrap` · Page `src/pages/Wrap.tsx` · Logic `src/lib/wrap.ts` · How to play `src/lib/wrapHowto.ts`

## The fun

Gumdrop families riding over the edge shouting "Wheee!", smiling once home and cheering their family line.

## Why people stop

Boards are numbers to sort and there's nothing to collect.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| wrap-1 | Family reunions | variety | 💡 |  |
| wrap-2 | Picture wraps | reveal | 💡 |  |
| wrap-3 | Daily 4×4 | habit | 💡 |  |
| wrap-4 | Expert 5×5 | ceiling | 💡 |  |

Shared systems that matter most here: G1, G2 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## wrap-1 · Family reunions

**Status:** 💡 · **Pull:** variety

**What the player sees.** A colour goal: get each family (a colour and a hat) into its own row, in any order within the row. Each family reunited plays its line together. Harder variants pin some gumdrops ("bobble hats in the corners").

**Fairness.** Par from a BFS where the goal is any board matching the pattern (many goal boards); parity "Can't be done" only where the pattern rules out every even arrangement, which needs checking.

**Approach.** `wrap.ts`: BFS to a goal predicate instead of one board. Tests against brute force on 3×3.

**Open questions.** With families free to reorder within rows, parity likely never makes a reunion impossible; confirm, and offer no "Can't be done" there if so.

---

## wrap-2 · Picture wraps

**Status:** 💡 · **Pull:** reveal

**What the player sees.** Tiles form a family portrait that comes together at the end.

**Fairness.** Same boards.

**Approach.** Tile faces.

---

## wrap-3 · Daily 4×4

**Status:** 💡 · **Pull:** habit

**What the player sees.** A daily board through G2.

**Fairness.** 4×4 boards are never impossible, so the daily is clean.

**Approach.** G2.

---

## wrap-4 · Expert 5×5

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** Par 9–10.

**Fairness.** Two-ended BFS; check speed.

**Approach.** A level.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
