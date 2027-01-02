# Roll

> Mode `roll` · Page `src/pages/Roll.tsx` · Logic `src/lib/roll.ts` · How to play `src/lib/rollHowto.ts`

## The fun

Tipping a heavy 3D die over its edge until it thuds, a small sweet pushing it, ticks climbing as each part of the goal matches, the slam into the gold socket, the chessboard reveal.

## Why people stop

One goal type gets old; no badge; Hard tops out at a 5×5 with 3 walls.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| roll-1 | Stamp the board | new goal | 💡 |  |
| roll-2 | Roll golf | goal, habit | 💡 |  |
| roll-3 | Ice squares | variety | 💡 |  |
| roll-4 | Expert 6×6 | ceiling | 💡 |  |
| roll-5 | More dice and trays | collection | 💡 |  |

Shared systems that matter most here: G1, G3, G4 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## roll-1 · Stamp the board

**Status:** 💡 · **Pull:** new goal

**What the player sees.** The die has ink on one face. A few squares are marked; roll so the inked face presses onto every marked square (a stamp appears on each), then end anywhere. Die skins (wood, candy, gold) unlock with medals.

**Why it hooks.** Satisfying to watch, and a much richer route puzzle about orientation than reaching one square.

**Fairness.** Par from the same BFS with a "stamped so far" set added to the state: 24 orientations × squares × 2^marks, small for 3 or 4 marks. Impossible stamp boards only if a parity-style proof can be shown; otherwise none.

**Approach.** `roll.ts`: a stamp goal type in the solver and generator. Test the solver against brute force on 3×3 and 4×4.

**Open questions.** Is there a visible invariant for impossible stamp boards? If not, keep them all solvable.

---

## roll-2 · Roll golf

**Status:** 💡 · **Pull:** goal, habit

**What the player sees.** A course of 9 boards with a scorecard against par and a total. Same course for everyone on a day.

**Fairness.** Existing boards and par.

**Approach.** UI plus G2 seeding.

---

## roll-3 · Ice squares

**Status:** 💡 · **Pull:** variety

**What the player sees.** Pale blue squares where the die slides one more square without turning.

**Fairness.** Deterministic, so the BFS still gives exact par. The parity reveal changes (a slide moves square colour without a turn), so impossible boards on ice levels need a new proof or none.

**Approach.** A cell type in the board and the move function; tests against brute force.

---

## roll-4 · Expert 6×6

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** A bigger board with more walls and par 12+.

**Fairness.** Same BFS; check speed.

**Approach.** A level in `LEVELS` with its par range.

---

## roll-5 · More dice and trays

**Status:** 💡 · **Pull:** collection

**What the player sees.** More to roll than the shiny die and its sweet. All of these were playable in the lab (the lab version is in the history at `ce5a3d3`, `src/lab/roll-*.ts`), and the user picked Friend on Mirror over them:

- **Pet:** a little animal with ears, feet and a small two-dot face under the pips. Bunny, cat, bear, frog, chick or mouse.
- **Plain:** nobody, only a lovely material: wood, jelly or ivory.
- **Tilt:** a drag tips the whole tray and the die teeters under your finger until it falls. Loose beads run to the low side.
- **Toy:** a low open tray, the clearest view of the board.

**Careful.** Nothing on the die may look like a pip but the pips, and never more than two eyes: a die whose pips were eyes scared the user.

**Fairness.** Looks only, no change to the rules. If they are earned, earn them by skill (three stars at par), never by chance.

---

## Log

- 2027-01-01 · #219 · Redesigned with Blender: a felt die in a sewing basket, pushed by Pi, who acts and talks. Rules, boards and par unchanged.
- 2026-12-28 · #160 · New look built: the Friend die on the Mirror tray. Rules, boards and par unchanged. The other dice and trays are kept as roll-5.
- 2026-12-28 · `claude/roll-alive` · Corrected: Roll has a How to play. New look in the works, see [`docs/feel`](../feel/games-1-rebuild.md#roll).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
