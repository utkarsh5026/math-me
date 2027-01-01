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
| ladder-2 | Relays | session | ✅ | #95 |
| ladder-3 | Daily ladder | habit | 💡 |  |
| ladder-4 | Word count | collection | 💡 |  |
| ladder-5 | Opposites found by the code | delight | 💡 |  |
| ladder-6 | One screen | flow | ✅ | `claude/charming-wozniak-swz4a9` |
| ladder-7 | Where par slipped, and retry | near miss, reveal | ✅ | `claude/charming-wozniak-swz4a9` |
| ladder-8 | Climb from both ends | depth | 💡 |  |
| ladder-9 | Relays that build up | flow | 💡 |  |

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
- [x] Opposite boards reach the player the way the user picked: mixed into the normal deal, with no separate mode (every third board at first; since ladder-2, the fifth leg of every relay).
- [x] `npm test` and `npm run build` pass; README's Ladder section mentions opposite ladders.

**Open questions** (built with the proposed answer for each; the user picked the Banner look and left these open, so any can still change).
1. **How opposites reach the player.** *Answered:* the user wants one mode, not two, so opposites are mixed into the normal deal (every third board on levels that have pairs). The rest of this question was: *Proposed:* a switch on the setup, Random or Opposites, where Opposites deals the pairs for the level in a shuffled order with no repeats until all are climbed. Other options: every third board is an opposite; or opposites only (random boards go away).
2. **Which words count as everyday for a pair.** *Proposed:* keep today's rule, but let the pair list name a few extra words a person checked as everyday (CORD, COT), used only for that pair's fairness check. That brings in COLD→WARM and DOG→CAT. The stricter option keeps only the 19 pairs above.
3. **Rewards.** *Proposed:* the normal stars and level XP, no new badge. Option: a badge for climbing every pair of one length at par.

---

## ladder-2 · Relays

