# Ladder

> Mode `ladder` · Page `src/pages/Ladder.tsx` · Logic `src/lib/ladder.ts` · How to play `src/lib/ladderHowto.ts`

## The fun

Split-flap letters turning over, each rung springing in, Pi climbing beside you, and the word network after a solve.

## Why people stop

Random start and goal words feel arbitrary, and each ladder stands alone.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| ladder-1 | Opposite ladders | delight | 🔨 | `claude/ladder-opposites` |
| ladder-2 | Relays | session | 💡 |  |
| ladder-3 | Daily ladder | habit | 💡 |  |
| ladder-4 | Word count | collection | 💡 |  |

Shared systems that matter most here: G2, G1 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## ladder-1 · Opposite ladders

**Status:** 💡 · **Pull:** delight

**What the player sees.** Start and goal pairs that mean something: COLD to WARM, LOVE to HATE, DOG to CAT, SHIP to DOCK, HEAD to TAIL. The pair is the title of the board.

**Why it hooks.** A ladder between opposites is funny and memorable, and worth telling someone about.

**Fairness.** Only pairs the generator's search connects with an everyday shortest ladder, so par is exact and never needs an odd word.

**Approach.** A hand-made list of pairs in `src/data/`; a test runs each through the existing distance search and keeps only fair ones with par in a level's range.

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

- 2026-12-17 · `claude/ladder-opposites` · Claimed ladder-1.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
