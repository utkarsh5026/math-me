# Nim

> Mode `nim` · Page `src/pages/Nim.tsx` · Logic `src/lib/nim.ts` · How to play `src/lib/nimHowto.ts`

## The fun

Beating Pi, and Pi's reactions: thinking, worried in a losing spot, smug with a crown when it wins, dizzy with a white flag when you do.

## Why people stop

Once you know the XOR (even columns) trick, Hard is solved and there's nothing left to discover.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| nim-1 | Pi's rule book | unlock, rivalry | 📝 | |
| nim-2 | Rivalry record | rivalry | 💡 | |
| nim-3 | A tower of Pis | goal | 💡 | |
| nim-4 | Candy jar | collection | 💡 | |

Shared systems that matter most here: G3, G6.

---

## nim-1 · Pi's rule book

**Status:** 📝 · **Pull:** unlock, rivalry

**What the player sees.** After you beat Hard Pi, Pi sulks: **"Fine. New rules!"** A rule book opens with a new page. Each page is a rule change that breaks the strategy you just learned:

1. **Normal** (today's game).
2. **Misère:** whoever takes the last candy **loses**.
3. **Take up to 3:** at most 3 candies from a heap per turn.
4. **Queen** (Wythoff): move a queen toward the corner; ROADMAP notes a prototype on the branch `claude/corner-mode`.

Each page has its own strategy card, locked until you've tried it (as now), and Pi's lines tease the change ("Your even columns won't save you now").

**Why it hooks.** The best moment in Nim is cracking the trick. New rules bring that moment back several times, and Pi changing the rules because it lost makes the rivalry personal.

**Rules.**
- A page unlocks when the previous page is beaten on Hard (unaided or not: *proposed*).
- Each page has Easy / Medium / Hard with Pi's slip rate as now (a third, a sixth, never).
- **Misère** strategy: play normal Nim until your move would leave only heaps of size 1; then leave an **odd** number of 1-heaps. A position is lost for the player to move when (every heap ≤ 1 and the count of 1-heaps is odd) or (some heap > 1 and the nim-sum is 0).
- **Take up to 3:** each heap's value is its size mod 4; a position is lost when the XOR of those values is 0.
- Starts are dealt so moving first wins, with tricky starts where letting Pi go first wins, as now.

**Fairness.** Every rule has an exact win/lose rule, checked against a full game search on small heaps (principle 11). Pi plays a winning move whenever it has one, slipping only at the level's rate.

**Where it goes.**
- `src/lib/nim.ts`: a `Rule` type (`'normal' | 'misere' | 'upto3' | 'queen'`); `isCold(heaps, rule)`, `moves(heaps, rule)`, `winningMoves(heaps, rule)`, `piMove(..., rule)`, `deal(level, rule, rng)`. Keep today's functions working for `normal` so existing tests pass untouched.
- `src/pages/Nim.tsx`: the rule book, page unlocks (saved), Pi's lines, a strategy card per rule (`src/components/Strategy.tsx`, unlocked by `onboarding.ts`'s rules).
- The 8-4-2-1 hint view applies to normal and misère (until the endgame); take-up-to-3 shows sizes mod 4.

**Tests.** For each rule: `isCold` matches a full search of who wins from every position of 3 heaps up to 7 (and a sample of 4 heaps up to 9); Pi at Hard always moves to a cold position when it can; every dealt start is won by moving first (or by letting Pi start, for tricky starts); queen positions match the golden-ratio pairs on a small board.

**Done when.** Misère and take-up-to-3 are playable at three levels each; unlocks persist; Pi's lines and strategy cards exist for each; README's Nim row updated.

**Open questions.** Should queen ship from the existing branch, or later? Unlock only on unaided Hard wins?

---

## nim-2 · Rivalry record

**Status:** 💡 · **Pull:** rivalry

"You 14 – Pi 9" on the Nim banner and page, per rule. Pi's base mood on Home reflects the last few results (sulking after you win 3 in a row). Computed from sessions plus a stored total (sessions are capped at 1000).

## nim-3 · A tower of Pis

**Status:** 💡 · **Pull:** goal

Three opponents with their own looks: Pi Jr. (slips a third of the time), Pi (a sixth), Professor Pi (never). Beat all three in a row to clear the tower. Mostly a re-skin of the levels with a goal across them.

## nim-4 · Candy jar

**Status:** 💡 · **Pull:** collection

Every candy you take in a winning game drops into a jar on the Nim page that fills across games; a full jar gives a badge and starts a new jar of a different candy.

---

## Log

- 2026-12-31 · #193 · Nim moved to a 3D table with Ip across from you; the rules are the same. One duel in time is `src/lib/nimDuel.ts`, so nim-1's new rules now start there and in `nim.ts`.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