**Status:** ✅ (PR #95) · **Pull:** session

**What the player sees.** The goal of one ladder is the start of the next, in a chain of 5, with a total par. A relay is a session with an ending: "COLD to FEAR in five legs, 23 steps, par 22".

**Why it hooks.** Each board stops standing alone. The word you just reached is already the next start, so "one more" is built in, and a relay at par (every leg at par) is a goal worth a whole session.

**Rules** (the user picked the Tower look and left the rules as proposed, so any can still change).
- One mode, no switch (the user's rule for Ladder hooks): every ladder dealt is a leg of the current relay. The kicker reads "RELAY 3 · LEG 2 OF 5".
- Legs 1–4: a solve shows a small leg card (steps, par, stars, a shortest ladder) in place of the keys, and "Next leg" plays the handoff: the goal drops from the top of the ladder to the bottom and becomes the next start. Leg 5 ends in the usual end screen with the whole relay.
- Each leg is scored like any board today (stars against its par, level XP). The relay adds total steps against total par, relay stars by the same rule on the totals (`starsFor(total, totalPar, helped)`), and a bonus of +40 XP for a relay at par with no Pi's word.
- A leg over par doesn't end the relay; it only rules out a relay at par. "New ladder" mid-relay starts a fresh relay; the restart button restarts the current leg only; changing level starts a fresh relay.
- On 3- and 4-letter levels the fifth leg is an opposite pair (ladder-1): the relay is built backwards from the pair's start, so the chain lands on it. This replaces "every third board is an opposite". 5- and 6-letter levels have no pairs, so all five legs are plain.
- A relay in progress is kept if you leave the page, until you finish it or start another.
- No new badge.

**Fairness.** Each leg is picked by the same rule as `generate`: start and goal are everyday words, the goal's distance is in the level's par range, and some shortest ladder uses only everyday words, so every leg's par is exact and can't be beaten. Total par is the sum of the legs' pars; since each leg must start where the last ended, legs can't share steps, so the total can't be beaten either. No word is a start or goal twice in one relay. The search backtracks when a goal has no fair onward leg. Checked out of tree on 2026-12-19: from a fixed everyday start, 5 legs were found 30/30 times on 3 and 4 letters, 29/30 on 5 and 24/30 on 6 (so `relay` retries with a new start); 4 legs backwards to every opposite pair's start: 9/9 and 22/22.

**Where it goes.**
- `src/lib/ladder.ts`: `legPar` (one leg's fairness, shared with `pairPar`), `legGoals`, `relay(dict, level, rng, { legs, start, last })`, `dealRelay` (ends on the first reachable pair in the deck, else plain), `relayScore`, and `saveRelay` / `loadRelay`, which checks a saved relay again against the word lists.
- `src/pages/Ladder.tsx`: the relay run (kept under `mathme:ladder:relay`), the leg card, the handoff, the end screen with the tower.
- `src/components/LadderPieces.tsx`: `RelayGauge` and `RelayFloors` (the Tower look).
- `src/lib/sound.ts`: `floorUp` (the handoff) and `relayDone` (a note per leg, then a chord).

**Tests.** Relays on every level: five legs, each starting on the last goal, no word twice, each leg's par equal to an independent search over the big list and over everyday words (plus a pair's extras) and in range. A relay ends on every listed pair. `legGoals` equals a brute-force filter with `legPar`, and `legPar` agrees with the independent search for 3-letter legs. Scores on totals, the bonus only at par with no help. Save and load round-trip; tampered or stale saves are turned away.

**Done when.**
- [x] A look is picked in the lab and built (Tower).
- [x] Every leg is fair and pars add up, by test.
- [x] Relays are part of normal play, with no switch; opposite pairs come as the fifth leg.
- [x] `npm test` and `npm run build` pass; README's Ladder section describes relays.

**Open questions** (built with the proposed answer; the user can change any).
1. The +40 XP relay bonus.
2. Opposite pairs as the fifth leg, in place of every third board.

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

## ladder-5 · Opposites found by the code

**Status:** 💡 · **Pull:** delight

**What the player sees.** More opposite pairs as relay finales, including new ones nobody typed in (BEAR → BULL, COOL → HEAT, FOOT → HEAD), and, once the meanings are in (`G11`), each pair's two meanings on the banner after the climb.

**Why it hooks.** The opposite finale is the relay's punchline; today there are only 31 hand-picked pairs (9 of 3 letters, 22 of 4), so they repeat.

**Fairness.** Unchanged: a candidate pair is used only if `pairPar` passes it, exactly like a hand-made pair. WordNet only *suggests* pairs.

**What the data says** (checked on 2026-12-20 against today's lists with `legPar`): WordNet marks 76 opposite pairs where both words are everyday and the same length (4 of 3 letters, 35 of 4, 19 of 5, 18 of 6). Under today's rule only 6 pairs are fair (both directions: 12 boards), and 3 of them are already in `opposites.json` (GIVE/TAKE, HEAD/TAIL, LIVE/DEAD). The rest fail because: 26 can't be reached at all (OPEN/SHUT, NORTH/SOUTH, FATHER/MOTHER on everyday paths), 25 have par outside the level's range, and **19 fail only because no shortest ladder is all everyday** (COOL→WARM 5 vs 6, FAST→SLOW 6 vs 9, FAIL→PASS 4 vs 7, TAME→WILD 4 vs 5, LESS→MORE 4 vs 5). Those 19 are the ones ladder-1's `also` mechanism was made for: a person checks the in-between word or two as everyday.

**So the hook is a tool more than a feature.** A script (`npm run opposites`, *proposed*) lists WordNet's candidate pairs with their par, why each fails, and for "everyday only" failures the words a shortest ladder needs, so a person can approve `also` words in minutes. The game keeps reading only `opposites.json`.

**Approach.** Needs antonyms in the `G11` build (a second small output, or the script reads WordNet directly as a dev step). Tests: every pair the script proposes as fair passes `pairPar`.

**Open questions.** Add the 3 new fair pairs now? Is the review script worth it for 5- and 6-letter pairs, where today there are none?

---

## ladder-6 · One screen

**Status:** ✅ · **Pull:** flow

**What the player sees.** The goal, the newest word, the keys, Undo and hints are always on screen, and only the older rungs scroll. Before, on a 390×844 phone, Undo sat below the fold and every new leg opened with your word above the top of the screen.

**Rules.** Under 740 px of window height the small labels go; under 620 px the controls join the header row, the opposite banner goes (the rails keep its colours) and the tiles and keys shrink. Checked by tapping a whole relay with no scrolling at 390×664, 375×553 (tap and type) and 1280×800.

---

## ladder-7 · Where par slipped, and retry

**Status:** ✅ · **Pull:** near miss, reveal

**What the player sees.** After a leg, the rungs show how many steps were left at each word, and the card names the first word that got no closer. Over par, "Try again" replays the leg.

**Rules.**
- A word's cost is 1 + the change in exact distance to the goal: 0, 1 or 2. The costs add up to the steps over par (`review`, tested on random walks).
- The look back only talks about words the player used, so a retry is still a real solve. Seeing a shortest ladder ends the retries.
- The better result is kept (`bestLeg`). A retry pays only the difference in XP (`retryXp`), records no session, and never earns the relay bonus. Hints count for that try only, as in G1, so a clean retry can still earn 3 stars.

---

## ladder-8 · Climb from both ends

**Status:** 💡 · **Pull:** depth

**What the player sees.** Work down from the goal as well as up from the start, and meet in the middle.

**Fairness.** The network goes both ways, so par is unchanged. Prototype in the lab first.

---

## ladder-9 · Relays that build up

**Status:** 💡 · **Pull:** flow

**What the player sees.** Leg 1 is short and direct, later legs need detours, and the last is the hardest. Today every leg is about as hard: on 30 dealt 4-letter relays, average par by leg was 4.8, 4.7, 4.7, 4.7, 5.0.

---

## Log

- 2026-12-22 · `claude/charming-wozniak-swz4a9` · ladder-6 and ladder-7 built; added ladder-8 and ladder-9.
- 2026-12-20 · `claude/nice-pascal-42gwzc` · Added ladder-5 (opposites found by the code) with WordNet's numbers checked against `legPar`.
- 2026-12-20 · #95 · ladder-2 built in the Tower look the user picked, with the proposed rules: every ladder is a relay leg, +40 XP for a relay at par, opposite pairs as the fifth leg on 3 and 4 letters (replacing every third board). Lab prototype removed.
- 2026-12-19 · `claude/ladder-relays` · ladder-2 specced and claimed; three looks in the lab at /lab/relay (Tower, Baton, Departures); open questions for the user.
- 2026-12-17 · #79 · The user asked for one mode, not two: the switch is gone and every third board is an opposite pair.
- 2026-12-17 · #79 · ladder-1 built with the Banner look the user picked: a Random / Opposites switch, 31 pairs (9 of 3 letters, 22 of 4) with hand-checked extra everyday words, normal stars and XP, no badge. Lab prototype removed.
- 2026-12-17 · `claude/ladder-opposites` · ladder-1 specced; three looks in the lab at /lab/opposites; open questions for the user.
- 2026-12-17 · `claude/ladder-opposites` · Claimed ladder-1.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
