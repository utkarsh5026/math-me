---
description: Add a new mental-math trick to the Tricks page, explained from first principles, with tests
argument-hint: <the technique, e.g. "multiply two numbers just above 100">
---

Add a new trick to `src/lib/tricks.ts`: $ARGUMENTS

Read the existing `TRICKS` entries and `src/lib/tricks.test.ts` first and match them.

## What a trick needs

- `id` (kebab-case, unique), `title`, `tagline`, `level` (`Starter`, `Core` or `Advanced`).
- `why`: two or three short paragraphs that explain from first principles why the technique works (the number property behind it), not only the steps. Someone who half-forgets the steps should be able to rebuild them from this.
- `identity`: the algebra in one line.
- `example`: a worked problem whose last step is `Answer: <number>`, and that number must be the true answer.
- `gen(rng)`: problems where the trick actually applies, with whole, non-negative answers that fit the answer pad (at most 9 digits). Keep them as hard as the trick's level suggests.

## Ground rules

- Do not change or reorder the existing tricks. Append the new one at the end.
- Check the math yourself before writing it down. If the technique only works for some numbers, make `gen` produce only those, and say so in `why`.
- Do not make up a technique. If you are not sure it is correct for every number `gen` can produce, say so and ask.

## Tests

In `src/lib/tricks.test.ts`:

- Add the new id to the end of the fixed-order list in the catalogue test. This is the one existing assertion you are expected to change, because the count goes up on purpose.
- Add a `describe` block for the new trick like the others: over a few thousand seeded samples, every answer equals the value worked out independently with `parse` from `src/test/math.ts`, every answer is `typeable`, and the operands stay in the range `gen` promises.

Update the trick count in `README.md` (Modes table) and check the `tricks3` badge text in `src/lib/game.ts` still reads correctly.

Run `npm run typecheck`, `npm run test:coverage` and `npm run build`, and tell me the trick, its range and what the tests check.
