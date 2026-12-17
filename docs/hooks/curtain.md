# Curtain

> Mode `curtain` · Page `src/pages/Curtain.tsx` · Logic `src/lib/curtain.ts` · How to play `src/lib/curtainHowto.ts`

## The fun

A magic trick: sort cards you can't see, then the drumroll and the reveal, card by card.

## Why people stop

Study is untimed, so there's little reason to get better at remembering; rows are short.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| curtain-1 | Pi the magician shuffles | new skill | 🔨 | `claude/curtain-magic` |
| curtain-2 | Timed study for a fourth star | mastery | 💡 | (ROADMAP) |
| curtain-3 | Seven cards | ceiling | 💡 |  |
| curtain-4 | Grand reveals | streak | 💡 |  |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## curtain-1 · Pi the magician shuffles

**Status:** 💡 · **Pull:** new skill

**What the player sees.** Before the curtain drops, Pi (in a magician's hat) does a quick visible shuffle of the shown row: a swap, a reverse, a shift, using the same moves as the player. You track it, then sort blind. Each level adds a move to the shuffle.

**Why it hooks.** Tracking moves you watched is a new memory skill and fits the magic-show look.

**Fairness.** Par is still the exact BFS distance from the row after Pi's shuffle (which the player saw happen).

**Approach.** `curtain.ts`: `shuffleShow(row, k, rng)` using existing moves; the page animates them with the existing arcs.

---

## curtain-2 · Timed study for a fourth star

**Status:** 💡 · **Pull:** mastery

**What the player sees.** An opt-in short study time that earns a fourth star.

**Fairness.** Opt-in.

**Approach.** Study timer option.

---

## curtain-3 · Seven cards

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** An expert level with 7 cards.

**Fairness.** BFS over 5,040 rows, fine.

**Approach.** A level and its par range.

---

## curtain-4 · Grand reveals

**Status:** 💡 · **Pull:** streak

**What the player sees.** Perfect reveals in a row make the drumroll longer and the reveal grander.

**Fairness.** Skill only.

**Approach.** A streak counter feeding the reveal.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
