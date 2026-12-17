# Fill-in

> Mode `fillin` · Page `src/pages/Fillin.tsx` · Logic `src/lib/fillin.ts` · How to play `src/lib/fillinHowto.ts`

## The fun

Picking a card, the gaps it fits glowing, letters dropping in one by one.

## Why people stop

Grids are random words, so they have no personality, and there's no score beyond hints.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| fillin-1 | Themed grids | reveal, collection | 💡 |  |
| fillin-2 | Time as a second result | personal best | 💡 |  |
| fillin-3 | Expert grid | ceiling | 💡 |  |

Shared systems that matter most here: G5, G2 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## fillin-1 · Themed grids

**Status:** 💡 · **Pull:** reveal, collection

**What the player sees.** Every word on a grid comes from one theme (animals, food, space, colours), shown as the title, with a little picture when the grid is full. Themes are a set to collect.

**Fairness.** The same layout and uniqueness checks; only the word pool changes. Themes need enough words of each length to build fair grids.

**Approach.** Theme word lists in `src/data/` (everyday words only); the generator takes a pool. Test that each theme yields fair grids at each level.

---

## fillin-2 · Time as a second result

**Status:** 💡 · **Pull:** personal best

**What the player sees.** Best time per level beside hints.

**Fairness.** Own record.

**Approach.** G5.

---

## fillin-3 · Expert grid

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** 16+ words.

**Fairness.** Same exact and sure-move solvers; check speed.

**Approach.** A level.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
