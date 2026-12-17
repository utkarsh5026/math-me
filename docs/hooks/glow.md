# Glow

> Mode `glow` · Page `src/pages/Glow.tsx` · Logic `src/lib/glow.ts` · How to play: none yet

## The fun

Sparks running down the wires, each neighbour switching as its spark lands, the board going dark.

## Why people stop

Random boards look like noise. Once a player learns to chase the lights down row by row, it's mechanical. No stars, no hints, three sizes.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| glow-1 | Pictures | reveal, collection | 📝 | |
| glow-2 | Each bulb plays a note | juice | 💡 | |
| glow-3 | New wiring | unlock | 💡 | |
| glow-4 | Stars and a hint ladder | (kit) | 💡 | (ROADMAP Phase 2) |

Shared systems that matter most here: G1, G5.

---

## glow-1 · Pictures

**Status:** 📝 · **Pull:** reveal, collection

**What the player sees.** Two new levels:

- **Light it up:** the board starts dark, and a small target picture (a heart, a star, a smile, a letter) sits beside it. Press bulbs until the board matches the picture. Par is the fewest presses.
- **Hidden picture:** an ordinary-looking lit board. When you clear it **at par**, the bulbs you pressed light up again in gold and they draw a picture. Over par, the picture is shown faintly as "the picture hidden in this board", with a nudge to retry (G1).

Pictures go into a gallery ("9 / 30").

**Why it hooks.** "All dark" is abstract. A picture is a reward you can see, and the gallery's empty frames pull you to the next board. In Hidden picture, par finally has a visible prize.

**Rules and fairness.**
- **Light it up:** pressing a set S from dark gives the target T exactly when pressing S on T gives dark (presses add mod 2). So par for "make T" is `par(T, n)` from the existing solver. Only use pictures the solver can reach (on 4×4 and 5×5 some patterns can't be made; filter them in a test).
- **Hidden picture:** the board is the picture's press set P applied to a dark board (`press` repeatedly). The trap: on 4×4 and 5×5, some press sets do nothing at all (quiet patterns), so the board can have more than one shortest solution, and the player's par solution might not be P. **Only use pictures where P is the one and only shortest solution**: check by trying P plus every quiet pattern (16 combinations on 4×4, 4 on 5×5, 1 on 3×3) and keeping P only if every other one is longer.
- The reveal shows the player's own presses; at par, with the check above, they are exactly P.

**Where it goes.**
- `src/lib/glow.ts`: `quietPatterns(n)` (the null space of the press matrix over GF(2)), `uniqueMin(P, n)`, `fromPresses(P, n)`. `src/lib/glowPictures.ts`: the pictures by size, as cell lists.
- `src/pages/Glow.tsx`: the two levels, target picture beside the board, the gold reveal, gallery (`mathme:glow-gallery`). The look through `/prototype-mode`.

**Tests.** `quietPatterns` against brute force on 3×3 and 4×4 (every press set that changes nothing); every Light-it-up picture is reachable and its par matches a brute force on 3×3 and 4×4; every Hidden picture passes `uniqueMin` and its board's `par` equals `|P|`; pictures are locked in.

**Done when.** At least 8 pictures per level (fewer on 3×3 is fine); gallery persists; reveal works with reduced motion.

**Open questions.** Pictures on 3×3 are tiny: start at 4×4? Picture list?

---

## glow-2 · Each bulb plays a note

**Status:** 💡 · **Pull:** juice

Each bulb's note comes from its row and column (pentatonic, as in Pattern), so a par solution plays a short tune and a long one rambles. Extends the existing chime that pitches up as the board darkens.

## glow-3 · New wiring

**Status:** 💡 · **Pull:** unlock

Levels with different wires: wrap-around edges (a torus), X wires (diagonals), knight wires. The same GF(2) solver works with a different press matrix, so par stays exact. The light-chasing trick stops working, which brings back the discovery. Each wiring debuts on a small board first.

## glow-4 · Stars and a hint ladder

**Status:** 💡 · ROADMAP Phase 2 ("Bring Glow onto the kit"). Hints: a way of looking (chase the lights: press under each lit bulb, row by row), where to look (what's left on the bottom row), then one press.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created. Hidden pictures limited to unique shortest solutions (quiet patterns on 4×4 and 5×5).
