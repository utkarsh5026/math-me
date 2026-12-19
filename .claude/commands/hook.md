---
description: Work on the hooks backlog in docs/hooks: build an item by its ID, spec a 💡 idea, or add a new idea for a game
argument-hint: <item ID like mines-1 or G1, or "idea <game>: <your idea>">
---

Work on the hooks backlog: $ARGUMENTS

The backlog in `docs/hooks/` lists ideas that make each game more fun and harder to put down, one file per game plus `shared.md`. Read `docs/hooks/README.md` first: it has the workflow, the status keys, and the checklist every hook must pass. `CLAUDE.md` always wins over a hook.

## If the argument is an item ID (`mines-1`, `G2`, `pour-3`)

1. Open the item's file and section. If it's claimed (🔨 with a branch that's had commits in the last two weeks), stop and tell me.
2. Claim it: set 🔨 and your branch in the Items table, in its own small commit.
3. If it's 💡, write the full spec in its section first (the sections in `docs/hooks/_template.md`), set 📝, and show me the spec and its open questions. **Stop for my answers** before building anything that depends on them.
4. If it has a new look, motion or sound, run the design stage the way `/prototype-mode` does and **stop for approval** (status 🧪).
5. Build it the house way: logic in `src/lib/` with no UI, tests against brute force or an independent check, new modules added to the coverage thresholds in `vite.config.ts`, thin page code. A changed rule goes the `/change-math` way (update the tests that pin it, in the same change).
6. Run `npm test` and `npm run build`. Update `README.md` for any mode or mechanic that changed, and `ROADMAP.md` if the item was planned there. If players will notice the change, add a What's new card at the top of `NEWS` in `src/lib/news.ts` (`kind: 'update'`, today's date, a new unique id, the game's route, a short title and one sentence on what to try).
7. In the hook file: status ✅ with the PR number once there is one, and a dated line in its Log. If you change the suggested order, say why in the README's Log.

## If the argument is a new idea (`idea <game>: ...`)

1. Read the game's file so you don't duplicate an item (including ❌ dropped ones and their reasons).
2. Check the idea against the README's checklist. If it fails one (luck decides the score, a "Can't be done" with no visible proof, a countdown in a puzzle, a copy of a commercial game), say which and suggest a version that passes, or stop.
3. Add it as the next ID in the Items table (💡) and a section with at least: what the player sees, why it hooks, fairness, approach. Check any number or claim against the real code (`src/lib/`) before writing it; mark made-up numbers as *proposed*.
4. Add a dated Log line. If it belongs to every game, put it in `shared.md` as the next `G` number.

## Ground rules

- Never weaken a test to make a hook fit. If the math says a hook can't be fair, mark it ❌ with the reason.
- Ask instead of inventing rules, reward sizes or numbers the spec leaves open.
- Keep the docs' plain style: short sentences, what the player sees first.
