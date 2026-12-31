# CLAUDE.md

Guidance for Claude (and any contributor) working on MathMe, a math puzzle app.

## The goal of this project

MathMe is a **math puzzle app for anyone**: puzzles you can start in seconds, play with your hands, and that keep getting deeper. Each puzzle is built on a real piece of mathematics (parity, invariants, number theory, logic, graphs, game strategy), and the fun is in *discovering* that structure, not in being told it.

Puzzles are the heart of the app and fill the Home screen. The original mental-math modes (Sprint, Survival, Adaptive, Daily Mix, Bigger?, Memory, Tricks, Review) stay as a **Training** section: warm-ups that sharpen the arithmetic the puzzles lean on.

Three things go together, and none wins over the others:

- **Maximum fun.** Every screen should feel like a toy, not a worksheet. Pieces move with springs, taps press down, a solve looks and sounds rewarding, and Pi (the mascot) reacts. If a puzzle works but feels flat, it isn't finished.
- **Real challenge.** Fun comes on top of real thinking. Never "fix" boredom by making puzzles easier, giving away moves, or rewarding guessing. Difficulty climbs (bigger boards, tighter par, trickier traps) so players stay at the edge of their ability, where they succeed roughly 70–80% of the time.
- **For anyone, with a high ceiling.** A first-time player, a child, or someone who "isn't a math person" should understand the rules from one screen and a first easy board, with no account or reading. Strong players should still find a ceiling worth chasing: optimal par, impossible boards to spot, hidden patterns to crack. When a puzzle explains itself, it teaches from first principles: why it works, not only the steps.

When a design choice comes up, ask: *does this make it more fun **and** keep it at least as hard, **and** can a newcomer still start in seconds?* If it trades one of these for another, find another way.

## Principles for new features and changes

1. **Every board is fair.** A generated board is either solvable or provably impossible, and the code knows which. Solvable boards come from a construction that guarantees it (like Slide's backward shuffles or Glow's presses on a dark board) or from an exact solver. If a puzzle offers "Impossible" as an answer, the impossibility must follow from something the player can see (an invariant: parity, colour count, gcd, a potential), and the reveal shows that reason.
2. **Par, not panic.** Puzzles are scored against **par**, the best possible result worked out by an exact solver (fewest moves, presses or pours, as in Glow). Puzzle modes count time up rather than down; countdown timers belong to the Training modes and to opt-in timed variants.
3. **Reward skill, not luck.** Combos reset on a miss, par bonuses need the optimum, and a wrong "Impossible" costs more than a wrong move so it can't be guessed. Keep new rewards (XP, gems, badges) tied to accuracy, optimality, speed or consistency.
4. **Let the structure show.** The best moment in a puzzle is seeing *why*: a parity colouring, a gcd, a winning pattern. Animate that reveal after a solve or a failed attempt. Hints, if a puzzle has them, come in steps after the player has tried: first a way of looking at the board, then where to look, and only last a single move.
5. **Animate feedback, not decoration.** Motion should tell the player something: a move landed, a piece is home, a row is done, par is still in reach, a solve. Use `motion/react` springs (see `Btn` in `src/components/ui.tsx`) and keep in-play animations fast so they never slow the player down.
6. **Never block the player's thinking.** No confirm steps, long transitions or modals in the middle of a puzzle or run. Undo is cheap. The immersive mode (`src/lib/immersive.ts`) hides the tab bar during play; keep it that way.
7. **Every mode needs juice.** Sound (`sfx` in `src/lib/sound.ts`), haptics (`buzz`), confetti (`Celebrate.tsx`) and Pi's moods (`Mascot.tsx`) are shared. Reuse them in new modes instead of writing one-off versions.
8. **Show the rules, don't write them.** Every puzzle has a How to play sheet: 2 to 4 self-playing mini boards made from its real pieces, with a ghost hand doing the taps and one short caption per step. It opens by itself on a first visit and from the **?** button afterwards. No image files and no paragraphs of rules. Each demo is plain data in `src/lib/<mode>Howto.ts`, replayed against the real rules in its test. Build one with `/add-howto`; Pour has the reference version.
9. **Respect everyone.** Support light and dark themes (role-named tokens in `src/index.css`, night values under `html.dark`), touch, mouse and keyboard, reduced motion, and the sound toggle. Keep text readable on candy colours (`text-deep`).
10. **Honest claims.** Say what a puzzle practises (planning, parity, deduction, spatial reasoning), never that the app raises IQ or "trains your brain": controlled studies find puzzle skills carry over to close cousins, not to intelligence in general.
11. **Correct math, always.** Solvers, checkers and par must be exact and tested against brute force on small boards (see `src/lib/glow.ts` and the rational solver in `src/lib/target.ts`; no `eval`). Training problems have whole, non-negative answers unless a mode says otherwise.

## Tech and layout

