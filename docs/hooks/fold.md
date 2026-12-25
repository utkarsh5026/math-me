# Fold

> Mode `fold` · Page `src/pages/Fold.tsx` · Logic `src/lib/fold.ts` · How to play `src/lib/foldHowto.ts`

## The fun

Watching the net you picked fold up in 3D and turn to face you, and the moment it lines up with the cube. A wrong net is never just "wrong": the fold shows why.

## Why people stop

Read from the design: once a player can spot the opposite-colour trick, Easy runs out of surprises, and every run is six cubes that feel alike.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| fold-1 | All 11 nets | collection | 💡 | |
| fold-2 | Paint the net | unlock, new rule | 💡 | |

Shared systems that matter most here: G1, G3.

---

## fold-1 · All 11 nets

**Status:** 💡 · **Pull:** collection

**What the player sees.** There are exactly 11 ways to cut a cube into a flat net. Each time the right net of a round is a shape the player hasn't found yet, it goes into an album of 11 grey outlines on the Fold page ("7 / 11 nets"). A full album folds all 11 into cubes in a row.

**Why it hooks.** A small, finite set with a real fact behind it (11, no more), so finishing it means something.

**Fairness.** Collected from rounds already won; which net a round uses comes from the round maker, so the album fills by playing, not by luck the player can't touch. *Proposed:* the round maker favours a net not yet collected once the player has seen 8.

**Approach.** `NETS` and `canon` in `src/lib/fold.ts` already name each net; store the collected names per player in `src/lib/storage.ts`; draw the album with `NetFlat` from `src/components/FoldPieces.tsx`.

---

## fold-2 · Paint the net

**Status:** 💡 · **Pull:** unlock, new rule

**What the player sees.** The reverse puzzle: a cube and one blank net. Tap a colour, then a square, to paint the net so it folds into the cube. Press Fold to check.

**Why it hooks.** It asks for the same skill from the other side, and there's no list of options to eliminate.

**Fairness.** Any painting is checked exactly with `makes()`; only the three shown faces matter, so many paintings are right and the check accepts all of them.

**Approach.** A new level or a toggle on the Fold page; the check is `makes(piece, view)` in `src/lib/fold.ts`.

---

## Log

- 2026-12-26 · claude/fold-last-net · Once every other net is crossed out, the last one is ticked and folds by itself. It counts as a cube shown, not one solved.
- 2026-12-17 · claude/fold · Fold built (Pick the net): this file started with two ideas.
