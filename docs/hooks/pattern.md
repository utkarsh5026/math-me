# Pattern

> Mode `pattern` · Page `src/pages/Pattern.tsx` · Logic `src/lib/pattern.ts` · How to play `src/lib/patternHowto.ts`

## The fun

Every pattern is a little tune; finding pads sings them again; the hidden shape is drawn afterwards.

## Why people stop

Your best only shows at the end, so a long run has no milestones.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| pattern-1 | Songs | reveal, collection | 💡 |  |
| pattern-2 | "2 to beat your best" | near miss | 💡 |  |
| pattern-3 | Checkpoints | forgiveness | 💡 |  |
| pattern-4 | Nudge to Mirror | discovery | 💡 |  |

Shared systems that matter most here: G5, G2 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## pattern-1 · Songs

**Status:** 💡 · **Pull:** reveal, collection

**What the player sees.** A Songs level where each round's pattern plays the next phrase of a simple public-domain tune (nursery rhymes, folk songs), so the longer the run, the more of the song you hear. Finishing a song unlocks the next one and a new instrument (bells, marimba, synth).

**Why it hooks.** You keep going to hear the rest of the song.

**Fairness.** The patterns are still the generator's, of the exact size asked for; only the notes assigned to pads change.

**Approach.** `pattern.ts` maps pads to notes by tune order; a song table of note sequences. The notes must still follow the pads' layout rule, or the "each pad has its own note" idea needs a Songs-only exception.

**Open questions.** Notes per pad are fixed today (pentatonic by row and column). Songs need notes assigned per pattern instead: acceptable?

---

## pattern-2 · "2 to beat your best"

**Status:** 💡 · **Pull:** near miss

**What the player sees.** During a run, how many pads to your best, and a special sound when you pass it.

**Fairness.** Your own record.

**Approach.** Read the best; one line in the page.

---

## pattern-3 · Checkpoints

**Status:** 💡 · **Pull:** forgiveness

**What the player sees.** Every 5 pads a checkpoint; once per run you can carry on from the last one after a miss.

**Fairness.** The best still records the longest pattern cleared.

**Approach.** Run state keeps the last checkpoint size.

---

## pattern-4 · Nudge to Mirror

**Status:** 💡 · **Pull:** discovery

**What the player sees.** After plateauing on Learn ("12 three times"), Pi suggests Mirror: "it's easier once you see it".

**Fairness.** A suggestion, nothing locked.

**Approach.** A rule over recent sessions.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
