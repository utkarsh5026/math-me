# One Lie

> Mode `onelie` · Page `src/pages/OneLie.tsx` · Logic `src/lib/onelie.ts` · How to play `src/lib/onelieHowto.ts`

## The fun

Interrogating a Pi who squirms. Shells crack, numbers pop into ghosts, and the last one standing gets a crown while Pi's nose gives the lie away. Under it, one clean idea: each answer is worth at most a halving, and a possible lie has a price you can count. Pi never settles on a number and always gives the harder answer, so a win is always earned.

## Why people stop

Read from the design; there's no play data yet. Once "half the shelled, half the cracked" clicks, boards that can be done play much the same way, and a claim becomes one multiplication. Only the number of numbers changes between levels.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| onelie-1 | Two lies | unlock | 🧪 | `claude/youthful-rubin-3vkpe9` |
| onelie-2 | Your questions as a tree | reveal | 🧪 | `claude/youthful-rubin-3vkpe9` |
| onelie-3 | You hide, Pi asks | rivalry | 📝 | `claude/youthful-rubin-3vkpe9` |
| onelie-4 | Range questions only | unlock | 🧪 | `claude/youthful-rubin-3vkpe9` |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

---

## onelie-1 · Two lies

**Status:** 🧪 · **Pull:** unlock

**What the player sees.** A fifth level, **Two lies**. Pi may lie twice, so every number takes three hits to pop. When Pi is cornered, up to two lamps own up and the nose grows once for each lie.

**Why it hooks.** The rule the player just mastered changes by one word. There are three groups to halve instead of two, and the price of a lie jumps: at 9 questions each number needs 46 squares instead of 10.

**Rules** (*proposed*).

| Numbers | Par | Questions when it can be done | Questions when it can't |
|---|---|---|---|
| 7, 8 | 9 | 9 | not dealt |
| 12, 14, 15, 16 | 10 | 10 | 9 |
| 19, 20 | 11 | not dealt | 10 |

9 and 10 questions each appear both ways, so the number of questions never gives the answer away. A quarter can't be done, as on Medium. XP bonus 70 (Hard is 50). The level is open from the start, like the others.

**Fairness.** The same exact minimax, with three groups. With q questions, a number needs 1 + q + q(q − 1)/2 squares out of 2^q: Pi stays honest, lies once, or lies twice. **The count is not always enough:** checked for 2 to 20 numbers, it promises one question too few at 3, 4, 5, 6, 9, 10, 11, 17 and 18, so those sizes are never dealt.

**Where it goes.** `lies` as a parameter of `livesOf`, `need`, `canCorner`, `answer`, `bestAsk`, `lieAt` and `roomFor` in `src/lib/onelie.ts`, with 1 as the default so today's levels and tests stay as they are. Three-life `Candy`, ten lamps (two rows of five) and a finer square grid (1,024 squares) in `src/components/OneLiePieces.tsx`.

**Tests.** The three-group solver against a plain search with no counting shortcut on small boards; the table above; impossible boards always shown by the count; everything about one lie unchanged.

**Done when.** The level plays start to finish on a phone, both proofs draw, reduced motion works, README row updated.

**Look (in the lab, `/lab/onelie-hooks`).** A: Double shell, a second gold shell round the lilac one. B: Hard hat, a yellow hat on the shelled candy that flies off at the first hit.

**Open questions.** Which look? Are the level table and the XP bonus right?

---

## onelie-2 · Your questions as a tree

**Status:** 🧪 · **Pull:** reveal

**What the player sees.** After a win, a card fills in question by question: the answer Pi gave, and what the other answer would have left. If a question cost more than it had to, it is marked, so an over-par win shows exactly where the extra question went.

**Why it hooks.** It proves Pi was dodging, and it turns "8, par 7" into a place to do better. Balance has the same kind of reveal (balance-3).

