# MathMe roadmap

Where MathMe is going, in order. The goal is in `CLAUDE.md`: **math puzzles for anyone**, easy to start, each built on a real idea the player can discover, with a high ceiling. Training (the mental-math gym) stays as warm-ups.

Each phase leaves the app shippable. Within a phase, items are in the order I'd build them. Every new puzzle goes through `/prototype-mode` (designs in `/lab`, approved first) and then `/add-mode`.

Status: ✅ done · 🔨 in progress · ⏳ next · 💭 later

---

## Where we are

| Puzzle | Idea underneath | Fair boards | Par | "Impossible" | Hints |
|---|---|---|---|---|---|
| ✅ Slide | Permutations, planning | Backward shuffles | Best moves saved (no exact par) | n/a | No |
| ✅ Glow | Mod-2 algebra (GF(2)) | Presses on a dark board | Exact solver | Detects unclearable, not offered | No |
| ✅ Sum Trail | Addition, paths | Targets from real trails | n/a (timed) | n/a | No |
| ✅ Pour | gcd, Bézout | BFS over all states | Exact (BFS) | ✅ with gcd ladder | ✅ 3 steps |
| ✅ Make 24 | Expression trees, fractions | Exact rational solver | n/a | Solver knows, not offered | Show solution |

Pour is the model: par from an exact solver, stars, an "Impossible" answer whose proof the player can see, and a hint ladder that only opens after a try. The phases below bring the rest of the app up to that standard, then add puzzles that use it.

---

## Phase 1: Finish the pivot

The app's Home screen says "puzzles", but the reward and progress systems still assume mental-math drills. Small changes, big effect on how the app feels.

| | Item | Why |
|---|---|---|
| ⏳ | **Home grid fits any number of puzzles.** Five cards in a 2-column grid leave one alone; make the last odd card span both columns (or feature one puzzle a day). | Every new puzzle changes the count. |
| ⏳ | **Puzzle badges.** Today's 15 badges are mostly combos and answer speed. Add: first par in each puzzle, 3 stars on every Pour board, "Proved it" (first correct Impossible), "Prover" (10), clear a 5×5 Glow at par, Make 24 fraction trap. | Rewards should match what the app is now about: optimal play and proofs (principle 3). |
| ⏳ | **Level titles.** *Counter → Grandmaster* uses arithmetic names (*Times-Tabler*, *Human Abacus*). Pick names that fit puzzles too. | Small, but it's what players see on every results screen. |
| ⏳ | **Stats for puzzles.** Stats shows Sprint speed and time per answer only. Add a Puzzles panel: solves, par rate, stars, impossibles proved, per puzzle. | Progress you can see is what keeps people coming back. |
| ⏳ | **README screenshots.** They show the old drill Home. Retake Home, Pour, Glow, Slide. | First impression on GitHub. |

## Phase 2: A shared puzzle kit

Pour built par, stars, hints and the Impossible flow inside its own page. Pull the reusable parts out so each new puzzle costs less and they all feel the same.

