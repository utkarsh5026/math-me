# Hooks: making every game hard to put down

A living backlog of ideas that make MathMe's games more fun and more "one more board", game by game, written so any agent (or person) can pick an item up, build it, and add new ideas. Started December 2026.

**Start here if you're an agent:** read this page, then `CLAUDE.md`, then the file for the game you're working on. Every idea here must still pass `CLAUDE.md`; if a hook and `CLAUDE.md` disagree, `CLAUDE.md` wins and the hook gets rewritten.

This folder is about **what happens next** in a game. How a game **looks and feels** while it happens (3D, weight, characters, big moments) is planned in [`docs/feel/`](../feel/README.md), which names the hook that goes well with each game.

---

## Why this exists

MathMe is strong *inside* a board (springs, sounds, Pi, characters, fair boards) and weak *between* boards and *between days*:

| Timescale | Question | State in Dec 2026 |
|---|---|---|
| The move (seconds) | "Did that feel good?" | Strong |
| The board and session (minutes) | "One more?" | Partly there: "Next board" everywhere, but no near-miss pull and no journey inside a game |
| The day and week | "Why come back tomorrow?" | Better since the Daily Puzzle (`G2`): a shared board each day and challenge links, on top of a streak, a chest of random gems and one Daily Mix |

Two layers fix that:

1. **Shared systems** ([`shared.md`](shared.md)): built once, every game benefits (retry for ★★★, daily boards, mastery medals, auto ladder, two results, a Home about the player, a Proof Book, gems worth spending, measurement).
2. **A hook of its own for each game** (the per-game files below): one idea only that game can do, plus smaller ones.

There's no playtest data in the repo. "Why people stop" in each file is read from the design; replace it with real findings when there are some (see `M1` in [`shared.md`](shared.md)).

## What "addictive" means here

The pull of **mastery and curiosity**, never fear of loss.

- **Yes:** near misses against par, personal bests, things to collect that are earned by skill, a fresh shared board each day, difficulty that follows you, new rules that unlock, characters you get attached to, a reveal you want to see.
- **No:** rewards that stand in for skill (random drops beyond the existing daily chest), countdowns in puzzle modes (opt-in timed variants only), harsh streak loss, nagging, anything that interrupts a board (principle 6), claims about brains or IQ (principle 10).

Test for any hook: **does the player want the next board because they want to get better or see what's next, or because they're afraid of losing something?** Only build the first kind.

---

## Index

**Shared:** [`shared.md`](shared.md)

**Puzzles:** [Pour](pour.md) · [Glow](glow.md) · [Slide](slide.md) · [Sum Trail](sumtrail.md) · [Make 24](target.md) · [Nim](nim.md) · [Hex](hex.md) · [Balance](balance.md) · [Dots](dots.md) · [Roll](roll.md) · [Pancakes](pancakes.md) · [Robots](robots.md) · [Dollar Game](dollar.md) · [Code](code.md) · [Wrap](wrap.md) · [Mines](mines.md) · [Liars](liars.md) · [Loop](loop.md) · [Bridges](bridges.md) · [Curtain](curtain.md) · [Pattern](pattern.md) · [Untangle](untangle.md) · [Fold](fold.md) · [Traffic](traffic.md) · [Gears](gears.md) · [Chaser](chaser.md) · [One Lie](onelie.md)

**Words:** [Ladder](ladder.md) · [Hive](hive.md) · [Trace](trace.md) · [Fill-in](fillin.md) · [Groups](groups.md)

**Training:** [Sprint](sprint.md) · [Survival](survival.md) · [Adaptive](zen.md) · [Daily Mix](daily.md) · [Pop](pop.md) · [Gate Runner](gates.md) · [Checkout](checkout.md) · [Shopkeeper](shopkeeper.md) · [Boss Battle](boss.md) · [Bigger?](compare.md) · [Digit span](memory.md) · [Tricks](tricks.md) · [Review](review.md)

A new game gets a new file (copy [`_template.md`](_template.md)) and a link here.

## Suggested order

Picked for fun added per unit of work. Each row links to the item's spec.

