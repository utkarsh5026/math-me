# MathMe: math puzzles for anyone

A bright, toy-like web app of math puzzles: slide tiles into order, switch off a board of bulbs, draw trails that add up, make 24 from four numbers. Each puzzle is easy to start and built on a real idea (parity, invariants, number sense, logic), so the deeper you go the more structure you find. Boards are always fair: solvable by construction or checked by an exact solver, which also works out **par**, the best possible score to chase. A **Training** section keeps the original mental-math gym (timed sprints, survival runs, adaptive practice, technique lessons, spaced review) for sharpening the arithmetic the puzzles use. Pi, a little pink brain, cheers you on.

It's a pure frontend (Vite + React + TypeScript + Tailwind, with Motion for animation and canvas-confetti for celebrations). Progress lives in `localStorage`, so there's no sign-up and it plays fully offline. An optional cloud backup (Supabase) copies it to a private anonymous account per browser; see [Cloud backup](#cloud-backup). It deploys as a static site.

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
| **Combos** | 3 right in a row = x2, 6 = x3, 10 = x4. A miss resets it. | Rewards accuracy over guessing. |
| **XP & levels** | Puzzles earn XP per solve, with bonuses for par, 3 stars and bigger boards (see each mode). In Training each right answer earns 10 × combo, +5 if under 1.5s. +20 for finishing any game. Level n → n+1 needs 100 + 60(n−1) XP. 10 titles, a new one every two levels: *Tinkerer, Explorer, Puzzler, Pattern Spotter, Solver, Planner, Strategist, Prover, Mastermind, Grandmaster*. | Makes small daily progress visible. |
| **Daily goal & chest** | Play 2/3/5 games a day (your pick) to open a chest: 20–60 gems, or 1-in-5 a streak freeze. | Spaced practice beats cramming. |
| **Streaks & freezes** | Freezes (50 gems) are spent automatically to cover missed days. | A single missed day doesn't wipe out weeks of habit. |
| **Badges** | 23 badges. Puzzle badges reward optimal play and proofs: par in Glow (and on a 5×5 board), par in Pour without help, 3 stars on every Pour board, beating Pi at Nim on Hard without the coach, the first and tenth correct "Impossible", and a Make 24 hand that only works through a fraction (16 of the 1,820 hands from 1–13). Training badges cover combos, speed, perfect runs, tricks and memory; others streaks and gems. | Point you at skills worth trying, and reward the best answer, not the fastest guess. |
| **Juice** | Spring animations, a 3D keypad, confetti, synthesized sound effects (toggle on Home), haptics on phones, and Pi's reactions. | It should feel fun. |

## Modes

### Puzzles

The heart of the app, and the top of Home.

| Mode | What it trains | How |
|---|---|---|
| **Make 24** | Flexible thinking | Use four numbers once with + − × ÷ to make 24. Exact-fraction solver guarantees a solution exists and can show one. |
| **Slide** | Planning and number sense | Sliding tiles in 3×3, 4×4 or 5×5. Numbers mode is the classic puzzle; Maths mode shows a sum on each tile (12÷4, √49…) and you order them by value. Tap, swipe, or drag a tile: the whole line follows your finger and snaps in past 40% (or on a flick). A finished row shines and hops, the last tile drops in on a solve, and in Numbers mode a tile pops when it reaches home (in Maths mode only while values are shown, so it never gives a sum away). Shuffles walk backwards from the solved board, so every puzzle is solvable. Fewest moves saved per size and mode. |
| **Glow** | Planning and parity (mod-2) reasoning | A board of bulbs joined by wires. Tap a bulb to flip it and the bulbs wired to it (its four neighbours): sparks run down the wires, and each neighbour switches as its spark lands: mint pops out of a dark socket, or sinks back into it. Hover or Tab to light up a bulb's wires first. Turn the whole 3×3, 4×4 or 5×5 board dark. Boards are made by pressing random cells on a dark board, so every one can be cleared. An exact mod-2 solver works out **par**, the fewest presses possible; matching it earns bonus XP. Fewest presses saved per size. |
| **Sum Trail** | Mental addition and planning | Draw one line through touching numbers on a 4×4 board (diagonals count) that adds up to the target, then lift to clear them. Go past the target and the line snaps. Numbers 1–9 or up to 20; 60s, 90s or Calm. Every target is taken from a trail that is really on the board, so it can always be made. 5 XP per number in the trail, times the combo. Best trail count saved per setting. Works with a finger, a mouse or a stylus (a palm resting on the screen is ignored once a pen is seen). |
| **Pour** | Logic, planning and divisibility | Two unmarked jugs, a tap and a sink: make an exact number of litres in either jug. Tap a jug to pick it up, then tap the tap to fill it, the sink to empty it or the other jug to pour into it. 14 boards over Learn, Easy, Medium and Hard, all open from the start; a few can't be done, and saying so correctly counts as a solve (a ladder of every amount you could ever make shows why). Par is the shortest solution, found by searching every state. Stars: 3 at par, 2 within two moves, else 1; a move made by Pi caps it at 2. Hints open after the first move: amounts made so far, Pi pointing at the next step, then hold-to-let-Pi-move. XP is 30, plus 20/40/70 by level, plus 20 for 3 stars. Best stars saved per board. |
| **Nim** | Strategy and binary (place value in base 2) | A duel against Pi with heaps of candies. Take as many as you like from one heap; whoever takes the last candy wins. Tap a candy to take it and every candy above it. The heaps are mounds of wrapped sweets on plates: hovering a candy lifts everything a tap would take, your candies arc down into your bowl, and Pi lights up its pick for half a second before its candies float up into Pi's bowl. When you win, the win screen shows Pi dizzy and waving a white flag. Easy is 3 heaps of up to 5, Medium 3 heaps of up to 7, Hard 4 heaps of up to 9; Pi plays the winning move whenever it has one, but slips a third of the time on Easy, a sixth on Medium and never on Hard. Every duel starts where moving first wins; a tricky start is one where the win is to let Pi go first, and you choose who starts. Hints: an 8-4-2-1 view of the heaps with each column's count (Pi always leaves every column even, and the view opens after a loss), then hold-to-let-Pi-coach one move. XP is 30, plus 20/40/70 by level, plus 20 for a win without coaching. Best win streak saved per level. |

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
| **Stats** | Feedback | Puzzles first: solves, how often you hit par, stars and impossible boards proved, per puzzle, plus your largest board, best run or streak, or the hardest Nim level beaten. Then the activity calendar, and for Training the Sprint speed trend and per-operation speed and accuracy. Cloud backup status and export/import backup. |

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

`.claude/commands/` has slash commands for the common jobs: `/check`, `/add-mode`, `/prototype-mode`, `/add-trick`, `/test-math`, `/change-math`, `/review-change` and `/fix-ci`. They are listed with what each does in `CLAUDE.md`. `/add-mode` designs a new mode with you first (prototypes in a dev-only lab at `/lab`, plus any new animations and sounds) and only builds it once you approve a direction.

## Tests

The unit tests in `src/lib/*.test.ts` pin down how the math works today, so a change can't quietly break it:

- **Generators:** every operation at every level gives a whole, non-negative answer that matches the text and fits the answer pad, with operands inside that level's ranges. Exact outputs for a fixed seed are locked in too.
- **Daily challenge:** the exact set for a known date, 20 distinct problems every day for a year, the same set for everyone on the same day.
- **Make 24:** the solver agrees with an independent brute force on all 1,820 sets of numbers from 1 to 13, and every solution it shows checks out. Exactly 458 hands can't make 24 and exactly 16 need a fraction, each listed. The expression checker's precedence, fractions and error messages are covered.
- **Slide:** every maths tile's sum equals its value, shuffles are always solvable, slides are reversible, drags follow the line toward the gap and commit at the right point, finished rows are detected, and the XP per solve.
- **Glow:** the solver agrees with a brute force over every 3×3 and 4×4 board (every press set tried), its answers always clear the board, unclearable boards are spotted, and scrambles are always solvable and never already dark.
- **Sum Trail:** touching (diagonals included) agrees with a row/column check for every pair of cells, every target is the sum of a real trail and a brute-force search over all trails finds it, refills only change the cleared cells, overshoot and undo while drawing, and the XP per trail.
- **Pour:** every move matches plain arithmetic for all jug states up to 6 litres, the shortest-path solver matches an independent brute force for every pair of jugs up to 8 litres, what can be made matches the gcd rule for jugs up to 15, and the board list, pars, stars and XP are locked in.
- **Puzzle stats:** solves, par rate (only over solves that recorded par), stars capped at 3 per board and proofs, per puzzle.
- **Nim:** a position is lost for the player to move exactly when every 8-4-2-1 column is even, checked against a full search of who wins from every position of 3 heaps up to 7 (and a sample of 4 heaps up to 9), Pi always plays a winning move when it has one and never slips, every normal start can be won by moving first against a Pi that never slips, and the heap sizes, slip chances and XP are locked in.
- **Tricks, Which is bigger?, staircase, review deck, XP, titles and badges:** each rule and threshold as it stands, including every puzzle badge.
- **Cloud sync:** every merge rule on its own (XP earned on two devices adds up, spending works, the better record wins in the right direction, badges keep the day first earned, review cards keep the later review), laws such as "merging when nothing changed changes nothing", and whole sync rounds against an in-memory server: two devices that played offline end up identical, a device that loses a race to save retries with the other copy, games played during a round aren't lost, and an unchanged round writes nothing. Signing in to another account on a second device adds that device's progress to the account exactly once.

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

## Cloud backup

Optional. Without the two environment variables below the app runs exactly as before, fully offline.

**How it works.** Each browser signs in as an anonymous Supabase user the first time (nothing to fill in). A few seconds after progress changes, when the tab comes back, and when the network returns, a sync round runs in the background:

1. Upload games finished since the last round. Games are a log that never changes, so the server keeps one copy of each and ignores repeats.
2. Download games that *other* devices uploaded since the last round.
3. Merge the rest of the save (XP, gems, badges, bests, review cards, settings) with the copy in the cloud. Each field has its own rule (`src/lib/sync.ts`): counters add what each side earned since the last copy both agreed on, records keep the better one, sets are unioned. The write says "only if the cloud is still at revision N", so two devices can't overwrite each other.
4. Apply the result here.

`localStorage` stays the main copy. A failed round changes nothing, and the game never waits on the network.

**Signing in with Google** (Stats → Cloud backup) lets progress follow a player to other devices. On the first device, Google is *attached* to the anonymous account (`linkIdentity`): the account id stays the same, so everything already saved stays put. On another device, signing in switches to that account; the sync state belongs to one account (`metaFor` in `src/lib/cloud.ts`), so it starts over and the first round *adds* that device's own progress to the account's, counting nothing twice. If the Google account already belongs to another MathMe account, the card offers "Sign in and combine". Signing out backs up first, then clears this device and starts a fresh anonymous account. Google refuses sign-in inside other apps' built-in browsers, so there the card asks the player to open MathMe in their normal browser.

**Setup.**

1. Create a Supabase project and apply `supabase/migrations/` to it (in the SQL editor, or with `supabase db push`). That creates the `progress` and `sessions` tables, with row-level security so each player can only touch their own rows.
2. In the dashboard: **Authentication → Sign In / Providers → Allow anonymous sign-ins**: on. Turning on the CAPTCHA option there too is a good idea, so bots can't mint accounts.
3. For Google sign-in: create an OAuth client (Web application) in Google Cloud with the authorized redirect URI `https://<project>.supabase.co/auth/v1/callback`, set its consent screen to **In production**, then in Supabase turn on **Authentication → Sign In / Providers → Google** (paste the client ID and secret) and **Allow manual linking**, and list the app's addresses under **Authentication → URL Configuration → Redirect URLs** (for example `http://localhost:5173/**` and your deployed site followed by `/**`). Until Google is on, the button says so instead of leaving the page.
4. Put the project URL and publishable key in `.env` (see `.env.example`). Both are public by design: row-level security, not the key, protects the data. For deploys, add the same two values as **repository variables** (Settings → Secrets and variables → Actions → Variables) for GitHub Pages, and as environment variables in the Vercel project.

It fits the free plan comfortably: a typical round sends a few hundred bytes and downloads only a revision number, unless another device changed something.

## Code map

- `src/lib/problems.ts`: level-based problem generators (answers always whole and non-negative)
- `src/lib/adaptive.ts`: staircase difficulty
- `src/lib/srs.ts`: Leitner spaced repetition
- `src/lib/tricks.ts`: techniques, explanations and generators
- `src/lib/target.ts`: Make-24 solver (exact rationals) and safe expression parser (no `eval`)
- `src/lib/compare.ts`: close-value pair generator
- `src/lib/glow.ts`: Glow boards, presses and the exact mod-2 (GF(2)) solver for par
- `src/lib/sumtrail.ts`: Sum Trail boards, targets that can always be made, drawing rules and scoring
- `src/lib/pour.ts`: Pour moves, the shortest-path solver used for par and hints, boards and scoring
- `src/lib/nim.ts`: Nim moves, the even-columns (XOR) rule, Pi's play, deals, scoring and where each candy sits in a mound
- `src/lib/storage.ts`: localStorage store, streaks, backups
- `src/lib/sync.ts`: merging two copies of a save, field by field (pure, tested)
- `src/lib/cloud.ts`: one sync round against any server (tested with an in-memory one)
- `src/lib/account.ts`: who is signed in, sign-in errors that come back in the address, in-app browser detection
- `src/lib/supabase.ts`: the Supabase server, anonymous and Google sign-in, sign-out, when rounds run, and the status shown on Stats
- `supabase/migrations/`: the database tables and their row-level security
- `src/lib/game.ts`: combos, XP, levels, badges, chest, freeze shop
- `src/lib/puzzleStats.ts`: per-puzzle progress for Stats (solves, par rate, stars, proofs)
- `src/lib/play.ts`: finishing a game (record session, queue misses for review, award XP and badges)
- `src/lib/sound.ts`: Web Audio sound effects (no audio files)
- `src/lib/theme.ts`: light/dark preference; colours are role-named tokens in `src/index.css`, with night values under `html.dark`
- `src/components/games.ts`: the puzzles and Training modes as listed on Home (shared with Stats)
- `src/components/Drill.tsx`: the shared answer loop (combos, keypad, Pi reactions, miss sheet)
- `src/components/Celebrate.tsx`: results screen, XP bar, level-up, badges, chest, confetti
- `src/components/Mascot.tsx`: Pi, drawn in SVG with six moods
- `src/lab/Lab.tsx`: dev-only prototype lab at `/lab` (`npm run dev` only, not in production builds) where new modes are tried out as `src/lab/<mode>.proto.tsx` before they are built

## Ideas for later

See [`ROADMAP.md`](ROADMAP.md) for the plan: a shared puzzle kit, the next puzzles (Nim against Pi, Pancakes, Balance…) and a daily puzzle.


Email sign-in for players without Google, daily-puzzle result charts, verified puzzle records, PWA/offline install, multiplayer races, fraction/decimal problems, Vedic-style cross-multiplication walkthroughs with step-by-step animations.
