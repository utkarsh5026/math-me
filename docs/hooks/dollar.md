# Dollar Game

> Mode `dollar` · Page `src/pages/Dollar.tsx` · Logic `src/lib/dollar.ts` · Board: `src/components/DollarStage.tsx` · How to play: `src/components/DollarHowTo.tsx`

## The fun

Coins flying between villagers, faces going from tears to grins, and the rung ladder that keeps every board at your edge.

## Why people stop

The village resets every board, so the characters never add up to anything.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| dollar-1 | A village that grows | progress, story | 💡 |  |
| dollar-2 | The burning proof | reveal, proof | 💡 |  |
| dollar-3 | Village events | variety | 💡 |  |
| dollar-4 | Gossip | character | 💡 |  |

Shared systems that matter most here: G4 (Dollar is its model), G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## dollar-1 · A village that grows

**Status:** 💡 · **Pull:** progress, story

**What the player sees.** Each rung you climb adds a house and a new villager (hat, voice, lines) to *your* village, which you keep. Later boards use villagers you've met; the village picture on the page grows.

**Why it hooks.** Climbing rungs builds something you can see.

**Fairness.** Cosmetic on top of the existing ladder.

**Approach.** Store met villagers; the cast already exists (Ada to Gus); add more and a village view.

---

## dollar-2 · The burning proof

**Status:** 💡 · **Pull:** reveal, proof

**What the player sees.** Boards with enough money in total but too little for their loops become "Can't be done" too, proved by a fire that spreads from a villager and shows nobody can be saved.

**Fairness.** Exact by Dhar's burning algorithm, and the burning is a proof the player can watch (principle 1).

**Approach.** ROADMAP Phase 3 notes this was left for later; implement Dhar's algorithm with tests against the existing exact solver.

---

## dollar-3 · Village events

**Status:** 💡 · **Pull:** variety

**What the player sees.** A festival board (everyone must end at exactly $0), a debt crisis with a tighter par.

**Fairness.** Exact solver with a changed goal.

**Approach.** Goal options in the solver.

---

## dollar-4 · Gossip

**Status:** 💡 · **Pull:** character

**What the player sees.** Villagers mention the last board ("Ada still owes me from last time").

**Fairness.** Cosmetic.

**Approach.** A line table keyed by last board's events.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2027-01-01 · #214 · The board is a pop-up village. Each villager has a house now, which is a start on dollar-1.