| # | Item | Why now |
|---|---|---|
| 1 | [`M1` event counts](shared.md#m1--event-counts) | So we can tell which of the rest worked |
| 2 | [`F1` honest level-up line](shared.md#f1--honest-level-up-line) | Breaks principle 10 today; one line |
| 3 | [`G1` Retry for ★★★](shared.md#g1--retry-for-) | The strongest pull, nearly free |
| 4 | [`mines-1` Sweep Run](mines.md#mines-1--sweep-run) | Run structure, all skill, parts exist |
| 5 | [`hive-1` Daily hive](hive.md#hive-1--daily-hive) | The proven habit in this genre |
| 6 | [`G2` Daily board](shared.md#g2--daily-board) | ✅ Built: the return-visit hook the app lacked |
| 7 | [`untangle-1` Untangle into a picture](untangle.md#untangle-1--untangle-into-a-picture) | The board maker already starts from a drawing |
| 8 | [`balance-1` How far can you push it?](balance.md#balance-1--how-far-can-you-push-it) | The solver already knows the limits |
| 9 | [`target-1` Hand album](target.md#target-1--hand-album) | Small; fixes Make 24's weakest-in-app loop |
| 10 | [`nim-1` Pi's rule book](nim.md#nim-1--pis-rule-book) | Brings back the "aha" after XOR is learned |
| 11 | [`pour-1` Pi's Café](pour.md#pour-1--pis-café) | Deeper planning in the model puzzle |
| 12 | [`glow-1` Pictures](glow.md#glow-1--pictures) | Gives par a visible reward |
| 13 | [`G3` Mastery medals](shared.md#g3--mastery-medals) | Gives every game a badge and a goal |
| 14 | [`G4` Auto ladder](shared.md#g4--auto-ladder) | Keeps everyone at the 70–80% edge |

Re-order freely once `M1` gives real numbers; note why in the log at the bottom.

---

## How to work an item

1. **Claim it.** In the game's file, set the item's status to 🔨 and put your branch name in the Branch column, in its own small commit, so others can see it's taken. If an item is 🔨 with a branch that has had no commits for two weeks, it's free again; note that in the log.
2. **Spec first if needed.** Items marked 💡 have an idea and an approach, not a full spec. Write the spec in the file (use the sections in [`_template.md`](_template.md)) before building, and set it to 📝. If the spec needs a decision the user should make (a rule, a reward size), ask; don't invent it (as every `.claude/commands/` file says).
3. **Look before building.** Anything with a new look, motion or sound goes through `/prototype-mode` first and waits for approval (`CLAUDE.md`, "src/lab"). Set status to 🧪 while it's in the lab.
4. **Build it the house way.** Logic in `src/lib/` with no UI, tested against brute force or an independent check (principle 11), added to the coverage `thresholds` in `vite.config.ts` if it's a new module. Page code stays thin. Changing an existing rule: `/change-math`. New tests for an existing module: `/test-math`. A new mode: `/add-mode`.
5. **Finish.** `npm test` and `npm run build` pass. Update `README.md` (it documents every mode and mechanic) and `ROADMAP.md` if the item was planned there. Set status to ✅ with the PR number, and add a line to the game file's Log.
6. **Dropped?** Set ❌ and say why in one line. A dropped idea with a reason saves the next agent from proposing it again.

### Status keys

💡 idea (approach only) · 📝 specced (ready to build) · 🧪 in the lab · 🔨 building · ✅ shipped (PR #) · ❌ dropped (reason)

### IDs

`<file>-<n>` for game items (`mines-1`, `pour-3`), `G<n>` for shared systems, `M<n>` for measurement, `F<n>` for small fixes. IDs are never reused, even when an item is dropped. Number new items after the highest one in the file.

## How to add an idea

Add a row to the game's **Items** table and a section under it, using the shape in [`_template.md`](_template.md). The minimum for a 💡 idea is:

- **What the player does / sees**, in two or three sentences.
- **Why it hooks**: which pull it uses (near miss, collection, reveal, unlock, rivalry, run, habit).
- **Fairness**: why it still passes principles 1–3 (where par or proof comes from; why luck can't win).
- **Approach**: which files and functions it touches, as far as you know.

Add the idea to the file of the game it belongs to. An idea that helps every game goes in [`shared.md`](shared.md). Date your Log line.

### Checklist every hook must pass

- [ ] **Fair:** every board is solvable or provably impossible, and the code knows which (principle 1). Par comes from an exact solver (principle 2, 11).
- [ ] **"Can't be done" has a visible proof** (an invariant the player can see). Exhaustive search is not a visible proof.
- [ ] **Skill, not luck:** no reward depends on a random outcome the player can't influence (principle 3).
- [ ] **No countdown** in a puzzle unless it's an opt-in timed variant (principle 2).
- [ ] **No interruption** of a board: no modals, confirms or long transitions mid-play (principle 6).
- [ ] **Newcomer-safe:** the first board of the game is no harder to start than before.
- [ ] **Honest copy:** says what it practises, never that it trains your brain (principle 10).
- [ ] **Juice reused:** `sfx`, `buzz`, `Celebrate`, Pi's moods, not one-off versions (principle 7).
- [ ] **Accessible:** light and dark, touch, mouse and keyboard, reduced motion, sound toggle (principle 9).
- [ ] **Not a copy** of a specific commercial game (`ROADMAP.md`, "Not planned").

## Where things live (for specs)

| Need | Where |
|---|---|
| Seeded randomness | `seeded(seed)`, `hashSeed(str)` in `src/lib/rng.ts` |
| Today's date as a key | `dayKey()`, `dayNumber()` in `src/lib/dates.ts` |
| Saved data | `src/lib/storage.ts` (`Data`: `sessions`, `best`, `badges`, `gems`...). Small feature-specific stores use their own key, as `mathme:sprint-ghost` does; keep them small and prune old days. |
| Finishing a game | `completeOther` / `completeDrill` in `src/lib/play.ts` (records the session, XP, badges) |
| Stars against par, board XP | `starsFor`, `boardXp` in `src/lib/puzzle.ts` |
| Badges | `BADGES` in `src/lib/game.ts` |
| Results screen | `Celebrate` in `src/components/Celebrate.tsx` |
| Level picker, "Can't be done", hold-for-hint | `src/components/PuzzleKit.tsx` |
| The adaptive ladder model | `LADDER`, `nextRung` in `src/lib/dollar.ts` |
| Home | `src/pages/Home.tsx`, game list in `src/components/games.ts` |
| Per-puzzle stats | `src/lib/puzzleStats.ts` |

---

## Log

Newest first. One line per change to this folder: date, who/branch, what.

- 2026-12-28 · #160 · Roll's new look built (see [`docs/feel`](../feel/games-1-rebuild.md#roll)); roll-5 (More dice and trays) added from what stayed in the lab. Suggested order unchanged.
- 2026-12-28 · `claude/feel-roadmap` · Pointer to `docs/feel/`, the plan for every game's look and feel. No item or order changed here.
- 2026-12-28 · #158 · chaser-4 (New monsters: Gobb, Gumbo, Boing, Floss) picked and built, on a trail; chaser-5 (Two at once) added as an idea. Suggested order unchanged.
- 2026-12-27 · #155 · chaser-1 (Big Pi) picked and built; chaser-2 and chaser-3 kept as ideas. Suggested order unchanged.
- 2026-12-27 · `claude/chaser-alive` · Chaser file created: chaser-1 (Big Pi), chaser-2 (Bouncy) and chaser-3 (Comic), three looks of a livelier Chaser, in the lab. Suggested order unchanged.
- 2026-12-27 · `claude/hex-alive` · Hex file created: hex-1 (Rivals) picked from three lab versions and built (#156); hex-2 (Crossing) and hex-3 (Last Gap) kept as ideas. Suggested order unchanged.
- 2026-12-26 · #154 · pattern-5 (The Band) picked and built; pattern-6 and pattern-7 kept as ideas. Suggested order unchanged.
- 2026-12-26 · `claude/pattern-alive` · Pattern: pattern-5 (The Band), pattern-6 (The River) and pattern-7 (Wings) specced and in the lab. Suggested order unchanged.
- 2026-12-25 · #147 · shop-2 (Open late) respecified and built. Suggested order unchanged.
- 2026-12-25 · #150 · gates-3 (Stampede) specced and built, with gates-1. Suggested order unchanged.
- 2026-12-24 · #144 · Shopkeeper file created: shop-1 (customers with wishes) and shop-8 (more customers and big orders) built, shop-2 to shop-7 added as ideas. Suggested order unchanged.
- 2026-12-24 · #146 · Bridges (Islands) file created with six ideas; bridges-1 (Someone lives here) and bridges-2 (Boards that need a thought) built. Suggested order unchanged.
- 2026-12-23 · #141 · memory-1 (Digit span: Chunks) built.
- 2026-12-23 · #138 · G1 (Retry for ★★★) built. Suggested order unchanged.
- 2026-12-22 · #125 · onelie-1, onelie-2 and onelie-4 built; onelie-3 dropped (one simple rule wins it).
- 2026-12-22 · `claude/youthful-rubin-3vkpe9` · One Lie file created with four 💡 ideas. Suggested order unchanged.
- 2026-12-21 · #121 · untangle-1 (Untangle pictures) and F1 (honest level-up line) built.
- 2026-12-20 · `claude/nice-pascal-42gwzc` · Word meanings: added G11 (groundwork, claimed) and G12 (word card) to shared, ladder-5, hive-4, fillin-4, and a new Groups file with groups-1. Suggested order unchanged.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Folder created from the engagement analysis. Two ideas corrected while writing specs: Checkout's "501 leg" dropped (aiming is exact, so T20 every dart makes it trivial) in favour of `checkout-1` Be the scorer; Balance's impossible steps limited to ones a count proves (13 coins heavy-or-light in 3 weighings is impossible, but 26 ≤ 27, so counting doesn't show it).
