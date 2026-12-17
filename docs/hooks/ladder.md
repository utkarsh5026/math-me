# Ladder

> Mode `ladder` · Page `src/pages/Ladder.tsx` · Logic `src/lib/ladder.ts` · How to play `src/lib/ladderHowto.ts`

## The fun

Split-flap letters turning over, each rung springing in, Pi climbing beside you, and the word network after a solve.

## Why people stop

Random start and goal words feel arbitrary, and each ladder stands alone.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| ladder-1 | Opposite ladders | delight | ✅ | #79 |
| ladder-2 | Relays | session | 💡 |  |
| ladder-3 | Daily ladder | habit | 💡 |  |
| ladder-4 | Word count | collection | 💡 |  |

Shared systems that matter most here: G2, G1 (see [`shared.md`](shared.md)).

Items marked 💡 have an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## ladder-1 · Opposite ladders

**Status:** ✅ (PR #79) · **Pull:** delight

**What the player sees.** Start and goal words that mean something together: COLD to WARM, HEAD to TAIL, BOAT to SHIP, GIVE to TAKE, HOPE to FEAR. The pair is the board's title, so the climb has a point and an ending worth telling someone about ("I got from HOPE to FEAR in 6").

**Why it hooks.** Delight and a story. A random board is just letters; an opposite pair is a little joke you solve. It also gives a reason to clear the whole list.

**Rules.**
- A hand-made list of pairs in `src/data/opposites.json`: start, goal, and (*proposed*) the two candy tones the board uses for them.
- An opposite board is played exactly like any other: same keys, undo, hints, par pips, stars against par, level XP.
- Par is the fewest steps over the full word list, from the existing search (`distances` in `src/lib/words.ts`). It's never typed by hand.
- Each pair belongs to the level of its word length, and (*proposed*) its par must sit in that level's par range (`RULES` in `src/lib/ladder.ts`).
- How opposite boards reach the player, and what they earn beyond normal stars and XP, are open questions below.

**Fairness.** The same promise as every Ladder board: there is a ladder, par is exact and can't be beaten, and at least one shortest ladder uses only everyday words, so par never needs an odd word. A test runs every pair in the list through `distances` (all words, then everyday words only) and fails if any pair breaks this. So a pair either passes the generator's own rule or isn't in the list.

Checked out of tree on 2026-12-17 against today's word lists: of about 150 candidate pairs, 19 pass today's rule, all with 3 or 4 letters (FEW→LOT, BOY→MAN, YES→NAY, PIG→HOG, COW→PIG, YES→NOT, HEAD→TAIL, SINK→SWIM, GIVE→TAKE, LIVE→DEAD, FOOT→HAND, HAND→FOOT, COAL→MINE, BOAT→SHIP, HOPE→FEAR, CALM→WILD, TIDY→MESS, FIRE→HEAT, MICE→RATS). The famous ones mostly fail on one word the everyday list leaves out: COLD→WARM's only par ladders go through CORD or WOLD (COLD CORD WORD WARD WARM), DOG→CAT's through COT, LOVE→HATE's through HOVE or LAVE. Six-letter pairs are rare (FATHER→MOTHER needs BATHER) and 5-letter opposites are too far apart in the network.

**Where it goes.**
- `src/data/opposites.json`: the pairs.
- `src/lib/ladder.ts`: `opposites(dicts)` returns the fair pairs per level with their par; `generate` gains a way to deal one (shape depends on the open question on mixing).
- `src/pages/Ladder.tsx`: the pair as the board's title (look picked in the lab, `src/lab/opposites.proto.tsx`), and whatever the mixing answer needs on the setup.
- `src/lib/ladder.test.ts`: the fairness test above, plus "every listed pair is kept" so a word-list change that breaks a pair fails loudly instead of the pair silently vanishing.

**Tests.** Every pair: both words in the list for its length, reachable, par equals the full-list distance, par equals the everyday-only distance, par in its level's range. An opposite board's par equals `fromGoal(dict, goal).get(start)`. Brute force: for 3-letter pairs, compare par against an exhaustive search of all paths up to par + 1.

**Done when.**
- [x] A look is picked in the lab and built (Banner).
- [x] Every listed pair passes the fairness test; the test fails if a listed pair stops being fair.
- [x] Opposite boards reach the player the way the user picked: mixed into the normal deal, every third board, with no separate mode.
- [x] `npm test` and `npm run build` pass; README's Ladder section mentions opposite ladders.

**Open questions** (built with the proposed answer for each; the user picked the Banner look and left these open, so any can still change).
1. **How opposites reach the player.** *Answered:* the user wants one mode, not two, so opposites are mixed into the normal deal (every third board on levels that have pairs). The rest of this question was: *Proposed:* a switch on the setup, Random or Opposites, where Opposites deals the pairs for the level in a shuffled order with no repeats until all are climbed. Other options: every third board is an opposite; or opposites only (random boards go away).
2. **Which words count as everyday for a pair.** *Proposed:* keep today's rule, but let the pair list name a few extra words a person checked as everyday (CORD, COT), used only for that pair's fairness check. That brings in COLD→WARM and DOG→CAT. The stricter option keeps only the 19 pairs above.
3. **Rewards.** *Proposed:* the normal stars and level XP, no new badge. Option: a badge for climbing every pair of one length at par.

---

## ladder-2 · Relays

**Status:** 💡 · **Pull:** session

**What the player sees.** The goal of one ladder is the start of the next, in a chain of 5, with a total par. A relay is a session with an ending.

**Fairness.** Each leg is generated from the previous goal with the same fair-by-construction search.

**Approach.** `ladder.ts`: `relay(start, legs, rng)`; tests that every leg is fair and pars add up.

---

## ladder-3 · Daily ladder

**Status:** 💡 · **Pull:** habit

**What the player sees.** Through G2, with a share line ("Ladder #142 · COLD → WARM · 4 · par 4").

**Fairness.** Seeded.

**Approach.** G2.

---

## ladder-4 · Word count

**Status:** 💡 · **Pull:** collection

**What the player sees.** Every new word you climb through joins your count ("You've used 312 words").

**Fairness.** Your own words.

**Approach.** A set of used words in storage (bounded).

---

## Log

- 2026-12-17 · #79 · The user asked for one mode, not two: the switch is gone and every third board is an opposite pair.
- 2026-12-17 · #79 · ladder-1 built with the Banner look the user picked: a Random / Opposites switch, 31 pairs (9 of 3 letters, 22 of 4) with hand-checked extra everyday words, normal stars and XP, no badge. Lab prototype removed.
- 2026-12-17 · `claude/ladder-opposites` · ladder-1 specced; three looks in the lab at /lab/opposites; open questions for the user.
- 2026-12-17 · `claude/ladder-opposites` · Claimed ladder-1.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
