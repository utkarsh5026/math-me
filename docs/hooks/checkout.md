# Checkout

> Mode `checkout` · Page `src/pages/Checkout.tsx` · Logic `src/lib/checkout.ts` · How to play `src/lib/checkoutHowto.ts`

## The fun

A candy dartboard that feels real to aim at, finishing on a double, and Hard's provable "Can't be done" scores.

## Why people stop

Every card is the same shape: a score, three darts, done. Nothing builds across a run except the combo.

**The look** was rebuilt round Pi's lift in #162 ([feel plan](../feel/games-1-rebuild.md#checkout)). Two other places for the lift were tried in the lab and kept as ideas: **Tower** (the whole shaft beside a smaller board) and **Cable car** (down a mountain, towards you).

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| checkout-1 | Be the scorer | depth | 📝 | |
| checkout-2 | Ghost of your best run | personal best | 💡 | |
| checkout-3 | ❌ A full 501 leg | | ❌ | see below |

Shared systems that matter most here: G5, G3.

---

## checkout-1 · Be the scorer

**Status:** 📝 · **Pull:** depth

**What the player sees.** A **Scorer** level. Pi throws a leg from 501: three darts land per visit, shown on the board with their labels (T20, 5, D16). The running score is **hidden**: after each visit you type what's left. Right, and the next visit comes; wrong, and you see the right score and the combo resets. When Pi leaves a score of 170 or less, Pi hands you the darts: check it out at par. A leg is one card; the 90-second clock runs as now.

**Why it hooks.** It's the real skill of keeping score in darts (fast subtraction of three-dart totals), it gives every visit a moment of tension, and the checkout at the end is the payoff. Pi throwing makes a run feel like a match.

**Rules (proposed):**
- Pi's visits are seeded and realistic: mostly 20s, 19s and their trebles, some stray singles, generated from the darts in `DARTS`; never a bust, and they leave a score of 2–170 within 4–6 visits.
- Each right remainder scores like a right answer in Training (10 × combo); the checkout at the end scores as a normal card (`points`).
- Typing counts the moment it's right; a wrong answer as long as the right one is a miss (Sprint's rule, so guessing digits doesn't work).

**Fairness.** Every remainder is plain arithmetic; the checkout uses the existing exact `par` and `route`. A bogey number can't be left by Pi (or, on Hard, can, with "Can't be done" as now).

**Where it goes.**
- `src/lib/checkout.ts`: `dealLeg(rng)` → `{ visits: Dart[][], left: number }`, `visitTotal(darts)`.
- `src/pages/Checkout.tsx`: the Scorer level, the hidden total, the typed remainder (reuse the answer box and keypad from the Training pieces).

**Tests.** Every dealt leg: visits are 3 real darts, no bust, the remainder after the last visit is 2–170 and has a checkout (or is a bogey only on Hard); `visitTotal` against a hand list; seeds locked in.

**Done when.** Scorer plays through a 90-second run; misses show the right total; README row updated.

**Open questions.** Should the remainder be typed after every visit, or only every second visit on Hard?

---

## checkout-2 · Ghost of your best run

**Status:** 💡 · **Pull:** personal best

A thin bar showing your best run's points at this moment of the 90 seconds. G5.

## checkout-3 · A full 501 leg (dropped)

**Status:** ❌ · Proposed in the first analysis, dropped while specifying: aiming is exact (you press the segment you want), so a leg is just T20 every dart until a finish. It has no thinking in it. Be the scorer keeps the darts theme and adds real arithmetic.

---

## Log

- 2026-12-29 · #162 · The score became the height of Pi's lift. No rule changed.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created. 501 leg dropped in favour of Be the scorer.
