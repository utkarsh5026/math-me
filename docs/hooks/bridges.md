# Bridges (Islands)

> Mode `bridges` · Page `src/pages/Bridges.tsx` · Logic `src/lib/bridges.ts` · How to play `src/lib/bridgesHowto.ts`

## The fun

Laying a plank bridge with one pull, and spotting the island that has no choice left.

## Why people stop

The user found it bland to look at and boring to play (2026-12-24): the sea was still, nobody lived on it, and nothing happened until the win. bridges-1 and bridges-2 are the answer to that.

Measured on 400 boards a level before them: on Easy, counting alone solves 99% or more, "don't cross" changes the answer on about 1%, and linking never matters. 71% of Medium and 65% of Hard boards need exactly one "what if" step, so Hard is mostly more dragging (23 bridges against 10 on Easy).

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| bridges-1 | Someone lives here | juice, characters | ✅ | #146 |
| bridges-2 | Boards that need a thought | flow | ✅ | #146 |
| bridges-3 | Into the fog | curiosity, reveal | 💡 | |
| bridges-4 | Pi's parade | reveal | 💡 | |
| bridges-5 | Your sea chart | collection, unlock | 💡 | |
| bridges-6 | Let the boat out | new rule | 💡 | |

Shared systems that matter most here: G2, G4.

---

## bridges-1 · Someone lives here

**Status:** ✅ #146 (`src/components/BridgesAnimals.tsx`, `BridgesPieces.tsx`, `bridges.css`) · **Pull:** juice, characters

**What the player sees.** An islander on every island, no two alike on a board. They wave, watch your finger, perk up when you pick them or reach for them, cheer when a bridge lands and run across it to visit. A finished island grows a garden, bunting and lanterns go up between finished neighbours, and a group that is cut off looks worried. The water drifts, a boat sails by and fish jump. After the last bridge it gets dark, the lanterns light and Pi walks the whole way while each islander jumps up as Pi arrives.

**Why it hooks.** The rule that matters most, link everyone, is hard to see today. Company makes it visible.

**Rules.** A face shows only what is already on the board or where the finger is. It must never look towards the right move.

**Look.** Animals: the island is a big face with the number on a bib. Picked by the user over Villagers (candy creatures, the number on a sign) and Turtles (the number on the shell).

**Drawing a run.** One finger can lay a run of bridges through several islands: reaching an island lays the bridge, and the drag goes on from there. A full gap is passed over, not cleared. The page stays put until the finger is up, or the islands would slide away under it.

**Staying smooth.** The waves and the boat are layers that only slide. At most three islanders fidget at once, and an island is redrawn only when something about it changes. Reduced motion stops all of it.

**The ending.** Pi's walk takes at most 4 seconds, and the stars can be collected after 1.2 seconds while Pi is still on the way.

## bridges-2 · Boards that need a thought

**Status:** ✅ #146 (`needsWhatIfs` and `maker` in `src/lib/bridges.ts`) · **Pull:** flow

Counting alone never finishes a board now, and the numbers alone always fit several ways. The fewest "what if"s that finish a board (try a value in one gap, rule it out if it breaks at once) is at least one on Easy, two on Medium and three on Hard. Same solver, same single answer, still no guessing; the maker only throws dull boards away. A new player's first three Easy boards stay gentle.

Finding room for the islands is the slow part, so the same islands get up to twelve numberings before others are grown. Mean cost a board on a cloud computer: 1 ms on Easy, 5 on Medium and 62 on Hard (300 at worst), so the next Medium and Hard ones are made while you play, 4 ms at a time.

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
- 2026-12-24 · #146 · The user picked Animals. bridges-1 and bridges-2 built into the game.
