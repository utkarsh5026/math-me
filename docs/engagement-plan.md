# Making MathMe hard to put down

An analysis of every game in MathMe, and what would make each one more fun and harder to stop playing, without breaking the rules in `CLAUDE.md`. Written December 2026 from the code, `README.md` and `ROADMAP.md`. There is no playtest data in the repo, so where the analysis says which games are working, it reads that from their design, not from numbers. Part 5 covers how to measure this.

---

## 1. The diagnosis in one page

A game holds people on three timescales. MathMe is strong on the first, partly there on the second and weak on the third.

| Timescale | The question the player asks | What MathMe has | Grade |
|---|---|---|---|
| **The move** (seconds) | "Did that feel good?" | Springs, sounds, haptics, Pi's 27 moods, characters with faces (owls, robots, villagers, gumdrops), fair boards, instant feedback | **A** |
| **The board and the session** (minutes) | "One more?" | "Next board" on every results screen, stars against par, combos in some modes | **B−** |
| **The day and the week** (return visits) | "Why open the app tomorrow?" | A daily goal of games played, a chest with random gems, a streak, one Daily Mix in Training | **D** |

What's missing between boards and between days:

1. **Nothing shows you how close you came.** "Par was 7, you took 8" is the strongest pull a puzzle game has, but most results screens only offer a *new* board. Curtain's results screen has "Try again" on the same row, and Glow, Pour, Mines and Dollar have some way to restart, but no puzzle leads its results with the near miss and a "Retry for ★★★" button.
2. **No sense of a journey inside a puzzle.** Levels are a picker (Easy / Medium / Hard). Nothing says "you've mastered Easy, Medium is next", and nothing fills up. The Dollar Game's rung ladder is the exception, and it is the best design in the app.
3. **No shared daily board.** There's no reason to open the app on a particular day other than the streak. A daily puzzle is in Phase 4 of the roadmap and should be first.
4. **Rewards don't buy anything you want.** Gems only buy streak freezes. XP only moves a level number. There's nothing to collect, show or customise.
5. **Home is a flat list of about 35 equal banners.** It shows no progress on any of them and has no "continue" or "play this next". For a returning player the first screen says nothing about *their* game.
6. **Only 6 of the 24 puzzles have a badge of their own** (Glow, Pour, Make 24, Slide, Nim, Dots). Sum Trail, Balance, Roll, Pancakes, Robots, Dollar, Code, Wrap, Mines, Liars, Loop, Curtain, Pattern, Untangle and all four word games have none ("Not yet: a badge" appears all over `ROADMAP.md`).

The good news: these are app-wide systems, not 24 separate fixes. Build them once (Part 3) and every game gets them. Part 4 then goes game by game.

---

## 2. What "addictive" should mean here

The aim is the pull of **mastery and curiosity**: "I was one move off par", "I want to see what the Hard twist does", "I almost cracked it before Pi". The principles in `CLAUDE.md` already rule out the cheap kind, and they should keep doing so:

- **Yes:** near misses against par, personal bests, things to collect that you earn by skill, a fresh shared board every day, difficulty that follows you, new rules that unlock, characters you get attached to.
- **No:** random rewards that stand in for skill (the chest is fine because it's earned by playing, but don't grow it into loot boxes), countdown pressure in puzzle modes, punishing a missed day hard (streak anxiety pushes people onto easy games: the roadmap already says so), notifications that nag, interrupting play to ask for anything.

A useful test for every idea below: **does it make the player want to play the next board because they want to get better, or because they're afraid of losing something?** Keep the first kind.

One existing line breaks principle 10: the level-up overlay says **"Your brain just got an upgrade."** (`src/components/Celebrate.tsx`). Replace it with something honest about the game, such as "New title unlocked" or the title's meaning ("Planner: you think several moves ahead").

---

## 3. App-wide systems (build these first)

Ordered by impact per effort. Each one lifts every game at once.

### 3.1 "Retry for ★★★" on every par puzzle (small, highest impact)

On the results screen of every puzzle with par, when the solve was over par, put the **near miss in the headline** and a **Retry this board** button next to "Next board":

> **1 move off par!** You took 8. Par is 7.
> [ Retry this board ]  [ Next board ]

