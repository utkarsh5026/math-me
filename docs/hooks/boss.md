# Boss Battle

> Mode `boss` · Page `src/pages/BossBattle.tsx` · Logic `src/lib/bossBattle.ts` · How to play `src/lib/bossHowto.ts`

## The fun

Weak spots, parries, combos, knocking a boss out.

## Why people stop

Four bosses, then the tower is done.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| boss-1 | Endless tower | goal | 💡 |  |
| boss-2 | A badge per boss | collection | 💡 |  |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## boss-1 · Endless tower

**Status:** 💡 · **Pull:** goal

**What the player sees.** After the four bosses the tower goes on with stronger versions; your best floor is your score. Each new boss beaten joins a boss collection with its look.

**Fairness.** Damage from right answers and speed only, as now.

**Approach.** `bossBattle.ts`: boss scaling by floor; new boss looks through `/prototype-mode`.

---

## boss-2 · A badge per boss

**Status:** 💡 · **Pull:** collection

**What the player sees.** Beat each boss without losing a heart.

**Fairness.** Skill only.

**Approach.** BADGES or G3.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
