---
description: Add or strengthen tests for a src/lib module so its current behaviour is locked in, without changing the code
argument-hint: <module or file, e.g. "compare" or src/lib/srs.ts>
---

Add or strengthen the unit tests for: $ARGUMENTS

The point of these tests is to pin down how the math works **today**, so nobody (including you) can quietly change it later. You are writing tests, not changing the app.

## Steps

1. Read the module in `src/lib/`, its existing `*.test.ts`, and `src/test/math.ts`. Run `npm run test:coverage` to see which lines and branches are not covered yet.
2. Write tests for what is missing. Good tests here:
   - Check results with an independent method (`parse`, `typeable`, `exampleAnswer` in `src/test/math.ts`, a brute force, or a hand-worked value), never by calling the code under test a second time.
   - Use `seeded(n)` from `src/lib/rng.ts` for anything random, and sample enough (thousands) to hit every branch and every level.
   - Lock in exact outputs for one fixed seed, so a change to the generator shows up as a failing diff.
   - Cover the edges: lowest and highest level, out-of-range levels (they are clamped), empty input, and the exact thresholds in the rules (for example the staircase steps in `adaptive.ts` or the Leitner gaps in `srs.ts`).
   - For dates and time use fake timers, as `srs.test.ts` does.
3. Keep tables of ranges or rules in the test file as copies, as `problems.test.ts` does, so that changing a rule in the code means changing the test knowingly.

## Ground rules

- Do not edit anything outside the test files and `src/test/`. If a test can only pass by changing app code, stop.
- Do not assert behaviour you have not checked against the code. Every expected value comes from running or reading the real code, or from a calculation you show.
- If a test reveals what looks like a real bug (a wrong answer, a negative answer, an unsolvable puzzle), do not fix the app and do not hide it. Tell me what input gives what output and what you expected, and ask what to do.
- If the module is in the coverage `thresholds` in `vite.config.ts`, keep it at the thresholds. If it is not and is game logic, suggest adding it.

Finish with `npm run typecheck` and `npm run test:coverage`, and tell me how many tests you added, what they lock in, and the coverage for the module before and after.