- The board is already in state, so this is a button and a reset, not new logic.
- Keep it fair: a retry shouldn't earn first-try XP twice, but it *should* be able to raise the board's best stars (as Pour already does with "Best stars saved per board").
- When the player hits par on a retry, play a bigger celebration than a normal solve. Coming back to beat a board is the best moment the game can give.
- Applies to: Pour, Glow, Roll, Pancakes, Robots, Dollar, Code, Wrap, Curtain, Ladder, Gate Runner, and Slide once it has par.

### 3.2 A Daily Puzzle at the top of Home (medium)

Already planned (ROADMAP Phase 4). Make it the first thing on Home, above everything else.

- One board a day, seeded by the date, the same for everyone. Rotate through puzzles with exact par (Monday Pour, Tuesday Loop, Wednesday Code...), so every day is a little different and players try puzzles they would skip.
- **A share line** that gives nothing away: "MathMe #142 · Loop · ★★★ · 3:41". Copy to clipboard. No backend needed; this is how puzzle habits spread by word of mouth.
- Count the **daily streak** separately from the "any game" streak, and show the last 7 days as a row of dots on the card.
- Add a **Weekly Hard** board on Sundays (Phase 6 idea) for strong players.

### 3.3 A mastery track for each puzzle (medium)

Give every puzzle a visible journey, shown as a ring or bar on its Home banner and as a strip at the top of its page:

| Medal | Example rule (Pour) | Example rule (Mines) |
|---|---|---|
| Bronze | Solve 5 boards | Clear 5 boards |
| Silver | 10 boards at par on Medium | 10 boards with no pops on Medium |
| Gold | 10 different Hard boards at ★★★ | 10 Hard boards with no pops and no lucky guess |
| Proof | 5 correct "Can't be done" calls | Replay the proof on 5 Hard boards |

- Every medal is skill-based (principle 3) and works off data already recorded in `sessions` (par, stars, proved, helped, tag).
- This is where the missing badges come from: one Gold medal per puzzle gives the 18 puzzles without a badge one each.
- The mastery ring on the Home banner turns the flat list into a map of where you've been.

### 3.4 An adaptive ladder in every puzzle, like the Dollar Game (medium, per puzzle)

The Dollar Game climbs a rung after par with no help, holds after 2 stars and drops after 1. That keeps a player at the 70–80% success edge that `CLAUDE.md` asks for, and the end screen says which way the next board goes. That arrow ("Next board: harder ↑") is a small promise that pulls you into the next board.

- Generalise it into the shared puzzle kit (`src/lib/puzzle.ts`): a rung per level, climbed by the shared star rule.
- Keep the level picker for people who want it, but default to **Auto**.
- This is a first step towards Phase 6's "one skill rating per idea".

### 3.5 A Home screen that's about the player (medium)

Above the list, add:

- **Continue** (the last puzzle played, with its level and rung): one tap back in.
- **Daily Puzzle** (3.2).
- **Today's three**: one puzzle you play often, one you haven't played lately, one you've never tried. A fresh nudge every day without anything being locked.

On each banner, show the mastery ring (3.3) and, where there is one, your best ("Best: ★★★ ×14", "Best streak 6"). Consider grouping the 20 maths puzzles by idea (Logic, Planning, Strategy vs Pi, Memory, Space) as a first step to Phase 6's regions.

### 3.6 A Proof Book (medium, unique to MathMe)

MathMe's signature moment is *seeing why*: the gcd ladder, the chessboard colouring in Roll, the loops in Wrap, Euler's 3V − 6 in Untangle, the gap count in Pancakes, the pigeonhole in Dots. Right now each reveal plays once and is gone.

Collect them. The first time a player meets an idea in a reveal, it goes into a **Proof Book** as a card (a little animated replay of the reveal on *their* board, with one line of why). Cards come in sets by idea: Parity (Roll, Wrap, Glow), Divisibility (Pour, Trio), Counting (Balance, Untangle, Pancakes), XOR (Nim, Dots), Logic (Mines, Liars, Loop).

- It turns "I learned something" into "I collected something", which is a pull no other puzzle app has, and it's exactly what principle 4 wants players to value.
- Empty slots show the puzzle's name and a "?" so the player knows where to look ("There's a Parity card in Roll").

### 3.7 Give gems something worth buying (small to medium)

