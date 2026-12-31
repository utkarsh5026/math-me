# Dots

> Mode `dots` · Page `src/pages/Dots.tsx` · Logic `src/lib/dots.ts` · Show `src/components/dotsShow.ts` · How to play `src/lib/dotsHowto.ts`

## The fun

Fireflies flying up from a card, two of a colour leaving the lantern hand in hand, the table clearing and refilling.

## Why people stop

The best time only shows at the end, so the middle of a deck has no tension; every group is worth the same, so the only skill rewarded is speed.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| dots-1 | Big groups score more | choice | 💡 |  |
| dots-2 | Ghost bar | personal best | 💡 |  |
| dots-3 | Rhythm chain | juice | 💡 |  |
| dots-4 | Perfect deck | goal | 💡 |  |

Shared systems that matter most here: G5, G2 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## dots-1 · Big groups score more

**Status:** 💡 · **Pull:** choice

**What the player sees.** Each group scores by how many cards it has (proposed: cards squared), so a quick 3-card group (the smallest possible, since no two cards are alike) is cheap and a 5-card group is worth a lot. The score shows beside the time.

**Why it hooks.** Turns a race into a decision every table: grab the quick group or hunt for the big one.

**Fairness.** Every table still has a group (pigeonhole, tested exhaustively on Learn). Score depends only on what the player finds.

**Approach.** `dots.ts`: `groupScore(cards)`; keep best time and best score per level separately (G5).

**Open questions.** Squared, or linear? Should time still be the main score?

---

## dots-2 · Ghost bar

**Status:** 💡 · **Pull:** personal best

**What the player sees.** A thin bar under the lantern: where you were at this card in your best deck.

**Fairness.** Your own past run.

**Approach.** Store card-by-card times of the best deck per level; G5's `Ghost` component.

---

## dots-3 · Rhythm chain

**Status:** 💡 · **Pull:** juice

**What the player sees.** Groups found within a few seconds of each other build a chain with a rising tone, on top of the existing combo.

**Fairness.** Rewards fluency, not guessing (a take-back breaks it).

**Approach.** A timestamp per group; reuse the combo sounds.

---

## dots-4 · Perfect deck

**Status:** 💡 · **Pull:** goal

**What the player sees.** A deck with no take-backs and no hints is marked Perfect, with its own best time.

**Fairness.** Skill only.

**Approach.** Already tracked: helped and take-backs; one more best key.

---

## Log

- 2026-12-31 · #181 · The prism is a lantern full of fireflies now ([`docs/feel`](../feel/games-2-lift.md#dots)). Rules, clock, hints and XP unchanged. For dots-3 and dots-4, the couples on the branch already count groups in a row, and the last dance already differs with and without a hint.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
