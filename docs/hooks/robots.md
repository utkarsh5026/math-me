# Robots

> Mode `robots` · Page `src/pages/Robots.tsx` · Logic `src/lib/robots.ts` · How to play: none yet

## The fun

The cast (impatient Zip, sleepy Bop, jumpy Pip), slides that thud into brick walls, and needing a helper to make a stop.

## Why people stop

Hard tops out at par 4–6 and every board uses the same parts.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| robots-1 | New pieces, one at a time | unlock | 💡 |  |
| robots-2 | Trick shots | reveal | 💡 |  |
| robots-3 | Robots remember you | character | 💡 |  |
| robots-4 | Expert 8×8 | ceiling | 💡 |  |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## robots-1 · New pieces, one at a time

**Status:** 💡 · **Pull:** unlock

**What the player sees.** New board pieces, each debuting on a few tiny boards that use only it: bumpers that turn a robot 90°, one-way doors, portals, sticky pads that stop a robot mid-slide. "Bop found a bumper!"

**Why it hooks.** Each piece is an unlock moment and a new kind of trick shot (ROADMAP Phase 6's "isolate, test, combine").

**Fairness.** All pieces keep moves deterministic, so the BFS over robot positions still gives exact par.

**Approach.** `robots.ts`: cell types and the slide function; generator per piece; tests against a step-by-step model as for walls.

**Open questions.** Which pieces first? (Bumpers are the most visual.)

---

## robots-2 · Trick shots

**Status:** 💡 · **Pull:** reveal

**What the player sees.** A set of boards where par is surprisingly long (8–12) and the solution looks like a chain reaction; Watch Pi's way at the end is part of the fun.

**Fairness.** Exact par; boards picked by the generator for long par with few robots.

**Approach.** Generator searches for long-par boards on 6×6–8×8; check BFS speed.

---

## robots-3 · Robots remember you

**Status:** 💡 · **Pull:** character

**What the player sees.** Bop warms up after being your helper 10 times ("Again? Fine, I like you."), Pip gets a new line after 20 wins.

**Fairness.** Cosmetic.

**Approach.** Counters in storage; lines in a table.

---

## robots-4 · Expert 8×8

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** Three helpers, par 7–10.

**Fairness.** BFS over 4 robots on 64 cells: measure speed first.

**Approach.** A level; maybe a precomputed pool.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
