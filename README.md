# MathMe: a mental-math gym

A small, fast web app that sharpens your brain with quick mental arithmetic: timed sprints, adaptive practice, technique lessons, spaced-repetition review and number-sense puzzles. It's a pure frontend (Vite + React + TypeScript + Tailwind). Progress lives in `localStorage`, so there's no backend or account, and it deploys to Vercel as a static site.

![Home](docs/screenshots/01-home.png)

## Modes

| Mode | What it trains | How |
|---|---|---|
| **Sprint** | Raw speed | 30s – 5 min countdown. Pick operations (+ − × ÷ x² %) and level 1–10. Best score saved per setting. |
| **Adaptive** | Staying at your edge | Endless. Each operation has its own level, moved by a *staircase*: fast & correct +0.35, slow & correct +0.1, miss −0.9. It settles around 70–80% success. |
| **Daily challenge** | Consistency | 20 problems seeded by the date (same for everyone), ramping easy → hard. Time + 5s per miss. |
| **Tricks** | Technique | 12 shortcuts (×11, squares ending in 5, near-100, difference of squares, complements, double-halve…), each explained from first principles with the algebra, a worked example and a 10-problem drill. |
| **Review** | Memory | Every miss or slow (> 8s) answer becomes a Leitner card. Boxes 1→5 with 1/2/4/8/16-day gaps; a miss resets to box 1. |
| **Which is bigger?** | Number sense / estimation | Two close expressions (products, fractions, percents, powers, roots). Score = right − wrong. |
| **Make 24** | Flexible thinking | Use four numbers once with + − × ÷ to make 24. Exact-fraction solver guarantees a solution exists and can show one. |
| **Digit span** | Working memory | Recall a growing digit sequence, forwards or backwards. |
| **Stats** | Feedback | Sprint speed trend, activity calendar, per-operation speed/accuracy, export/import backup. |

Answers advance automatically the moment they're correct (no Enter), so the only thing that limits speed is how fast you think. On touch devices an on-screen keypad replaces the system keyboard.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for generators, tricks, solver, staircase
npm run build    # type-check + production build into dist/
```

## Deploy to Vercel

Import the repo in Vercel. It detects Vite automatically (build `npm run build`, output `dist`). `vercel.json` rewrites all paths to `index.html` so client-side routes like `/tricks/near-100` work on refresh. Or from the CLI:

```bash
npx vercel --prod
```

## Code map

- `src/lib/problems.ts`: level-based problem generators (answers always whole and non-negative)
- `src/lib/adaptive.ts`: staircase difficulty
- `src/lib/srs.ts`: Leitner spaced repetition
- `src/lib/tricks.ts`: techniques, explanations and generators
- `src/lib/target.ts`: Make-24 solver (exact rationals) and safe expression parser (no `eval`)
- `src/lib/compare.ts`: close-value pair generator
- `src/lib/storage.ts`: localStorage store, streaks, backups
- `src/components/Drill.tsx`: the shared answer loop used by most modes

## Ideas for later

Leaderboards and sync (e.g. Supabase auth + a table), PWA/offline install, sound and haptics, multiplayer races, fraction/decimal problems, Vedic-style cross-multiplication walkthroughs with step-by-step animations.
