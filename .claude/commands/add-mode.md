---
description: Add a new game mode in two stages. First design it with me (prototypes, look, animations, sounds) and wait for my approval, then build it the way the existing modes are built, with its logic in src/lib and tests that lock it in
argument-hint: <mode name and what it trains, e.g. "Fractions: compare two fractions under a timer">
---

Add a new game mode to MathMe: $ARGUMENTS

Read `CLAUDE.md` and the Modes table in `README.md` first. The goal is a mode that is fun, genuinely challenging and looks like it belongs in this app. If the idea as described would make the math easier, give away answers or reward guessing, stop and say so before doing anything else.

This command has two stages, and the second one never starts without my say-so.

## Stage 1: design and prototype (no building yet)

Do everything in `.claude/commands/prototype-mode.md` for this mode: understand the idea and ask me your questions, study the current style, brainstorm how the mode should look and flow, which animations and sounds it reuses and which new ones it needs, then build throwaway prototypes in the dev-only lab (`src/lab/<mode>.proto.tsx`, at `/lab/<mode>` under `npm run dev`) and show them to me.

Work on a branch, not `main`. In this stage, change nothing outside `src/lab/`: no game logic, tests, routes, Home card, storage or sound changes.

**Then stop and wait.** Ask me which direction to build and whether the new animations and sounds are approved. Only my explicit approval of a direction (for example "go with B" or "build it") ends this stage. If I ask for changes, update the prototypes and show me again. If the idea changes a lot while we talk, go back through the design steps rather than patching the prototype.

Skip Stage 1 only if I say so in this request (for example "no prototype, just build it"), and even then describe the look, animations and sounds in a few lines before you start.

## Stage 2: build what I approved

Build the approved design and nothing more. If something I approved turns out not to work, tell me and ask before changing the design.

### Ground rules

- Do not change how any existing mode, generator, trick, solver, XP rule or badge behaves. The tests in `src/lib/*.test.ts` lock that behaviour in. If an existing test fails, your change broke something: fix your change, never the test.
- Do not invent behaviour I did not ask for. If a rule of the new mode is still unclear (scoring, timer, levels, when it ends), ask me before building it, or pick the simplest option that matches an existing mode and say which one you copied.
- Math must be exact: whole, non-negative answers unless the mode says otherwise, no `eval`, no floating-point comparisons for correctness (see the exact rational code in `src/lib/target.ts`).
- The look must match the approved prototype and the rest of the app: `PALETTE` and the role-named tokens in `src/index.css`, the components in `src/components/ui.tsx`, both light and dark themes, touch and keyboard.

### Where things go (follow the existing modes)

1. **Logic in `src/lib/<mode>.ts`**, with no React. Generators take an `Rng` from `src/lib/rng.ts` (default `Math.random`) so tests can pass `seeded(n)`. Look at `problems.ts`, `compare.ts` and `slide.ts` for the shape.
2. **Tests in `src/lib/<mode>.test.ts`**. Check answers with an independent method, not by calling the code under test again (see `src/test/math.ts`). Cover: every answer is correct and typeable on the answer pad, every level or setting stays in its stated range, a fixed seed gives a fixed output, and edge cases (smallest and largest level, empty or invalid input).
3. **Coverage**: add the new file to the `thresholds` glob in `vite.config.ts` so CI fails if its coverage drops.
4. **Page in `src/pages/<Mode>.tsx`**, kept thin. Reuse `Drill` for answer loops (it handles combos, keypad, Pi and the miss sheet), `Results`/`Celebrate` for the end screen, and `useImmersive` while playing. Finish a game with `completeDrill` or `completeOther` from `src/lib/play.ts` so sessions, review cards, XP and badges work the same as everywhere else.
5. **Wiring**: lazy route in `src/App.tsx`, the approved card on `src/pages/Home.tsx`, the new id in the `Mode` type in `src/lib/storage.ts`, and its label in `MODE_LABEL` in `src/pages/Stats.tsx`. If a badge should exclude the new mode (like `perfect` excludes memory, target and slide), say so and ask before changing badge rules.
6. **Juice**: use the shared `sfx`, `buzz`, confetti and Pi moods. Add the approved new sounds as new entries in `sfx` in `src/lib/sound.ts`, synthesized in the same style and behind the same sound toggle; never change an existing sound. Build the approved new animations with `motion/react` springs, keep in-play feedback fast, and check they still make sense with reduced motion. If a new animation or sound is useful to other modes, put it next to the shared ones rather than inside the page.
7. **How to play** (puzzles): do everything in `.claude/commands/add-howto.md`. The steps you approved in Stage 1 count as my OK on its step table. A puzzle isn't finished without one.
8. **Clean up the prototype**: delete `src/lab/<mode>.proto.tsx` once the real page exists. Keep the approved design (direction, colours, animations, sounds) for the pull request description.
9. **Docs**: add a row to the Modes table in `README.md`, and to the Tests and Code map sections if you added a lib file. Add a What's new card at the top of `NEWS` in `src/lib/news.ts` (`kind: 'game'`, today's date, a new unique id, the mode's route, a short title and one sentence on what to try), so returning players find the new mode. The game is searchable on Home by itself; add words people would type to `EXTRA` in `src/lib/search.ts` and pick its toy-box character in `src/lib/pals.ts`.

## Finish

Run `npm run typecheck`, `npm run test:coverage` and `npm run build`. All must pass, with no existing test edited. Then tell me in a few lines what the mode does, the How to play steps, how it follows the approved design, which files changed, what the new tests check, any new sounds or animations, and any rule you had to choose yourself.
