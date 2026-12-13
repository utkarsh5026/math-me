---
description: Change a math rule on purpose (a range, a threshold, XP, a staircase step) and update the tests that pin it, in the same change
argument-hint: <the rule and the new value, e.g. "sprint level 3 multiplication up to 15 × 15">
---

Change this rule on purpose: $ARGUMENTS

The tests in `src/lib/*.test.ts` pin today's behaviour, so an intentional change has to update them knowingly. This command is for that, and only for exactly the change described above.

1. Find where the rule lives (usually a table or constant in `src/lib/`) and every test that pins it. The tests often keep their own copy of the table on purpose, for example the ranges in `problems.test.ts`.
2. Before editing, tell me in two or three lines what changes for the player, which other modes use the same rule (for example the daily challenge and survival both use `generate`), and whether it makes the game easier. `CLAUDE.md` says never to make the math easier to fix boredom; if this does, point that out and wait for my yes.
3. Make the change in the code and the matching change in the tests. Change only what the rule needs. Do not touch other rules, ranges or expected values.
4. If a locked-in exact output for a fixed seed changes, regenerate it from the new code and check a few of the new values by hand.
5. Update `README.md` if it states the old value (Game mechanics or Modes tables).

Run `npm run typecheck`, `npm run test:coverage` and `npm run build`. Then list every test you changed and why, so I can see in review that each one moved on purpose.
