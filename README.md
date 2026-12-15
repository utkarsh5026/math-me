# MathMe: math puzzles for anyone

A bright, toy-like web app of math puzzles: slide tiles into order, switch off a board of bulbs, draw trails that add up, make 24 from four numbers. Each puzzle is easy to start and built on a real idea (parity, invariants, number sense, logic), so the deeper you go the more structure you find. Boards are always fair: solvable by construction or checked by an exact solver, which also works out **par**, the best possible score to chase. A **Training** section keeps the original mental-math gym (timed sprints, survival runs, adaptive practice, technique lessons, spaced review) for sharpening the arithmetic the puzzles use. Pi, a little pink brain, cheers you on.

It's a pure frontend (Vite + React + TypeScript + Tailwind, with Motion for animation and canvas-confetti for celebrations). Progress lives in `localStorage`, so there's no backend or account, and it deploys to Vercel as a static site.

<p>
<img src="docs/screenshots/01-home.png" width="200" alt="Home: the puzzles, with Training below">
<img src="docs/screenshots/19-pour.png" width="200" alt="Pour: two jugs mid-board, against par">
<img src="docs/screenshots/18-glow.png" width="200" alt="Glow: a 4×4 board of bulbs">
<img src="docs/screenshots/20-slide.png" width="200" alt="Slide in Maths mode">
</p>
<p>
<img src="docs/screenshots/15-stats.png" width="200" alt="Stats: progress per puzzle">
<img src="docs/screenshots/14-trophies.png" width="200" alt="Trophies">
</p>

Dark mode follows your device by default. Switch it with the moon/sun button on Home, or pick System, Light or Dark under Appearance on the Stats page.

<p>
<img src="docs/screenshots/16-dark-home.png" width="200" alt="Home in dark mode">
<img src="docs/screenshots/21-dark-stats.png" width="200" alt="Stats in dark mode">
</p>

## Game mechanics

