# Bridges (Islands)

> Mode `bridges` · Page `src/pages/Bridges.tsx` · Logic `src/lib/bridges.ts` · How to play `src/lib/bridgesHowto.ts`

## The fun

Laying a plank bridge with one pull, and spotting the island that has no choice left.

## Why people stop

The sea is still and nobody lives on it, so nothing happens until the win. The user found it bland to look at and boring to play (2026-12-24).

Measured on 400 boards a level: on Easy, counting alone solves 99% or more, "don't cross" changes the answer on about 1%, and linking never matters. 71% of Medium and 65% of Hard boards need exactly one "what if" step, so Hard is mostly more dragging (23 bridges against 10 on Easy).

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| bridges-1 | Someone lives here | juice, characters | 🧪 | `claude/islands-villagers` |
| bridges-2 | Boards that need a thought | flow | 🧪 | `claude/islands-villagers` |
| bridges-3 | Into the fog | curiosity, reveal | 💡 | |
| bridges-4 | Pi's parade | reveal | 💡 | |
| bridges-5 | Your sea chart | collection, unlock | 💡 | |
| bridges-6 | Let the boat out | new rule | 💡 | |

Shared systems that matter most here: G2, G4.

---

## bridges-1 · Someone lives here

**Status:** 🧪 (`src/lab/islands-villagers.proto.tsx`) · **Pull:** juice, characters

**What the player sees.** An islander on every island, no two alike on a board. They wave, watch your finger, perk up when you pick them or reach for them, cheer when a bridge lands and run across it to visit. A finished island grows a garden, bunting and lanterns go up between finished neighbours, and a group that is cut off looks worried. The water drifts, a boat sails by and fish jump. After the last bridge it gets dark, the lanterns light and Pi walks the whole way while each islander jumps up as Pi arrives.

**Why it hooks.** The rule that matters most, link everyone, is hard to see today. Company makes it visible.

**Rules.** A face shows only what is already on the board or where the finger is. It must never look towards the right move.

**Looks.** Villagers (candy creatures, the number on a sign), Animals (the island is a big face, the number on a bib) and Turtles (the number on the shell). Waiting for the user's pick.

**Also in the prototype.** One finger can lay a run of bridges through several islands: reaching an island lays the bridge, and the drag goes on from there. A full gap is passed over, not cleared.

**Staying smooth.** The waves and the boat are layers that only slide. At most three islanders fidget at once, and an island is redrawn only when something about it changes. Reduced motion stops all of it.

**Open questions.** Which look; whether Pi's run-in at the end is too long on Hard.

## bridges-2 · Boards that need a thought

**Status:** 🧪 (16 fixed boards in the same prototype) · **Pull:** flow

Easy keeps its first few gentle boards, then every board needs linking at least once. Medium needs two "what if" steps and Hard three (*proposed*). Same solver, same single answer; the maker only throws dull boards away. Measured cost a board: about 3 ms on Easy, 13 on Medium and 105 on Hard on a cloud computer, so Hard should make the next one while you play.

## bridges-3 · Into the fog

**Status:** 💡 · **Pull:** curiosity, reveal

Only a few islands show their number; the rest sit under cloud until a bridge reaches them. A bridge that doesn't belong is washed back and costs a star. **Fairness:** the maker hides a number only if a solver that sees just the shown ones can still prove a next bridge, checked on 1,500 boards (3, 6 and 8 reveals a board on Easy, Medium and Hard). A random guesser still clears 76% of Easy boards with no slip, 21% of Medium and 7% of Hard, so start it at Medium.

## bridges-4 · Pi's parade

**Status:** 💡 · **Pull:** reveal

After the win you draw one walk that crosses every bridge exactly once (Euler). It can be done only with at most two odd numbers on the board, and more than that is the visible proof that it can't. Only 22% of Easy boards, 2% of Medium and none of the 400 Hard ones allow it today, so boards would be picked for it. Overlaps with Postman in ROADMAP Phase 9: build one of the two.

## bridges-5 · Your sea chart

**Status:** 💡 · **Pull:** collection, unlock

Each solved board becomes a small lit island group on a chart, and new waters open as it fills. Only solves fill it. Worth more once there are new rules to open.

## bridges-6 · Let the boat out

**Status:** 💡 · **Pull:** new rule

A moored boat that must not be ringed in by bridges. **Fairness:** use boards whose numbers fit several ways, exactly one of which leaves the boat free (9% of small boards and 14% of medium ones, 2 to 3 ms each).

---

## Log

- 2026-12-24 · `claude/islands-villagers` · Created from the user's note that Islands feels bland and boring, with the measurements above. bridges-1 and bridges-2 in the lab.
