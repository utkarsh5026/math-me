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
| pancakes-3 | Diner orders | variety | 🔨 | `claude/pancakes-orders` |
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

**Status:** 💡 · **Pull:** variety

**What the player sees.** A customer wants an exact order (shown on a ticket), not just smallest on top.

**Fairness.** Same solver with the goal relabelled; the gap count is measured against the ticket's order.

**Approach.** A goal permutation in the solver and gap count.

---

## pancakes-4 · Expert stack

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** 11 pancakes.

**Fairness.** IDA* is instant up to about 12.

**Approach.** A level with its par range.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
