# Making every MathMe game hard to put down

What would make each game in MathMe more fun and harder to stop playing, without breaking the rules in `CLAUDE.md` (fair boards, skill not luck, no countdowns in puzzles unless opt-in, a newcomer starts in seconds). Written December 2026 from the code, `README.md` and `ROADMAP.md`. There's no playtest data in the repo, so "why people stop" is read from each game's design; check it against what your testers do.

Part 1 is the shared layer, kept short. **Part 2 is the main thing: every game, one by one, with a hook of its own.**

---

## Part 1. The shared layer, in brief

These help every game, and each game's entry in Part 2 says which of them matter most for it.

| | System | What it is |
|---|---|---|
| G1 | **Retry for ★★★** | On results, lead with the near miss ("1 move off par!") and a Retry this board button. |
| G2 | **Daily board** | One seeded board a day per game (or one rotating Daily Puzzle on Home), with a share line like "Loop #142 · ★★★ · 3:41". |
| G3 | **Mastery medals** | Bronze / Silver / Gold per game, earned by par, no-help and Hard solves. Shown as a ring on the Home banner. Gives every game a badge. |
| G4 | **Auto ladder** | The Dollar Game's rung climb (up on par, hold on 2★, down on 1★) for every puzzle, with "Next board: harder ↑" on results. |
| G5 | **Two results** | Moves against par *and* time, each with a best and a ghost during play. |
| G6 | **Home about you** | Continue, Today's three, progress on every banner. |
| G7 | **Proof Book** | Every "why" reveal you've seen, collected as a card, replayable. |
| G8 | **Something to buy** | Gems buy Pi outfits and board themes; Gold medals unlock a golden theme that can't be bought. |

One fix to make regardless: the level-up screen says **"Your brain just got an upgrade."** (`src/components/Celebrate.tsx`), which breaks principle 10.

---

## Part 2. Game by game

Each game gets:

- **The fun:** the core pleasure to protect.
- **Why people stop:** the leak.
- **Its own hook:** one idea only this game can do. This is the thing to build.
- **More ideas:** smaller ones, in priority order.
- **Shared systems that matter most:** from Part 1.

---

### Puzzles

#### Pour

- **The fun:** The glug, the jugs' faces, and the click of a sequence you worked out.
- **Why people stop:** Once you get the gcd, every board feels the same, just with new numbers. Boards are anonymous and nothing ties one to the next.
- **Its own hook: Pi's Café, a shift of orders.** Customers queue up, each wanting an amount ("4 L please", then "7 L", then "2 L") from the *same* jugs, and the water stays where you left it between orders. The question becomes "where should I leave the water to be ready for the next order?", which is a deeper planning puzzle than one target. Par is for the whole shift, worked out by the same BFS over (jug state, order number). A shift of 5 orders is a session with a beginning and an end, and "a perfect shift" is a goal worth a retry. Customers can have faces and lines like the jugs.
- **More ideas:**
  1. **Pour golf:** a "course" of 9 boards with a scorecard, strokes over or under par for each hole, and a total to beat. The same boards for everyone on a given day.
  2. **A jug collection:** every new jug pair you solve at par adds that pair to a shelf. Rare pairs (the Trio traps) get a shiny jug.
  3. **Fixed water** (already planned) as an unlocked level after Gold on Hard.
- **Shared systems that matter most:** G1, G2, G4.

#### Glow

