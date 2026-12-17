# Curtain

> Mode `curtain` · Page `src/pages/Curtain.tsx` · Logic `src/lib/curtain.ts` · How to play `src/lib/curtainHowto.ts`

## The fun

A magic trick: sort cards you can't see, then the drumroll and the reveal, card by card.

## Why people stop

Study is untimed, so there's little reason to get better at remembering; rows are short.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| curtain-1 | Pi the magician shuffles | new skill | 🧪 | `claude/curtain-magic` |
| curtain-2 | Timed study for a fourth star | mastery | 💡 | (ROADMAP) |
| curtain-3 | Seven cards | ceiling | 💡 |  |
| curtain-4 | Grand reveals | streak | 💡 |  |

Shared systems that matter most here: G1, G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## curtain-1 · Pi the magician shuffles

**Status:** 🧪 (prototype `src/lab/curtain-magic.proto.tsx`, branch `claude/curtain-magic`) · **Pull:** new skill

**What the player sees.** You study the row as now and press Hide. The cards turn face down, and Pi, now in a top hat with a wand, does a short trick on the face-down cards using Curtain's own moves (swap, shift, reverse). Every move is shown on the cards as it happens. When Pi bows out, you sort the hidden row blind and reveal as usual. After a wrong reveal you can watch Pi's trick again with the cards face up, so you see where you lost track.

**Why it hooks.** Following moves you watched is a different memory skill from remembering a row, and it fits the magic-show look. It also rewards folding Pi's moves into your plan: if Pi reverses a row that was a backwards run, the row is already sorted.

**Rules.** All numbers here are *proposed* until the user picks.

- Pi's trick has 1 move on Learn, 2 on Easy, 3 on Hard (*proposed*).
- Pi's moves are a shortest way from the shown row to the hidden row (BFS from the shown row), so the trick is never padded, and no move undoes the one before it.
- The hidden row is never sorted, and its par is in the level's usual par range.
- Par, stars and the peek work as now, counted from the hidden row (the row after Pi's trick).
- Pi's moves are listed in a tape while Pi plays them (look A only), and whether the list stays visible while you sort is a switch in the prototype (*open*).
- Pace: about one of Pi's moves a second (*proposed*, prototype offers 1.4 s, 0.95 s, 0.65 s).

**Fairness.** Every move of Pi's is shown on screen as it happens, with Curtain's existing arcs and ring flash, and the moves are the player's own. Par is the exact BFS distance from the hidden row (the shared `distances` table), as now. No luck: the trick is random, but fully shown before you act, and every hidden row is sortable.

**Where it goes.**
- `src/lib/curtain.ts`: `shuffleShow(row, k, rng)` returns Pi's k moves and the hidden row under the rules above; `generateMagic(level, rng)` deals a board with `start`, `pi`, `row`, `par`. Constants for moves per level.
- `src/pages/Curtain.tsx`: a "Pi's trick" phase between Hide and your turn that plays Pi's moves on `CardRow` (the arcs already show moves face down); the wrong-reveal card gets "Watch Pi's trick face up". Look-specific pieces (hat and wand, sparkles or spotlight or gloves) go in `src/components/CurtainPieces.tsx`.
- `src/lib/sound.ts`: the new sounds for the picked look move into `sfx`.
- `src/lib/curtainHowto.ts` and `CurtainHowTo.tsx`: one more step, "Pi does a trick on the hidden cards. Follow it."
- `README.md` (Curtain row and mechanics), this file, `ROADMAP.md` if it lists it.

**Tests.** `shuffleShow`: the trick's moves applied to the shown row give the hidden row; the trick is a shortest path (checked against a BFS from the shown row); no move undoes the one before; the hidden row is not sorted and its par is in range, over many seeds and every level. Board par still matches brute-force BFS. The How to play demo replays against the real moves.

**Done when.**
- [ ] The picked look plays Pi's trick on the face-down cards, with reduced motion and sound off still clear.
- [ ] Par, stars and XP follow the user's answers below.
- [ ] Wrong reveal offers Pi's trick face up.
- [ ] How to play, README and this file updated; `npm test` and `npm run build` pass.

**Open questions (the user's call).**
1. Which look: A Top hat, B Spotlight, C Gloves.
2. Always on (every row has a trick), or a "Pi's magic" switch next to the levels, off at first so the first board stays as easy to start?
3. Pi's moves per level: 1 / 2 / 3?
4. Does Pi's list of moves stay on screen while you sort, or is it hidden (you remember it)?
5. Stars and XP: same as now from the hidden row's par, plus extra XP for each of Pi's moves (proposed +10 a move)? A badge for a perfect Hard trick, or none?

---

## curtain-2 · Timed study for a fourth star

**Status:** 💡 · **Pull:** mastery

**What the player sees.** An opt-in short study time that earns a fourth star.

**Fairness.** Opt-in.

**Approach.** Study timer option.

---

## curtain-3 · Seven cards

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** An expert level with 7 cards.

**Fairness.** BFS over 5,040 rows, fine.

**Approach.** A level and its par range.

---

## curtain-4 · Grand reveals

**Status:** 💡 · **Pull:** streak

**What the player sees.** Perfect reveals in a row make the drumroll longer and the reveal grander.

**Fairness.** Skill only.

**Approach.** A streak counter feeding the reveal.

---

## Log

- 2026-12-17 · `claude/curtain-magic` · curtain-1 specced; three prototype looks in `src/lab/curtain-magic.proto.tsx` (🧪).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
