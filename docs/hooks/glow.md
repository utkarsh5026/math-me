# Glow

> Mode `glow` · Page `src/pages/Glow.tsx` · Logic `src/lib/glow.ts` · How to play `src/lib/glowHowto.ts`

## The fun

Sparks running down the wires, each neighbour switching as its spark lands, the board going dark.

## Why people stop

Random boards look like noise. Once a player learns to chase the lights down row by row, it's mechanical. No stars, no hints, three sizes.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| glow-1 | Pictures | reveal, collection | 📝 | |
| glow-2 | Each bulb plays a note | juice | ✅ | #87 |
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

**Status:** ✅ (#87) · **Pull:** juice

**What the player sees.** Every bulb has its own note. Tapping a bulb plays that note, so a short solve sounds like a short tune and a long one rambles. The chime that follows as the sparks land still climbs as the board gets darker. On a solve, the bulbs that counted (the ones pressed an odd number of times) sing their notes again as the good-job wave reaches them.

**Why it hooks.** Juice that carries meaning: you can hear a par solve, and the replay sounds the same whatever order you pressed in, because in Glow the order never matters and two presses cancel. Players start to recognise a board's tune.

**Rules.**
- A bulb's note comes from its row and column the way Pattern's pads do: step `p = column + (n − 1 − row)` (rising to the right and up), on the major pentatonic scale (0, 2, 4, 7, 9 semitones, then the next octave). Base note C4 (262 Hz), *proposed*, so the notes sit below the darkness chime (520 Hz and up). A 5×5 board spans C4 to G5.
- The tap's click is replaced by the bulb's note. The darkness chime (`sfx.correct(level)` at `LAND_MS`) stays, a little quieter (*proposed*), so the tune reads first.
- The encore (on a solve): each odd-pressed bulb plays its note at the moment its face winks in the existing wave (`FACE_MS + (row + column) × 70 ms`), in place of the `trio` chord. Bulbs on the same diagonal ring together as a chord.
- Pi's solve (Watch Pi) plays the same notes. Sound only: no change to scoring, par, XP or stars.

**Fairness.** No rule or score changes. The encore plays the odd set, which is exactly what the solver counts, so it can't mislead.

**Where it goes.** `pentatonic(r, c, n)` in `src/lib/pattern.ts`, used by `sfx.patternNote` and the new `sfx.glowNote`; `encore(odd, n)` in `src/lib/glow.ts` gives the encore's cells and wave steps; `sfx.glowChime` (the darkness chime, softer) and `sfx.glowEncore` in `src/lib/sound.ts`; `WAVE_MS` exported from `GlowBoard.tsx` so the encore keeps time with the faces. Chosen in `/lab/glow-notes` (direction C, "Note + encore", Pattern's layout).

**Tests.** `pentatonic`: 3×3 locked in, every note on the scale, a step right or up always climbs, 5×5 spans 19 semitones. `encore`: only odd cells, step = row + column, wave order; a solve's encore is the same in any order and with extra cancelling pairs.

**Done when.** Notes play on taps and Pi's presses, the encore plays on a solve, the sound toggle silences all of it, README's Glow row says so.

**Decided.** Utkarsh picked "Note + encore" with Pattern's layout on 2026-12-19. Base note C4 and the softer chime as proposed. Pi's solve plays the notes and chime too (no encore: it ends without the good-job wave).

## glow-3 · New wiring

**Status:** 💡 · **Pull:** unlock

Levels with different wires: wrap-around edges (a torus), X wires (diagonals), knight wires. The same GF(2) solver works with a different press matrix, so par stays exact. The light-chasing trick stops working, which brings back the discovery. Each wiring debuts on a small board first.

## glow-4 · Stars and a hint ladder

**Status:** 💡 · ROADMAP Phase 2 ("Bring Glow onto the kit"). Hints: a way of looking (chase the lights: press under each lit bulb, row by row), where to look (what's left on the bottom row), then one press.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created. Hidden pictures limited to unique shortest solutions (quiet patterns on 4×4 and 5×5).
- 2026-12-19 · `claude/glow-notes` · glow-2 claimed and specced (🧪); prototype at /lab/glow-notes.
- 2026-12-19 · `claude/glow-notes` · glow-2 built (✅, #87): direction C (note + encore) picked in the lab; prototype removed; What's new card `glow-notes`.
- 2026-12-29 · #169 · The bulb's notes and the encore now play on a music box and wind down. The darkness chime is gone: darker isn't closer (`docs/sound/games.md`).
- 2026-12-31 · #183 · The board is a wall of bedroom windows now ([`docs/feel`](../feel/games-2-lift.md#glow)). Rules, par and stars unchanged. For glow-1, a picture would be made of lit windows, and the page already remembers which place comes next.
