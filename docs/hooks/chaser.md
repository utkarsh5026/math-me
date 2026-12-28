# Chaser

> Mode `chaser` · Page `src/pages/Chaser.tsx` · Logic `src/lib/chaser.ts` · How to play `src/lib/chaserHowto.ts`

## The fun

Pi is faster than you and dumber than you. You stand in just the right spot, and Pi runs flat into a licorice stick.

## Why people stop

The user, December 2026, on the game as it was before chaser-1: it "lacks a lot of animations", and should be "more impactful". Read from the code, moment by moment:

- **Pi gets stuck.** The whole point of the game, and the stick turned by six degrees while a line of text changed.
- **Pi stops right beside you.** Nothing happened.
- **Pi's hops** were a flat slide that started before your own step had landed, so the two blurred together.
- **A step into a stick** showed a sentence. **Waiting** showed nothing.
- **Caught:** the tray shook by eight pixels. **Out:** the door narrowed, you shrank, and Pi didn't react.
- **The next board** was swapped in, and you were the same gumdrop every time.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| chaser-1 | Big Pi | characters, reveal | ✅ | #155 |
| chaser-2 | Bouncy | characters, reveal | 💡 | lab version at 1764545 |
| chaser-3 | Comic | characters, reveal | 💡 | lab version at 1764545 |
| chaser-4 | New monsters | characters, reveal, unlock | ✅ | `claude/friendly-hawking-z3edi3` |
| chaser-5 | Two at once | reveal | 💡 | |

Shared systems that matter most here: G1, G3.

---

## What all three share

One canvas show over the unchanged rules; only the look differs. Big Pi is in the game (`src/components/chaserShow.ts`, with the cast in `chaserArt.ts`). The other two were playable in the lab at commit 1764545.

| Moment | What happens | Time (*proposed*) |
|---|---|---|
| New board | Tiles pop up, sticks rain down and wobble, you drop in, Pi lands last and everything jumps | 1.1 s, and a move cuts it short |
| Your step | Crouch, hop, land, a puff of dust and sugar footprints | 0.17 s |
| Pi's hop | Crouch, leap, stomp: a ring, crumbs, sprinkles jump, sticks near it rattle | 0.2 s each |
| Pi hits a stick | Wind up, dash, flat against the stick, a short freeze, the stick bends and twangs, stars, BONK! In a row it counts: BONK ×2, ×3 | 0.4 s, freeze 85 ms |
| Pi right beside you, nothing between | A snap of the jaws in slow motion while you jump | 0.3 s |
| Pi right beside you, behind a stick | You let your breath out: Phew! | 0.45 s |
| A step into a stick | You bump your nose and the stick wobbles | 0.2 s |
| Caught | Pi leaps in slow motion, lands on you, then holds you up like a prize. Undo runs it all backwards | 0.44 s, then the prize |
| Out | The door opens, you somersault through, Pi dives after you and it slams in Pi's face. You dance on top | 1.5 s |
| Resting | Everyone breathes, blinks and watches the other; Pi taps a foot | |

- **Six sweets:** gumdrop, marshmallow, toffee, macaron, jelly bean and cupcake. You are a different one on each board.
- **Never in the way:** a move made during an animation is kept and hurries it along.
- **Reduced motion:** short plain slides, the same words, no shake, zoom, freeze or flying bits.
- **Rules, boards, par and stars** are untouched.

## chaser-1 · Big Pi

**Status:** ✅ built · The tray lies low in front of you and Pi towers over it. Each stomp pushes a biscuit tile down, and the dip rolls through the floor. Pi swells while it moves, settles while you think, and goes see-through when it rests in front of you.

## chaser-2 · Bouncy

**Status:** 💡 not picked; playable at commit 1764545 · The pink tray the game had before, seen from a little higher, with everything on it made of rubber. The clearest view of the board.

## chaser-3 · Comic

**Status:** 💡 not picked; playable at commit 1764545 · Ink lines and halftone dots, with a strip on top that shows the same chase from the side, close enough to see both faces.

## chaser-4 · New monsters

**Status:** ✅ built · **Pull:** characters, reveal, unlock

**What the player sees.** Four more monsters can stand in Pi's place, each with a move, a catch and sounds of its own. Your side of the game is unchanged. Like Pi, all of them come straight at you, sideways first, and never plan.

**Why it hooks.** Every monster is a new pattern to crack, and what beats one gets you caught by the next.

| Monster | Its move | What you find out | What it looks like |
|---|---|---|---|
| **Gobb**, a jawbreaker | One roll, and only a stick or the rim stops it | Look at where a roll ends, not at where Gobb is | Leans back, spins faster and faster with a streak behind it, CLONK, comes up dizzy. Rolls right over you |
| **Boing**, a jelly frog | Two leaps of exactly two squares, over any stick, only when that brings it closer | An odd row stays odd and an odd column stays odd, so it can only ever land on a quarter of the board | Springs over the licorice, legs trailing. Sulks when it's too close to leap. Catches you with its tongue |
| **Floss**, candyfloss | Floats one square, straight through the sticks | The steps between you stay odd or stay even until you wait. Start your turn an odd number away and it can't catch you unless you wait or walk into it | Drifts, squeezes through a stick and leaves a puff behind. Winds itself round you |
| **Gumbo**, a gummy bear in a nightcap | Hops once, then twice, then three times, then naps | It repeats every four turns, six hops for your four steps | Counts its hops out loud, yawns, sleeps with a bubble at its nose. A bubble over its head shows what comes next |

**Fairness.** Nothing is random. Par is an exact breadth-first search over your square, the monster's square and Gumbo's place in its count. Boards where running for the door and dodging at the last moment is enough are thrown away, which also answers the open question below for them; Pi's own boards are unchanged.

**The trail.** The user's call, December 2026: all four, and nobody chooses; it's a progression. `src/lib/chaserTrail.ts` has the order: Pi, Gobb, Gumbo, Boing, Floss, three boards each (Learn, Easy, Easy), then all five again on one Hard board each, then Hard boards without end, never the same monster twice in a row. Every escape moves you on, whatever the stars, and nothing moves you back. This replaced the Learn/Easy/Hard picker. Someone who had already escaped Pi's Easy or Hard boards starts at Gobb.

**Where it is.** Rules, par, boards and the two patterns in `src/lib/chaser.ts`; moves on screen in `chaserShow.ts`; drawings in `chaserArt.ts`; the row of faces in `ChaserTrail.tsx`; everyone's How to play in `chaserHowto.ts`, opening when you first meet them.

## chaser-5 · Two at once

**Status:** 💡 · **Pull:** reveal · Two monsters on one tray, and they get in each other's way: if one would step onto the other, they bang heads and both lose the rest of their turn. You win by making them collide. Par stays exact, with one more square to search over (36³ positions on a 6×6 board, before Gumbo's count).

## Open questions

- **Running still works too often.** Walking straight to the door and only dodging when Pi is about to land on you escapes about 75% of Pi's Learn boards and 26% of its Hard ones, over par. Seen while researching this file; the rules and the board maker are unchanged.

---

## Log

- 2026-12-28 · `claude/friendly-hawking-z3edi3` · chaser-4 (New monsters) tried in the lab, picked and built with a trail instead of a picker; chaser-5 (Two at once) added as an idea.
- 2026-12-27 · #155 · The user picked chaser-1 (Big Pi); built into the game, How to play included. chaser-2 and chaser-3 kept as ideas.
- 2026-12-27 · `claude/chaser-alive` · File created; chaser-1 to chaser-3 in the lab.