| Mechanic | How it works | Why it helps |
|---|---|---|
| **First visit** | A new player sees one "Start here" card on Home, pointing at Pour, whose Learn boards teach the moves. Once any puzzle is played the card goes and puzzles not yet played wear a **NEW** badge. The streak and gem counters stay hidden until they're above zero. Slide and Glow open on their gentlest board (3×3, plain numbers) and then remember the last size and tile set you picked. | One clear first step instead of eight equal choices, and an easy first board before the hard ones. |
| **How to play** | Each puzzle's rules are shown, not written: a sheet of two to four tiny boards made from the puzzle's real pieces that play themselves, with a ghost hand doing the taps and one short caption per step. Swipe, use the arrow keys or the buttons to move between steps. It opens by itself the first time you open a puzzle you haven't played, and from the **?** next to the title after that. With reduced motion each step shows one still frame. Pour has one so far (`/add-howto` adds more). | A newcomer learns the moves by watching one, without reading a paragraph first. |
| **How to think about it** | Each puzzle's strategy card (the idea underneath: the gcd, the 8-4-2-1 columns, chasing lights down) stays locked until you've had a go: a finished or given-up game, a restart or new board after moving, a loss to Pi, a hint, quitting a Dots deck, or two minutes on the page. Then it opens for good. Rules in `src/lib/onboarding.ts`. | Spotting the idea yourself is the best moment in a puzzle, so the card never spoils it, but a stuck player is never left without it. |
| **Par, stars and "Can't be done"** | Pour, Roll, Pancakes, Robots, Dollar Game and Code share one rule (`src/lib/puzzle.ts`): 3 stars at par (the fewest moves, from an exact solver), 2 within two moves of par, 1 otherwise. A hint that gives away a move caps the stars at 2. Where a board can be impossible, a right "Can't be done" counts as a solve and plays a reveal of the reason; a wrong one never ends the board: it caps the stars at 2, spends the button and says how many moves are left. XP is 30, plus the level's bonus, plus 20 for 3 stars. | One meaning for a star everywhere, and an impossibility claim that costs more than a wrong move, so it can't be guessed. |
| **Combos** | 3 right in a row = x2, 6 = x3, 10 = x4. A miss resets it. | Rewards accuracy over guessing. |
| **XP & levels** | Puzzles earn XP per solve, with bonuses for par, 3 stars and bigger boards (see each mode). In Training each right answer earns 10 × combo, +5 if under 1.5s. +20 for finishing any game. Level n → n+1 needs 100 + 60(n−1) XP. 10 titles, a new one every two levels: *Tinkerer, Explorer, Puzzler, Pattern Spotter, Solver, Planner, Strategist, Prover, Mastermind, Grandmaster*. | Makes small daily progress visible. |
| **Daily goal & chest** | Play 2/3/5 games a day (your pick) to open a chest: 20–60 gems, or 1-in-5 a streak freeze. | Spaced practice beats cramming. |
| **Streaks & freezes** | Freezes (50 gems) are spent automatically to cover missed days. | A single missed day doesn't wipe out weeks of habit. |
| **Badges** | 25 badges. Puzzle badges reward optimal play and proofs: par in Glow (and on a 5×5 board), par in Pour without help, 3 stars on 10 different Hard Pour boards, an unaided Pour trap board (every pair of jugs shares a factor, all three don't), beating Pi at Nim on Hard without the coach, clearing a Hard Dots deck with no hints, the first and tenth correct "Impossible", and a Make 24 hand that only works through a fraction (16 of the 1,820 hands from 1–13). Training badges cover combos, speed, perfect runs, tricks and memory; others streaks and gems. | Point you at skills worth trying, and reward the best answer, not the fastest guess. |
| **Juice** | Spring animations, a 3D keypad, confetti, synthesized sound effects (toggle on Home), haptics on phones, and Pi's reactions. | It should feel fun. |
| **Pi's moods** | 27 moods, one for each kind of moment (see below). Pi waits in a base mood and plays a short reaction to what just happened. | One face never means two things, so Pi's reaction tells you something. |

## Pi's moods

Pi waits in a **base** mood that loops, and plays a **reaction** once before going back to it. Results screens loop their reaction. With reduced motion Pi doesn't move and shows each reaction's final face.

| Moment | Mood |
|---|---|
| Opening Home / a streak freeze saved your streak / daily goal reached | greet / relieved / proud |
| A minute with no taps on Home, then the next tap | sleepy, then wake |
| Tapping Pi on Home | giggle |
| Start screens (Survival, Digit span, Daily, Review with cards due, no badges yet) | ready |
| Waiting while you solve (drills, Slide, Sum Trail) | focus |
| Under 10 s left, or one heart left | nervous |
| Digits about to flash in Digit span | memorize |
| A right answer / under 1.5 s / combo goes up (flame grows with the combo) | correct / impressed / cheer |
| A long Sum Trail chain, a finished Slide row, Pour "it can't be done" | aha |
| A wrong answer / a skip / the run ends on your last heart | oops / shrug / deflated |
| The miss sheet showing the right answer | encourage (shrug for a skip) |
| Showing the answer (Target hint, Pour "it can be done") | explain |
| Nim: Pi's turn / Pi in a losing spot / Pi wins / you win | think / worried / smug / dizzy |
| Results: 80 % or more, perfect par / 50–80 %, Glow over par / under 50 % / no answers / a new best | party / proud / encourage / shrug / starstruck |
| The level-up overlay | levelup |
| Nothing due in Review | sleepy |

## Modes

### Puzzles

The heart of the app, and the top of Home.

| Mode | What it trains | How |
|---|---|---|
| **Make 24** | Flexible thinking | Use four numbers once with + − × ÷ to make 24. Exact-fraction solver guarantees a solution exists and can show one. |
| **Slide** | Planning and number sense | Sliding tiles in 3×3, 4×4 or 5×5 (a first visit opens on 3×3 numbers; after that, your last choice). Numbers mode is the classic puzzle; Maths mode shows a sum on each tile (12÷4, √49…) and you order them by value. Tap, swipe, or drag a tile: the whole line follows your finger and snaps in past 40% (or on a flick). A finished row shines and hops, the last tile drops in on a solve, and in Numbers mode a tile pops when it reaches home (in Maths mode only while values are shown, so it never gives a sum away). Shuffles walk backwards from the solved board, so every puzzle is solvable. Fewest moves saved per size and mode. |
| **Glow** | Planning and parity (mod-2) reasoning | A board of bulbs joined by wires. Tap a bulb to flip it and the bulbs wired to it (its four neighbours): sparks run down the wires, and each neighbour switches as its spark lands: mint pops out of a dark socket, or sinks back into it. Hover or Tab to light up a bulb's wires first. Turn the whole 3×3, 4×4 or 5×5 board dark (a first visit opens on 3×3; after that, your last size). Boards are made by pressing random cells on a dark board, so every one can be cleared. An exact mod-2 solver works out **par**, the fewest presses possible; matching it earns bonus XP. Fewest presses saved per size. |
| **Sum Trail** | Mental addition and planning | Draw one line through touching numbers on a 4×4 board (diagonals count) that adds up to the target, then lift to clear them. Go past the target and the line snaps. Numbers 1–9 or up to 20; 60s, 90s or Calm. Every target is taken from a trail that is really on the board, so it can always be made. 5 XP per number in the trail, times the combo. Best trail count saved per setting. Works with a finger, a mouse or a stylus (a palm resting on the screen is ignored once a pen is seen). |
| **Pour** | Logic, planning and divisibility | A How to play sheet shows the moves, the goal and par, and "Can't be done". Two unmarked jugs, a tap and a sink: make an exact number of litres in either jug. Tap a jug to pick it up, then tap the tap to fill it, the sink to empty it or the other jug to pour into it; tap it again, tap anywhere else or press Escape to put it down. Every board is freshly generated, at Learn (bigger jug 4–6 L, par 2–4, never impossible), Easy (4–9 L, par 4–6), Medium (7–11 L, par 8–12), Hard (9–15 L, par 14+) or Trio (three jugs, biggest 9–18 L, par 5+); "New board" skips to another. On Trio a jug pours into whichever jug you tap next, every solvable board needs all three jugs (no two alone can make the target) and a quarter can't be done (the gcd of all three, with no jug a multiple of another). Trio's trap: jugs like 6, 10 and 15, where every pair shares a factor (2, 3, 5) but all three don't, so checking pairs says "can't be done" when it can; these boards are always in the deck, and solving one with no help earns *All Three*. After a Trio solve, a panel shows why each pair was stuck and how all three get there. Every candidate board is run through the exact solver, so par is always known, and about 10%, 20% and 25% of Easy, Medium and Hard boards can't be done (from Medium on, never because one jug is a multiple of the other). Saying a board can't be done correctly counts as a solve (a ladder of every amount you could ever make shows why). A wrong "Can't be done" keeps the board going, caps the stars at 2 and says how many moves are left, as in every puzzle. Par is the shortest solution, found by searching every state. Stars: 3 at par, 2 within two moves, else 1; a move made by Pi caps it at 2. Hints open after the first move: amounts made so far, Pi pointing at the next step, then hold-to-let-Pi-move. XP is 30, plus 20/40/70/60 by level (Easy to Trio), plus 20 for 3 stars. Best stars saved per board. The game remembers the last level picked; a first visit opens on Learn. Stats shows how many different boards have 3 stars and progress toward Full Marks. |
| **Nim** | Strategy and binary (place value in base 2) | A duel against Pi with heaps of candies. Take as many as you like from one heap; whoever takes the last candy wins. Tap a candy to take it and every candy above it. The heaps are mounds of wrapped sweets on plates: hovering a candy lifts everything a tap would take, your candies arc down into your bowl, and Pi lights up its pick for half a second before its candies float up into Pi's bowl. When you win, the win screen shows Pi dizzy and waving a white flag. Easy is 3 heaps of up to 5, Medium 3 heaps of up to 7, Hard 4 heaps of up to 9; Pi plays the winning move whenever it has one, but slips a third of the time on Easy, a sixth on Medium and never on Hard. Every duel starts where moving first wins; a tricky start is one where the win is to let Pi go first, and you choose who starts. Hints: an 8-4-2-1 view of the heaps with each column's count (Pi always leaves every column even, and the view opens after a loss), then hold-to-let-Pi-coach one move. XP is 30, plus 20/40/70 by level, plus 20 for a win without coaching. Best win streak saved per level. |
| **Balance** | Deduction, counting (each weighing has 3 results, so w weighings separate at most 3^w cases) | Find Pi's fake coin. Drag any coin onto either end of a seesaw, or tap a coin and then tap an end (or the Left and Right buttons; arrow keys work too), then weigh. Before you weigh, the seesaw leans toward the end with more coins and says how many more, so you can see when the two ends match. Pi doesn't choose the fake until it has to: after every weighing it shows the result that keeps the most possible fakes, so only a plan that works whatever happens wins. Before you weigh, three paths (left down, even, right down) show how many possibilities each result would leave and which one Pi will pick. When the weighings run out, tap the fake and say whether it's heavy or light; name it too early and Pi shows another coin it could have been. Coins are little critters: the high end's critters bounce up, cleared coins fade, and on the heavy-or-light levels a coin that could only be heavy or only be light gets an arrow. Easy is 9 coins, the fake heavier, 2 weighings; Medium the classic 12 coins, heavier or lighter, 3 weighings; Hard 13 coins, heavier or lighter, 3 weighings, plus one silver coin known to be real. Hints: hold to let Pi coach, in three steps (how big each path may be, how many coins per end, then the weighing itself). XP is 30, plus 20/40/70 by level, plus 20 for a win without coaching. Best win streak saved per level. |
| **Dots** | Deduction and parity (XOR: two of a colour cancel) | Pick cards so every colour shows up an even number of times. Each card is a prism tile cut into colour wedges; picked tiles stack onto a big prism at the top, where a wedge lights up while its colour is odd and two of a colour cancel with a pop and sparks. Clear the prism and the group goes: the prism spins, new tiles drop into the same places, and you keep going until the deck is empty. Learn has 4 colours (a 15-card deck, 5 on the table), Medium 5 (31 cards, 6 on the table), Hard 6 (63 cards, 7 on the table). The table always holds one more card than there are colours, so there is always a group (pigeonhole), and when the deck runs out the cards left are one group, which a banner points out. The clock counts up. Tap a card again to take it back (it breaks the combo); groups in a row with no take-backs and no hints build the combo. Hints, 5 seconds each: what to look for (a colour on one card rules that card out), then a card in no group fades, then a card of a group glows. Keys 1–7 pick cards, H asks for a hint. XP is 30, plus 20/40/70 by level, plus 20 for a clear with no hints. Best time saved per level. Clearing a Hard deck with no hints earns the *Pigeonhole* badge. |
| **Roll** | Spatial reasoning and parity | Tip a die across a grid, edge over edge, until it sits on the gold square with the right number on top and the right number facing the far edge (the top of the screen). The board is drawn in 3D at an angle. Press a square next to the die, or one of the four big arrows, and a see-through die shows where it would land while the goal panel's three ticks (square, on top, far edge) show what that roll would match; let go to roll, slide off to cancel, or swipe anywhere on the board. Arrow keys or WASD roll and Z undoes. The die tips over its leading edge with a wooden knock, and a bright tick climbs as each part of the goal is matched. Learn is a 4×4 board starting upright, par 3–4, never impossible; Easy a 4×4 board from any start, par 5–8; Hard a 5×5 board with 3 walls, par 9+. A quarter of Easy and Hard boards can't be done: every roll changes the colour under the die (as on a chessboard) and is one quarter turn of the die, so the two counts always agree, and when the goal needs them to disagree no route exists. Saying so correctly counts as a solve, and the board turns into a chessboard while the reveal sets the two counts side by side. A wrong "Can't be done" caps the stars at 2 and says how many rolls are left. Par is the shortest route, from an exact search over every square and all 24 ways a die can sit. Stars: 3 at par, 2 within two rolls, else 1. Hints open after the first roll: first the chessboard colouring, then a ring on the next square (this one caps the stars at 2). XP is 30, plus 30/70 for Easy and Hard, plus 20 for 3 stars. The game remembers the last level picked. |
| **Pancakes** | Planning ahead and a lower bound (the gap count: one flip closes at most one gap, so a stack needs at least as many flips as it has gaps) | Sort a stack of pancakes, smallest on top, by flipping the top part over. Press a pancake and it lifts with every pancake above it while a spatula slides in under it; slide your finger to change which, let go to flip, or let go off the stack to cancel. Arrow keys move the spatula, Enter flips and Z undoes. The flipped pancakes hop over one at a time, each turning over once and landing with a slight squash, a note higher for each pancake, then the stack below gives a gentle wobble. A sorted stack gets syrup and a pat of butter. Learn is 5 pancakes with par 3–4, Easy 7 with par 5–7, Hard 9 with par 8 or more. Par is the fewest flips, from an exact search (IDA*) that uses the gap count as its bound. Every stack can be sorted. Stars: 3 at par, 2 within two flips, else 1. Hints open after the first flip: first the gaps are marked with a red ✕ and a line says how many flips that means at least, then a ring on the pancake to flip at (this one caps the stars at 2). The end screen explains why the gap count is a floor on par. XP is 30, plus 30/70 for Easy and Hard, plus 20 for 3 stars. The game remembers the last level picked. |
| **Robots** | Planning backwards, and using what's on the board (a robot can only stop against something, so you build the stop first) | Slide Zip, the red robot, onto the star. Robots move in a straight line until a wall, the edge or another robot stops them, so they can't stop in open space. Walls are little brick walls: when a robot slides into one, the bricks jolt one after another, a puff of dust comes off and it lands with a thud. Tap a robot and the cells where it can stop glow, with a faint trail to each; tap one and the robot slides there. Keys 1–3 pick a robot, arrows slide it, Z undoes. The robots are a cast: Zip (impatient, with a glowing antenna), Bop (sleepy, dozes off if left alone) and Pip (jumpy, fidgets). Each has a face that blinks, watches the action and changes with mood, its own voice, and a line or two: they lean into a slide, squash against what stops them, shake their heads when blocked, look dizzy after a long slide, grumble when knocked into or say "Glad to help" when Zip parks against them, and all cheer when Zip gets home. Easy is a 5×5 board with Zip and one helper, par 2–3; Medium 6×6 with one helper, par 3–4; Hard 6×6 with two helpers, par 4–6. On every board Zip can't match par alone: the shortest way always moves a helper first. Par is the fewest moves, from an exact search over every position of every robot. Stars: 3 at par, 2 within two moves, else 1. Hints open after the first move: first the cells beside the star where a robot would stop Zip light up, then the next move is ringed with an arrow (this one caps the stars at 2). The end screen explains why a helper had to move. XP is 30, plus 30/70 for Medium and Hard, plus 20 for 3 stars. The game remembers the last level picked. |
| **Dollar Game** | Conservation (a tap only moves money, so the total never changes), and that the order of moves doesn't matter | A village of villagers linked by lines; each holds some money, and some are in debt (negative numbers, and the mode says so). Tap a villager and they give $1 along each of their lines, and coins fly to the neighbours. Get everyone to $0 or more. Keys 1–7 tap a villager, Z undoes. The villagers are a cast (Ada, Bo, Cy, Dee, Eli, Fay and Gus), each with a colour, a hat or bow, a voice and their own lines. Their faces follow their money: a grin and sparkle when rich, a smile, a calm face at $0, worried brows and a sweat drop in debt, tears deep in debt. They blink, watch the coins go, wince as they give, catch what they get, cheer when they climb out of debt, mutter about their debts if left alone, and all celebrate at the end. Difficulty is a ladder of ten rungs, and each level is a band of them: Easy (rungs 1–3) goes from 5 villagers with at most one loop and par 2–4 to 6 villagers with par 4–6, always possible; Medium (rungs 1–3) goes from 6 villagers, par 4–7, to 7 villagers with 3 loops, par 6–9; Hard (rungs 1–4) goes from 7 villagers with 3–4 loops, par 7–10, to 5–6 loops and par 11–15. On Medium and Hard about 1 in 4 to 3 in 10 boards can't be done, and from the top of Medium those are only $1 short. Higher rungs also give *tight money*: less in total than the village has loops (down to $0), so only a few tap counts work, while a total of at least the loops can always be won. A run climbs a rung after a board done at par with no help, holds after 2 stars, and steps down after 1 star or with the stars capped, so it settles near the edge of what the player can do; the rung meter (pips by the level picker) shows where you are, and the end screen says which way the next board goes. Each level remembers its rung. Press "Can't be done" when the money adds up to less than $0; the proof adds everyone up. Par is the fewest taps, from an exact search over how many times each villager gives. Stars: 3 at par, 2 within two taps, else 1; a proof is worth 3. Hints open after the first tap: first the total, then a villager to tap (this one, or a wrong "Can't be done", caps the stars at 2). The end screen shows each villager's taps and why their order doesn't matter. XP is 30, plus 30/70 for Medium and Hard, plus 10 for each rung climbed within the level, plus 20 for 3 stars. The game remembers the last level picked. |
| **Code** | Asking the question that cuts the possibilities most (a yes or no can at best halve them, so it takes at least log₂ of the codes), and using every clue (no owl is wasted, so a rule the others already imply can't be real) | Find a secret 3-digit code, each digit 1 to 5 (▲ ■ ●). A parliament of owls each knows a topic, like "▲ compared with 3", and hides which of its rules is real. Set the three dials, then ask an owl about that code: it nods with a rising hoot for yes or shakes its head with a falling one for no, and the answer lands in a table of your questions (tap a row to put that code back on the dials). Tap an owl's rules to cross them out as you rule them out, and press Try when you know the code. Keys 1–6 ask an owl, Enter tries. The owls are a cast (Olive with glasses, grumpy Hugo, shy Wren, cheerful Juno, little Pip, sleepy Sage in a nightcap), each with a colour, a voice and their own lines. They blink, all look up at a dial as it turns and at the owl being asked, lean in with thought dots while thinking, roll their eyes when asked the same thing twice, grumble when one of them is asked three times running, doze off with a floating z after a long quiet spell and startle awake, gasp together at a wrong guess while the owl whose rule says no puffs up and says so, wave a wing when the hint picks them, and all flap, hop and hoot together when the code is cracked. Every board keeps two promises: the real rules allow exactly one code, and no owl is wasted. Each level is a clear step up: Easy is 4 owls with plain rules (one dial, or two dials compared), par 2–3; Medium 5 owls that add how many digits are even and whether the sum is odd, par 4; Hard 5 owls with at least one tricky topic (repeated digits, the 1s, where the biggest digit is, the sum compared with 9), par 5. Par is the fewest questions that find the code whatever the owls say, from an exact minimax over every way the rules could be set. Stars: 3 at par, 2 within two questions, else 1. Hints open after the first question: first how many codes still fit, then the best question, put on the dials with the owl waving (this one, or a wrong guess, caps the stars at 2). The end screen shows each owl's real rule, how many codes would fit without it, and the log₂ idea behind par. XP is 30, plus 30/70 for Medium and Hard, plus 20 for 3 stars. The game remembers the last level picked. |

### Training

The mental-math gym, lower on Home: warm-ups for the arithmetic the puzzles lean on.

| Mode | What it trains | How |
|---|---|---|
| **Sprint** | Raw speed | 30s – 5 min countdown. Pick operations (+ − × ÷ x² %) and level 1–10. Best score saved per setting. |
| **Survival** | Endurance | 3 hearts. Problems get harder every 5 solved, and new operations join in. How far can you go? |
| **Adaptive** | Staying at your edge | Endless. Each operation has its own level, moved by a *staircase*: fast & correct +0.35, slow & correct +0.1, miss −0.9. It settles around 70–80% success. |
| **Daily challenge** | Consistency | 20 problems seeded by the date (same for everyone), ramping easy → hard. Time + 5s per miss. |
| **Tricks** | Technique | 12 shortcuts (×11, squares ending in 5, near-100, difference of squares, complements, double-halve…), each explained from first principles with the algebra, a worked example and a 10-problem drill. |
| **Review** | Memory | Every miss or slow (> 8s) answer becomes a Leitner card. Boxes 1→5 with 1/2/4/8/16-day gaps; a miss resets to box 1. |
| **Which is bigger?** | Number sense / estimation | Two close expressions (products, fractions, percents, powers, roots). Score = right − wrong. |
| **Digit span** | Working memory | Recall a growing digit sequence, forwards or backwards. |

### Everything else

| Mode | What it trains | How |
|---|---|---|
| **Trophies** | Motivation | Level, title, badges, daily goal setting and the streak-freeze shop. |
| **Stats** | Feedback | Puzzles first: solves, how often you hit par, stars and impossible boards proved, per puzzle, plus your largest board, best run or streak, or the hardest Nim, Balance, Dots, Roll, Pancakes, Robots, Dollar Game or Code level won (with the best Dots time there). Then the activity calendar, and for Training the Sprint speed trend and per-operation speed and accuracy. Export/import backup. |

In the Training modes, answers advance automatically the moment they're correct (no Enter), so the only thing that limits speed is how fast you think. On touch devices an on-screen keypad replaces the system keyboard.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests: generators, tricks, solver, staircase, XP/levels, freezes
npm run test:coverage  # same tests plus a coverage report in coverage/
npm run build    # type-check + production build into dist/
```

### Claude Code commands

`.claude/commands/` has slash commands for the common jobs: `/check`, `/add-mode`, `/prototype-mode`, `/add-howto`, `/add-trick`, `/test-math`, `/change-math`, `/review-change` and `/fix-ci`. They are listed with what each does in `CLAUDE.md`. `/add-mode` designs a new mode with you first (prototypes in a dev-only lab at `/lab`, plus any new animations and sounds) and only builds it once you approve a direction.

## Tests

The unit tests in `src/lib/*.test.ts` pin down how the math works today, so a change can't quietly break it:

- **Generators:** every operation at every level gives a whole, non-negative answer that matches the text and fits the answer pad, with operands inside that level's ranges. Exact outputs for a fixed seed are locked in too.
- **Daily challenge:** the exact set for a known date, 20 distinct problems every day for a year, the same set for everyone on the same day.
- **Make 24:** the solver agrees with an independent brute force on all 1,820 sets of numbers from 1 to 13, and every solution it shows checks out. Exactly 458 hands can't make 24 and exactly 16 need a fraction, each listed. The expression checker's precedence, fractions and error messages are covered.
- **Slide:** every maths tile's sum equals its value, shuffles are always solvable, slides are reversible, drags follow the line toward the gap and commit at the right point, finished rows are detected, and the XP per solve.
- **Glow:** the solver agrees with a brute force over every 3×3 and 4×4 board (every press set tried), its answers always clear the board, unclearable boards are spotted, and scrambles are always solvable and never already dark.
- **Sum Trail:** touching (diagonals included) agrees with a row/column check for every pair of cells, every target is the sum of a real trail and a brute-force search over all trails finds it, refills only change the cleared cells, overshoot and undo while drawing, and the XP per trail.
- **Pour:** every move matches plain arithmetic for all jug states up to 6 litres, the shortest-path solver matches an independent brute force for every pair of jugs up to 8 litres, what can be made matches the gcd rule for jugs up to 15, and stars and XP are locked in. Every level's pool of boards is checked board by board (jug sizes, par in range, every impossible board failing the gcd rule), the Learn and Easy pools are rebuilt independently from brute force and the gcd rule, pool sizes are locked in, and dealing is checked for seeds, no repeats in a row and the planned share of impossible boards. Three jugs: every move matches plain arithmetic, the solver and its one-search pars match an independent flood for every set of jugs up to 9 litres, what can be made matches the gcd-of-three rule for every set up to 18 litres (the fact behind every impossible Trio board), and every Trio board is checked to need all three jugs, using the two-jug solver.
- **How to play:** the demo runner replays frames in order without changing earlier ones, still frames and loop lengths are right, every step keeps its caption to 8 words, and the sheet opens by itself only on a first visit to an unplayed puzzle. Pour's demos are replayed against Pour's own rules: every change of amounts is exactly one legal move made by the tap the game takes for it, the goal is reached in exactly par, the glow shows only when the target is made, and the "Can't be done" board really fails both the solver and the gcd rule it shows.
- **Puzzle stats:** solves, par rate (only over solves that recorded par), stars capped at 3 per board and proofs, per puzzle.
- **Nim:** a position is lost for the player to move exactly when every 8-4-2-1 column is even, checked against a full search of who wins from every position of 3 heaps up to 7 (and a sample of 4 heaps up to 9), Pi always plays a winning move when it has one and never slips, every normal start can be won by moving first against a Pi that never slips, and the heap sizes, slip chances and XP are locked in.
- **Balance:** every level can be won against Pi, the class-based solver (counting coins that could be heavy or light, only heavy, only light, or real) matches a brute force over every placement of up to 5 coins and over random positions, the classic limits hold (12 coins in 3 weighings but not 13, 13 with one real coin but not 14, 9 heavy coins in 2 but not 10, 6 v 6 fails for 12 coins and 4 v 4 works), following the coach wins on every branch Pi can take, and the levels and XP are locked in.
- **Dots:** the deck holds every colour set once with each colour on half the cards, every one of the 3,003 possible Learn tables has a group (exhaustive) and random Medium and Hard tables do too, the group finder matches a colour-counting brute force, whole games play out with the cards in play always even and the last cards always one group, tapping, take-backs and combos, hints that only rule out cards in no group, and the levels and XP are locked in.
- **Roll:** the die model matches a hand-written face-by-face die for all 24 orientations and every roll, every roll flips the turn parity, the parity rule matches a brute-force search for every goal on open 3×3 and 4×4 boards (exactly half of the 3×3 goals can be reached), par matches that search there and on boards with walls, every dealt board at every level is checked (size, walls never cutting the board, par in range and equal to brute force, impossible boards failing the parity rule and never next door), and seeds, no repeats in a row, stars and XP are locked in.
- **Pancakes:** a flip reverses exactly the top part, the gap count is zero only for a sorted stack, one flip changes the gap count by at most one (every stack up to 7 pancakes), the solver's flip count matches a brute-force search over every stack up to 6 pancakes and samples of 7 and 8, the known pancake numbers (3, 4, 5, 7, 8 flips for 3 to 7 pancakes), every dealt stack at every level is checked (size, par in range and right), and seeds, no repeats in a row, stars and XP are locked in.
- **Robots:** sliding matches a step-by-step model with walls stored as edges on random boards, walls are always stored on both cells and the border is closed, the solver's move count matches a search over every move sequence on 300 random boards (and with only Zip moving), its moves replay onto the star, every dealt board at every level is checked (size, robot count, distinct cells, par in range and right, a helper move in the solution, and Zip alone unable to match par, checked by the full search on Easy), the cells that would stop Zip on the star, and seeds, no repeats in a row, stars and XP are locked in.
- **Dollar Game:** a tap gives exactly one dollar per line and keeps the total, the order of taps doesn't change the result, the solver's par matches a search over real taps on random boards, boards with a negative total have no par, the line layout is connected with the right number of loops and no repeats, the pruned solver also matches that search on 7-villager boards with up to 6 loops, every rung of the ladder deals fair boards inside its par, loop and money ranges (only Medium and Hard deal impossible ones, tight rungs deal only tight boards), later rungs are never easier, the climb's up, hold and down steps stay inside the level, and stars, XP and tags.
- **Code:** every topic splits all 125 codes, the two promises match a plain count over all codes, the list of possible rule settings matches a brute-force check, par matches a plain minimax with no memo or shortcuts, the hint's question always finishes within par and playing the hints finds the secret, every level deals fair boards inside its par and code ranges with the right topics, the same seed deals the same board, and stars, XP and tags.
- **Tricks, Which is bigger?, staircase, review deck, XP, titles and badges:** each rule and threshold as it stands, including every puzzle badge.

If a test fails after a change, either the change broke the math or the rule changed on purpose. In the second case, update the test in the same pull request.

## CI and deploys

GitHub Actions runs two workflows:

- **CI** (`.github/workflows/ci.yml`): on every pull request, `npm ci`, type check, unit tests with coverage and a production build on Node 22, with the npm cache restored between runs. The coverage table shows on the run's summary page, and the full HTML report is attached to the run as an artifact.
- **Deploy** (`.github/workflows/deploy.yml`): on every push to `main`, runs CI first, then builds with the `/math-me/` base path and publishes `dist/` to GitHub Pages at https://utkarsh5026.github.io/math-me/. A copy of `index.html` is served as `404.html`, so deep links like `/tricks/near-100` load the app on refresh. It can also be run by hand from the Actions tab.

One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

The base path only applies on Pages (`BASE_PATH` env var); local dev and Vercel still serve from `/`.

## Deploy to Vercel

Import the repo in Vercel. It detects Vite automatically (build `npm run build`, output `dist`). `vercel.json` rewrites all paths to `index.html` so client-side routes like `/tricks/near-100` work on refresh. Or from the CLI:

```bash
npx vercel --prod
```

## Code map

- `src/lib/problems.ts`: level-based problem generators (answers always whole and non-negative)
- `src/lib/adaptive.ts`: staircase difficulty
- `src/lib/srs.ts`: Leitner spaced repetition
- `src/lib/tricks.ts`: techniques, explanations and generators
- `src/lib/target.ts`: Make-24 solver (exact rationals) and safe expression parser (no `eval`)
- `src/lib/compare.ts`: close-value pair generator
- `src/lib/glow.ts`: Glow boards, presses and the exact mod-2 (GF(2)) solver for par
- `src/lib/sumtrail.ts`: Sum Trail boards, targets that can always be made, drawing rules and scoring
- `src/lib/pour.ts`: Pour moves, the shortest-path solver used for par and hints, the board generator for each level and scoring
- `src/lib/howto.ts`: How to play demos as data: frames, the runner, house rules for a step, when the sheet opens by itself; `src/lib/pourHowto.ts` is Pour's three steps
- `src/lib/nim.ts`: Nim moves, the even-columns (XOR) rule, Pi's play, deals, scoring and where each candy sits in a mound
- `src/lib/balance.ts`: Balance cases, Pi's choice of result, the exact solver and the coach's weighing, levels and scoring
- `src/lib/dots.ts`: Dots deck, deals, the group finder, tapping and clearing, hints, levels and scoring
- `src/lib/roll.ts`: Roll's die orientations (exact integer rotations), rolling, the parity rule, the shortest-route solver for par and hints, the board generator for each level and scoring
- `src/lib/pancakes.ts`: Pancakes flips, the gap count, the exact solver (IDA*) for par and hints, the stack generator for each level and scoring
- `src/lib/robots.ts`: Robots walls and sliding, the exact solver (breadth-first over every robot position) for par and hints, the board generator for each level and scoring
- `src/lib/dollar.ts`: Dollar Game villages (random connected lines with a set number of loops), tapping, the exact solver for par and hints, the board generator for each level and scoring
- `src/lib/code.ts`: Code's owl topics and rules (as sets of codes), the two promises, every possible rule setting, the exact minimax for par and hints, the board generator for each level and scoring
- `src/lib/puzzle.ts`: the shared puzzle kit's rules: stars against par, board XP, the par-range label and the wrong "Can't be done" message
- `src/lib/storage.ts`: localStorage store, streaks, backups
- `src/lib/game.ts`: combos, XP, levels, badges, chest, freeze shop
- `src/lib/puzzleStats.ts`: per-puzzle progress for Stats (solves, par rate, stars, proofs)
- `src/lib/play.ts`: finishing a game (record session, queue misses for review, award XP and badges)
- `src/lib/sound.ts`: Web Audio sound effects (no audio files)
- `index.html`: the "Slide home" boot screen, scrambled candy tiles that slide into M-a-t-h-M-e while the app downloads. It is plain HTML and CSS inside `#root` so it paints before any JavaScript runs, React replaces it on its first render, and it only fades in after 0.3s so a fast load never flashes it
- `src/lib/theme.ts`: light/dark preference; colours are role-named tokens in `src/index.css`, with night values under `html.dark`
- `src/components/games.ts`: the puzzles and Training modes as listed on Home (shared with Stats)
- `src/components/HowTo.tsx`: the How to play sheet, the ghost hand, the **?** button and `useHowTo`; `PourHowTo.tsx` draws Pour's demo with the game's own pieces from `PourPieces.tsx`
- `src/components/PuzzleKit.tsx`: the shared puzzle kit's UI: the level bar (level picker, par range, new board), the "Can't be done" button and the press-and-hold button for hints that cost something
- `src/components/Prism.tsx`: the Dots prism tile, a polygon cut into one wedge per colour
- `src/components/Drill.tsx`: the shared answer loop (combos, keypad, Pi reactions, miss sheet)
- `src/components/Celebrate.tsx`: results screen, XP bar, level-up, badges, chest, confetti and the small spark `Burst`
- `src/components/Mascot.tsx`: Pi, drawn in SVG with 27 moods, and the `usePi` hook (a base mood plus one-shot reactions); the animations are in `src/components/mascot.css`
- `src/lab/Lab.tsx`: dev-only prototype lab at `/lab` (`npm run dev` only, not in production builds) where new modes are tried out as `src/lab/<mode>.proto.tsx` before they are built

## Ideas for later

See [`ROADMAP.md`](ROADMAP.md) for the plan: a shared puzzle kit, the next puzzles and a daily puzzle.


Leaderboards and sync (e.g. Supabase auth + a table), PWA/offline install, multiplayer races, fraction/decimal problems, Vedic-style cross-multiplication walkthroughs with step-by-step animations.
