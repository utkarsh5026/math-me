# Fill-in

> Mode `fillin` · Page `src/pages/Fillin.tsx` · Logic `src/lib/fillin.ts` · How to play `src/lib/fillinHowto.ts`

## The fun

Picking a card, the gaps it fits glowing, letters dropping in one by one.

## Why people stop

Grids are random words, so they have no personality, and there's no score beyond hints.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| fillin-1 | Themed grids | reveal, collection | 💡 |  |
| fillin-2 | Time as a second result | personal best | 💡 |  |
| fillin-3 | Expert grid | ceiling | 💡 |  |
| fillin-4 | Clue mode | ceiling, reveal | 💡 |  |

Shared systems that matter most here: G5, G2 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## fillin-1 · Themed grids

**Status:** 💡 · **Pull:** reveal, collection

**What the player sees.** Every word on a grid comes from one theme (animals, food, space, colours), shown as the title, with a little picture when the grid is full. Themes are a set to collect.

**Fairness.** The same layout and uniqueness checks; only the word pool changes. Themes need enough words of each length to build fair grids.

**Approach.** Theme word lists in `src/data/` (everyday words only); the generator takes a pool. Test that each theme yields fair grids at each level.

---

## fillin-2 · Time as a second result

**Status:** 💡 · **Pull:** personal best

**What the player sees.** Best time per level beside hints.

**Fairness.** Own record.

**Approach.** G5.

---

## fillin-3 · Expert grid

**Status:** 💡 · **Pull:** ceiling

**What the player sees.** 16+ words.

**Fairness.** Same exact and sure-move solvers; check speed.

**Approach.** A level.

## fillin-4 · Clue mode

**Status:** 💡 · **Pull:** ceiling, reveal

**What the player sees.** An opt-in **Clues** switch: the word cards are face down and show a meaning instead of a word ("a lump of hard mineral matter"). Work out the word, place it, and the card flips to show it. The crossings help: once two letters are in, the clue narrows fast. It's a mini crossword built from the same fair grids.

**Why it hooks.** A higher ceiling for strong players, and every solved card is a small reveal. The default game stays as it is, so newcomers start exactly as before.

**Fairness.** The grid is the same unique-solution grid, so the letters still decide everything. Two catches the code must handle: (1) a clue can fit more than one word (several words share a meaning), so a placed word counts if it is the grid's word, and the check after placing stays the grid's, not the clue's; (2) a clue must not give the word away (it can't contain the word or its base, tested). Hard to make fully exact: "can a player know the word from the clue" isn't something code can prove, so crossings must be enough on their own, which they already are.

**Approach.** Needs `G11`. Card faces in `src/components/FillinPieces.tsx`, a clue lookup in `src/lib/fillin.ts`, and a lab look first. Grids where some word has no meaning are either skipped in clue mode or show that card face up (*proposed*: face up).

**Open questions.** Face up or skip for words with no meaning? Stars by hints only, as now, or a bonus for clue mode?

---

## Log

- 2026-12-20 · `claude/nice-pascal-42gwzc` · Added fillin-4 (clue mode). fillin-1's themes could take their word pools from WordNet's "is a kind of" groups, checked by a person (see `groups-1`).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