- **The fun:** Sparks running down wires, the board going dark.
- **Why people stop:** Random boards look like noise, and once you learn to chase the lights down row by row, it's mechanical.
- **Its own hook: Pictures.** Two new goals that use the same mod-2 solver:
  - **Light it up:** start dark and make a target picture (a heart, a star, Pi's face, a letter). Par is exact, as now.
  - **Hidden picture:** boards built by pressing the cells of a picture on a dark board, so the *solution itself* draws a picture. When you clear the board, the presses you made light up as the picture. Chasing par then has a reward you can see.

  A picture is far more motivating to finish than "all dark", and a gallery of pictures you've made is a collection.
- **More ideas:**
  1. **Each bulb plays a note** from its row and column, so a par solution plays a little tune and a sloppy one sounds sloppy.
  2. **New wiring as new levels:** wrap-around edges, diagonal (X) wires, knight wires. The same maths, a fresh puzzle, and the chasing trick stops working, which brings back the "aha".
  3. Stars and a hint ladder (chasing the lights, where the bottom row ends up, then one press).
- **Shared systems that matter most:** G1, G5.

#### Slide

- **The fun:** Dragging whole lines, rows clicking into place and hopping.
- **Why people stop:** No par, so no stars. A 4×4 solve is long, with no sense of getting better.
- **Its own hook: Splits.** The sliding-tile crowd loves speedrunning, and the hook there is the *split*: a time for each row as it's finished ("Row 1: 0:07, Row 2: 0:19..."), shown against your best splits in green or red as you go. A finished row already shines and hops, so the split pops out of it. It gives a sense of improvement inside every single solve, not just at the end.
- **More ideas:**
  1. **Exact par on 3×3** (181,440 states, as in Wrap) so 3×3 gets stars and retry.
  2. **Picture tiles:** the tiles make an illustration that only comes together at the end. Unlock pictures with medals.
  3. **Other goal shapes:** spiral order, snake order, columns. Each one needs a different plan and stops the solve becoming muscle memory.
  4. **Harder sums in Maths mode** as a ladder (powers, fractions, percents).
- **Shared systems that matter most:** G5, G3.

#### Sum Trail

- **The fun:** Drawing a line through numbers and watching it snap or clear.
- **Why people stop:** The board refills in place, so every round is the same loop with nothing to build up.
- **Its own hook: Gravity and chain reactions.** Cleared numbers fall away and the numbers above drop down, with new ones coming in at the top. A clear changes what touches what, so a good player sets up the next trail with the current one. Then reward big trails: **a trail of 5 or more numbers pops the numbers touching it as well** (worth their value in points). Planning a long trail now pays off twice. It's the thing that makes falling-block puzzles hard to put down, and it stays all skill because every number is on the board in plain view.
- **More ideas:**
  1. **Target ladder:** targets climb one by one (10, 11, 12...), and a round ends when you can't make the next one. Best target reached is a clean score to beat.
  2. **Golden numbers:** a few tiles worth double, visible from the start, so choosing which trail to take is a decision.
  3. **Clear the board:** a calm puzzle level with a small board and par for the fewest trails.
- **Shared systems that matter most:** G2 (same board for everyone), G5 (ghost).

#### Make 24

- **The fun:** The moment four numbers suddenly make 24.
- **Why people stop:** "Show me" gives the answer away, there's no progression, and the streak breaks on one hard hand.
- **Its own hook: The hand album.** Of the 1,820 hands from 1 to 13, 1,362 can make 24. Keep an album: every hand you solve gets stamped, with a counter ("412 / 1,362"). Then the sets inside it: **the 16 fraction traps** as a special page of 16 empty slots (the badge already exists for one; complete the set), hands that need division, hands with a 1 in them, and so on. Completionists can't leave a page with one slot empty, and each slot is earned by thinking.
- **More ideas:**
  1. **Hint ladder** (already planned): a pair that makes 24, the first operation, then the answer.
  2. **Find another way:** after a solve, a bonus for a really different second solution (the solver can tell them apart). It deepens each hand.
  3. **24 Rush,** opt-in and timed: how many hands in 2 minutes, with skipping allowed but costing time.
  4. **Other targets:** Make 10, Make 36, make today's date.
  5. Don't add "Can't be done": the only proof is exhaustive search, which the player can't see (principle 1).
- **Shared systems that matter most:** G3, G1.

#### Nim

- **The fun:** Beating Pi, and Pi's reactions.
- **Why people stop:** Once you know the XOR trick, Hard is solved and the game is over.
- **Its own hook: Pi's rule book.** Every few wins, Pi "changes the rules" to get even: **misère** (last candy *loses*), **take up to 3**, **take from two heaps at once**, **Wythoff's queen**. Each new rule breaks the strategy you just learned, so the "aha" happens again and again, and Pi gets to be a sore loser ("Fine. New rules!"). Lay them out as a path of rule cards, each beaten on Hard to unlock the next.
- **More ideas:**
  1. **A rivalry record:** "You 14 – Pi 9" on the Nim banner, and Pi's mood on Home reflects it. Pi sulks after a losing streak and gloats after a winning one.
  2. **A tower of Pis:** Pi Jr. (slips often), Pi, Professor Pi (never slips), each with a look.
  3. **A candy jar:** every candy you win goes into a jar that fills across games, so a long win streak is something you can see.
- **Shared systems that matter most:** G3, G6.

#### Balance

- **The fun:** Out-thinking a Pi who picks the worst answer.
- **Why people stop:** Three levels, then nothing new.
- **Its own hook: How far can you push it?** A ladder that adds one coin at a time: 3 coins in 1 weighing, then up to 9 in 2, up to 12 heavy-or-light in 3, 13 with a known-real coin, and then **14, which can't be done**. At the top you press "Can't be done" and the proof counts it out (3 weighings give 27 outcomes, but 14 coins heavy-or-light make 28 cases). The climb ends on the app's signature move, and you understand exactly why it ends there. Then do it again with 4 weighings (up to 39 coins).
- **More ideas:**
  1. **Pi narrates the dodge:** "Ha! It wasn't on the left," so the adversary feels like a character.
  2. **Your plan as a tree:** after a win, a tree of every branch your plan covers fills in. It's a picture of a proof.
  3. **Two fakes** as an expert level.
- **Shared systems that matter most:** G3, G7.

#### Dots

- **The fun:** The prism stack, colours cancelling with a pop, clearing the table.
- **Why people stop:** The best time only shows at the end, so the middle of a deck has no tension.
- **Its own hook: Big groups score more.** Score each group by its number of cards (or square it), so a 2-card group is quick but cheap and a 5-card group is slow but worth a lot. Now each table is a choice between "grab the quick pair" and "hunt for the big one", which turns a race into a decision. The pigeonhole guarantee still holds, so a group is always there.
- **More ideas:**
  1. **A ghost bar** during play: where you were at this point in your best deck.
  2. **A rhythm combo:** groups found within a few seconds of each other build a chain with a rising tone.
  3. **Perfect deck** (no take-backs, no hints) as its own best.
- **Shared systems that matter most:** G5, G2.

#### Roll

- **The fun:** Tipping a 3D die with a satisfying knock.
- **Why people stop:** No badge, and one goal type gets old.
- **Its own hook: Stamp the board.** The die has ink on one face. Some squares are marked, and the goal is to roll so the inked face presses onto every marked square, then finish anywhere. Watching ink stamps appear is satisfying, and it's a much richer route puzzle about orientation. Par comes from the same BFS with a "stamped so far" set added to the state, which is small for a few marks. Unlock die skins (wooden, candy, gold) with medals.
- **More ideas:**
  1. **Roll golf courses:** 9 holes, a scorecard against par.
  2. **Ice squares** where the die slides one extra square without turning.
  3. **Expert 6×6** with more walls.
- **Shared systems that matter most:** G1, G3.

#### Pancakes

- **The fun:** The flip, with pancakes hopping one by one.
- **Why people stop:** Three levels and a goal that's always the same.
- **Its own hook: Toppings that build.** Each ★★★ stack in a row earns a topping that stays on your plate across boards: butter, then syrup, strawberries, cream, a candle, sprinkles. Miss par and the plate is cleared. The stack you see at the end is a picture of your current streak, which is both a skill reward and a funny-looking tower to protect.
- **More ideas:**
  1. **Burnt side** (already planned): every pancake must end burnt side down. Roughly doubles the depth with the same controls.
  2. **Diner orders:** a customer wants an exact order (not just smallest on top), so the gap count changes meaning.
  3. **Expert** with 11 pancakes.
- **Shared systems that matter most:** G1, G4.

#### Robots

- **The fun:** The cast (Zip, Bop, Pip), slides and thuds, needing a helper.
- **Why people stop:** Hard tops out at par 4–6, and every board has the same parts.
- **Its own hook: New pieces, one at a time.** Add board pieces that each debut on tiny boards first: **bumpers** that turn a robot 90°, **one-way doors**, **portals**, **sticky pads** that stop a robot mid-slide. Each new piece is an unlock moment ("Bop found a bumper!") and a new kind of trick shot. All of them keep moves deterministic, so the BFS still gives exact par.
- **More ideas:**
  1. **Trick shots:** a hand-picked set of boards where par is surprisingly long (8–12 moves) and the solution looks like a Rube Goldberg machine. Watch Pi's way at the end is part of the fun.
  2. **The robots remember you:** Bop warms up after you've used him as a helper 10 times, Pip gets a new line after 20 wins.
  3. **Expert 8×8** with three helpers.
- **Shared systems that matter most:** G1, G3.

#### Dollar Game

- **The fun:** Coins flying between villagers, faces cheering out of debt.
- **Why people stop:** The village resets every board, so the characters don't add up to anything.
- **Its own hook: A village that grows.** Each rung you climb adds a house and a new villager (with their own hat, voice and lines) to *your* village, and you keep it. Climbing rungs builds something you can see, and later boards use the villagers you've met. The ladder is already there, so this mostly turns it into a story.
- **More ideas:**
  1. **The burning proof** (Dhar's algorithm) for boards with enough money but too few loops' worth, shown as a fire that spreads.
  2. **Village events:** a festival board where everyone must end exactly at $0, a debt crisis with a tighter par.
  3. **Gossip lines:** villagers comment on the last board ("Ada still owes me from last time").
- **Shared systems that matter most:** G4 (Dollar is the model), G3.

#### Code

- **The fun:** The owls, and the click when the code is cracked.
- **Why people stop:** Each code stands alone, with nothing building across them.
- **Its own hook: Stump Pi.** A reverse mode: *you* choose the secret code and the owls' rules, and Pi has to find it, asking the owls with its exact best strategy while you watch. Your score is how many questions Pi needed. To score well you have to understand which codes are hardest to pin down, which is the same idea as the main game seen from the other side. Pi getting frustrated is fun to watch.
- **More ideas:**
  1. **Owl detective cases:** a short story per set of boards ("Someone took Sage's nightcap, and the code opens the drawer").
  2. **Expert:** four dials, six owls.
  3. **A par streak**, with the owls getting more excited the longer it runs.
- **Shared systems that matter most:** G2, G3.

#### Wrap

- **The fun:** Gumdrops riding over the edge, "Wheee!", families cheering.
- **Why people stop:** Boards are numbers to sort, and there's nothing to collect.
- **Its own hook: Family reunions.** A colour goal: instead of numbers in order, get each family (a colour and a hat) into its own row, in any order within the row. It's easier to read at a glance and feels like a party, and harder variants mix the goal ("families in rows, but the bobble hats must be in the corners"). Each family reunited plays its family line together.
- **More ideas:**
  1. **Picture wraps:** the tiles make a picture of a gumdrop family portrait.
  2. **Daily 4×4:** 4×4 boards are never impossible, so they make a clean daily.
  3. **Expert 5×5** with par 9–10.
- **Shared systems that matter most:** G1, G2.

#### Mines

- **The fun:** Opening a region by logic, the proof replay.
- **Why people stop:** Each board stands alone, and once you win it's done.
- **Its own hook: Sweep Run.** Boards one after another, getting a little harder each time. Your 3 hearts carry over between boards and don't refill. Score is boards cleared. It's the "run" structure that makes people play "just one more", and it stays all skill because every board can be solved with no guess, so a lost heart is always your own mistake. Add an extra heart as the reward for every 5 flawless boards.
- **More ideas:**
  1. **Twist pairs** on Expert (All mines touch *and* No three in a row).
  2. **A twist collection:** a card for each twist the first time it's needed for one of your deductions.
  3. **Flawless streak:** boards in a row with no pops and no lucky guess.
- **Shared systems that matter most:** G3, G2.

#### Liars

- **The fun:** "Prove it!", the chain of reveals, halos and horns.
- **Why people stop:** Three levels, and every clue type is there from the start.
- **Its own hook: Cases with a culprit.** Wrap each board in a tiny mystery: "Someone ate Pi's cake." Once you've worked out who's honest and who lies, the honest ones' statements name the culprit, and the last step is to point at them. Clue types unlock as case files ("New clue: odd counts!") on small boards first, then mix in. A mystery gives the deductions a payoff and makes a set of cases feel like a story.
- **More ideas:**
  1. **Bigger grids** (5×5, 5×6) for the ceiling.
  2. **Characters who recur:** Tia is always a liar in the same way; seeing her again is funny.
  3. **A ghost time** for no-mistake boards.
- **Shared systems that matter most:** G2, G3.

#### Loop

- **The fun:** Drawing rope, sweets cheering, the loop filling with candy.
- **Why people stop:** Slitherlink fans run out of big boards fast.
- **Its own hook: The loop draws a picture.** Build boards from a picture's outline (a fish, a star, Pi's head) as the inside region, then cut the clues down to a unique answer, as the board maker already does for random regions. When you close the loop, it's revealed to be a picture, and it fills with candy. Collect the pictures in a gallery. The board still has exactly one answer and stays fair, but solving it now reveals something.
- **More ideas:**
  1. **8×8 and 10×10** boards with zoom. Experienced players want long sessions.
  2. **A daily loop:** players of this genre are used to a daily habit.
  3. **A time as a second result,** since there's no par.
- **Shared systems that matter most:** G2, G5.

#### Curtain

- **The fun:** A magic trick: sort cards you can't see, then the drumroll reveal.
- **Why people stop:** Study is untimed, so there's little reason to get better at remembering.
- **Its own hook: Pi the magician shuffles.** Before the curtain drops, Pi does a quick visible shuffle (a swap, a reverse, a shift) while you watch. You must track it, then sort blind. Each level adds a move to the shuffle. It plays like a shell game but it's all memory and planning, and Pi in a magician's hat with a "Ta-da!" fits the reveal the game already has.
- **More ideas:**
  1. **Timed study** for a fourth star (opt-in).
  2. **Seven cards** for experts.
  3. **A streak of perfect reveals,** with the drumroll getting longer and grander as the streak grows.
- **Shared systems that matter most:** G1, G3.

#### Pattern

- **The fun:** Every pattern is a little tune, and the hidden shape is revealed afterwards.
- **Why people stop:** Your best only shows at the end, so a run has no milestones.
- **Its own hook: Songs.** Since the pads already play notes, make the patterns *real melodies*: on a Songs level, each round's pattern plays the next phrase of a simple public-domain tune (nursery rhymes, folk songs), so as the run grows you hear more of the song. Finishing a song unlocks the next one and a new instrument (bells, marimba, synth). You keep playing because you want to hear the rest.
- **More ideas:**
  1. **"2 to beat your best"** during the run, with a special sound when you pass it.
  2. **Checkpoints** every 5 pads in long runs, so a run can be resumed from the last checkpoint once.
  3. **A nudge to Mirror and Turn** when you plateau on Learn.
- **Shared systems that matter most:** G5, G2.

#### Untangle

- **The fun:** The most toy-like puzzle: rubber bands, faces, the win wave.
- **Why people stop:** No par, only time, and the networks all look alike.
- **Its own hook: Untangle into a picture.** Solvable boards are already built from a drawing with no crossings. Make that drawing a picture (a house, a star, a fish, Pi), so when it's untangled, the dots snap the last few pixels into place and the picture appears. You get a payoff for finishing and a gallery to fill. The networks stay fair, because the drawing proves it can be done.
- **More ideas:**
  1. **Bands that sing:** a band's pitch rises as it stretches, and a crossing coming undone plays a chord. It makes dragging a toy in itself.
  2. **Bigger networks** (14 and 18 dots).
  3. **Free play,** a toy with no goal, for fidgeting.
- **Shared systems that matter most:** G5, G2.

### Word games

#### Ladder

- **The fun:** Split-flap letters turning over, climbing toward the goal.
- **Why people stop:** Random start and goal words feel arbitrary.
- **Its own hook: Opposite ladders and relays.** Pick start and goal pairs that *mean* something: COLD→WARM, LOVE→HATE, DOG→CAT, SHIP→DOCK. A ladder between opposites is funny and memorable. Then **relays**: the goal of one ladder is the start of the next, in a chain of 5, with a total par. A relay is a session with an ending.
- **More ideas:**
  1. **Daily ladder** with a share line.
  2. **A word collection:** every new word you climb through is added to your word count ("You've used 312 words").
- **Shared systems that matter most:** G2, G1.

#### Hive

- **The fun:** The flower, the seven-letter burst.
- **Why people stop:** A new board every time means no reason to come back to one.
- **Its own hook: One board a day you keep returning to.** The same seven letters for everyone, all day, with your stage saved. You come back at lunch to push from Sharp to Every word, and the next morning yesterday's full list is shown. That's the strongest hook in this genre. Name the top stage for something only the best get, and show yesterday's seven-letter word as a reveal.
- **More ideas:**
  1. **A word of the day** hidden on each board, with its own celebration.
  2. **Badge for Every word on Hard.**
- **Shared systems that matter most:** G2, G3.

#### Trace

- **The fun:** Dragging paths, the hidden word turning gold.
- **Why people stop:** Every board feels like the last one.
- **Its own hook: Combos for shared tiles.** Words found one after another that reuse a tile from the last word build a chain ("PLAN → PLANE → PLANET" lights up the same path growing). It rewards spotting families of words on the same path, which is exactly what the game teaches.
- **More ideas:**
  1. **A ghost** in 3-minute mode.
  2. **A daily board** for everyone.
  3. **Longer words** once the word lists go past 6 letters.
- **Shared systems that matter most:** G2, G5.

#### Fill-in

- **The fun:** Cards dropping into gaps that glow.
- **Why people stop:** Grids are random, so they have no personality.
- **Its own hook: Themed grids.** Every word on a grid is from one theme (animals, food, space, colours), shown as a title. When the grid is full, the theme pops up with a picture. Themes make each grid feel made rather than generated and give a set to collect.
- **More ideas:**
  1. **Time as a second result.**
  2. **Expert** with 16+ words.
- **Shared systems that matter most:** G5, G2.

### Training

#### Sprint
- **The fun:** The ramp, surprise cards and twists, racing your ghost.
- **Its own hook: Weekly twist.** Each week one twist (chain, upside down, blitz) appears twice as often, and a best for that week is kept, so even a strong player has a new number to chase.
- **More:** a badge; show your ghost's score on the Home banner.

#### Survival
- **The fun:** How far can you go?
- **Its own hook: Zones.** Every 25 answers the background and music change ("Zone 3: the Jungle") with a boss problem worth a bonus heart, so a long run has chapters and a reason to push to the next.
- **More:** your best shown live during the run.

#### Adaptive
- **The fun:** Always at your level.
- **Its own hook: Visible levels.** Show each operation's level as a little bar that moves during play, with a fanfare when it goes up a whole level ("× is now level 7!"). Progress you can't see doesn't feel like progress.

#### Daily Mix
- **Its own hook: A share line** with time and misses, and a row of the last 7 days.

#### Pop
- **The fun:** Bubbles, near-miss traps, "Aha!" cards.
- **Its own hook: Mystery rule waves.** The banner says "???": work out the rule from which bubbles pop and which don't (the first pops are free), then keep going. It turns Pop into a deduction game and uses the 13 rule families as they are.
- **More:** rule-flip waves (the rule changes halfway); a How to play sheet (missing).

#### Gate Runner
- **The fun:** Watching your crowd of Pis grow.
- **Its own hook: Your crowd, on show.** A huge crowd at the wall should look huge: Pis pile up, wear party hats past 1,000, and the wall explodes into confetti on par. A personal best crowd per level shown on the banner.
- **More:** Plan & run (study the track, then run it hidden).

#### Checkout
- **The fun:** A real-feeling dartboard, exact par.
- **Its own hook: A full leg.** Start at 501, three darts a turn, finish on a double. Par is 9 darts (the perfect leg), from the same solver. Count turns, show your best leg. It's the most famous challenge in darts and fits the game's maths exactly.
- **More:** a ghost of your best run's score.

#### Boss Battle
- **The fun:** Weak spots, parries, knocking a boss out.
- **Its own hook: An endless tower.** After the four bosses, the tower goes on with stronger versions, and your best floor is your score. Each new boss beaten goes into a boss collection with its look.
- **More:** a badge per boss.

#### Bigger?
- **Its own hook: Sudden death.** One wrong and the run ends, with the closest pairs at the top of the ladder.

#### Digit span
- **Its own hook: Chunking unlocks.** After a plateau, show the chunking trick, then give a level where digits come in groups of 3, so the player feels the trick work.

#### Tricks
- **Its own hook: Mastered stamps.** A trick is mastered after 3 perfect drills, and the Tricks page fills up with stamps.

#### Review
- **Its own hook: All caught up.** Celebrate an empty queue with Pi asleep and a small XP bonus, so clearing it is a win.

---

## Part 3. Where to start

The hook for each game is the thing to build. Ordered by how much fun it adds against how much work it is:

| # | Game | Hook | Effort |
|---|---|---|---|
| 1 | Mines | Sweep Run | Small (boards and hearts exist) |
| 2 | Hive | One board a day you keep returning to | Small |
| 3 | Untangle | Untangle into a picture | Small–medium (the board maker already starts from a drawing) |
| 4 | Nim | Pi's rule book (misère first) | Medium |
| 5 | Pour | Pi's Café shifts | Medium |
| 6 | Glow | Pictures | Medium |
| 7 | Balance | How far can you push it? | Small–medium (the solver has the limits) |
| 8 | Checkout | A full 501 leg | Medium |
| 9 | Make 24 | The hand album | Small |
| 10 | Loop | The loop draws a picture | Medium–large (a generator from outlines) |

Along with them, the shared G1 (Retry for ★★★) and G2 (Daily board) systems lift every game for little work. Add anonymous event counts (board started, solved, quit, Next tapped vs Home tapped) so you can see which hooks actually keep people playing.
