# MathMe roadmap

Where MathMe is going, in order. The goal is in `CLAUDE.md`: **math puzzles for anyone**, easy to start, each built on a real idea the player can discover, with a high ceiling. Training (the mental-math gym) stays as warm-ups.

Each phase leaves the app shippable. Within a phase, items are in the order I'd build them. Every new puzzle goes through `/prototype-mode` (designs in `/lab`, approved first) and then `/add-mode`.

Status: ✅ done · 🔨 in progress · ⏳ next · 💭 later

### Two notes from the research

- **No brain-training claims.** Controlled studies find that puzzle and brain games make you better at that game and close cousins of it, but not smarter in general (Simons et al. 2016; Sala & Gobet 2019; dual n-back in Redick et al. 2013). The one area with solid carry-over is **spatial** skill, which also gives a small, real boost to math (Uttal et al. 2013; Hawes et al. 2022). So MathMe never promises to raise IQ or "train your brain"; it says what a puzzle actually practises. It also gives spatial puzzles (like Roll, below) a real place.
- **Score two things that trade off.** Following Zachtronics: where it fits, show two results that pull against each other (fewest moves and fastest time, say). Optimising one usually costs the other, so almost every player beats their own or the typical result on one of them, which keeps strong players coming back without leaderboards.

---

## Where we are

| Puzzle | Idea underneath | Fair boards | Par | "Impossible" | Hints |
|---|---|---|---|---|---|
| ✅ Slide | Permutations, planning | Backward shuffles | Best moves saved (no exact par) | n/a | No |
| ✅ Glow | Mod-2 algebra (GF(2)) | Presses on a dark board | Exact solver | Detects unclearable, not offered | No |
| ✅ Sum Trail | Addition, paths | Targets from real trails | n/a (timed) | n/a | No |
| ✅ Pour | gcd, Bézout | BFS over all states | Exact (BFS) | ✅ with gcd ladder | ✅ 3 steps |
| ✅ Make 24 | Expression trees, fractions | Exact rational solver | n/a | Solver knows, not offered | Show solution |
| ✅ Nim | Binary, XOR | Every start winnable by moving first; tricky starts are won by letting Pi go first | n/a (a duel; best win streak) | Tricky starts: choose who goes first | ✅ 8-4-2-1 view, then hold for Pi's coaching |

Pour is the model: par from an exact solver, stars, an "Impossible" answer whose proof the player can see, and a hint ladder that only opens after a try. The phases below bring the rest of the app up to that standard, then add puzzles that use it.

---

## Phase 1: Finish the pivot ✅

The app's Home screen said "puzzles", but the reward and progress systems still assumed mental-math drills. Done: puzzle solves now record whether they hit par, their stars and any board proved impossible, and the rewards and stats read from that.

| | Item | What shipped |
|---|---|---|
| ✅ | **Home grid fits any number of puzzles.** | With an odd count, the last puzzle card spans both columns in a wide layout, so the grid always ends flush. |
| ✅ | **Puzzle badges.** | 8 new (23 in all): *Outplayed* (beat Pi at Nim on Hard, no coach), *Lights Out* (Glow at par), *Blackout* (5×5 Glow at par), *Measured* (Pour at par, no help), *Full Marks* (3 stars on all 14 Pour boards), *Proved It* (first correct Impossible), *Prover* (10), *Fraction Trap* (a Make 24 hand that only works through a fraction: 16 of the 1,820 hands). Prover counts every correct call, so for now it can be reached by re-proving Pour's two impossible boards; once Phase 2 adds impossible boards to Glow and Make 24, consider counting distinct boards. |
| ✅ | **Level titles.** | *Tinkerer, Explorer, Puzzler, Pattern Spotter, Solver, Planner, Strategist, Prover, Mastermind, Grandmaster*. |
| ✅ | **Stats for puzzles.** | A Puzzles panel per puzzle (solves or wins, at-par rate, stars, impossibles proved, largest board / best run / hardest Nim level / best streak / fraction traps) and top tiles for solved, at par and proved. Training's charts sit under their own heading. Logic in `src/lib/puzzleStats.ts`, tested. Sessions saved before this change have no par flag and are left out of the par rate. |
| ✅ | **README screenshots.** | Retaken: Home, Pour, Glow, Slide, Stats and Trophies, plus Home and Stats in dark mode. |

