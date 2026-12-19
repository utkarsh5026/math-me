# Sum Trail

> Mode `sumtrail` · Page `src/pages/SumTrail.tsx` · Logic `src/lib/sumtrail.ts` · How to play `src/lib/sumtrailHowto.ts`

## The fun

Drawing one line through touching numbers, the snap when you go past, and the clear when it hits.

## Why people stop

The board refills in place, so every round is the same loop and nothing builds up.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| sumtrail-1 | Gravity and chain pops | planning, juice | ✅ | #86 |
| sumtrail-2 | Target ladder | goal | ✅ | #86 |
| sumtrail-3 | Golden numbers | choice | 💡 |  |
| sumtrail-4 | Clear the board | puzzle | 🔨 | `claude/sumtrail-clear` |

Shared systems that matter most here: G2, G5 (see [`shared.md`](shared.md)).

Items marked 💡 are an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## sumtrail-1 · Gravity and chain pops

**Status:** ✅ #86, with the Twins rule (picked by the user) · **Pull:** planning, juice

**What the player sees.** Lift on the target and the trail clears. Some numbers next to it pop too, with a burst and a floating `+value`. Then gravity: every number above a gap falls down its column, and new numbers drop in from the top. The board keeps moving, so each target is on a board the last clear shaped.

**Why it hooks.** Chain reactions are what make falling-block puzzles hard to put down, and here the player causes them on purpose. Among trails of the same length, the one that pops more is the better choice, so a second decision sits on top of par.

**What we found before building.** The first idea was "a trail of 5 or more pops every number touching it". On the real generator that rule fires almost every time and wipes the board: par is 5 or more on 97–100% of targets (average par 6.8, 7.6 and 8.2 on the first three rungs), and a par trail touches 7 to 8 other numbers, so about 15 of 16 cells go every clear and gravity has nothing to move. Checked on 2,700 targets. So the lab tries three pop rules:

| Rule | What pops | Average pops per par trail |
|---|---|---|
| **Twins** | Numbers touching the trail that equal a number in it (bubbles share colours by number, so twins already look alike) | 2.4, at least one on 95% of targets |
| **Halo** | Every number touching a trail of 5 or more (the first idea) | 7 to 8 |
| **Tail** | Numbers touching the trail's last number, so the direction you draw in matters | 2.7, or 3.5 from the better end |

**Rules (proposed, for the user to change).**
- Gravity: cleared and popped cells empty; in each column the numbers above fall to fill the gaps, keeping their order; the column's top fills with new numbers 1–9. No cascades: a fall never pops anything by itself, so luck never scores.
- The hunt (target 10) still gets its own fresh board.
- Pops are scored at their value into a run total, **POPS**, shown during the run and on the results. Stars and par are unchanged.
- XP: 1 per popped number on top of the target's XP (*proposed*).

**Fairness.** Every number that can pop is on the board before you draw, and the pop rule depends only on the trail you choose. New numbers come in after the pops, so they never score. Targets are picked by `pickTarget` from the settled board, exactly as now, so every target is still the total of a real trail of three or more and par is still exact.

**Where it goes.** `sumtrail.ts`: `collapse(rng, board, gone)` replacing `refill` (returns the new board and where each number came from, so the page can animate the fall), `pops(board, trail, rule)`. Page: `SumTrail.tsx` animates pop then fall; `TrailBoard` moves bubbles by id. How to play gets a step for pops and gravity.

**Tests.** `collapse` against a slow column-by-column version on random boards: same survivors, same order, every column full. `pops` against a brute-force check of the rule. Every target after a collapse still passes the existing fairness checks.

**Done when.** The picked rule plays in the real mode, How to play shows pops and the fall, the results show POPS, and `npm test` and `npm run build` pass.

**Open questions.** Which pop rule (Twins, Halo or Tail)? Do pops give XP, and how much? Should POPS get its own best score?

---

## sumtrail-2 · Target ladder

**Status:** ✅ #86, as a second way to play beside the climb · **Pull:** goal

**What the player sees.** Targets climb one by one (10, 11, 12...). The round ends when you lift a line that doesn't hit, or on the clock in timed settings. Score is the highest target reached.

**Fairness.** Each target is guaranteed reachable on the board it appears on, as now.

**Approach.** A target picker that asks for the next number and regenerates the refill until a trail exists (bounded tries, then a fallback board).

**Rules (proposed).** Built on gravity and pops (sumtrail-1), so the board falls after every clear. Targets start at 10 and go up by one. A lift of two or more numbers that misses, or a line that goes past the target, ends the round; lifting off a single number is a tap and doesn't count. Opt-in clock: 90 seconds (*proposed*). No stars or par on the ladder; the pop rule still applies and POPS still counts.

**What we found.** On random 4×4 boards every target up to 50 has a line that makes it (96% at 60, 45% at 80), so the bounded re-roll almost never needs its fallback. The fallback is a fresh deal, then a board built around a line that adds to the target. Re-rolling takes about 1 ms.

**Open questions.** Best score per clock setting? XP per target made? Does the ladder replace the 10-target climb or sit beside it as a second way to play?

---

## sumtrail-3 · Golden numbers

**Status:** 💡 · **Pull:** choice

**What the player sees.** A few tiles worth double, visible from the start, so choosing which trail to take is a decision.

**Fairness.** Visible to everyone, never random after the fact.

**Approach.** A flag per cell in the board; scoring doubles that number's share.

---

## sumtrail-4 · Clear the board

**Status:** 💡 · **Pull:** puzzle

**What the player sees.** A calm level on a small board (3×3 or 4×3): clear every number in the fewest trails, each trail hitting the shown target.

**Fairness.** Par from an exact search over trail sequences on boards that small.

**Approach.** Search is exponential: keep boards tiny and test the solver against brute force.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-19 · `claude/sumtrail-gravity` · Claimed sumtrail-1, wrote the spec, prototype in the lab (Twins, Halo, Tail).
- 2026-12-19 · `claude/sumtrail-gravity` · Claimed sumtrail-2, added proposed rules, Ladder mode in the same lab prototype.
- 2026-12-19 · `claude/sumtrail-gravity` · User picked Twins. Built sumtrail-1 (twins, gravity, POPS, 1 XP per pop) and sumtrail-2 (the ladder, beside the climb, 90 s opt-in clock, 5 XP per target) into the real mode; How to play updated and a ladder sheet added; prototype deleted.
- 2026-12-19 · `claude/sumtrail-clear` · Claimed sumtrail-4.
