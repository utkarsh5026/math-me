# Adaptive

> Mode `zen` · Page `src/pages/Zen.tsx` · Logic `src/lib/adaptive.ts`

## The fun

Always at your level, endless.

## Why people stop

The levels move invisibly, so progress isn't felt.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| zen-1 | Visible levels | progress | 🔨 | `claude/kind-cannon-4iesso` |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## zen-1 · Visible levels

**Status:** 🔨 · **Pull:** progress

**What the player sees.** Each operation's level as a small bar that moves during play, with a fanfare when it crosses a whole level ("× is now level 7!").

**Fairness.** Shows the existing staircase.

**Approach.** Read `d.levels` in the page; a level-crossed event.

**As built.** As plants, not bars, in the strip above the question (see The Drill scene in [`docs/feel`](../feel/games-1-rebuild.md)). Left: a sound for the new level, and something for screens too short for the strip.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-30 · `claude/kind-cannon-4iesso` · `zen-1` started: a plant for each operation, and a badge at each new whole level.
