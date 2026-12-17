# Sprint

> Mode `sprint` · Page `src/pages/Sprint.tsx` (screen `src/components/SurpriseRun.tsx`) · Logic `src/lib/sprint.ts`

## The fun

The ramp to your level, surprise cards, twists every 7–10 cards, racing your ghost. The best-designed Training mode.

## Why people stop

After many runs the twists are familiar and the ghost stops moving.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| sprint-1 | Weekly twist | novelty | 💡 |  |
| sprint-2 | Ghost on Home | rivalry | 💡 |  |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## sprint-1 · Weekly twist

**Status:** 💡 · **Pull:** novelty

**What the player sees.** Each week one twist (chain, upside down, blitz...) comes twice as often, with a best for that week shown on the Sprint banner.

**Fairness.** Same scoring; the weekly best is a separate record.

**Approach.** `sprint.ts`: twist weights by `dayNumber()`-based week; a weekly best key.

---

## sprint-2 · Ghost on Home

**Status:** 💡 · **Pull:** rivalry

**What the player sees.** The Sprint banner shows your ghost's score to beat.

**Fairness.** Own record.

**Approach.** Read `mathme:sprint-ghost`.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
