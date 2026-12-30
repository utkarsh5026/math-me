# Balance

> Mode `balance` · Page `src/pages/Balance.tsx` · Logic `src/lib/balance.ts` · How to play `src/lib/balanceHowto.ts`

## The fun

Out-thinking an adversarial Pi who picks the worst answer after every weighing, with the three paths showing what each result would leave.

## Why people stop

Three levels, then nothing new. Once the 12-coin plan is learned, it's done.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| balance-1 | How far can you push it? | unlock, proof | 📝 | |
| balance-2 | Pi narrates the dodge | character | ✅ | #116 |
| balance-3 | Your plan as a tree | reveal | ✅ | #118 |
| balance-4 | A How to play sheet | onboarding | ✅ | |

Shared systems that matter most here: G3, G7.

---

## balance-1 · How far can you push it?

**Status:** 📝 · **Pull:** unlock, proof

**What the player sees.** A **Climb** mode: a path of steps, each one more coin (or one more weighing) than the last. Each step is a real Balance board against Pi. Some steps **can't be done**, and the player must press "Can't be done" instead of weighing; the proof counts it out on screen: "2 weighings give 3 × 3 = 9 results. 10 coins means 10 places the fake could be. 9 < 10." Then the climb continues with one more weighing.

**Why it hooks.** A ladder whose top is the app's signature move: the player climbs until the maths says stop, and understands exactly why. Each new weighing reopens the climb.

**Rules.** Steps (proposed), heavy fake unless marked:

| Step | Coins | Weighings | Fake | Real coin | Can it be done? |
|---|---|---|---|---|---|
| 1 | 3 | 1 | heavy | no | yes |
| 2 | 6 | 2 | heavy | no | yes |
| 3 | 9 | 2 | heavy | no | yes |
| 4 | 10 | 2 | heavy | no | **no** (10 > 3²) |
| 5 | 12 | 3 | heavy or light | no | yes (Medium) |
| 6 | 13 | 3 | heavy or light | yes | yes (Hard) |
| 7 | 14 | 3 | heavy or light | yes | **no** (2 × 14 = 28 > 3³) |
| 8+ | up to 39 / 40 | 4 | heavy or light | no / yes | yes, then 41 with a real coin: no (82 > 81) |

**Fairness, and a trap to avoid.** Only offer an impossible step when **counting** proves it (cases > 3^weighings), because that's the reason the player can see (principle 1). **13 coins heavy-or-light in 3 weighings with no real coin is impossible, but 26 ≤ 27, so counting doesn't show it** (the reason is that the first weighing can't split the cases well enough). Leave that step out, or design a separate first-weighing reveal before using it. `solvable(kinds, w)` in `src/lib/balance.ts` decides every solvable step exactly; the test must check that every "no" step has `cases > 3 ** w`.

**Where it goes.**
- `src/lib/balance.ts`: a `CLIMB` table of steps and `climbProof(step)` returning the numbers for the reveal. Pi's play and `piPick` are unchanged.
- `src/pages/Balance.tsx`: a Climb entry; the shared `CantBtn` from `PuzzleKit.tsx`; a proof card. Current climb step saved per player.
- A wrong "Can't be done" caps the stars at 2 and the board carries on, as in every puzzle.

**Tests.** Every "yes" step is `solvable`; every "no" step is not solvable **and** has more cases than `3 ** weighings`; steps never get easier; proof numbers match.

**Done when.** The climb reaches the 4-weighing steps; the proof card works with reduced motion; README's Balance row updated.

**Open questions.** Should 4-weighing steps use fewer coins first (27 heavy in 3 weighings is a nice step on its own)?

---

## balance-2 · Pi narrates the dodge

**Status:** ✅ (#116) · **Pull:** character

After each weighing Pi says a line about the result it chose ("Ha! Down goes the left."), so the adversary feels like a scheming character. Lines in a table, picked by outcome; no effect on play.

**What the player sees.** When the seesaw lands, Pi hops and a line pops into its speech bubble with a spring, in bold above the usual "The left end went down. 4 suspects left." Pi's face matches the line (a giggle, a smug look, a cheer). When the result leaves one coin, Pi grumbles instead ("Rats. Nowhere left to hide."). With reduced motion the line just appears.

**Rules.** `PI_LINES` in `src/lib/balance.ts` has six lines for each result and `PI_CORNERED` four for when one case or none is left. `piLine(out, cornered, used)` picks a line from that table that Pi hasn't said this round, and never the line it said last. A line only says which end went down, or for an even result that the fake is off the seesaw (always true), so it never misleads; it never names a coin.

**Tests.** Every table has enough lines; left lines only say left, right lines only right, even lines never mention an end going down; every line is used before one repeats and none comes twice in a row; picking a line doesn't change `piPick`.

## balance-3 · Your plan as a tree

**Status:** ✅ (#118; looks in #117) · **Pull:** reveal

After a win, a tree fills in: every branch your weighings would have handled, whatever Pi did, ending in one coin each. A picture of the proof the player just made. Computing the tree from the player's weighings needs the player's plan for branches they didn't take, so v1 shows the coach's plan for the branches not taken, clearly labelled.

**What the player sees.** On the win screen, under the tiles, a card headed "Your plan, whatever Pi did" fills in row by row: the weighings, three results under each, and a coin at the end of every branch (with ↑ or ↓ on the heavy-or-light levels; a dash where a result can't happen). The player's own weighings and the path Pi chose are solid violet; the coach's plan for the results Pi didn't show is dashed lilac, with a legend. The player's caught coin pops last. Tapping a weighing shows which coins went on each end. With reduced motion the whole tree shows at once.

**Rules.** `planTree(level, plays)` in `src/lib/balance.ts`: from the start, use the player's placement at each step of their path, and `coachPlace` everywhere else, until one case or none is left or the weighings run out. A branch of the player's own weighing that no plan can win (possible only when the player's weighing wasn't safe and Pi didn't pick that branch) ends in a node marked "Pi could have beaten you here", which is true and keeps the picture honest. Nothing about play or scoring changes. An ending reached with more than one case is marked lost with a coral !.

**Tests.** The leaves split the start cases exactly (every case in one leaf); on the coach's own plan every leaf has one case or none for all three levels; the player's path in the tree is exactly their weighings and Pi's results; a branch is marked unwinnable only when `solvable` says so.

**Look.** Branches, picked from three lab prototypes (Branches, Rings, Steps): a top-down tree, with the third weighing's three coins stacked under it on the 3-weighing levels so it fits a phone. `src/components/BalancePlan.tsx`. A clink as each row lands and a boing as your coin pops (existing `sfx`).

## balance-4 · A How to play sheet

**Status:** ✅ · Built: three steps in `src/lib/balanceHowto.ts`, drawn by `src/components/BalanceHowTo.tsx`.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created. Impossible steps limited to ones a count proves.
- 2026-12-21 · `claude/balance-pi-narrates` · balance-2 built: Pi's lines by result, a cornered table, no back-to-back repeats.
- 2026-12-21 · `claude/balance-plan-tree` · balance-3 specced; three looks in the lab; Branches picked and built.
