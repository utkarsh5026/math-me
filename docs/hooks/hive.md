# Hive

> Mode `hive` · Page `src/pages/Hive.tsx` · Logic `src/lib/hive.ts` · How to play `src/lib/hiveHowto.ts`

## The fun

Seven letters as a flower, tapping out words as little note runs, and the burst when a word uses all seven.

## Why people stop

A new board every time means there's never a reason to come back to *this* board. Players of this genre expect one board a day that they chip away at, and Hive doesn't have one.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| hive-1 | Daily hive | habit | 📝 | |
| hive-2 | Word of the day | reveal | 💡 | |
| hive-3 | Every word on Hard badge | goal | 💡 | |
| hive-4 | Meaning hint | reveal | 💡 | |

Shared systems that matter most here: G2, G3.

---

## hive-1 · Daily hive

**Status:** 📝 · **Pull:** habit

**What the player sees.** A **Daily** choice in the level bar (and the Hive banner on Home says "Today's hive: Sharp, 21 / 30"). The same seven letters for everyone, all day. Words found are saved, so the player can leave and come back at lunch to push from Sharp to Every word. The next day, the Daily screen first shows **yesterday's** board with every everyday word, grouped by ending, yours in colour, and yesterday's seven-letter word revealed. A Share button copies "Hive #142 · Sharp · 24 / 30 · 1 seven".

**Why it hooks.** Coming back to the same board through the day is the habit loop of this genre, and the reveal of yesterday's words pulls the player back the next morning.

**Rules (proposed):**
- Board: `generate(dict, 'Medium', seeded(hashSeed(`hive:${dayKey()}`)))`. Ignore `avoid` for the daily.
- Found words and stage saved per day in `mathme:hive-daily` as `{ [dayKey]: string[] }`, pruned to 3 days.
- Stars and XP: paid once per day, at the moment a new stage is reached for the first time (Halfway, Sharp, Every word), using `starsFor`/`xpFor` so the totals match a normal board. *Proposed.*
- Sessions: record one session the first time the day's board reaches Halfway (it counts toward the daily goal); later stages update XP only. *Proposed.*
- Hints work as now and cap the day's stars at 2.

**Fairness.** The board is fair by construction already (`generate` starts from an everyday word with seven different letters, and the solver lists every word). Seeding changes nothing about that.

**Where it goes.**
- `src/lib/hive.ts`: `dailyBoard(dict, day)`; `src/lib/hiveDaily.ts` (new): load, save and prune the day's words, and `stageRewards(before, after)` deciding what to pay when a stage is first reached. Thresholds updated.
- `src/pages/Hive.tsx`: Daily in the level bar; on open, if yesterday has an entry, show its reveal first (it's the existing end screen, fed yesterday's board).
- Home banner subtitle for Hive when today's board is started.

**Tests.** Same day gives the same board; one fixed date's letters locked in (so a word-list change that moves dailies is noticed); found words round-trip and prune; each stage pays exactly once per day; yesterday's board rebuilds identically from its date.

**Caution.** Changing the word lists changes past dailies, so yesterday's reveal could differ from what the player saw. Store yesterday's letters with the found words so the reveal is rebuilt from the saved letters, not the seed.

**Done when.** Leaving and returning keeps words; tomorrow's open shows yesterday's reveal once; Share copies a line with no words in it.

**Open questions.** Medium for the daily, or the player's last level? Pay XP per stage or once at the end of the day?

---

## hive-2 · Word of the day

**Status:** 💡 · **Pull:** reveal

Each daily board marks one everyday word (not the seven) as the word of the day; finding it gets its own small celebration and a "Nice find!" with the word's meaning, once meanings exist (`G11`); before then, without one. Picked by the seed from the board's everyday list, preferring 6+ letters.

## hive-3 · Every word on Hard badge

**Status:** 💡 · **Pull:** goal

A badge for finding every everyday word on a Hard board without a hint. Part of G3's Gold for Hive.

## hive-4 · Meaning hint

**Status:** 💡 · **Pull:** reveal

**What the player sees.** A new middle step on the hint ladder: "A 5-letter word meaning *a flexible container*." Today's three steps are words left by length, then by first two letters, then half of one word (which caps the stars at 2). The meaning step tells you where to look and what to think about without spelling anything.

**Why it hooks.** It's the "where to look" step principle 4 asks for, and it's a little riddle to solve rather than a giveaway. The meaning of a word you then find also sticks better.

**Rules (proposed).** The meaning step sits between today's hint 2 and hint 3, picks a word left that has a meaning (shortest, then A–Z, as hint 3 does), and doesn't cap stars. If no word left has a meaning, the step is skipped. A form (BAGS) is never picked, only words whose meaning is their own (Hive has no S, so few forms show up anyway).

**Fairness.** Hints don't change the board; the solver's word list is unchanged. The meaning must not contain the word itself or its base (a test checks every board's hint).

**Approach.** `meaningHint(board, found, defs)` in `src/lib/hive.ts` next to the three hints; the page loads `defs` alongside the word lists. Needs `G11`.

**Open questions.** Does the meaning step cap stars (at 3 or 2)? Replace hint 2, or add a fourth step?

---

## Log

- 2026-12-20 · `claude/nice-pascal-42gwzc` · Added hive-4 (meaning hint); hive-2 can now show a meaning once `G11` lands.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
