# Bigger?

> Mode `compare` · Page `src/pages/Compare.tsx` · Logic `src/lib/compare.ts`

## The fun

Quick calls on which side is bigger.

## Why people stop

No stakes: score is right minus wrong.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| compare-1 | Sudden death | stakes | 💡 |  |
| compare-2 | How to play | onboarding | 💡 |  |

Shared systems that matter most here: G5 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## compare-1 · Sudden death

**Status:** 💡 · **Pull:** stakes

**What the player sees.** One wrong and the run ends; pairs get closer as you go.

**Fairness.** Closeness from the existing generator.

**Approach.** A mode flag and a closeness ramp.

---

## compare-2 · How to play

**Status:** 💡 · **Pull:** onboarding

**What the player sees.** Through `/add-howto`.

**Fairness.** n/a

**Approach.** `/add-howto compare`.

---

## Log

- 2026-12-29 · #163 · Pairs are never obvious (no side bigger in every part) and mix kinds: powers against products, fractions against percentages, roots against numbers. The game now plays on a seesaw with two pals (docs/feel).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
