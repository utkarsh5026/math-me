# Code

> Mode `code` · Page `src/pages/Code.tsx` · Logic `src/lib/code.ts` · How to play `src/lib/codeHowto.ts`

## The fun

The parliament of owls (nods, head shakes, eye-rolls, dozing), and the moment the code is cracked.

## Why people stop

Each code stands alone and nothing builds across them.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| code-1 | Stump Pi | reversal | 💡 |  |
| code-2 | Owl detective cases | story | 💡 |  |
| code-3 | Expert | ceiling | 💡 |  |
| code-4 | Par streak | near miss | 💡 |  |

Shared systems that matter most here: G2, G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## code-1 · Stump Pi

**Status:** 💡 · **Pull:** reversal

**What the player sees.** You choose the secret code (and, on a harder setting, which rules the owls have). Pi asks the owls with its exact best strategy while you watch, thinking out loud. Your score is how many questions Pi needed.

**Why it hooks.** To score well you must understand which codes are hardest to pin down: the main game seen from the other side. Pi getting frustrated is fun.

**Fairness.** Pi's play is the existing minimax; the score is deterministic for a given code and rule set.

**Approach.** `code.ts`: `piPlays(board, secret)` returning Pi's question sequence. Tests: Pi always finds the code within par.

**Open questions.** Since Pi plays minimax, every code may take exactly par in the worst case; check whether codes actually differ in Pi's count before building.

---

## code-2 · Owl detective cases

**Status:** 💡 · **Pull:** story

**What the player sees.** A short story across a set of boards ("Someone took Sage's nightcap; the code opens the drawer").

**Fairness.** Same boards.

**Approach.** Story text per set.

---

## code-3 · Expert

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** Four dials, six owls.

**Fairness.** Minimax over 625 codes and rule choices: measure speed.

**Approach.** A level; maybe a precomputed pool.

---

## code-4 · Par streak

**Status:** 💡 · **Pull:** near miss

**What the player sees.** Boards at par in a row, with the owls getting more excited the longer it runs.

**Fairness.** Skill only.

**Approach.** A streak counter and owl moods.

---

## Log

- 2026-12-29 · #173 · The code now opens a door in the owls' tree (`docs/feel/`), and one of five animals lives behind it. A book of who you've met would fit "nothing builds across them".
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