**Rules.** For each question: the numbers left and questions still needed after Pi's answer, and the same for the other answer. A question is marked "cost you one" when its worse answer needs as many questions as there were before asking. Nothing about play or scoring changes. The card shows on wins only, so it never gives away a board still being retried.

**Fairness.** Every number is `need`, the exact solver. The questions marked, plus par, always equal the questions asked, because Pi always gives the harder answer.

**Where it goes.** `roads(N, log)` in `src/lib/onelie.ts`; the card in `src/components/OneLieRoads.tsx`; shown inside `Celebrate` in `src/pages/OneLie.tsx`.

**Tests.** On random games, marked questions + par = questions asked; Pi's answer never needs fewer questions than the other; a game played with `bestAsk` has none marked; each row's numbers match a recount.

**Done when.** It fits a phone for a 10-question game, and reads without colour and with reduced motion.

**Look (in the lab).** A: Roads, one row per question with Pi's answer and the other side by side. B: Tree, a trunk growing down with the road not taken as a stub on each side. Existing sounds (`plink` per row).

**Open questions.** Which look?

---

## onelie-3 · You hide, Pi asks

**Status:** 📝, **recommend dropping it** · **Pull:** rivalry

**What the player sees.** Roles swap: the player answers Pi's questions, may lie once, and tries to make Pi use par questions.

**Why it doesn't work.** Played out 3,000 times per size against Pi asking its best questions:

- Always giving the answer that leaves more numbers holds Pi to par in 94% to 100% of games at eleven of the twelve sizes tried (4 to 28), and half the time at 4 numbers. The whole game is one rule with no thinking in it.
- Answering by coin flip holds Pi to par 76% of the time with 16 numbers and 74% with 28, so luck does most of the work. That breaks principle 3.
- Good questions split evenly, so most turns the two answers are worth the same. There are only 0.5 to 2.3 answers in a whole game that matter.

**What could save it.** Pi picks, among its best questions, one whose two answers differ in worth. Then the simple rule works 24% to 51% of the time at 6, 10, 12, 17 and 20 numbers, and a coin flip 13% to 31%. There are still only 1.6 to 2.4 answers a game that matter, so it stays thin.

**Open questions.** Drop it, or prototype the version with uneven questions?

---

## onelie-4 · Range questions only

**Status:** 🧪 · **Pull:** unlock

**What the player sees.** A **Runs only** switch on any level: every question is a run of neighbours ("is it from 5 to 9?"). Drag from one end to the other. Numbers already out may sit inside a run.

**Why it hooks.** The same halving, but the shelled and cracked numbers now sit in awkward places. The order you break them up in matters, so a careless early question can spoil a later one.

**Rules.** Levels, par, stars and XP stay as they are (*proposed*).

**Fairness.** Par is the same as with free questions at **every size from 2 to 28**, found by an exact search over the pattern of lives. So the count still explains every impossible board. Par for a position depends on where the numbers sit, so Pi's answers and the last hint must use the pattern solver, not `need`.

**Where it goes.** `needRun(pattern)`, and run versions of `answer` and `bestAsk`, in `src/lib/onelie.ts`; the switch and the drag in `src/pages/OneLie.tsx`.

**Tests.** The pattern solver against a plain search on small boards; par equal to `need(N, 0)` for every size dealt; Pi's answer never the easier one; the last hint always a run that keeps par.

**Done when.** Dragging a run works by touch, mouse and keyboard on 28 numbers, and How to play has a step for it.

**Look (in the lab).** A: Grid, today's board where a run wraps to the next line. B: Snake, rows that alternate direction along a drawn path, so neighbours always touch.

**Open questions.** Which look? A switch on every level, or a level of its own?

---

## Log

- 2026-12-22 · `claude/youthful-rubin-3vkpe9` · Created after One Lie shipped in #123. Last hint now halves each group whenever that is a best question, matching the hint before it.
- 2026-12-22 · `claude/youthful-rubin-3vkpe9` · All four specced with numbers from exact searches; looks for 1, 2 and 4 in the lab. onelie-3 tested and found thin; recommend dropping it.
