# Chaser

> Mode `chaser` · Page `src/pages/Chaser.tsx` · Logic `src/lib/chaser.ts` · How to play `src/lib/chaserHowto.ts`

## The fun

Pi is faster than you and dumber than you. You stand in just the right spot, and Pi runs flat into a licorice stick.

## Why people stop

The user, December 2026: "The current chaser game lacks a lot of animations", asking for something "more impactful". Read from the code, moment by moment:

- **Pi gets stuck.** The whole point of the game, and the stick turns by six degrees while a line of text changes.
- **Pi stops right beside you.** Nothing happens.
- **Pi's hops** are a flat slide that starts before your own step has landed, so the two blur together.
- **A step into a stick** shows a sentence. **Waiting** shows nothing.
- **Caught:** the tray shakes by eight pixels. **Out:** the door narrows, you shrink, and Pi doesn't react.
- **The next board** is swapped in, and you are the same gumdrop every time.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| chaser-1 | Big Pi | characters, reveal | 🧪 | `claude/chaser-alive` |
| chaser-2 | Bouncy | characters, reveal | 🧪 | `claude/chaser-alive` |
| chaser-3 | Comic | characters, reveal | 🧪 | `claude/chaser-alive` |

Shared systems that matter most here: G1, G3.

---

## What all three share

`/lab/chaser-alive`. One canvas show (`src/lab/chaser-show.ts`) over the unchanged rules, with the cast in `src/lab/chaser-art.ts`. Only the look differs.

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

**Status:** 🧪 · The tray lies low in front of you and Pi towers over it. Each stomp pushes a biscuit tile down, and the dip rolls through the floor. Pi swells while it moves, settles while you think, and goes see-through when it rests in front of you.

## chaser-2 · Bouncy

**Status:** 🧪 · The pink tray as it is now, seen from a little higher, with everything on it made of rubber. The clearest view of the board.

## chaser-3 · Comic

**Status:** 🧪 · Ink lines and halftone dots, with a strip on top that shows the same chase from the side, close enough to see both faces.

**Open question:** which of the three to build into the game.

---

## Log

- 2026-12-27 · `claude/chaser-alive` · File created; chaser-1 to chaser-3 in the lab.
