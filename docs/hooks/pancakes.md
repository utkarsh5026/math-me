# Pancakes

> Mode `pancakes` · Page `src/pages/Pancakes.tsx` · Logic `src/lib/pancakes.ts` · How to play: none yet

## The fun

Press, slide, flip: pancakes hopping over one at a time, a note higher for each, syrup and butter on a sorted stack.

## Why people stop

Three levels and a goal that never changes; no badge.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| pancakes-1 | Toppings that build | streak, collection | 💡 |  |
| pancakes-2 | Burnt side | depth | 💡 | (ROADMAP Phase 3) |
| pancakes-3 | Diner orders | variety | 🧪 | `claude/pancakes-orders` |
| pancakes-4 | Expert stack | ceiling | 💡 |  |

Shared systems that matter most here: G1, G4 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## pancakes-1 · Toppings that build

**Status:** 💡 · **Pull:** streak, collection

**What the player sees.** Each ★★★ stack in a row earns a topping that stays on your plate across boards: butter, syrup, strawberries, cream, a candle, sprinkles... Miss par and the plate is cleared. The plate is a picture of your streak.

**Why it hooks.** A visible, slightly silly tower to protect makes each next board matter.

**Fairness.** Earned only by par (principle 3).

**Approach.** A streak count in storage; toppings as SVG layers in the page.

---

## pancakes-2 · Burnt side

**Status:** 💡 · **Pull:** depth

**What the player sees.** Each pancake has a burnt side; it must end sorted and burnt side down.

**Fairness.** Exact solver over signed permutations (the burnt pancake problem). A gap-style lower bound exists for the signed version; check it before using it in hints.

**Approach.** Extend the IDA* in `pancakes.ts` to signed stacks; test against brute force up to 6 pancakes.

---

## pancakes-3 · Diner orders

**Status:** 🧪 · **Pull:** variety

**What the player sees.** A customer's ticket shows the exact order they want, top to bottom, not just smallest on top. You flip the stack until it looks like the ticket. Three looks to pick from at `/lab/pancakes-orders`: **A · Rail** (an Orders level; a paper ticket pinned above the stack, drawn as a little picture of the wanted stack, ticking off from the plate up), **B · Walk-in** (no new level; every third stack a customer walks in with a ticket written as numbers), **C · Shift** (three tickets on a rail, served in turn, scored as a shift).

**Why it hooks.** The same flip, a new goal every board: you can't play the sorted pattern on autopilot, and each ticket is a small surprise.

**Rules.** Same flips, undo and hints as the normal game. A ticket is any order of the stack's sizes except plain smallest on top. Stars, XP and par ranges as the level the board is dealt for (*proposed*: Orders uses the size and par range of the level picked).

**Fairness.** Read each pancake by its place on the ticket (the ticket's top is 1) and the ticket becomes "smallest on top". A flip moves places, not sizes, so the relabelled stack takes the same flips: par comes from the existing IDA* on the relabelled stack, and a gap is two neighbours that aren't next to each other on the ticket (the plate counts as the place under the ticket's bottom pancake). Every ticket can be served.

**Where it goes.** `relabel`, `gapListFor`, `solveFor`, `settledFor` and `generateOrder` in `src/lib/pancakes.ts` (done). The page gets a ticket, the gap hint and Pi's ring measured against the ticket, and the end card's floor text against the ticket.

**Tests.** `pancakes.test.ts`: the relabelled solver matches a brute-force BFS on real sizes for every stack of 3 to 6 pancakes and several tickets each, gives the same flips as the plain solver on the relabelled stack, and every dealt order at every level keeps its par range and reaches the ticket (done).

**Done when.** One direction built into `Pancakes.tsx`, How to play and README updated, a What's new card, the prototype deleted.

**Open questions.** Which direction (A, B or C)? Should matched pancakes get a tick on the stack itself, or only on the ticket? Any friendlier ticket patterns (biggest on top, zigzag), or fully random orders only?

---

## pancakes-4 · Expert stack

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** 11 pancakes.

**Fairness.** IDA* is instant up to about 12.

**Approach.** A level with its par range.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-20 · `claude/pancakes-orders` · pancakes-3 specced; ticket solver in `pancakes.ts` with tests; three looks at `/lab/pancakes-orders`.
