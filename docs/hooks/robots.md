# Robots

> Mode `robots` · Page `src/pages/Robots.tsx` · Logic `src/lib/robots.ts` · How to play: none yet

## The fun

The cast (impatient Zip, sleepy Bop, jumpy Pip), slides that thud into brick walls, and needing a helper to make a stop.

## Why people stop

Hard tops out at par 4–6. Until robots-1, every board used the same parts.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| robots-1 | New pieces, one at a time | unlock | ✅ | #97 |
| robots-2 | Trick shots | reveal | 💡 |  |
| robots-3 | Robots remember you | character | 💡 |  |
| robots-4 | Expert 8×8 | ceiling | 💡 |  |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## robots-1 · New pieces, one at a time

**Status:** ✅ #97 · **Pull:** unlock

**What the player sees.** New board pieces, each debuting on three tiny boards that use only it: bumpers that turn a robot 90°, one-way doors, portals, sticky pads that stop a robot mid-slide. A robot "finds" each one ("Bop found a bumper!") on a card that shows the piece and its rule in one line. After its debut boards, the piece turns up in Medium and Hard boards.

**Why it hooks.** Each piece is an unlock moment and a new kind of trick shot (ROADMAP Phase 6's "isolate, test, combine").

**Rules.** A robot still slides until something stops it. *Proposed* exact behaviour, the same in the prototype:

- **Bumper** (a diagonal in a cell). A robot that slides in turns 90° the way it slants and keeps going: `/` turns up↔right and down↔left, `\` turns up↔left and down↔right. If the way out is blocked right after the turn, it stops on the bumper.
- **One-way door** (on the edge between two cells, with an arrow). Robots pass through only the way the arrow points; the other way it's a wall.
- **Portals** (two linked cells). A robot that slides into one comes out of the other, still moving the same way. If a robot is sitting on the twin, the portal can't send you, so you stop on it. Moving off a portal you're standing on doesn't teleport.
- **Sticky pad** (a cell). A robot that slides onto it stops there. Leaving it is free. The star may sit on a pad.
- A robot that starts a move on a piece just leaves it (no turn, no teleport). A slide that would go round forever isn't a move (the robot stays put, like a blocked slide).
- Debut boards (*proposed*): board 1 is 4×4 with Zip alone, one piece, par 1; board 2 is 4×4, Zip alone, two pieces, par 2–3; board 3 is 5×5 with Zip and Bop, two pieces, par 3–4.

**Fairness.** Every rule above is deterministic, so a move still has exactly one result and the breadth-first search over robot positions still gives exact par. A debut board is kept only if the piece is needed: with the pieces taken off, Zip can't reach the star in par.

**Where it goes.** `src/lib/robots.ts`: a `pieces` list on `Board`, `slide` walking cell by cell through pieces (and returning the path for the page to animate), a debut generator per piece, and pieces mixed into the Medium and Hard generators once unlocked. Unlock progress in `storage.ts`. `Robots.tsx` draws the pieces and plays their reactions. New sounds in `sfx`.

**Tests.** The new `slide` against an independent step-by-step model on random small boards with every piece type; hand-checked cases for each rule (turn tables, door both ways, portal with an occupied twin, pad, loop); par from the solver against brute force on tiny boards; every debut board needs its piece.

**Done when.** Four pieces each have three debut boards and an unlock card; unlocked pieces appear in Medium and Hard; tests above pass; README and What's new updated.

**Decided.** Pieces unlock on a piece trail under the level picker (picked over finding them after a few Medium or Hard solves), in the order bumper, door, portal, pad. A robot on the twin portal shuts it, so you stop on the near one. Once unlocked, two in three Medium and Hard boards (*proposed*) carry one unlocked kind, two of them or one pair of portals, kept only if par can't be met without them.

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
- 2026-12-19 · `claude/robots-new-pieces` · robots-1 specced and prototyped at `/lab/robots-pieces` (two unlock directions, the four pieces with real debut boards).
- 2026-12-20 · `claude/robots-new-pieces` · robots-1 built with the piece trail (#97); prototype removed.
