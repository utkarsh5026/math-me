# Pattern

> Mode `pattern` · Page `src/pages/Pattern.tsx` · Logic `src/lib/patternBand.ts`, `src/lib/patternLoop.ts` · How to play `src/lib/patternBandHowto.ts`
>
> The light-up pads Pattern began as: `src/pages/PatternClassic.tsx`, `src/lib/pattern.ts`, `src/lib/patternHowto.ts`

## The fun

Every pattern you remember becomes a part of a song, and keeps playing while the next one joins in. The trick each part hid is named once you have it.

## Why people stop

About the light-up pads, read from the code in December 2026 after Utkarsh called Pattern "very boring to use". The Band (pattern-5) is the answer to these:

- **Every run starts with rounds you can't fail.** It always opens on 3 pads. On a run that reaches 10, the rounds of 3 to 6 pads take about two fifths of the time, and they come back on the next run.
- **One wrong pad ends it**, so the only rounds at your level are the last one or two.
- **Nothing changes but the count.** Same grid, same light, same tap, one more pad. The best idea in the game, the hidden shape, is drawn only after you have finished with it.
- **Nothing is alive.** Unlit pads are dim squares, and between the flash and your taps the board is still.
- **Nothing is left behind.** A cleared pattern vanishes, and your best only shows at the end, so a long run has no milestones.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| pattern-1 | Songs | reveal, collection | 💡 |  |
| pattern-2 | "2 to beat your best" | near miss | 💡 |  |
| pattern-3 | Checkpoints | forgiveness | 💡 |  |
| pattern-4 | Nudge to Mirror | discovery | 💡 |  |
| pattern-5 | The Band | building, reveal | ✅ | #154 |
| pattern-6 | The River | run, choice | 💡 |  |
| pattern-7 | Wings | reveal, collection | 💡 |  |

Shared systems that matter most here: G5, G2 (see [`shared.md`](shared.md)).

pattern-5 to pattern-7 were three answers to the same question (what would make Pattern much more fun?), played side by side in the lab. Utkarsh picked the Band. The River and Wings are kept as ideas, and their playable code is at commit `d5f9e8d` (`src/lab/pattern-*`). pattern-1 to pattern-4 were written for the light-up pads: the Band already does much of what pattern-1 and pattern-3 wanted. Each is an idea and an approach; write the full spec (see [`_template.md`](_template.md)) before building.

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

## pattern-5 · The Band

**Status:** ✅ #154 · **Pull:** building, reveal

**What the player sees.** The board is a bar of music: left to right is time, up and down is pitch. A part plays and its pads light, awake and singing, as the beat sweeps past. Tap it back and it stays in the song, its player drops onto the stage, and the next part plays on top. Drums, bass, then two or three more make a song.

**Why it hooks.** Every pattern you remember is still there, playing, for the rest of the song. You hear it as well as see it, and you want to hear what the next part adds.

**Rules.** Any order, no clock. Three hearts; a wrong pad costs one; a perfect song wins one back. 4 pads a part in song 1, up to 8 (10 for drums). Start at Warm-up (song 1), Normal (song 3) or Tough (song 6). One free replay a song. From song 2 parts come with a twist, one new one a song: **Grump** (a grumpy pad lights too, leave it out), **One look**, **Backwards** (tap it in reverse), **Ears only** (the pads stay dark; each line's note can be heard for free).

**Fairness.** Every part hides a trick you can use (a loop, a loop plus one, the same both ways, the first half upside down, a walk up and down), named after you clear it. A Backwards part never reads the same both ways. Notes are pentatonic with chords that fit, so any dealt parts sound right together.

**Decided while building.** The light-up pads stay, with their levels and bests, behind a link under Start. The best is the most parts in one run, kept for each start. Ears only is never dealt with the sound off.

**Not yet.** Not tuned on real players: how fast parts grow, one replay a song, and when parts start playing only once (song 9). Ideas: keep a finished song to listen to again, a badge.

---

## pattern-6 · The River

**Status:** 💡 (played in the lab, not picked) · **Pull:** run, choice

**What the player sees.** A path of stones lights up from bank to bank, then goes dark, and Pi hops it from your memory. After each crossing you choose the next river: steady, or wild for double gems. The place changes every two rivers.

**Why it hooks.** You move someone, and you decide how much to risk.

**Rules.** *Proposed numbers.* Three hearts. A wrong stone sinks and stays sunk; Pi goes back to the last safe one. 4 rows, up to 9; a wild river is one longer and has something odd about it: **Mist** (stones light one at a time), **Current** (rows with an arrow drift one stone after the lights go out), **There and back** (fetch the gem, then the same stones home). A river crossed with no splash pays its stones again; a wild one also wins a heart back.

**Fairness.** A path never moves more than two stones between rows, never goes straight up twice running, and never drifts off the board. Five stones a row, so a guess is right one time in five at best.

---

## pattern-7 · Wings

**Status:** 💡 (played in the lab, not picked) · **Pull:** reveal, collection

**What the player sees.** Half a sleeping creature lights up with spots. Paint the other half from memory: a butterfly mirrors left to right, a puffer top to bottom, a flower turns its one petal three times. When it matches it wakes in full colour, flies off the board and joins your garden.

**Why it hooks.** The hidden shape is the thing you play, not something shown afterwards, and every pattern ends as someone.

**Rules.** *Proposed numbers.* Three hearts; three clean in a row win one back. 3 spots, up to 10 (2 to 6 on a petal). From round 6 the spots light in two groups, one after the other. Taps on the half that lit are never charged.

**Fairness.** The answer follows from what was shown by one rule, stated each time.

---

## Log

- 2026-12-26 · #154 · Utkarsh picked the Band. pattern-5 built as the game; pattern-6 and pattern-7 back to ideas, code at `d5f9e8d`.
- 2026-12-26 · `claude/pattern-alive` · Why people stop rewritten from the code. pattern-5, pattern-6 and pattern-7 specced and playable at `/lab/pattern-new`.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
