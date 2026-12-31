# Pop

> Mode `pop` · Page `src/pages/Pop.tsx` · Logic `src/lib/pop.ts` · How to play: `src/lib/popHowto.ts`

## The fun

Bubbles floating up, near-miss traps, "Aha!" cards revealing the simpler rule.

## Why people stop

Every wave has the same shape: read rule, pop.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| pop-1 | Mystery rule waves | deduction | 💡 |  |
| pop-2 | Rule-flip waves | surprise | 💡 | (ROADMAP) |
| pop-3 | How to play sheet | onboarding | ✅ | #96 |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## pop-1 · Mystery rule waves

**Status:** 💡 · **Pull:** deduction

**What the player sees.** The banner says "???". The first few pops are free and show which bubbles fit and which don't; work out the rule, then keep going. The rule is revealed at the end of the wave.

**Why it hooks.** Turns Pop into a deduction game using the existing 13 rule families.

**Fairness.** Free pops are fixed in number; scoring starts after them. Rules are tested against brute force already.

**Approach.** `pop.ts`: a mystery wave kind; the deal picks rules from families the player has met.

---

## pop-2 · Rule-flip waves

**Status:** 💡 · **Pull:** surprise

**What the player sees.** The rule changes halfway through a wave, with a banner flip.

**Fairness.** Bubbles already up are judged by the rule they rose under.

**Approach.** Wave state with two rules.

---

## pop-3 · How to play sheet

**Status:** ✅ (#96) · **Pull:** onboarding

**What the player sees.** Three self-playing steps from `/add-howto`: popping the multiples of 7 (a golden 49 scores double), a wrong pop on 91 among the primes costing a heart, and an "Equals 10" wave where a right sum floating away breaks the combo.

**Fairness.** n/a

**Approach.** `/add-howto pop`.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-20 · `claude/pop-howto` · Built with `/add-howto pop`: `popHowto.ts`, its test, `PopPieces.tsx`, `PopHowTo.tsx`.
- 2026-12-31 · #182 · A sea creature in every bubble, and a tank you look into ([feel](../feel/games-2-lift.md#pop)). The rules, waves and points didn't change.