Gems only buy freezes, so after a couple of freezes they stop meaning anything. Add a cosmetic shop, with no effect on play:

- **Pi's wardrobe**: hats, glasses, scarves (Pi already wears a crown when it beats you at Nim).
- **Board themes** per puzzle: night candy, chalkboard, paper, neon. Each must pass the light/dark and `text-deep` contrast rules.
- Some items only come from **skill**, not gems: a Gold medal gives that puzzle's golden theme. Something you can *show* is worth more when it can't be bought.

### 3.8 Two results on every solve (small, already planned)

ROADMAP Phase 2: save **moves against par and time**, each with its own best per level. "New best time!" happens much more often than "new par", so a player gets a small win on most boards even after they've mastered par. Show a ghost bar or ghost time during play (Sprint's ghost already does this well).

### 3.9 "If you liked this, try that" (small)

After a results screen, suggest one related puzzle by the idea underneath: Nim → Dots (both XOR), Pour → Make 24 (both number building), Wrap → Slide, Mines → Liars → Loop (logic), Curtain → Pattern (memory). One small card, never a modal. It spreads players across the catalogue instead of letting them tire of one game.

### 3.10 Streaks that don't punish puzzles (small)

As the roadmap suggests: count a week as kept at **5 of 7 days**, and let the Daily Puzzle count on its own. A hard Loop at 11pm should never feel like a threat.

---

## 4. Game by game

Each entry: what already hooks, the gap, and ideas in priority order. "Kit" means the shared systems in Part 3 (retry, mastery, ladder, daily, two results); they're not repeated for every game.

### Puzzles

#### Pour
- **Hooks now:** The model puzzle. Faces on the jugs, exact par, a provable "Can't be done", a three-step hint, Trio's trap boards and their arc reveal, four badges.
- **Gap:** Boards are endless but anonymous. Nothing to aim for beyond the next one.
- **Ideas:**
  1. Kit: retry, ladder, mastery. Pour has the most data to build on, so build the kit here first.
  2. **Fixed water** level (no tap or sink), already planned, with a reveal that shows the billiard diagram.
  3. **Pour streak**: consecutive ★★★ boards, shown live as a flame on the page.
  4. Make the Daily Puzzle's first-day board a Pour Trio trap: it's the best "aha" in the app.

