# Shared systems

Built once, used by every game. Each game's file says which of these matter most for it. Same workflow and status keys as the [README](README.md).

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| F1 | Honest level-up line | (fix) | ✅ | #121 |
| M1 | Event counts | (measurement) | 📝 | |
| G1 | Retry for ★★★ | near miss | ✅ | #138 |
| G2 | Daily board | habit | ✅ | |
| G3 | Mastery medals | collection, goals | 📝 | |
| G4 | Auto ladder | flow | 📝 | |
| G5 | Two results, with ghosts | personal best | 💡 | |
| G6 | A Home about the player | return | 💡 | |
| G7 | Proof Book | collection, reveal | 💡 | |
| G8 | Gems worth spending | collection | 💡 | |
| G9 | "If you liked this, try that" | discovery | 💡 | |
| G10 | Gentle streaks | habit without anxiety | 💡 | |
| G11 | Word meanings (groundwork) | reveal | ✅ | #112 |
| G12 | Word card | reveal, collection | ✅ | #113 |
| G13 | Find a game (the toy box) | discovery | ✅ | #143 |

---

## F1 · Honest level-up line

**Status:** ✅ #121 (`TITLE_LINES` and `titleLine` in `src/lib/game.ts`)

`LevelUp` in `src/components/Celebrate.tsx` says **"Your brain just got an upgrade."** That's the kind of claim principle 10 rules out. Replace it with something true about the game, for example the meaning of the new title: "Planner: you think several moves ahead." A title → line table can live next to `TITLES` in `src/lib/game.ts`, one short line per title, with a test that every title has one.

**Done when:** the line is gone, every title has an honest line, `npm test` and `npm run build` pass.

---

## M1 · Event counts

**Status:** 📝 · **Needs the user's OK before building** (it adds a dependency and sends data off the device, even if anonymous).

**Why.** "People are liking some games" is the only signal today. Without counts, the order in the README is a guess.

**Events** (counts only, never boards, words typed, names or anything personal):

| Event | Props | Answers |
|---|---|---|
| `board_start` | `mode`, `level` | How often each game is opened and played |
| `board_solve` | `mode`, `level`, `stars`, `atPar` | **Solve rate** per level. Target 70–80% (`CLAUDE.md`); much lower means the default level is too hard |
| `board_quit` | `mode`, `level`, `moves` | Where people give up |
| `results_next` / `results_home` / `results_retry` | `mode` | The **"one more" rate**: the single best measure of a hook |
| `hint_used` | `mode`, `step` | Whether hints are where people get stuck |
| `app_open` | `daysSinceFirst` (bucketed: 0, 1, 2–7, 8–30, 30+) | Day-1 and day-7 return |

**Approach.** Vercel Web Analytics custom events (`@vercel/analytics`, `track()`) need no cookies or accounts, but only work on the Vercel deploy, not GitHub Pages. Put one `track(event, props)` wrapper in `src/lib/telemetry.ts` that does nothing when analytics isn't available, so pages never import the vendor directly. Store `firstSeen` (a day key) in `localStorage` for `daysSinceFirst`. Add one honest line to the Stats page saying what's counted, with an off switch saved in `Data`.

**Fallback if the user says no to sending anything:** keep the same counts locally and show them on the Stats page; testers can export them with the existing backup export.

**Open questions.** Vercel Analytics, something else, or local only? An off switch, or opt-in?

---

## G1 · Retry for ★★★

**Status:** ✅ (Ladder has its own version, `ladder-7`: the better try is kept for the relay and a retry records no extra game) · **Pull:** near miss

**What the player sees.** After a solve over par, the results headline is the near miss: **"1 move off par!"** with "You took 8. Par is 7." beneath, and two buttons: **Retry this board** and **Next board**. At par, nothing changes. Beating par on a retry gets a bigger party than a first solve ("Nailed it!", `party` mood, a stronger confetti `blast`).

