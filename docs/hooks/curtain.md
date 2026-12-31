# Curtain

> Mode `curtain` · Page `src/pages/Curtain.tsx` · Logic `src/lib/curtain.ts` · How to play `src/lib/curtainHowto.ts`

## The fun

A magic show with Ip on stage and Pi beside you: sort cards you can't see, then the drumroll and the reveal, card by card.

## Why people stop

Study is untimed, so there's little reason to get better at remembering; rows are short.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| curtain-1 | Pi the magician shuffles | new skill | ✅ | PR #80 |
| curtain-2 | Timed study for a fourth star | mastery | 💡 | (ROADMAP) |
| curtain-3 | Seven cards | ceiling | ✅ | `claude/curtain-seven` |
| curtain-4 | Grand reveals | streak | 💡 |  |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## curtain-1 · Pi the magician shuffles

**Status:** ✅ PR #80 (Spotlight look). Since #203 the magician is Ip, in a 3D theatre · **Pull:** new skill

**What the player sees.** You study the row as before and press Hide. The cards turn face down, the stage goes dark, and Pi, in a top hat with a wand, does a short trick on the face-down cards with Curtain's own moves. A spotlight sits on the cards each move changes, a sun banner names the move with a drum hit, and the cards arc as usual. Then the lights come up and you sort what the trick left, blind, and reveal. After a wrong reveal, Watch it face up replays Pi's trick and then Pi's shortest sort from the row you studied, so you see where you lost track.

**Why it hooks.** Following moves you watched is a different memory skill from remembering a row, and it fits the magic-show look. It also rewards folding Pi's moves into your plan: if Pi reverses a row that was a backwards run, the row is already sorted.

**Rules as built.** The user picked the Spotlight look; the rest are the thread's picks, flagged in PR 80 for the user to change.

- Every row has Pi's trick: no switch, part of Curtain itself (the user asked for hooks inside the mode, 2026-12-17).
- Pi's trick has 1 move on Learn, 2 on Easy, 3 on Hard (`PI_MOVES`), about one a second.
- Pi's moves are a shortest way from the shown row to the hidden row, so the trick is never padded, and no move undoes the one before it (`shuffleShow`, checked with `between`).
- The hidden row is never sorted, and its par is in the level's usual par range. Par, stars and the peek work as before, counted from the hidden row.
- Pi's moves are not listed while you sort: you follow them. They show on the wrong-reveal card and the end screen.
- XP: the usual board XP plus 10 for each of Pi's moves. No badge.
- Try again plays the same row and the same trick.

**Fairness.** Every move of Pi's is shown on screen as it happens (spotlight, banner, the arcs and ring flash), and the moves are the player's own. Par is the exact BFS distance from the hidden row (the shared `distances` table). No luck: the trick is random, but fully shown before you act, and every hidden row is sortable.

**Where it went.** `src/lib/curtain.ts` (`undoes`, `between`, `shuffleShow`, `PI_MOVES`; `generate` deals `shown`, `pi`, `row`, `par`), `src/pages/Curtain.tsx` (the trick phase), `src/components/CurtainPieces.tsx` (`Spotlight`, `TrickBanner`, `Magician`), `src/lib/sound.ts` (`curtainAbra`, `curtainLights`, `curtainHit`, `curtainYours`), How to play step 1 (Pi reverses the hidden row), README.md and ROADMAP.md.

**Done when.**
- [x] The picked look plays Pi's trick on the face-down cards, with reduced motion and sound off still clear.
- [x] Par, stars and XP follow the rules above.
- [x] Wrong reveal offers Pi's trick face up.
- [x] How to play, README and this file updated; `npm test` and `npm run build` pass.

---

## curtain-2 · Timed study for a fourth star

**Status:** 💡 · **Pull:** mastery

**What the player sees.** An opt-in short study time that earns a fourth star.

**Fairness.** Opt-in.

**Approach.** Study timer option.

---

## curtain-3 · Seven cards

**Status:** ✅ `claude/curtain-seven` · **Pull:** ceiling

**What the player sees.** An Expert level after Hard: a row of 7 cards, a little smaller so the row fits a phone, and Pi's trick has 4 moves. Everything else plays as on the other levels.

**Rules as built.** The numbers are the thread's picks, one step up from Hard, flagged on the PR for the user to change.

- 7 cards, par 4–6 (`RULES.Expert`): 3,188 of the 5,040 rows. The worst 7-card row needs 8.
- Pi's trick has 4 moves (`PI_MOVES.Expert`), with the same rules as curtain-1.
- XP: the board XP with 120 for the level (Easy 30, Hard 70), plus 10 for each of Pi's moves.
- Expert is open from the start, like the other Curtain levels. Stats' Hardest level shows it once cleared.

**Fairness.** One BFS over all 5,040 rows gives exact par. The test checks a distance certificate on every 7-card row (some move gets one closer; no move gets more than one closer) and brute force on a sample, and 200 Expert deals take well under a second.

**Where it went.** `src/lib/curtain.ts` (`LEVELS`, `RULES`, `PI_MOVES`, `LEVEL_XP`), `src/components/CurtainPieces.tsx` (40 px cards and a 6 px gap at 7 cards), tests in `curtain.test.ts` and `puzzleStats.test.ts`, What's new, README.md and ROADMAP.md.

---

## curtain-4 · Grand reveals

**Status:** 💡 · **Pull:** streak

**What the player sees.** Perfect reveals in a row make the drumroll longer and the reveal grander.

**Fairness.** Skill only.

**Approach.** A streak counter feeding the reveal.

---

## Log

- 2026-12-19 · `claude/curtain-seven` · curtain-3 built: Expert, 7 cards, par 4–6, a 4-move trick (✅).
- 2026-12-18 · `claude/curtain-magic` · curtain-1 built in the Spotlight look, every row (✅ PR #80).
- 2026-12-17 · `claude/curtain-magic` · curtain-1 specced; three prototype looks in `src/lab/curtain-magic.proto.tsx` (🧪).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