## Phase 2: A shared puzzle kit

Pour built par, stars, hints and the Impossible flow inside its own page. Pull the reusable parts out so each new puzzle costs less and they all feel the same.

| | Item | Why |
|---|---|---|
| ⏳ | **`src/lib/puzzle.ts`: scoring.** Stars from moves vs par (3 at par, 2 within a margin, 1 otherwise, hint caps at 2), XP by level, best-per-board storage keys. Tested once. | One rule for "how good was that solve" across every puzzle. |
| ⏳ | **Board-list screen component.** Learn / Easy / Medium / Hard groups with stars per board, as in Pour. | Every puzzle with fixed boards needs it. |
| ⏳ | **Impossible button + reveal component.** A wrong claim costs more than a wrong move (principle 3); a right one plays a reveal slot the puzzle fills (Pour's gcd ladder, Glow's unclearable pattern, Make 24's reachable totals). | Spotting impossibility is the app's signature move; it should look and score the same everywhere. |
| ⏳ | **Two results per solve.** Moves against par *and* time, with your best of each saved per board, in the shared scoring. | The trade-off note above; no backend needed. |
| ⏳ | **Hint ladder component.** Opens after the first move; three steps: a way of looking, where to look, one move (principle 4). | Pour already proved the pattern. |
| ⏳ | **Bring Glow and Make 24 onto the kit.** Glow gets stars against its exact par and optional unclearable boards (4×4 and 5×5 have them). Make 24 gets the Impossible answer and fraction-trap hands (16 hands from 1–13 need a fraction; 458 of 1,820 can't make 24). | Both already have the exact solvers; they're missing only the game around them. |

## Phase 3: New puzzles

In the order I'd build them. Each line names the idea, where impossible boards come from, and how par is computed, because those decide whether a puzzle fits the rules in `CLAUDE.md`.

| | Puzzle | Player does | Idea to discover | Impossible boards | Par / solver | Size |
|---|---|---|---|---|---|---|
| ✅ 1 | **Nim against Pi** | Take counters from one pile per turn; last counter wins. Levels: one pile take 1–3 → many piles → Wythoff (move a queen toward the corner). | Losing positions: multiples of 4, then XOR = 0, then golden-ratio pairs. | "Can you still win from here?" positions that are already lost against perfect play. | Exact win/lose table (small state space); Pi plays perfectly at Hard, makes mistakes at Easy. | Small. **Built:** the many-heaps level (XOR), as Easy, Medium and Hard. Not yet: the one-pile take 1–3 and Wythoff stages; a queen-board Wythoff mode is on the branch `claude/corner-mode`. |
| ⏳ 2 | **Dots** (Projective Set) | Cards carry coloured dots; pick any group of cards where every colour appears an even number of times. Race the clock through the deck. | It's XOR again, as in Nim. With 6 colours and 7 cards, 127 possible groups share only 64 odd/even patterns, so two groups match and combining them leaves a valid set: **there is always a set** (pigeonhole). | None: the pigeonhole argument guarantees a set on every deal, which the reveal can show. | Bitmask check over all 127 groups; instant. | Small |
| ⏳ 3 | **Pancakes** | Flip the top part of a stack to sort it. | Gap counting: one flip closes at most one gap, so flips ≥ gaps. | None needed; burnt-side variant adds the challenge. | Exact IDA* with the gap bound; instant up to ~12 pancakes. | Small |
| ⏳ 4 | **Balance** | Weigh coins on a two-pan scale to find the fake within N weighings. | Each weighing has 3 outcomes, so N weighings separate at most 3ᴺ cases. | Too many coins for the weighings allowed (e.g. 10 coins, 2 weighings). | Counting bound + an adversarial checker that picks the fake to be as unhelpful as possible. | Medium |
| ⏳ 5 | **Robots** (sliding robots) | Robots slide in a straight line until they hit a wall or another robot. Get one robot to the target. | Move another robot first to make a wall to stop against. | Targets no sequence can reach, found by the solver. | Exact BFS over robot positions, like Pour. | Medium |
| ⏳ 6 | **Roll** (rolling die) | Tip a die across a grid, edge over edge, to reach the goal with a chosen face up and turned a chosen way (walls make it harder). | Every roll changes the square's colour (as on a chessboard) *and* gives the die a quarter turn, which flips the parity of its orientation. The two always change together, so only half of all (square, orientation) goals can be reached. (Which face is on top alone is never blocked on an open grid.) Spatial reasoning, the skill with the best evidence of carrying over to math. | Goals whose orientation parity doesn't match the square colour; the reveal colours the board and counts quarter turns. | Exact BFS over (square, orientation): 24 orientations per square. | Medium |
| 💭 7 | **Three jugs** (Pour level pack) | Pour with three jugs, or with a fixed total of water. | gcd of three numbers; conservation of total water. | gcd and total-volume traps. | Same BFS, bigger state space. | Small |
| 💭 8 | **Code** (code deduction) | Find a secret 3-digit code (digits 1–5) by asking hidden-rule cards only ✓ or ✗ about your guesses. | Ask the question that cuts the possibilities most; every card is needed, so a rule that others already imply can't be a card's rule. | None; every puzzle has exactly one code. | Exact search over all 125 codes and rule choices. Our own name and cards (the idea comes from a commercial board game). | Medium |
| 💭 9 | **Dollar Game** | Dots on a network hold money (some in debt); tap a dot to give $1 to each neighbour. Clear all debt. | Order of moves doesn't matter; winnability depends on money vs number of loops. | Too little money for the network's loops; proved by a "burning" animation. | Exact (Dhar's burning algorithm). Uses negative numbers, so the mode says so. | Medium |
| 💭 10 | **Loop** (Slitherlink) | Draw one closed loop; each number says how many of its sides the loop uses. | Inside/outside: crossing the loop always switches sides. | None; every board has one solution. | Generator that guarantees a unique solution. | Medium |
| 💭 11 | **Mines** (no-guess, with twists) | Small Minesweeper boards solvable by logic alone, each with a twist ("all mines touch", "no three in a row"). | Two simple rules combine into a surprising proof. | None; generator guarantees no guessing. | Logic solver that also grades difficulty. | Medium |
| 💭 12 | **Wrap** (Slide variant) | Slide rows and columns that wrap around the edges. | On odd-sized grids every move is an even permutation, so half the shuffles are unsolvable. | Odd-permutation boards on odd grids; proved by counting swaps. | Parity check (exact); par is hard, so stars use a bound. | Medium |
| 💭 13 | **Cut** (Hackenbush) | Cut sticks from a drawing; whatever loses its link to the ground falls. Last to cut wins. | Positions add like numbers, including fractions. | Lost positions, as in Nim. | Exact for small drawings. | Medium |
| 💭 14 | **Hex** | Take turns claiming hexagons to connect your two sides. | A draw is impossible; bridge and ladder patterns win. | Lost positions, as in Nim. | Exact on small boards; needs an AI for bigger ones. | Medium |

## Phase 4: A daily puzzle and habits

| | Item | Why |
|---|---|---|
| 💭 | **Daily Puzzle.** One board a day, the same for everyone (seeded by the date, no backend), rotating across puzzles, with shared par. Sits at the top of Home; Daily Mix stays in Training. | A shared daily board is the simplest habit loop that needs no server. |
| 💭 | **Streaks count puzzles, gently.** Keep freezes; consider "5 of 7 days" so a hard puzzle near midnight isn't a threat. | Streak anxiety pushes players to easy games, which works against real challenge. |
| 💭 | **Lessons for one-time insights.** Conway's Soldiers, the mutilated chessboard and similar "aha" puzzles become interactive lessons (play, fail, see the proof) next to Tricks. | They're brilliant once, but don't replay as games. |

## Cloud (Supabase, free plan)

The browser's copy stays the main one and the game never waits on the network; the cloud is a backup and a meeting point. Everything here is sized for the free plan (500 MB, 5 GB egress a month).

| | Item | Why |
|---|---|---|
| ✅ | **Anonymous accounts and sync.** Every browser gets a private anonymous account; progress and games sync in the background with per-field merge rules (`src/lib/sync.ts`). | Progress survives as a backup, and it's the base for everything below. |
| ✅ | **Sign in with Google.** Attaches Google to the anonymous account (same id, so progress stays put); on another device, signing in adds that device's progress to the account. Needs no email sender. | Sync only pays off across devices once an account can be reached from two. |
| ⏳ | **CAPTCHA on sign-in** (Cloudflare Turnstile). Stops bots minting anonymous accounts; then the per-IP sign-in limit can be raised for classrooms. | Abuse protection before a public launch. |
| 💭 | **Email sign-in** (one-time code) for players without Google. Needs custom SMTP and a domain: Supabase's built-in email only reaches the project's own team. | Not everyone has, or may use, a Google account. |
| 💭 | **Daily Puzzle result charts.** After solving, see how many moves everyone took, with par marked; daily totals rolled up by `pg_cron`. | Comparison without leaderboards, as in the two-results note. |
| 💭 | **Verified puzzle records.** Send the moves, an Edge Function replays them with the same `src/lib` code. | Records nobody can fake; checking a solution is cheap even when finding one isn't. |
| 💭 | **Difficulty counters.** Attempts, solves, hints and quits per board per day (counters, not events). | Real data for the 70–80% success target and board order. |

## Not planned, and why

| Idea | Why not (for now) |
|---|---|
| Kelly coin betting | Results are mostly luck, which breaks "reward skill, not luck". Could return only if scored on the betting decision. |
| Reverse Game of Life | Too far from "anyone can start in seconds". |
| Knots (tricolouring) | Fascinating, but a large build for a narrow audience. |
| Fold-and-cut | Very large build (paper folding geometry). |
| Dual n-back | The research shows it doesn't transfer beyond itself, and it's a drill, not a puzzle. Memory already covers working memory. |
| Cryptic crossword clues | Language, not math, and English-only. |
| Attention / inspection games (*Papers, Please*-style) | Not math, and too close to a specific commercial game. |
| Laser optics and quantum interference | Physics rather than math, and a large build. |
| RoboZZle-style programming puzzles | Fun for programmers, but steep for "anyone". Maybe later as a level pack idea. |
| Jelly-style sliding blobs | Depends entirely on hand-made levels; we'd have to design every one ourselves. |
| Public leaderboards | Rank lists push players toward easy, safe play. Result charts (below) give the same pull without it. |

---

## Checklist for every new puzzle

1. `/prototype-mode`: two or three directions in `/lab/<mode>`, approved before building.
2. Logic in `src/lib/<mode>.ts` with no UI; solver and par **tested against brute force** on small boards; impossible boards tested against the invariant.
3. Page in `src/pages/`, using the puzzle kit (Phase 2) for stars, hints and the Impossible answer.
4. Juice: `sfx`, `buzz`, Pi's moods, confetti on a solve; light and dark; touch, mouse and keyboard; reduced motion.
5. A Home card, at least one badge, a coverage threshold, and a README row.
6. Update this file.

## Open questions

- **Name.** Keep "MathMe", or a name that says "puzzles"?
- **Pi as an opponent.** Nim makes Pi a rival for the first time. Should Pi gloat when it wins, or stay friendly?
- **Fixed boards or endless.** Pour uses 14 hand-picked boards. New puzzles could do the same, or generate endless boards by difficulty. Hand-picked teaches better; endless replays longer.