#### Glow
- **Hooks now:** Lovely sparks, a mod-2 solver with par, two badges.
- **Gap:** No stars (only "at par" or not), no hints, no "Can't be done", only three sizes.
- **Ideas:**
  1. Bring it onto the kit (already planned): stars against par, a retry button.
  2. **Hint ladder:** a way of looking ("press only the bulb under a lit one, row by row"), where to look (the bottom row's pattern), then a move. Chasing the lights down is a real strategy players love discovering.
  3. **"Can't be done"** on 4×4 and 5×5, where some boards are unclearable, but only if the reveal can show why on the board (the quiet patterns: pressing them changes nothing, and the board doesn't add up with them). If the reason can't be made visible, don't offer it (principle 1).
  4. **Wiring variants** as new levels: wrap-around edges, X-shaped wires (diagonals), one-way wires. The same maths, a fresh feel, and new pars to chase.

#### Slide
- **Hooks now:** Feels great to drag; rows shine and hop; Maths mode is a clever twist.
- **Gap:** The only big puzzle with **no par**, so no stars, no "1 off par" pull. Just "fewest moves saved".
- **Ideas:**
  1. **Exact par on 3×3** (9!/2 = 181,440 states, the same size Wrap already searches). Stars and retry follow from the kit.
  2. On 4×4 and 5×5, where exact par is too slow, score **time and moves** against your own bests with a ghost, and say so honestly.
  3. **Blind Slide** (roadmap Blind mode): study, hide, solve. A strong twist for players who've got good at it.
  4. **Picture mode**: tiles make a little Pi illustration instead of numbers. Same puzzle, a different sense of reward when it comes together.

#### Sum Trail
- **Hooks now:** Fast, tactile, combos, long-chain "aha" from Pi.
- **Gap:** Every round feels the same; the board just refills.
- **Ideas:**
  1. **Gravity refill**: cleared cells fall from above instead of refilling in place, so one clear sets up the next. Chain reactions are the most satisfying thing in this genre.
  2. **Special tiles** that reward planning: a gold number worth double, a ×2 that doubles the trail's XP if it's in it. Never random luck: they're on the board for everyone to see.
  3. **Daily board** with a fixed seed and the same targets, scored against your ghost.
  4. A **Calm puzzle level**: clear the whole board in the fewest trails, with par from a solver on small boards.

#### Make 24
- **Hooks now:** The idea is a classic, and the exact solver is excellent.
- **Gap:** The weakest loop in the app. "Show me" gives the whole answer (teaching people to give up), there's no par, no progression, and a streak that ends on one hard hand.
- **Ideas:**
  1. **Hint ladder** (already planned): a factor pair of 24, the first operation, then the answer.
  2. **Rated hands** from the solver: Easy (many solutions), Medium, Hard (needs division), Trap (needs a fraction: the 16 hands). A ladder through them.
  3. **Find another way**: after a solve, a bonus for a second, really different solution (the solver can tell them apart). It adds depth without adding difficulty to the first solve.
  4. **Changing targets**: Make 10, Make 36, Make the date.
  5. Caution on "Can't be done": 458 hands can't make 24, but the reason is an exhaustive search, not something the player can see. Principle 1 rules out offering it unless a visible reason can be found. Leave it out.

#### Nim
- **Hooks now:** Pi as a rival, candies that arc into bowls, the 8-4-2-1 view, a dizzy Pi when you win.
- **Gap:** Once you know the XOR trick, Hard is solved and the game is over.
- **Ideas:**
  1. **A tower of opponents** like Boss Battle: Pi Jr. (slips a lot), Pi (slips sometimes), Professor Pi (never slips), each with a look. Beating the tower is a clear goal.
  2. **New rules that unlock** (already planned): one-pile take 1–3, Wythoff's queen, then **misère** (last candy loses). Each makes the XOR trick wrong again, which is exactly the "aha" loop.
  3. Make Pi's rivalry stronger: Pi remembers your record ("You're 3–5 against me this week") and reacts more when you end its streak.

#### Balance
- **Hooks now:** An adversarial Pi that picks the worst answer, three-path preview, critter coins.
- **Gap:** Three levels, then nothing new.
- **Ideas:**
  1. **"Can't be done"** for too many coins (already planned): 14 coins in 3 weighings, proved by counting 3³ = 27 against 2 × 14 = 28 cases.
  2. **A fourth weighing** (up to 39 coins, or 40 with a known-real coin) for the ceiling.
  3. **Your plan as a tree**: after a win, show every branch your plan covers, filling in as a tree. It's a lovely picture of what you just proved.

#### Dots
- **Hooks now:** The prism stack, cancelling pops, the pigeonhole banner, a badge.
- **Gap:** A best time is only shown afterwards, so there's no tension during play.
- **Ideas:**
  1. **A ghost bar** during play: where you were at this card in your best run.
  2. **Daily deck** with a fixed order, the same for everyone.
  3. **Perfect deck**: no take-backs and no hints, shown as a separate best.

#### Roll
- **Hooks now:** A 3D die, live goal ticks, the chessboard reveal.
- **Gap:** No badge, only two hint steps.
- **Ideas:**
  1. Kit (retry, mastery, ladder).
  2. **Stamp variant**: roll so a given face touches each marked square. Same die, a new kind of route puzzle.
  3. A bigger Expert board (6×6, more walls).

#### Pancakes
- **Hooks now:** Lovely flips, the gap count as a floor.
- **Gap:** No badge, three levels.
- **Ideas:**
  1. **Burnt side** (already planned): each pancake must end burnt side down. It roughly doubles the depth with the same controls.
  2. **Expert** with 11 pancakes.
  3. A "gap count" badge: solve 10 Hard stacks where par equals the gap count, without a hint.

#### Robots
- **Hooks now:** The best cast in the app (Zip, Bop, Pip), every board needs a helper.
- **Gap:** No badge, no daily, a low ceiling at Hard (6×6, par 4–6).
- **Ideas:**
  1. **Expert**: 8×8, three helpers, par 7–10. Fans of this genre want long chains.
  2. Give the robots more to say across boards (Bop warming to you after 10 helps, running jokes), so the cast becomes a reason to come back.
  3. Kit.

#### Dollar Game
- **Hooks now:** The rung ladder (the best progression in the app), villagers with moods, tight money.
- **Gap:** The village resets each board, so it feels the same.
- **Ideas:**
  1. Move its ladder into the kit, so every puzzle gets one (3.4).
  2. **The burning proof** (Dhar's algorithm) for boards with enough money but too little for their loops, as a visible reveal.
  3. A **village that grows**: each rung adds a house and a new villager with their own lines, so the climb is also a story.

#### Code
- **Hooks now:** The owls are wonderful; exact minimax par.
- **Gap:** Par is high-ceiling but the codes don't build to anything.
- **Ideas:**
  1. **Daily code**: the same owls and code for everyone, shared as "Code #142: 4 questions (par 4)".
  2. **Expert**: four dials, six owls.
  3. A badge for a par streak.

#### Wrap
- **Hooks now:** Gumdrop families with hats and voices, "Wheee!", a strong parity reveal.
- **Gap:** No badge.
- **Ideas:**
  1. Kit.
  2. A **Daily Wrap**: 4×4 boards are never impossible, so they make a clean daily.
  3. A "Prover" set in the Proof Book: the loops-and-swaps reveal is one of the best.

#### Mines
- **Hooks now:** No-guess boards, twists, a proof replay, hearts.
- **Gap:** Each board stands alone.
- **Ideas:**
  1. **Sweep Run**: boards one after another, hearts carry over and don't refill, each board a bit harder. Score = boards cleared. This "run" structure is one of the strongest one-more pulls in games, and it stays all-skill because boards never need a guess.
  2. **Twist pairs** on Expert (All mines touch *and* No three in a row).
  3. Collect the twists: a card per twist, earned the first time the twist was needed for a deduction.

#### Liars
- **Hooks now:** "Prove it!", the chain feed, halos and horns, spoken lines.
- **Gap:** Three levels; the clue types are all there from the start.
- **Ideas:**
  1. **Isolate, test, combine** (Phase 6): a new clue type debuts on tiny boards that use only it ("New clue: odd counts!"), then mixes in. Each new clue is an unlock moment.
  2. **Bigger grids** (5×5, 5×6) for the ceiling.
  3. Daily board, and a ghost time.

#### Loop
- **Hooks now:** Rope, sweets that cheer, the inside/outside ray.
- **Gap:** Slitherlink fans will want much bigger boards.
- **Ideas:**
  1. **8×8 and 10×10** levels. The no-guess generator is already there; bigger boards need a pinch-to-zoom or a scrolling board on phones.
  2. A **Daily Loop**: this genre's players are used to a daily habit.
  3. Time as a second result (3.8), since there's no par.

#### Curtain
- **Hooks now:** The drumroll, cards turning up one by one, "Watch Pi's way".
- **Gap:** Untimed study means there's little reason to get better at remembering.
- **Ideas:**
  1. **Timed study** as an opt-in level for more stars (already planned).
  2. **Seven cards** for experts.
  3. A streak of perfect reveals.

#### Pattern
- **Hooks now:** Every pattern is a little tune; the hidden shape is drawn afterwards.
- **Gap:** You only see your best at the end.
- **Ideas:**
  1. Show **"2 to beat your best"** during the run, and a special sound when you pass it.
  2. Suggest the next level when the player plateaus ("You've hit 12 on Learn three times. Try Mirror: it's easier once you see it").
  3. Daily pattern seed.

#### Untangle
- **Hooks now:** The most toy-like puzzle: rubber bands, dot faces, the win wave.
- **Gap:** No par, so only time.
- **Ideas:**
  1. **Ghost time** during play, and fewest drags as a second result.
  2. **Bigger networks** (14 and 18 dots) for experts.
  3. A **Free play** toy for fun with no goal, since people like pulling the bands.

### Word games

#### Ladder
- **Hooks now:** The split-flap letters, Pi climbing, the word network.
- **Ideas:** Daily ladder with a share line ("Ladder #142: COLD → WARM in 4, par 4"); the kit; a badge for a 6-letter ladder at par.

#### Hive
- **Hooks now:** The flower, the seven-letter burst, stages.
- **Gap:** Hive's genre is a daily habit, and Hive has no daily.
- **Ideas:** **One daily board** for everyone, with the stage you reached carried across the day (come back at lunch to push from Sharp to Every word). That is the single most effective hook in this genre. Add a badge for Every word on Hard.

#### Trace
- **Hooks now:** The hidden six-letter word, the gold path, the heat map.
- **Ideas:** A ghost in 3-minute mode, a daily board, and lifting the 6-letter cap once the word lists go longer.

#### Fill-in
- **Hooks now:** Cards that drop in, sure moves only.
- **Ideas:** Time as a second result, a daily grid, an Expert grid of 16+ words.

### Training

| Mode | Hooks now | What would help most |
|---|---|---|
| **Sprint** | The ramp, surprise cards, twists, a ghost. The best-designed Training mode. | A badge; a weekly best shown on Home. |
| **Survival** | Hearts and a climb. | Milestones every 25 ("New zone!" with a colour change) so a long run has chapters; a best shown during play. |
| **Adaptive** | Always at your level. | Visible per-operation levels moving during play, so progress is felt rather than hidden. |
| **Daily Mix** | Same 20 for everyone. | A share line with time; a 7-day row of dots. |
| **Pop** | 13 rule families, near-miss traps, "Aha!" cards. | A How to play sheet (missing); a badge for clearing a level with no wrong pops. |
| **Gate Runner** | Par in reach, Watch Pi's way, par streak. | A badge; Plan & run (Blind mode). |
| **Checkout** | A real dartboard, exact par, provable bogey numbers. | A ghost of your best run's score during play. |
| **Boss Battle** | A tower of four bosses, weak spots, parries. | More bosses after the fourth (an endless tower with a best floor); new boss looks as a collection. |
| **Bigger?** | Quick. | Combos and a streak sound; a How to play. |
| **Digit span** | Classic. | Chunking tips from the Tricks page shown after a plateau. |
| **Tricks** | Explained from first principles. | Mark a trick "mastered" after 3 perfect drills and show the set filling up. |
| **Review** | Spaced repetition. | Celebrate an empty queue ("All caught up!") with Pi asleep and a small XP bonus. |

---

## 5. Measure it before and after

The repo has no analytics and no backend, so right now "people like some games" is the only signal. Before building much of the above, add **anonymous, privacy-friendly event counts** (for example Vercel Web Analytics custom events, which needs no accounts or cookies) for:

- `board_start` and `board_solve` per puzzle and level, which gives the **solve rate**. Aim for 70–80% (principle in `CLAUDE.md`); much lower means the default level is too hard.
- `board_quit` (left mid-board), which shows where people get stuck.
- `next_tapped` vs `home_tapped` on results, which is the "one more" rate and the best single measure of a hook.
- `retry_tapped`, once 3.1 exists.
- Day-1 and day-7 return, from a first-seen date in `localStorage`.

Never send the player's boards, names or anything personal: counts per puzzle are enough. Tell players in a line on the Stats page.

---

## 6. Suggested order

| # | Item | Effort | Why first |
|---|---|---|---|
| 1 | Event counts (Part 5) | Small | Tells you which of the rest worked |
| 2 | Retry for ★★★ with the near-miss headline (3.1) | Small | The strongest pull, nearly free |
| 3 | Fix "Your brain just got an upgrade." | Tiny | Principle 10 |
| 4 | Daily Puzzle with share line (3.2) | Medium | The return-visit hook the app lacks |
| 5 | Continue + mastery rings on Home (3.5, 3.3) | Medium | Makes Home about the player |
| 6 | Mastery medals, giving every puzzle a badge (3.3) | Medium | Goals inside each puzzle |
| 7 | Dollar's ladder moved into the kit (3.4) | Medium | Keeps everyone at their edge |
| 8 | Glow and Make 24 onto the kit, with hint ladders | Medium | The two weakest loops |
| 9 | Hive daily board | Small | The biggest single win in the word games |
| 10 | Mines Sweep Run | Medium | A run structure, all skill |
| 11 | Proof Book (3.6) | Large | MathMe's own hook, built on its best moments |
| 12 | Cosmetic shop for gems (3.7) | Medium | Gives the economy a point |

Every item keeps boards fair, rewards skill over luck, and leaves the first board of every puzzle exactly as easy to start as it is today.
