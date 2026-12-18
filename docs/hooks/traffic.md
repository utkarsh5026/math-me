# Traffic

> Mode `traffic` · Page `src/pages/Traffic.tsx` · Logic `src/lib/traffic.ts` · How to play `src/lib/trafficHowto.ts`

## The fun

Dragging a car and feeling it stop against the next one, then the moment the road clears and your car drives out with a toot. Par makes you look one car further back: which car do you have to move to make room for the one in your way?

## Why people stop

Read from the design: one lot at a time with nothing carried from one lot to the next, so once a player is solving Normal at par there's little pull to play another.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| traffic-1 | Rush hour | streak, escalation | 💡 | |
| traffic-2 | Park it | new rule | 💡 | |

Shared systems that matter most here: G1, G3.

---

## traffic-1 · Rush hour

**Status:** 💡 · **Pull:** streak, escalation

**What the player sees.** A run of lots, each one a step harder (par climbs by one), with a counter of lots cleared at par in a row. Missing par ends the run; the best run is kept.

**Why it hooks.** Each lot is short, and the next one is always just a little harder, so "one more" is easy to say.

**Fairness.** Every lot comes from `makeBoard` with an exact par, so the climb is real; asking for a par range already works, so the run asks for one number at a time.

**Approach.** Reuse `makeBoard(level)` with a level whose par range is a single number; keep the best run in `src/lib/storage.ts`.

---

## traffic-2 · Park it

**Status:** 💡 · **Pull:** new rule

**What the player sees.** The reverse goal: a marked bay somewhere in the lot, and a given car has to end up parked in it.

**Why it hooks.** Same pieces and hands, but the player has to plan towards a spot instead of an exit, which breaks the habit of only clearing one row.

**Fairness.** The goal is a set of positions, so the same breadth-first search gives an exact par.

**Approach.** Generalise `won` in `src/lib/traffic.ts` to a goal check per lot; the generator already searches backwards from every winning position.

---

## Log

- 2026-12-17 · claude/traffic · Traffic built (Drag): this file started with two ideas.
