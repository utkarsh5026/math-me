# Liars

> Mode `liars` · Page `src/pages/Liars.tsx` · Logic `src/lib/liars.ts` · How to play `src/lib/liarsHowto.ts`

## The fun

"Prove it!", the chain of reveals where each sure mark shows a new clue, halos dropping and horns popping.

## Why people stop

Three levels, and every clue type is there from the start, so nothing new arrives.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| liars-1 | Cases with a culprit | story, reveal | 💡 |  |
| liars-2 | New clue types, one at a time | unlock | 💡 |  |
| liars-3 | Bigger grids | ceiling | 💡 |  |
| liars-4 | Recurring characters | character | 💡 |  |

Shared systems that matter most here: G2, G3, G5 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## liars-1 · Cases with a culprit

**Status:** 💡 · **Pull:** story, reveal

**What the player sees.** Each board is a tiny mystery ("Someone ate Pi's cake"). Once everyone is marked, the honest people's statements name the culprit, and the last step is to point at them.

**Why it hooks.** Gives the chain of deductions a payoff, and a set of cases reads like a story.

**Fairness.** The culprit clue is one more statement; the board maker still keeps exactly one answer and a provable next mark at every step.

**Approach.** `liars.ts`: a culprit clue kind usable only after all marks; checker unchanged otherwise.

---

## liars-2 · New clue types, one at a time

**Status:** 💡 · **Pull:** unlock

**What the player sees.** A clue type debuts on tiny boards that use only it ("New clue: odd counts!"), then mixes in on later boards.

**Fairness.** Same exact checker.

**Approach.** Clue-kind filters on the board maker; a path of levels.

---

## liars-3 · Bigger grids

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** 5×5 and 5×6.

**Fairness.** The checker keeps a list of every layout still possible: 2^30 is too many, so this needs a smarter checker (constraint propagation with exact search) first.

**Approach.** Measure first.

---

## liars-4 · Recurring characters

**Status:** 💡 · **Pull:** character

**What the player sees.** The same portraits come back with their own way of lying (Tia's lies are always about her neighbours).

**Fairness.** Cosmetic lines.

**Approach.** Line tables per portrait.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-31 · #188 · The board is a gallery of twenty different people now, one for each name ([`docs/feel`](../feel/games-2-lift.md#liars)). Rules, boards and stars unchanged. For liars-4, everybody already has a look of their own.
