# Fold

> Mode `fold` · Page `src/pages/Fold.tsx` · Logic `src/lib/fold.ts` · How to play `src/lib/foldHowto.ts`

## The fun

Watching the net you picked fold up in 3D and turn to face you, and the moment it lines up with the cube. A wrong net is never just "wrong": the fold shows why.

## Why people stop

The user, December 2026, on the game as it is: "the animation quality is really really poor in this game and it is very one dimensional". Read from the design, this is why:

- **You only ever pick.** Every cube is the same multiple-choice question. Nothing you do makes, breaks or changes anything.
- **The fold is a playback.** Small flat squares turn at one even speed, all together, with no light, weight, overshoot or landing.
- **Nobody lives there.** A right cube is a cube with a green ring; a wrong one is a cube with a red ring.

Also, once a player can spot the opposite-colour trick, Easy runs out of surprises, and every run is six cubes that feel alike.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| fold-1 | All 11 nets | collection | 💡 | |
| fold-2 | Paint the net | unlock, new rule | 💡 | |
| fold-3 | Box pals | characters, reveal | 🧪 | lab |
| fold-4 | Snip | new rule, collection | 🧪 | lab |
| fold-5 | Parade | run, personal best | 🧪 | lab |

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

## The paper engine (shared by fold-3, fold-4 and fold-5)

`src/lab/fold-kit.ts` (geometry, springs, exact rules) and `src/lab/fold-stage.tsx` (drawing). Every hinge is a spring of its own, so outer flaps lag, swing and clack shut; the box crouches, hops, spins and squashes when it lands; light falls from the top left. It is seen without perspective, so each square of paper is one SVG matrix and any drawing sticks to it. Checked against `src/lib/fold.ts`: with every hinge at 90° it gives the same cube for all 11 nets, every way round.

What it borrows: Paper Trail's makers dropped a fold you couldn't see working because it gave no immediate feedback, so every tap here moves the paper at once. Outfolded was marked down for fussy swipes, so nothing here needs an exact one. Fast start and slow settle, overlap and squash are the usual animation principles.

## fold-3 · Box pals

**Status:** 🧪 lab · **Pull:** characters, reveal

**What the player sees.** A pal's sleeping face is printed on one square of flat paper. Stick on its ears, paws, tail and feet, then press Fold. Right, and the parts spring out, it wakes up and hops off to join the parade. Wrong, and it folds anyway, with its tail on its head.

**Why it hooks.** The goal needs no explaining (ears go on top), you make the thing, and the mistakes are the funniest part. No list of options to rule out.

**Rules.** What was right stays on after a wrong fold. Learn: two parts, nets with a straight strip of four. Easy: three parts. Normal: all five, any net, and the face may be printed sideways. Hard: the parts have to be turned the right way up too. Five pals a run.

**Fairness.** Where each square ends up, and which way is up there, comes from the exact quarter turns in `src/lib/fold.ts`. The two paws are the same, so either side is right.

## fold-4 · Snip

**Status:** 🧪 lab · **Pull:** new rule, collection

**What the player sees.** The other way round: a closed box with someone inside and a flat shape to open it into. Drag to turn it, tap an edge to cut. A side on its last hinge springs loose. Seven cuts and it falls open.

**Why it hooks.** Cutting is a toy by itself, and there are only 11 shapes to find.

**Rules.** A cut that would take a piece right off is refused. Tape a cut back to change your mind. Learn starts with four cuts made, Easy with two, Hard with none.

**Fairness.** All 384 ways to open a box are listed, so every shape asked for can be made. It always takes exactly seven cuts (twelve edges, and five hinges hold six sides together): a fact worth letting the player find.

## fold-5 · Parade

**Status:** 🧪 lab · **Pull:** run, personal best

**What the player sees.** Box pals at one tap a box: "Where do the ears go?" Tap the square and it folds at once. Right ones join the parade, wrong ones cost a heart. Three hearts, no timer.

**Why it hooks.** Quick, and always one more. The nets get twistier and the faces turn sideways as the parade grows.

---

## Log

- 2026-12-26 · claude/fold-alive · Three new ways to play in the lab (`/lab/fold-new`) on a new paper engine; waiting on a pick.
- 2026-12-26 · claude/fold-last-net · Once every other net is crossed out, the last one is ticked and folds by itself. It counts as a cube shown, not one solved.
- 2026-12-17 · claude/fold · Fold built (Pick the net): this file started with two ideas.
