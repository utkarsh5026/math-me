# CLAUDE.md

Guidance for Claude (and any contributor) working on MathMe.

## The goal of this project

MathMe exists to make mental math **as interactive, animated and fun as possible for anyone**, while keeping it **genuinely challenging**.

These two halves go together. Neither one wins over the other:

- **Maximum fun.** Every screen should feel like a game, not a worksheet. Taps press down, right answers sound and look rewarding, streaks build up visibly and audibly, and Pi (the mascot) reacts. If a feature works but feels flat, it isn't finished.
- **Real challenge.** The fun comes on top of real mental effort. Never "fix" boredom by making the math easier, giving away answers, or rewarding guessing. Difficulty should rise to meet the player (staircase/adaptive levels, survival ramps, timers) so they stay at the edge of their ability, where they succeed roughly 70–80% of the time.
- **For anyone.** A first-time player, a child, or someone who "isn't a math person" should be able to start in seconds with no account or setup. Advanced players should still find a ceiling worth chasing. Explanations (like Tricks) teach from first principles: why it works, not only the steps.

When a design choice comes up, ask: *does this make it more fun **and** keep it at least as hard?* If it trades challenge for fun (or fun for challenge), find another way.

## Principles for new features and changes

1. **Animate feedback, not decoration.** Motion should tell the player something: correct, wrong, combo growing, level up, time running out. Use `motion/react` springs (see `Btn` in `src/components/ui.tsx`) and keep animations fast so they never slow down answering.
2. **Reward skill, not luck.** Combos reset on a miss, speed bonuses need correct answers, and misses go to Review. Keep new rewards (XP, gems, badges) tied to accuracy, speed or consistency.
3. **Never block the player's thinking.** Answers advance automatically the moment they're correct. Don't add confirm steps, long transitions or modals in the middle of a run. The immersive mode (`src/lib/immersive.ts`) hides the tab bar during play; keep it that way.
4. **Every mode needs juice.** Sound (`sfx` in `src/lib/sound.ts`), haptics (`buzz`), confetti (`Celebrate.tsx`) and Pi's moods (`Mascot.tsx`) are shared. Reuse them in new modes instead of writing one-off versions.
5. **Respect everyone.** Support light and dark themes (role-named tokens in `src/index.css`, night values under `html.dark`), touch and keyboard, and the sound toggle. Keep text readable on candy colours (`text-deep`).
6. **Correct math, always.** Generated problems must have whole, non-negative answers unless a mode says otherwise, and any solver or checker must be exact (see the rational solver in `src/lib/target.ts`; no `eval`).

## Tech and layout

Pure frontend: Vite + React 19 + TypeScript + Tailwind v4, `motion` for animation, `canvas-confetti`, React Router. State lives in `localStorage` (`src/lib/storage.ts`); there's no backend.

- `src/lib/`: game logic with no UI (problem generators, adaptive staircase, SRS, XP/badges, tricks, solvers, sound, theme). Unit-tested in `*.test.ts`.
- `src/components/`: shared UI. `Drill.tsx` is the common answer loop; `Celebrate.tsx` the results/rewards screen; `ui.tsx` the chunky 3D buttons, cards and palette.
- `src/pages/`: one file per mode or screen.
- `src/lab/`: dev-only prototype lab (`/lab` under `npm run dev`, left out of production builds). New modes are prototyped here as `<mode>.proto.tsx` before they are built; delete the prototype once the real mode exists.

See `README.md` for the full list of modes and mechanics.

## Commands

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest unit tests
npm run typecheck  # tsc -b
npm run build      # type-check + production build
```

Before finishing a change, run `npm test` and `npm run build`. Put new game logic in `src/lib/` with tests, keep pages thin, and update `README.md` when you add or change a mode or mechanic.

## Slash commands

Project commands for Claude Code live in `.claude/commands/`. Each one keeps the existing math behaviour and tests passing and asks instead of inventing rules.

- `/check`: run what CI runs (type check, tests with coverage, build) and report failures without changing anything.
- `/add-mode <idea>`: add a game mode in two stages. First design it: prototypes, look, animations and sounds that match the current style, shown in the dev-only lab, then stop for approval. Only then build it the way the existing modes are built, with its logic in `src/lib/`, tests and a coverage threshold.
- `/prototype-mode <idea>`: just the design stage of `/add-mode`: brainstorm the mode's look, flow, animations and sounds, and build throwaway prototypes at `/lab/<mode>` under `npm run dev`.
- `/add-trick <technique>`: add a trick to `src/lib/tricks.ts`, explained from first principles, with tests.
- `/test-math <module>`: add or strengthen tests for a `src/lib` module without touching app code.
- `/change-math <rule>`: change a rule on purpose and update the tests that pin it, in the same change.
- `/review-change [base]`: review a branch against this file and the math tests before a pull request.
- `/fix-ci [PR or run]`: find why CI failed and fix the cause without weakening any test.
