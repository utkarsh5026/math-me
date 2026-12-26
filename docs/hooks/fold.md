# Fold

> Mode `fold` · Page `src/pages/Fold.tsx` · Logic `src/lib/fold.ts` · How to play `src/lib/foldHowto.ts`

## The fun

You make somebody. Paper swings up flap by flap, clacks shut, hops, lands, and the cat you stuck together opens its eyes. Get it wrong and it still folds, with its tail on its head, which is the funniest part.

## Why people stop

The game was first built as Pick the net (choose which of three flat nets makes the cube). The user, December 2026, on that version: "the animation quality is really really poor in this game and it is very one dimensional". Box pals (fold-3) replaced it. What is still open:

- **Once you can fold in your head, a run is five more of the same.** Nothing carries over between runs but the best level.
- **There is one thing to do.** Snip (fold-4) asks for the same skill the other way round.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| fold-1 | All 11 nets | collection | 💡 | |
| fold-2 | Paint the net | unlock, new rule | ❌ | Box pals is this idea with something to make |
| fold-3 | Box pals | characters, reveal | ✅ | #153 |
| fold-4 | Snip | new rule, collection | 💡 | playable version at `5420898` |
| fold-5 | Parade | run, personal best | 💡 | playable version at `5420898` |

Shared systems that matter most here: G1, G3.

---

## fold-1 · All 11 nets

**Status:** 💡 · **Pull:** collection

**What the player sees.** There are exactly 11 ways to cut a cube into a flat net. Each time a pal wakes up on a net the player hasn't folded yet, that net goes into an album of 11 grey outlines on the Fold page ("7 / 11 nets"). A full album folds all 11 into cubes in a row.

**Why it hooks.** A small, finite set with a real fact behind it (11, no more), so finishing it means something.

**Fairness.** Collected from pals already woken; which net a round uses comes from the round maker, so the album fills by playing, not by luck the player can't touch. *Proposed:* the round maker favours a net not yet collected once the player has seen 8.

**Approach.** `NETS` and `canon` in `src/lib/fold.ts` already name each net; store the collected names per player in `src/lib/storage.ts`; draw the outlines as plain SVG squares.

---

## fold-2 · Paint the net

**Status:** ❌ dropped. A cube and a blank net to paint so it folds into the cube. Box pals asks for exactly that, with ears and tails in place of colours.

---

## The paper engine (shared by fold-3, fold-4 and fold-5)

`src/lib/foldPaper.ts` (sheets, hinges and springs) and `BoxStage` in `src/components/FoldPieces.tsx` (drawing). Every hinge is a spring of its own, so outer flaps lag, swing and clack shut; the box crouches, hops, spins and squashes when it lands; light falls from the top left. It is seen without perspective, so each square of paper is one SVG matrix and any drawing sticks to it. Tested against `src/lib/fold.ts`: with every hinge at 90° it gives the same cube for all 11 nets, every way round.

What it borrows: Paper Trail's makers dropped a fold you couldn't see working because it gave no immediate feedback, so every tap here moves the paper at once. Outfolded was marked down for fussy swipes, so nothing here needs an exact one. Fast start and slow settle, overlap and squash are the usual animation principles.

## fold-3 · Box pals

**Status:** ✅ shipped (PR #153) · **Pull:** characters, reveal

**What the player sees.** A pal's sleeping face is printed on one square of flat paper. Stick on its ears, paws, tail and feet, then press Fold. Right, and the parts spring out, it wakes up and hops off to join the parade. Wrong, and it folds anyway, with its tail on its head.

**Why it hooks.** The goal needs no explaining (ears go on top), you make the thing, and the mistakes are the funniest part. No list of options to rule out.

**Rules.** Five pals a run. What was right stays on after a silly fold, and each silly fold counts against the stars. Learn: two stickers, nets with a straight strip of four. Easy: three. Normal: all five, any net, and the face may be printed sideways. Hard: the five twisty nets, and one paw holds something that must be on the same side as in the picture.

**Fairness.** Where each square ends up comes from the exact quarter turns in `src/lib/fold.ts`, checked by rolling a die over every net. The two paws are the same, so either side is right; on Hard the picture says which one holds the treat.

**Tried and dropped.** In the lab, Hard had you turn each sticker the right way up. A wrongly turned sticker didn't show once the box was folded, so it felt unfair. Left and right does show.

## fold-4 · Snip

**Status:** 💡 (a playable version is in git at `5420898`, `src/lab/fold-snip.tsx`) · **Pull:** new rule, collection

**What the player sees.** The other way round: a closed box with someone inside and a flat shape to open it into. Drag to turn it, tap an edge to cut. A side on its last hinge springs loose. Seven cuts and it falls open.

**Why it hooks.** Cutting is a toy by itself, and there are only 11 shapes to find.

**Rules.** A cut that would take a piece right off is refused. Tape a cut back to change your mind. Learn starts with four cuts made, Easy with two, Hard with none.

**Fairness.** All 384 ways to open a box are listed, so every shape asked for can be made. It always takes exactly seven cuts (twelve edges, and five hinges hold six sides together): a fact worth letting the player find.

## fold-5 · Parade

**Status:** 💡 (a playable version is in git at `5420898`, `src/lab/fold-new.proto.tsx`) · **Pull:** run, personal best

**What the player sees.** Box pals at one tap a box: "Where do the ears go?" Tap the square and it folds at once. Right ones join the parade, wrong ones cost a heart. Three hearts, no timer.

**Why it hooks.** Quick, and always one more. The nets get twistier and the faces turn sideways as the parade grows.

---

## Log

- 2026-12-26 · claude/fold-alive · Box pals replaces Pick the net (PR #153), picked by the user over Snip and Parade.
- 2026-12-26 · claude/fold-alive · Three new ways to play in the lab (`/lab/fold-new`) on a new paper engine; waiting on a pick.
- 2026-12-26 · claude/fold-last-net · Once every other net is crossed out, the last one is ticked and folds by itself. It counts as a cube shown, not one solved.
- 2026-12-17 · claude/fold · Fold built (Pick the net): this file started with two ideas.