| | Item | Why |
|---|---|---|
| ⏳ | **`src/lib/puzzle.ts`: scoring.** Stars from moves vs par (3 at par, 2 within a margin, 1 otherwise, hint caps at 2), XP by level, best-per-board storage keys. Tested once. | One rule for "how good was that solve" across every puzzle. |
| ⏳ | **Board-list screen component.** Learn / Easy / Medium / Hard groups with stars per board, as in Pour. | Every puzzle with fixed boards needs it. |
| ⏳ | **Impossible button + reveal component.** A wrong claim costs more than a wrong move (principle 3); a right one plays a reveal slot the puzzle fills (Pour's gcd ladder, Glow's unclearable pattern, Make 24's reachable totals). | Spotting impossibility is the app's signature move; it should look and score the same everywhere. |
| ⏳ | **Hint ladder component.** Opens after the first move; three steps: a way of looking, where to look, one move (principle 4). | Pour already proved the pattern. |
| ⏳ | **Bring Glow and Make 24 onto the kit.** Glow gets stars against its exact par and optional unclearable boards (4×4 and 5×5 have them). Make 24 gets the Impossible answer and fraction-trap hands (16 hands from 1–13 need a fraction; 458 of 1,820 can't make 24). | Both already have the exact solvers; they're missing only the game around them. |

## Phase 3: New puzzles

In the order I'd build them. Each line names the idea, where impossible boards come from, and how par is computed, because those decide whether a puzzle fits the rules in `CLAUDE.md`.

| | Puzzle | Player does | Idea to discover | Impossible boards | Par / solver | Size |
|---|---|---|---|---|---|---|
| ⏳ 1 | **Nim against Pi** | Take counters from one pile per turn; last counter wins. Levels: one pile take 1–3 → many piles → Wythoff (move a queen toward the corner). | Losing positions: multiples of 4, then XOR = 0, then golden-ratio pairs. | "Can you still win from here?" positions that are already lost against perfect play. | Exact win/lose table (small state space); Pi plays perfectly at Hard, makes mistakes at Easy. | Small |
| ⏳ 2 | **Pancakes** | Flip the top part of a stack to sort it. | Gap counting: one flip closes at most one gap, so flips ≥ gaps. | None needed; burnt-side variant adds the challenge. | Exact IDA* with the gap bound; instant up to ~12 pancakes. | Small |
| ⏳ 3 | **Balance** | Weigh coins on a two-pan scale to find the fake within N weighings. | Each weighing has 3 outcomes, so N weighings separate at most 3ᴺ cases. | Too many coins for the weighings allowed (e.g. 10 coins, 2 weighings). | Counting bound + an adversarial checker that picks the fake to be as unhelpful as possible. | Medium |
| 💭 4 | **Three jugs** (Pour level pack) | Pour with three jugs, or with a fixed total of water. | gcd of three numbers; conservation of total water. | gcd and total-volume traps. | Same BFS, bigger state space. | Small |
| 💭 5 | **Dollar Game** | Dots on a network hold money (some in debt); tap a dot to give $1 to each neighbour. Clear all debt. | Order of moves doesn't matter; winnability depends on money vs number of loops. | Too little money for the network's loops; proved by a "burning" animation. | Exact (Dhar's burning algorithm). Uses negative numbers, so the mode says so. | Medium |
| 💭 6 | **Loop** (Slitherlink) | Draw one closed loop; each number says how many of its sides the loop uses. | Inside/outside: crossing the loop always switches sides. | None; every board has one solution. | Generator that guarantees a unique solution. | Medium |
| 💭 7 | **Wrap** (Slide variant) | Slide rows and columns that wrap around the edges. | On odd-sized grids every move is an even permutation, so half the shuffles are unsolvable. | Odd-permutation boards on odd grids; proved by counting swaps. | Parity check (exact); par is hard, so stars use a bound. | Medium |
| 💭 8 | **Cut** (Hackenbush) | Cut sticks from a drawing; whatever loses its link to the ground falls. Last to cut wins. | Positions add like numbers, including fractions. | Lost positions, as in Nim. | Exact for small drawings. | Medium |

## Phase 4: A daily puzzle and habits

| | Item | Why |
|---|---|---|
| 💭 | **Daily Puzzle.** One board a day, the same for everyone (seeded by the date, no backend), rotating across puzzles, with shared par. Sits at the top of Home; Daily Mix stays in Training. | A shared daily board is the simplest habit loop that needs no server. |
| 💭 | **Streaks count puzzles, gently.** Keep freezes; consider "5 of 7 days" so a hard puzzle near midnight isn't a threat. | Streak anxiety pushes players to easy games, which works against real challenge. |
| 💭 | **Lessons for one-time insights.** Conway's Soldiers, the mutilated chessboard and similar "aha" puzzles become interactive lessons (play, fail, see the proof) next to Tricks. | They're brilliant once, but don't replay as games. |

## Not planned, and why

| Idea | Why not (for now) |
|---|---|
| Kelly coin betting | Results are mostly luck, which breaks "reward skill, not luck". Could return only if scored on the betting decision. |
| Reverse Game of Life | Too far from "anyone can start in seconds". |
| Knots (tricolouring) | Fascinating, but a large build for a narrow audience. |
| Fold-and-cut | Very large build (paper folding geometry). |
| Leaderboards, accounts, sync | Needs a backend; the app is deliberately local-only. Revisit after Phase 4. |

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
