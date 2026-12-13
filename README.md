# math-me

Hard little math puzzles with animations that show *why* the answer works.

The point isn't drills. A drill trains recall speed; a puzzle trains search:
finding the way of looking at a problem in which the answer becomes obvious.
Every puzzle here ends with an animated reveal of that idea.

## Run it

```bash
npm install
npm run dev     # app
npm test        # engine tests (vitest)
```

## Layout

```
src/
  engine/          # pure TypeScript, no React: rng, puzzle kinds, solvers, ratings
    kinds/toggle.ts  # lights out, solved as a linear system mod 2
    rating.ts        # Elo per puzzle family, aims for a ~70% solve rate
    rng.ts           # seeded RNG, so every puzzle and the daily puzzle are reproducible
  scenes/          # "why" reveals, choreographed with mayonation
  ui/              # React components
  storage.ts       # ratings and streak in localStorage
```

Every puzzle kind implements `PuzzleKind<P, A>` in `src/engine/types.ts`:
generate from a seed, solve (the solver's work is the difficulty), check, and a
three-step hint ladder.

## Status

- [x] Lights out (invariants), 3x3 to 5x5, graded by the minimal number of presses
- [ ] Take-away game against a perfect computer (strategy)
- [ ] Counting shortest grid paths with blocked cells (counting)
- [ ] PWA install
