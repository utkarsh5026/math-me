# Trace

> Mode `trace` · Page `src/pages/Trace.tsx` · Logic `src/lib/trace.ts` · How to play `src/lib/traceHowto.ts`

## The fun

Dragging a violet line through touching tiles, words popping in mint, the hidden six-letter word turning gold.

## Why people stop

Every board feels like the last; finding words is the same act each time.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| trace-1 | Family combos | discovery | 💡 |  |
| trace-2 | Ghost in 3 minutes | personal best | 💡 |  |
| trace-3 | Daily board | habit | 💡 |  |
| trace-4 | Longer words | ceiling | 💡 |  |

Shared systems that matter most here: G2, G5 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## trace-1 · Family combos

**Status:** 💡 · **Pull:** discovery

**What the player sees.** Words found one after another that grow along the same path (PLAN, PLANE, PLANET) build a chain that lights the path growing, with a bonus.

**Why it hooks.** Rewards spotting word families on one path, which is the idea Trace teaches.

**Fairness.** Scored from the player's own finds; the solver already knows every path.

**Approach.** `trace.ts`: `extends(prevPath, path)`; combo state in the page.

---

## trace-2 · Ghost in 3 minutes

**Status:** 💡 · **Pull:** personal best

**What the player sees.** A bar showing your best run's word count at this second.

**Fairness.** Your own record.

**Approach.** G5.

---

## trace-3 · Daily board

**Status:** 💡 · **Pull:** habit

**What the player sees.** Through G2.

**Fairness.** Seeded.

**Approach.** G2.

---

## trace-4 · Longer words

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** Words of 7+ letters count once the word lists go past 6.

**Fairness.** The lists decide.

**Approach.** Extend `words.json` (ROADMAP Phase 8 notes the cap).

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