Pure frontend: Vite + React 19 + TypeScript + Tailwind v4, `motion` for animation, `canvas-confetti`, React Router. State lives in `localStorage` (`src/lib/storage.ts`); there's no backend.

- `src/lib/`: game logic with no UI (puzzle boards, generators and exact solvers, problem generators, adaptive staircase, SRS, XP/badges, tricks, sound, theme). Unit-tested in `*.test.ts`.
- `src/components/`: shared UI. `Drill.tsx` is the common answer loop for the Training modes; `Celebrate.tsx` the results/rewards screen; `ui.tsx` the chunky 3D buttons, cards and palette.
- `src/pages/`: one file per mode or screen.
- `src/lab/`: prototype lab (`/lab` under `npm run dev` and on Vercel preview deployments; left out of production). New modes are prototyped here as `<mode>.proto.tsx` before they are built; delete the prototype once the real mode exists. A PR that adds or changes a prototype gets a comment with direct `/lab/<mode>` links on its Vercel preview (`.github/workflows/lab-links.yml`).

See `README.md` for the full list of modes and mechanics, and `ROADMAP.md` for what's planned next and in what order. Update `ROADMAP.md` when you finish or change a planned item.

`docs/hooks/` is the backlog of ideas that make each existing game more fun and harder to put down: one file per game plus `shared.md` for systems every game uses, each item with a status, a spec and a log. Start with `docs/hooks/README.md`; work an item or add an idea with `/hook`.

`docs/feel/` is the plan for bringing every existing game up to the look and feel of Chaser and Hex: what that level is, a score and a build section for each game, the shared show kit, and the order. Start with `docs/feel/README.md`; take a game with `/lift`.

`docs/blender/` is the goal for the games we have: redesign every one of them with Blender, as far as its puzzle allows. It has an idea for each game, the order and how to make one (Nim is the example). Use any part of Blender the idea needs (simulation, cloth, water, animation, film-like light), and find a way to get it onto a phone. Pi and Ip are the same everywhere, but every game gets a world of its own (place, light, material, camera, colours), so no two feel alike. Start with `docs/blender/README.md`; take a game with `/lift`.

`docs/characters/` is the plan for a soft-toy cast made in Blender: the rules a character must pass (cute and welcoming, never scary), how models or pictures get into a game, and the steps in order. Start with `docs/characters/README.md`. Pi (guide, on the player's side) and Ip (naughty twin, only ever the opponent) are ready to use from `src/components/buddies/Buddy.tsx`; use `/add-character`.

`docs/sound/` is the roadmap for giving every game its own sounds: what stays the same everywhere, a voice proposed for each game, the shared work and the order. Start with `docs/sound/README.md`; when you lift a game, do its sound with it.

## Commands

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest unit tests
npm run typecheck  # tsc -b
npm run build      # type-check + production build
```

Before finishing a change, run `npm test` and `npm run build`. Put new game logic in `src/lib/` with tests, keep pages thin, and update `README.md` when you add or change a mode or mechanic. When a change is something players would notice and want to try (a new game, a new level or way to play, a twist in an old game), add a card at the top of `NEWS` in `src/lib/news.ts` so returning players see it in What's new on Home; leave out fixes and polish.

## Slash commands

Project commands for Claude Code live in `.claude/commands/`. Each one keeps the existing math behaviour and tests passing and asks instead of inventing rules.

- `/check`: run what CI runs (type check, tests with coverage, build) and report failures without changing anything.
- `/add-mode <idea>`: add a game mode in two stages. First design it: prototypes, look, animations and sounds that match the current style, shown in the dev-only lab, then stop for approval. Only then build it the way the existing modes are built, with its logic in `src/lib/`, tests and a coverage threshold.
- `/prototype-mode <idea>`: just the design stage of `/add-mode`: brainstorm the mode's look, flow, animations and sounds, and build throwaway prototypes at `/lab/<mode>` under `npm run dev`.
- `/add-howto <puzzle>`: give a puzzle its How to play sheet (self-playing mini boards made from its real pieces, a ghost hand, one caption per step), with tests that replay every demo against the real rules. `/add-mode` runs it for every new puzzle.
- `/add-trick <technique>`: add a trick to `src/lib/tricks.ts`, explained from first principles, with tests.
- `/test-math <module>`: add or strengthen tests for a `src/lib` module without touching app code.
- `/change-math <rule>`: change a rule on purpose and update the tests that pin it, in the same change.
- `/review-change [base]`: review a branch against this file and the math tests before a pull request.
- `/fix-ci [PR or run]`: find why CI failed and fix the cause without weakening any test.
- `/hook <item or idea>`: build an item from the hooks backlog in `docs/hooks/` by its ID, spec a 💡 idea, or add a new idea for a game.
- `/add-character <game or character>`: put Pi or Ip in a game, or make a new character in Blender and bring it in, with the size and speed limits that keep the app quick.
- `/lift <game>`: bring one existing game up to the level in `docs/feel/`: plan its moments, prototype looks in `/lab`, then build the one you pick.
