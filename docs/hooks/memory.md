# Digit span

> Mode `memory` · Page `src/pages/Memory.tsx`

## The fun

Remembering a growing string of digits.

## Why people stop

A plateau with no way to get past it.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| memory-1 | Chunking unlocks | aha | 🧪 | `claude/keen-lamport-sc1t91` |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

---

## memory-1 · Chunking unlocks

**Status:** 🧪 (`/lab/memory-chunks`, waiting for a look to be picked) · **Pull:** aha

**What the player sees.** After a few runs that don't beat their best, the results screen offers a short card, "Stuck at 6? Try chunks". Six loose digits, 4 7 2 9 1 6, spring together into two tiles, 472 and 916: six things to hold become two. One tap starts a **Chunks** run, where digits land in tiles of three and the player types them back into the same tiles. The end screen puts the two bests side by side ("One by one 6 · In chunks 8") and sends them back to a normal run to do the grouping in their own head.

**Why it hooks.** Digit span has a plateau and no way past it. This gives the player a method at the moment they need one, and lets them feel it work instead of reading about it.

**Rules.** The user agreed the plateau, how digits arrive and forwards only (2026-12-23); the other numbers are *proposed*.

- **Plateau:** the last **3** finished forwards runs all failed to beat the best span from the runs before them. So it takes at least 4 runs. Equalling the best counts as stuck. Runs that ended with a span of 0 are ignored, and so are abandoned runs (they aren't saved today).
- **Unlock:** a plateau unlocks Chunks for good. The card shows on the results screen, never during a run, and only the first time. After that, Chunks is a third choice next to Forwards and Backwards on the start screen, with a small button to replay the card.
- **The run:** forwards only. It starts one digit below the player's forwards best (never below 4) and grows by one digit, so tiles fill as 472 9, then 472 91, then 472 916. Two misses in a row end it, as now.
- **Pace:** one digit a second, as now. A digit stays until its tile is full, then the tile leaves. That gives the earlier digits in a tile more time on screen than in a normal run.
- **Score:** its own best, `span:chunks`. It never touches `span:forward`, and never counts for the *Elephant* badge, because grouped digits are easier. XP is the usual 5 per digit of each correct round. No new badge.

**Fairness.** Digits are random, as now, and nothing is given away: the player still recalls every digit. The easier display has its own best, so a normal record always means the same thing. The card says chunking helps you hold more digits here; it says nothing about memory in general (principle 10). The end screen shows both bests whichever is higher.

**Where it goes.**
- New `src/lib/memory.ts`: `makeDigits(n, rng)` (moved out of the page), `chunks(s)`, `expected(s, dir)`, `isPlateau(sessions)` (reads `mode`, `tag` and `score`, which are already saved) and `chunkStart(best)`. Added to the coverage thresholds in `vite.config.ts`.
- `src/lib/storage.ts`: a saved flag for the unlock. It can't be worked out from `sessions` each time, because those are capped at 1000.
- `src/pages/Memory.tsx`: the third choice, tiles in the show and recall phases, the card on the results screen. Chunks sessions are saved with the tag `chunks`.
- The chunking sentence on the start screen moves to the card, so the idea is still a discovery.
- README's Digit span row, a What's new card. ROADMAP's "Tricks for remembering numbers" stays planned: that is a lesson on the Tricks page.

**Tests.** `isPlateau` on hand-built histories (too few runs, a record in the last 3, an equalled best, zero spans, backwards and Chunks runs mixed in) and against a simple independent check on random histories; `chunks` joins back to the same digits, with every tile but the last holding three; `makeDigits` keeps its length and never repeats a digit twice running; a Chunks best never earns *Elephant*.

**Done when.**
- [ ] A look for the card and the tiles is approved in the lab.
- [ ] The card appears once, after a plateau, and never during a run.
- [ ] Chunks keeps its own best; Forwards, Backwards and *Elephant* work as before.
- [ ] Touch, keyboard, light, dark, reduced motion and sound off all work.
- [ ] README and What's new updated; `npm test` and `npm run build` pass.

**Decided (user, 2026-12-23).** The plateau is 3 forwards runs without a new best. Digits arrive one by one into a tile that stays until it's full. Forwards only.

**Looks in the lab.** All three share the card, the start and end screens, and an answer check that marks which tile slipped.
- **A Snap:** digits drop into a candy tile, which clicks shut and flies up to a row of held tiles. *Suggested.*
- **B Train:** each tile is a wagon behind Pi's engine, which rolls off when full. Needs one new sound, two soft chuffs.
- **C Fuse:** no tile. Three big digits slide together into one number. Closest to today's screen.

**Open question.** Which look to build.

---

## Log

- 2026-12-23 · `claude/keen-lamport-sc1t91` · memory-1 answers recorded; three looks in the lab.
- 2026-12-23 · `claude/keen-lamport-sc1t91` · memory-1 claimed and specced; three open questions for the user.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
