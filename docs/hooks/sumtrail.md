# Sum Trail

> Mode `sumtrail` · Page `src/pages/SumTrail.tsx` · Logic `src/lib/sumtrail.ts` · How to play `src/lib/sumtrailHowto.ts`

## The fun

Drawing one line through touching numbers, the snap when you go past, and the clear when it hits.

## Why people stop

The board refills in place, so every round is the same loop and nothing builds up.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| sumtrail-1 | Gravity and chain pops | planning, juice | 💡 |  |
| sumtrail-2 | Target ladder | goal | 💡 |  |
| sumtrail-3 | Golden numbers | choice | 💡 |  |
| sumtrail-4 | Clear the board | puzzle | 💡 |  |

Shared systems that matter most here: G2, G5 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## sumtrail-1 · Gravity and chain pops

**Status:** 💡 · **Pull:** planning, juice

**What the player sees.** Cleared numbers fall away, the numbers above drop down and new ones arrive at the top. A trail of 5 or more numbers also pops the numbers touching it (scored at their value). Planning a long trail pays twice, and one clear sets up the next.

**Why it hooks.** Chain reactions are what make falling-block puzzles hard to put down, and here the player causes them on purpose.

**Fairness.** Every number is visible; new numbers come from a seeded stream that's the same for everyone on a seed. Targets are still taken from a real trail on the new board, never equal to one number on it.

**Approach.** `sumtrail.ts`: `collapse(board, cleared, rng)` replacing the in-place refill; `popsAround(trail)`. Tests: every target after a collapse is reachable (brute force), no single number equals it.

**Open questions.** Does popping count toward the trail's XP, and at what rate?

---

## sumtrail-2 · Target ladder

**Status:** 💡 · **Pull:** goal

**What the player sees.** Targets climb one by one (10, 11, 12...). The round ends when you lift a line that doesn't hit, or on the clock in timed settings. Score is the highest target reached.

**Fairness.** Each target is guaranteed reachable on the board it appears on, as now.

**Approach.** A target picker that asks for the next number and regenerates the refill until a trail exists (bounded tries, then a fallback board).

---

## sumtrail-3 · Golden numbers

**Status:** 💡 · **Pull:** choice

**What the player sees.** A few tiles worth double, visible from the start, so choosing which trail to take is a decision.

**Fairness.** Visible to everyone, never random after the fact.

**Approach.** A flag per cell in the board; scoring doubles that number's share.

---

## sumtrail-4 · Clear the board

**Status:** 💡 · **Pull:** puzzle

**What the player sees.** A calm level on a small board (3×3 or 4×3): clear every number in the fewest trails, each trail hitting the shown target.

**Fairness.** Par from an exact search over trail sequences on boards that small.

**Approach.** Search is exponential: keep boards tiny and test the solver against brute force.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
