---
description: Add a new game mode the way the existing modes are built, with its logic in src/lib and tests that lock it in
argument-hint: <mode name and what it trains, e.g. "Fractions: compare two fractions under a timer">
---

Add a new game mode to MathMe: $ARGUMENTS

Read `CLAUDE.md` and the Modes table in `README.md` first. The goal is a mode that is fun and genuinely challenging. If the idea as described would make the math easier, give away answers or reward guessing, stop and say so before writing code.

## Ground rules

- Do not change how any existing mode, generator, trick, solver, XP rule or badge behaves. The tests in `src/lib/*.test.ts` lock that behaviour in. If an existing test fails, your change broke something: fix your change, never the test.
- Do not invent behaviour I did not ask for. If a rule of the new mode is unclear (scoring, timer, levels, when it ends), ask me before building it, or pick the simplest option that matches an existing mode and say which one you copied.
- Math must be exact: whole, non-negative answers unless the mode says otherwise, no `eval`, no floating-point comparisons for correctness (see the exact rational code in `src/lib/target.ts`).

## Where things go (follow the existing modes)

1. **Logic in `src/lib/<mode>.ts`**, with no React. Generators take an `Rng` from `src/lib/rng.ts` (default `Math.random`) so tests can pass `seeded(n)`. Look at `problems.ts`, `compare.ts` and `slide.ts` for the shape.
2. **Tests in `src/lib/<mode>.test.ts`**. Check answers with an independent method, not by calling the code under test again (see `src/test/math.ts`). Cover: every answer is correct and typeable on the answer pad, every level or setting stays in its stated range, a fixed seed gives a fixed output, and edge cases (smallest and largest level, empty or invalid input).
3. **Coverage**: add the new file to the `thresholds` glob in `vite.config.ts` so CI fails if its coverage drops.
4. **Page in `src/pages/<Mode>.tsx`**, kept thin. Reuse `Drill` for answer loops (it handles combos, keypad, Pi and the miss sheet), `Results`/`Celebrate` for the end screen, and `useImmersive` while playing. Finish a game with `completeDrill` or `completeOther` from `src/lib/play.ts` so sessions, review cards, XP and badges work the same as everywhere else.
5. **Wiring**: lazy route in `src/App.tsx`, a card on `src/pages/Home.tsx`, the new id in the `Mode` type in `src/lib/storage.ts`, and its label in `MODE_LABEL` in `src/pages/Stats.tsx`. If a badge should exclude the new mode (like `perfect` excludes memory, target and slide), say so and ask before changing badge rules.
6. **Juice**: use the shared `sfx`, `buzz`, confetti and Pi moods. Support light and dark themes with the role-named colour tokens, touch and keyboard.
7. **Docs**: add a row to the Modes table in `README.md`, and to the Tests and Code map sections if you added a lib file.

## Finish

Run `npm run typecheck`, `npm run test:coverage` and `npm run build`. All must pass, with no existing test edited. Then tell me in a few lines what the mode does, which files changed, what the new tests check, and any rule you had to choose yourself.