**Rules** (agreed with the user, 2026-12-23):
- A retry restarts the same board from its start state. Hints count for that attempt only, so a clean retry can still earn 3 stars.
- Once the player has seen the whole solution, a retry gives 2 stars at most (Curtain's rule, now shared). Curtain, Ladder and Gate Runner used to show the solution on the results screen, so there it now waits behind a tap that says what it costs. So does Traffic's par route (`traffic-3`).
- Retry is offered only while it could earn more stars.
- XP: a retry pays only what it adds to what the board has already paid, with no finishing bonus.
- A retry doesn't count toward the daily goal, the par rate, the par badges, Gate Runner's streak and fastest par, a Ladder relay (it keeps each leg's first try) or the Dollar Game's climb.

**Applies to:** Pour, Glow, Roll, Pancakes, Robots, Dollar, Wrap, Gears, Traffic (One lot and Park it), Chaser, Past Me, Achoo, Curtain, Ladder (each leg) and Gate Runner. Slide joins once it has par (`slide-2`).

**Left out.** **Code** gets the near-miss headline but no Retry: its results screen names the secret code, so a retry would be 3 free stars. Rush hour, the Café and Golf are runs with their own rules.

**Where it lives.** `nearMiss`, `retryXp` and `parVerdict` in `src/lib/puzzle.ts`; `paid` in `completeOther` (`src/lib/play.ts`) marks a retry, saved as `retry` on the `Session`; `playedOn` in `src/lib/storage.ts` counts games toward the goal; `useRetry`, `parResult` and `PiWay` (the solution behind a tap) in `src/components/PuzzleKit.tsx`; `onRetry` and `nailed` on `Celebrate`. A new puzzle with par needs `useRetry(board, restart)`, `paid: retry.paid` and `{...parResult(...)}`.

**Done when.**
- [x] Every listed game shows the near-miss headline and Retry (Code: the headline only).
- [x] Retries never inflate XP or the par rate.
- [x] README has a "Retry for ★★★" row.

---

## G2 · Daily board

**Status:** ✅ (`src/lib/dailyPuzzle.ts`, `src/lib/sharedBoard.ts`) · **Pull:** habit

**What the player sees.** A **Daily Puzzle** card at the very top of Home: today's game (rotating), its little picture, and a row of the last 7 days as dots (filled for a solve, gold for 3 stars). One tap plays it. After the solve, a **Share** button copies a line that gives nothing away:

> MathMe #142 · Loop · ★★★ · 3:41

Inside each game, a **Daily** entry in the level bar plays that game's own daily board (for games that want one, like Hive, see `hive-1`).

**Rules (built this way, except where the Log says):**
- Seed: `hashSeed(`${mode}:${dayKey()}`)` with `seeded()` from `src/lib/rng.ts`, so every player gets the same board with no server.
- Rotation for the Home card by weekday: Mon Pour, Tue Loop, Wed Code, Thu Wrap, Fri Liars, Sat Mines, Sun a harder board (the "Weekly Hard", Phase 6 in ROADMAP). Rotate only games with exact par or exact scoring.
- Level: Medium (Hard on Sunday). The daily board ignores the auto ladder.
- Number: days since a fixed launch date (`#142`).
- One scored attempt: the first solve sets the day's result; replays allowed but don't change it (the share line says what you did first).
- A daily solve counts as a game toward the daily goal and keeps its own **daily streak**.

**Where it goes.**
- Daily Mix's set comes from `dailySet` in `src/pages/Daily.tsx` (tested in `src/lib/daily.test.ts`); leave it alone. Add `dailyPuzzle(day)` → `{ mode, level, seed, number }` and `shareLine(result)` in a new `src/lib/dailyPuzzle.ts`, tested.
- Store results in their own key, `mathme:daily-puzzle`, as `{ [dayKey]: { mode, stars, moves, ms } }`, pruned to 60 days.
- Each game's generator already takes an `rng`; pass `seeded(seed)`.

**Tests.** Same date gives the same mode, level and seed; a year of dates follows the rotation; `shareLine` never contains the board; and, for each game in the rotation, the board for one fixed date is locked in, so a generator change that alters past dailies shows up as a failing test on purpose.

**Caution.** Changing a generator or word list changes past and future daily boards. That's acceptable but should be deliberate: the locked-in test makes it visible.

**Log**
- 2026-12-25: Built as a tear-off calendar page (the approved direction A), with challenge links added: any finished daily or challenge gives a link, `/c/<game>-<text>`, that holds the board itself and the sender's stars, so it survives a change to a generator. Boards from links are checked before play.
  - Results are saved inside the main record (`dailyPuzzle` in `Data`), not in their own key, so a backup keeps them.
  - Liars has no Medium, so Friday is its Easy 4×4. Sundays go through the six games in turn.
  - Not built: a **Daily** entry in each game's own level bar, and a separate daily streak (the card shows the last 7 days instead).
  - Pour showed its par number on boards that can be done and "?" on ones that can't, which answered "Can it be done?" for free. Par now waits for the end, a wrong claim or a retry on levels with impossible boards.

---

## G3 · Mastery medals

**Status:** 📝 · **Pull:** collection, goals

**What the player sees.** Every game has four medals: **Bronze, Silver, Gold** and **Proof** (where the game has "Can't be done" or a proof replay). Their progress is a ring on the game's Home banner and a strip at the top of its page ("Silver: 6 / 10 at par on Medium"). Earning one plays a badge moment on the results screen. Gold unlocks something you can show (a golden board theme, see G8).

**Rules.** One table per game, all skill-based (principle 3). Examples:

| Game | Bronze | Silver | Gold | Proof |
|---|---|---|---|---|
| Pour | Solve 5 boards | 10 at par on Medium | 3★ on 10 different Hard boards (the existing *Full Marks*) | 5 correct "Can't be done" |
| Mines | Clear 5 | 10 with no pops on Medium | 10 Hard, no pops, no lucky guess | Replay the proof on 5 Hard boards |
| Nim | Win 5 | Win 5 on Hard | Beat Hard Pi unaided 5 in a row | Win a tricky start by letting Pi go first |

Each game file can propose its own table; numbers are *proposed* until the user agrees.

**Where it goes.**
- `src/lib/mastery.ts`: a table `MEDALS[mode]` of `{ id, tier, label, progress(d: Data) → { have, need } }`, and `medalsOf(d, mode)`.
- **Important:** `sessions` is capped at `MAX_SESSIONS` (1000) in `src/lib/storage.ts`, so old sessions drop off. A medal must be stored once earned (reuse `d.badges`, keyed `medal:<mode>:<tier>`), and running counts that must survive should live in `d.best` keys, not be recounted from sessions.
- Award through `award()` in `src/lib/game.ts` so medals reuse the badge flow and the results screen.
- Existing puzzle badges (*Measured*, *Full Marks*, *Outplayed*, *Pigeonhole*...) map onto medals where they fit; don't award both for the same thing.

**Tests.** Each medal's progress against hand-built `Data`; a medal stays earned after its sessions roll off the 1000 cap; no medal can be earned by a helped or retried solve where the rule says unaided.

**Open questions.** The numbers for every game; whether medals replace or sit next to existing badges.

---

## G4 · Auto ladder

**Status:** 📝 · **Pull:** flow (staying at the 70–80% edge)

**What the player sees.** A level bar with **Auto** as the default (the old levels stay for people who want them). Results say where the next board goes: "Next board: harder ↑" / "same" / "easier ↓", with a rung meter (pips) as in the Dollar Game.

**Rules.** The Dollar Game's rule: climb a rung after a solve at par with no help, hold after 2 stars, drop after 1 star or a capped solve (`nextRung` in `src/lib/dollar.ts`). Each game maps a rung to generator settings (a par range, a board size, a twist).

**Where it goes.**
- Move the climb rule into `src/lib/puzzle.ts` as a generic `nextRung(rung, stars, capped, rungs)`; Dollar keeps its behaviour and its tests still pass (`/change-math` is not needed if numbers don't change).
- Each game adds a `RUNGS` table next to its `LEVELS`. Start with games whose generators already take a par range: Pour, Roll, Pancakes, Robots, Wrap, Code, Curtain.
- Save the rung per game and level, as Dollar does (`mathme:dollar:rung:<level>` through `loadPref` in `src/pages/Dollar.tsx`).

**Tests.** The generic rule matches Dollar's existing tests; each game's rungs never get easier going up (par ranges, sizes); a run of perfect solves reaches the top and a run of 1-star solves reaches the bottom.

**Open questions.** Is Auto the default for new players, or only after the Learn level?

---

## G5 · Two results, with ghosts

**Status:** 💡 · **Pull:** personal best

ROADMAP Phase 2 already plans this: save **moves against par and time**, each with a best per level, and show a ghost (where you were at this point in your best) during play. "New best time!" happens far more often than "new par", so a mastered game still gives small wins. Matters most for games without par (Untangle, Loop, Liars, Mines, Dots, Fill-in). Sprint's ghost (`mathme:sprint-ghost`) is the model.

**Approach.** Generic best helpers in `src/lib/puzzle.ts` (`bestKey(mode, level, kind)`), a small `Ghost` component for a thin progress line. Store ghost traces in their own key, one per game and level, pruned.

---

## G6 · A Home about the player

**Status:** 💡 · **Pull:** return

Above the list on `src/pages/Home.tsx`:

- **Continue:** the last game played, with its level or rung. One tap back in.
- **Daily Puzzle** (G2).
- **Today's three:** one game you play often, one you haven't played in a while, one you've never tried, seeded by the day so it's stable for the day.

On every banner: the G3 medal ring and a best where there is one. Later, group the 20 puzzles by idea (Logic, Planning, Strategy vs Pi, Memory, Space) as a first step to ROADMAP Phase 6's regions.

**Approach.** `src/lib/home.ts` with `continueGame(d)` and `todaysThree(d, day)`, tested; the page stays thin. Keep the newcomer path exactly as now (the Start here card wins over everything for a first visit).

---

## G7 · Proof Book

**Status:** 💡 · **Pull:** collection, reveal

MathMe's best moments are its "why" reveals (Pour's gcd ladder, Roll's chessboard, Wrap's loops, Untangle's line count, Pancakes' gaps, Dots' pigeonhole, Mines' proof replay, Loop's crossing ray). Each plays once and is gone. Collect them: the first time a player sees a reveal, a **card** goes into a Proof Book (`/proofs`, linked from Trophies), in sets by idea:

| Set | Cards from |
|---|---|
| Parity | Roll, Wrap, Glow (if `glow-3` ships), Sum Trail? |
| Divisibility | Pour (two jugs, Trio) |
| Counting | Balance, Untangle, Pancakes, Code |
| XOR | Nim, Dots |
| Logic | Mines, Liars, Loop |
| Conservation | Dollar |

Empty slots show the game and a "?", so the player knows where to look. Each card replays the reveal (v1: using the game's How to play pieces with a fixed board; later: the player's own board, saved as a tag).

**Approach.** `src/lib/proofs.ts`: a registry `{ id, set, mode, title, line }` and `seeProof(id)` that pages call when their reveal plays; stored in `Data` (a new `proofs: string[]` field, which `load()` fills in for old saves via `{ ...empty(), ...parsed }`). Needs `/prototype-mode` for the book's look.

---

## G8 · Gems worth spending

**Status:** 💡 · **Pull:** collection

Gems only buy streak freezes today, so they stop meaning anything. Add a shop of looks that don't change play: **Pi's wardrobe** (hats, glasses, scarves; Pi already wears a crown in Nim) and **board themes** per game (night candy, chalk, paper). Some items are **skill-only**: a game's Gold medal (G3) unlocks its golden theme, which can't be bought.

**Rules.** Every theme passes light and dark and `text-deep` contrast (principle 9). Prices in gems (*proposed*: 100–400). Nothing random to buy.

**Approach.** `src/lib/shop.ts` (items, prices, `owned`, `equipped`), new `Data` fields, a shop section on Trophies next to the freeze shop. Mascot accessories are SVG layers in `Mascot.tsx`. Prototype the looks in the lab.

---

## G9 · "If you liked this, try that"

**Status:** 💡 · **Pull:** discovery

One small card on results suggesting a game with the same idea underneath: Nim → Dots (XOR), Pour → Make 24, Wrap → Slide, Mines → Liars → Loop, Curtain → Pattern. Only for games not played in the last week; never a modal. A table in `src/components/games.ts`.

---

## G10 · Gentle streaks

**Status:** 💡 · **Pull:** habit without anxiety

As ROADMAP Phase 4 suggests: a week is kept at **5 of 7 days**, and the daily-puzzle streak (G2) counts separately. Changes `streak()` in `src/lib/storage.ts`, so use `/change-math` and update its tests.

---

## G11 · Word meanings (groundwork)

**Status:** ✅ (PR #112) · **Pull:** reveal (for the word games)

**What the player sees.** Nothing yet on its own. This is the data and the lookup the word-game items below stand on: `G12` (the word card), `ladder-5`, `hive-4`, `groups-1` and `fillin-4`.

**Why it hooks.** A word game ends on a list of words. A meaning turns that list into something to read, and the relations behind meanings (opposites, "is a kind of") give the code new rules it can check.

**Rules.**
- Two bundled files of short meanings, built by `npm run defs` (`scripts/build-defs.mjs`) from Princeton WordNet 3.1 (the `wordnet-db` dev dependency; its notice ships as `src/data/DEFS-LICENSE.txt`). No backend, no network during play. `src/data/defs.json` holds the everyday words (about 100 KB gzipped) and `defs-rare.json` every other playable word (about 340 KB), each loaded as its own chunk only when a game asks for it.
- Every playable word (both lists, 3 to 15 letters) gets a meaning when WordNet has one: the most-used sense (by WordNet's tagged counts), first clause only. A plural or other form points to its base word (BAGS → BAG), by regular endings and a small hand table of irregular ones (RAN → RUN, FEET → FOOT).
- A hand-written file of plainer meanings (`scripts/defs-plain.json`) replaces WordNet's where it reads badly for a child (COLD's is "having a low or inadequate temperature or feeling a sensation of coldness or having been made cold by e.g. ice or refrigeration").
- A sense whose meaning marks it as crude, sexual or a slur (a short list of gloss words in the build script) is skipped for the next sense, and so is a sense that is a name (PARKS as Rosa Parks). A form never points to a word on the shared blocklist (`scripts/blocklist.mjs`, moved out of `build-words.mjs` so both builds use it). Not the whole blocklist on glosses: WordNet uses the donkey's ASS and genus HOMO innocently.
- When a word's own senses were never seen in WordNet's tagged texts and it is a plural or -ED/-ING form of a word with a meaning, it points to that word (BONES is "more than one bone", not WordNet's rare percussion instrument).
- Words WordNet doesn't have (THE, YOU, AND) simply have none: every game must cope with "no meaning".

**Fairness.** Changes no board, par or score. Meanings are read-only extras.

**Where it goes.** `scripts/build-defs.mjs`, `scripts/blocklist.mjs` (moved out of `build-words.mjs`), `scripts/defs-plain.json`, `scripts/defs-forms.json`, `src/data/defs.json` and `defs-rare.json`, `src/lib/defs.ts` (`parseDefs`, `loadDefs({ rare })`, `meaning(word)`), tests in `src/lib/defs.test.ts`, coverage threshold in `vite.config.ts`.

**Tests.** Every pointer leads to a real meaning (no chains, no loops); every meaning is short, plain text with no blocked word; coverage of everyday words stays above a floor; plain meanings win over WordNet's; forms resolve to the right base word; a few known words are locked in so a rebuild that changes them is noticed.

**Done when.**
- [x] `npm run defs` rebuilds the files from scratch, and the files are checked in.
- [x] `src/lib/defs.ts` and its tests are in, at 100% coverage.
- [x] `npm test` and `npm run build` pass; README credits WordNet.

---

## G12 · Word card

**Status:** ✅ (PR #113; the user picked the Flip look for every word game) · **Pull:** reveal, collection

**What the player sees.** On the end screen of any word game (Ladder, Hive, Trace, Fill-in, Word square, Pi cheats, Cipher, Groups), tap a word and it flips over, like a card, to show its meaning, its kind (thing, doing word, describing word) and, for a form, its base word ("BAGS · more than one BAG"). Later, a **word book** on Stats: every word you've found or climbed through, with its meaning, a collection that only grows. This is Ladder's `ladder-4` word count with something to read.

**Why it hooks.** The solve already ends on a list of words; a meaning is a small reveal per word, and a growing word book is a collection earned only by playing.

**Fairness.** Read-only; changes no board or score. Never shown during play, so it can't hint (principle 6 and hints stay separate).

**Approach.** One shared component (`src/components/WordCard.tsx`) fed by `meaning()` from `G11`; each game's end screen passes its words. A new look and motion, so it goes through the lab first (`/lab/wordcard`). The word book is a bounded set of words in storage (shape to be decided with `ladder-4`).

**Approved design** (2026-12-21; the user picked direction A, Flip, for all word games, from `/lab/wordcard`):
- **Where:** the end screen of every word game: Hive, Trace, Ladder, Fill-in, Word square, Pi cheats, Cipher and Groups. Never during play.
- **Look:** tap a word chip and it turns over (a spring, `rotateX` from the top, about 0.3 s) into a card in the chip's own candy colour, right under the chip's row: the word in Fredoka, a tag with its kind (thing, doing word, describing word, how or when), the meaning in Nunito, `text-deep` on the candy face in both themes. One card open at a time; tapping another word swaps it, tapping the same word or the ✕ closes it.
- **Forms:** a form shows "a form of LEND" as a tag; tapping it turns the card to the base word's meaning, with "back to LENT".
- **Missed words** (the faded chips) open too: learning a missed word is part of the reward (proposed in the lab; the user didn't object).
- **No meaning:** "No meaning in Pi's word book yet." (proposed in the lab).
- **Reduced motion:** the flip becomes a fade.
- **Sounds:** `sfx.cardOpen` (a sine swish E5→E6 over 0.08 s, then a soft triangle tick at G6) on opening or turning; `sfx.cardClose` (the swish falling) on closing. A light `buzz(15)` on opening.
- **Data:** 160 plain meanings written by hand so far (`scripts/defs-plain.json`), aimed at the wrong-sense and textbook-style ones the lab showed (PLANT, PLATE, LEND, PLANET, ACE, LID, PEDAL). About one everyday meaning in six still reads oddly; `npm run defs` lists candidates.
- **Word book:** not part of this item; it stays with `ladder-4`.

---

## G13 · Find a game (the toy box)

**Status:** ✅ #143 · **Pull:** discovery

**What the player sees.** A **Find a game** pill on Home opens a box with every game in it as a little character. Type a name, a way to play or a topic; the rest drop out and the matches cheer and line up, best first.

**Approved design** (2026-12-24; the user picked Toy box over Bar and Thumb from `/lab/game-search`, and asked for the faces not to be all the same):
- **Characters:** a body (8), something on the head (16), eyes (12) and a mouth (9) picked by hand per game in `src/lib/pals.ts`, drawn in `src/components/Pal.tsx`, with the game's icon on a badge. A test keeps every face different. A new game gets a dealt face until someone picks one.
- **Motion:** idle characters blink, glance or dance one at a time; found ones do their own cheer; the others look startled and fall. With reduced motion they fade and swap places.
- **Sounds:** `fall` when the others drop, `plink` when the best match changes, `retract` when there is none.

**Adding a game:** nothing is required. Optionally add words people would type to `EXTRA` in `src/lib/search.ts` and a character to `CAST` in `src/lib/pals.ts`.

---

## Log

- 2026-12-24 · #143 · G13 built: the toy box, its 59 characters and the matching. Lab prototype removed.
- 2026-12-23 · #138 · G1 built in 14 games. The user settled XP (only the improvement), the daily goal (doesn't count) and hints (a fresh start). Code left out of Retry because its results reveal the secret; solutions in Curtain, Ladder and Gate Runner moved behind a tap.
- 2026-12-21 · #121 · F1 built: the level-up card shows a line for the new title ("You think several moves ahead."), tested so every title has one and none claims a brain upgrade.
- 2026-12-21 · #113 · G12 built: `WordShelf` and the card in all eight word games' end screens, `sfx.cardOpen`/`cardClose`, `loadMeaning` and `wordsIn` in `defs.ts`, 112 more plain meanings. Lab prototype removed.
- 2026-12-21 · `claude/nice-pascal-42gwzc` · The user picked A Flip for every word game; approved design written above. Building.
- 2026-12-21 · `claude/nice-pascal-42gwzc` · G12 claimed; three looks in the lab at /lab/wordcard (A Flip, B Pi explains, C Deck) on a fake Hive end screen with today's real meanings; waiting for the user's pick.
- 2026-12-20 · #112 · G11 built: 28,293 of 30,730 playable words and 6,191 of 6,278 everyday words have a meaning; 48 plain meanings and about 170 irregular forms by hand. No game shows them yet (that's G12 and the per-game items).
- 2026-12-20 · `claude/nice-pascal-42gwzc` · Added G11 (word meanings groundwork, claimed) and G12 (word card). Checked against today's lists: WordNet has a meaning for 4,767 of the 6,278 everyday words directly and 6,049 (96%) once forms point to their base words; the everyday file is about 128 KB gzipped.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
