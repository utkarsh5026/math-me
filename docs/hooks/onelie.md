# One Lie

> Mode `onelie` · Page `src/pages/OneLie.tsx` · Logic `src/lib/onelie.ts` · How to play `src/lib/onelieHowto.ts`

## The fun

Interrogating a Pi who squirms. Shells crack, numbers pop into ghosts, and the last one standing gets a crown while Pi's nose gives the lie away. Under it, one clean idea: each answer is worth at most a halving, and a possible lie has a price you can count. Pi never settles on a number and always gives the harder answer, so a win is always earned.

## Why people stop

Read from the design; there's no play data yet. Once "half the shelled, half the cracked" clicks, boards that can be done play much the same way, and a claim becomes one multiplication. Only the number of numbers changes between levels.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| onelie-1 | Two lies | unlock | 🔨 | `claude/youthful-rubin-3vkpe9` |
| onelie-2 | Your questions as a tree | reveal | 🔨 | `claude/youthful-rubin-3vkpe9` |
| onelie-3 | You hide, Pi asks | rivalry | 🔨 | `claude/youthful-rubin-3vkpe9` |
| onelie-4 | Range questions only | unlock | 🔨 | `claude/youthful-rubin-3vkpe9` |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

---

## onelie-1 · Two lies

**Status:** 💡 · **Pull:** unlock

**What the player sees.** A level above Hard where Pi may lie twice, so every number wears two shells and takes three hits to pop.

**Why it hooks.** The rule the player just mastered changes by one word, and the halving habit has to be rebuilt for three groups.

**Fairness.** The same minimax with three groups instead of two. The count becomes N × (1 + q + q(q − 1)/2) against 2^q. As with one lie, some sizes can pass the count and still be impossible, so the solver must find them and no level may deal them.

**Approach.** Give `livesOf`, `need` and `canCorner` in `src/lib/onelie.ts` a number of lies; a second shell for `Candy` in `src/components/OneLiePieces.tsx` (a new look, so `/prototype-mode` first).

**Open questions.** How a two-shell number should look at 7 to a row.

---

## onelie-2 · Your questions as a tree

**Status:** 💡 · **Pull:** reveal

**What the player sees.** After a win, a tree fills in: the path Pi took through the player's questions, and what the other answer would have left each time. A branch that would have needed fewer questions shows why Pi didn't take it.

**Why it hooks.** It shows Pi's dodging was real, and that the player's plan held either way. Balance has the same reveal (balance-3).

**Fairness.** Nothing about play or scoring changes. Every number comes from `need`.

**Approach.** A pure function in `src/lib/onelie.ts` that returns, for each question, the numbers left and questions needed under both answers; shown on the results screen.

---

## onelie-3 · You hide, Pi asks

**Status:** 💡 · **Pull:** rivalry

**What the player sees.** Roles swap: the player answers Pi's questions, may lie once, and tries to make Pi use as many questions as it can.

**Why it hooks.** Being the liar teaches the other half of the game: which answer hurts Pi more.

**Fairness.** Pi asks `bestAsk`, so it never needs more than par. The player's target is to hold Pi to exactly par, which the exact solver shows is always possible; an answer that lets Pi finish sooner is a real mistake. The app must check the player's answers leave at least one number that fits.

**Approach.** `bestAsk` and `need` already do the work; the page needs a second mode.

**Open questions.** Does the player commit to a number first, or dodge like Pi does? Only dodging makes holding out to par certain.

---

## onelie-4 · Range questions only

**Status:** 💡 · **Pull:** unlock

**What the player sees.** A twist where every question must be a run of neighbours ("is it from 5 to 9?").

**Why it hooks.** The same halving, but the shelled and cracked numbers now sit in awkward places, so the board's layout matters.

**Fairness.** Par needs its own solver, because where the numbers sit now counts. Runs reached the usual par on every even size checked from 4 to 16; larger sizes are unchecked.

**Approach.** A search over the pattern of lives in `src/lib/onelie.ts`, checked against brute force on small boards.

---

## Log

- 2026-12-22 · `claude/youthful-rubin-3vkpe9` · Created after One Lie shipped in #123. Last hint now halves each group whenever that is a best question, matching the hint before it.
