# Gears

> Mode `gears` · Page `src/pages/Gears.tsx` · Logic `src/lib/gears.ts` · How to play `src/lib/gearsHowto.ts`

## The fun

The moment a stuck machine starts to turn, all at once, because of one gear.

## Why people stop

**Before gears-1**, Gears was a gear-train builder: place three sizes of gear on a pegboard so the output turned at, say, ↺ ×2. The user, December 2026: "currently feels very unintuitive and not fun at all". Read from the design, this is why:

- **The goal is a sum.** "↺ ×2" on a strip above the board has to be turned into a gear size (motor teeth ÷ output teeth) before you can start.
- **You can't see where a gear fits.** Three sizes on a grid of up to 169 pegs only mesh at exact distances, so most taps are refused or do nothing.
- **Nobody wants anything.** The output turns, and that's it: no one rides, nothing is delivered.
- **The deep part is hidden.** "Can't be done" rests on a paint rule nobody can see until the reveal.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| gears-1 | Unjam | reveal, near miss | ✅ | #148 |
| gears-2 | Build | near miss | 💡 | |
| gears-3 | Non-stop | run, personal best | 💡 | |

Shared systems that matter most here: G1, G2 (see [`shared.md`](shared.md)).

The three were playable side by side in the lab, and the user picked Unjam as the game. Build and Non-stop could be added to it later; their lab version is in the branch's history at `e9e49a5` (`src/lab/gears-new.proto.tsx`). All three share:

- **One size of gear on a honeycomb of holes.** Gears in neighbouring holes always touch, so where a gear fits is never in question. Speed and the sizes are gone.
- **One control:** tap.
- **Friends ride the gears.** Each has an arrow for the way they like to spin, and a face for what is happening: asleep, straining in a jam, happy, dizzy when going the wrong way.
- **Colour is the way a gear turns** (sky clockwise, sun anticlockwise), so touching gears are always different colours and the alternation is on show.
- **Three gears that all touch jam**, and so does any ring with an odd number of gears. Every jam is marked where it happens.

---

## gears-1 · Unjam

**Status:** ✅ #148 · **Pull:** reveal, near miss

**What the player sees.** Every hole has a gear in it and the whole machine is stuck, red where it is stuck. Tap a gear to take it out; the jam count drops ("18 jams" to "12 jams"), and gears with nothing left to hold them fall off by themselves. When the last jam goes, everything turns at once.

**Why it hooks.** What is wrong and what to do are both visible before any rule is read. Par is there to chase.

**Rules.** Friends and the motor can't be taken out. Done when every friend turns with the motor, the way their arrow says (friends without an arrow don't mind). Score is gears taken out; the ones that fall off are free.

**Levels.** Learn, Easy, Hard and Expert, each a short climb of growing boards (`RUNGS` in `src/lib/gears.ts`): 3 gears on Learn's first board, 20 on Expert's last. Arrows come in on Learn's fourth board. The sizes and par ranges are *proposed*.

**Fairness.** Every board can be done, and par is exact. Always taking the gear in the most jams reaches par on most Learn and Easy boards and on no Hard or Expert board (checked when a board is dealt). Arrows always matter: some shortest way to clear the jams spins a friend the wrong way.

## gears-2 · Build

**Status:** 💡 · **Pull:** near miss

**What the player sees.** Only the motor and the friends are there. Tap holes to put gears in until everyone is spinning their way. Cats are asleep in some holes, and a gear right beside a cat wakes them.

**Why it hooks.** Closest to today's game, with a goal you can see. The short way round often turns a friend the wrong way, so you look for one gear more.

**Fairness.** Par is exact, from trying every set of gears; 12 lab boards, par 1 to 6. The cats matter: every board with one has a lower par without them.

## gears-3 · Non-stop

**Status:** 💡 · **Pull:** run, personal best

**What the player sees.** Nineteen holes with the motor in the middle. You put in one gear a turn. Friends who spin their way ride off and take the machine that turned them with them. New friends keep sitting down (you see who and where in advance), sooner and sooner. It ends when there is no room, or after three jams.

**Why it hooks.** Friends who leave together pay 1, 3, 6, 10 points, so it pays to hold back the last gear, and holding back fills the board.

**Rules (all *proposed*).** A friend every 3 turns, then 2, then mostly every turn from the 14th friend on. Three hearts, one per jam. Taking a gear out costs a turn.

**Fairness.** Where friends sit is random but shown ahead. Simple computer players, 30 to 40 games each: random legal moves give 6 rides, always finishing the nearest ride 17, and also keeping room free 29, so planning pays (*checked*, medians).

---

## Log

- 2026-12-25 · `claude/gears-rethink` · file started; the three versions put in the lab
- 2026-12-26 · `claude/gears-rethink` · the user picked Unjam; built as the game (gears-1), old rules and lab version removed
