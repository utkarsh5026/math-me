---
description: Give a puzzle a "How to play" sheet that shows the rules with self-playing mini boards (the real pieces, a ghost hand, one short caption per step) instead of a wall of text, with tests that replay every demo against the puzzle's real rules
argument-hint: <puzzle, e.g. "Roll" or "Robots">
---

Add a How to play sheet to this puzzle: $ARGUMENTS

Every puzzle needs one. `/add-mode` runs this as part of building a new puzzle; run it on its own to add one to an existing puzzle. Pour has the reference version: copy its shape, don't invent a new one.

| Part | Pour's file | Yours |
|---|---|---|
| Runner, rules for a step, `rich` text, opening by itself (shared, don't fork) | `src/lib/howto.ts` | none |
| The steps as plain data | `src/lib/pourHowto.ts` | `src/lib/<mode>Howto.ts` |
| Tests that replay each demo against the real rules | `src/lib/pourHowto.test.ts` | `src/lib/<mode>Howto.test.ts` |
| The sheet, ghost hand, `useHowTo`, the **?** button (shared) | `src/components/HowTo.tsx` | none |
| The puzzle's pieces, shared by the page and the demo | `src/components/PourStage.tsx` (`DemoStage`) | `src/components/<Mode>Pieces.tsx` |
| The board that draws one moment of a demo | `src/components/PourHowTo.tsx` | `src/components/<Mode>HowTo.tsx` |

Read `CLAUDE.md`, the puzzle's README row, its page and its `src/lib/<mode>.ts`, and all of Pour's files above before starting.

## Why it works this way

Newcomers don't read paragraphs. CLAUDE.md asks that anyone can understand a puzzle "from one screen and a first easy board, with no account or reading". So the rules are **shown**: the puzzle's real pieces play a short script on a loop, a ghost hand does the taps, and each step has one line of text. These are not image files or GIFs. Images go stale when the look changes, break dark mode, ignore reduced motion and add weight. A demo made from the real components never goes out of date.

## 1. Plan the steps, then check with me

Pick **2 to 4 steps** (`STEP_RANGE`). Each one teaches one thing a newcomer needs before their first move, in this order:

1. **How a move works.** The basic gesture, showing every kind of move once (Pour: pick a jug up, fill it, pour it, empty it).
2. **The goal, and par.** A tiny board solved in exactly par, ending on the solve moment: glow, stars, Pi cheering.
3. **The puzzle's special answer or twist**, if it has one. For example "Can't be done", with the reason shown as the puzzle's own reveal does it, or a rule that surprises people (Robots slide until something stops them).

Show me a table (step, what plays, caption, sub line) and wait for my OK before building. Skip the wait only if I already approved the steps, for example as part of an `/add-mode` design.

Writing rules:

- **Caption:** what to do, starting with a verb or the key fact, at most `MAX_CAPTION_WORDS` (8) words. The test enforces this.
- **Sub line:** one short sentence. `**bold**` for a word on screen (a button name, "par") and `_italic_` for emphasis. Nothing else.
- **Tiny boards.** Use the smallest board that shows the point, smaller than the easiest real level if possible. Never use a board from the real pool.
- **Don't spoil the strategy.** Teach the rules and what the answers mean. The *idea* behind solving well (Pour's gcd ladder in general, Nim's 8-4-2-1) belongs to the locked "How to think about it" card (`Strategy.tsx`, principle 4). Showing one reveal so a newcomer knows what a special answer means is fine; explaining the general method is not.
- **Honest claims** (principle 10). If you mention a penalty or reward, make it exact. Pour says "caps your stars at 2", not a vaguer "costs a star".

## 2. Share the pieces

If the puzzle's pieces (jugs, tiles, robots, buttons) live inside its page, move them unchanged into `src/components/<Mode>Pieces.tsx` and import them from both the page and the demo. Don't copy or redraw them for the demo: the demo has to look exactly like the game. Moving them must not change how the game looks or plays.

## 3. Write the steps as data: `src/lib/<mode>Howto.ts`

- Define `<Mode>Demo` (everything one moment of the board shows), `<Mode>Target` (the names the hand can point at) and `<Mode>Step = HowToStep<Demo, Target> & { ...board setup }`.
- Build the frames with a small `script()` builder that reads like play (`.pick(0).fill([3, 0]).pour(0, [0, 3])`), the way Pour does. Each move states the board it leads to, so the test can check it.
- Each step needs a `still`: the one frame that best explains it, shown with reduced motion.
- End every loop with the hand gone (`rest`) and nothing half-done (nothing held, nothing tipping).
- Pi's moods in the data are plain strings that are valid `Mood`s. Keep `src/lib` free of React.

## 4. Test it against the real rules: `src/lib/<mode>Howto.test.ts`

A demo that shows an illegal move teaches the wrong rules, so the test must replay every step with `replay()` and check it with the puzzle's own `src/lib/<mode>.ts`. At minimum:

- the step count is within `STEP_RANGE`, and `stepProblems(step)` is empty for every step
- **every change of board is exactly one legal move**, made by the tap the real game takes for it (the right target, and the piece the player must pick first)
- moves are counted, and the goal step finishes in exactly par from the puzzle's exact solver
- solve effects (glow, stars, cheer) appear only when the board is really solved
- a special-answer step is really true: an impossible board fails the solver *and* the invariant the reveal shows
- every still frame is a board that the replay actually reaches
- each loop starts from its `start` and ends with the hand hidden and nothing held

Then break one move on purpose, check the test fails, and put it back. Add `<mode>Howto` to the coverage `thresholds` glob in `vite.config.ts`.

## 5. Draw the board: `src/components/<Mode>HowTo.tsx`

Default-export `<Mode>HowTo({ onClose })`, which renders `<HowTo title=… steps=… board={Board} onClose=… />`. `Board(step, shot, aim, still)` draws one moment:

- Use the shared pieces with props from `shot.demo`. Put `ref={aim('name')}` on everything the hand points at.
- Work out numbers like par and the reveal from `src/lib`, not by hand.
- Give the board a fixed `minHeight` so the sheet doesn't jump between steps.
- When `still` is true, entrance animations start at their end state (`initial={false}`). `HowTo` already holds the still frame and stops the hand moving.
- The stage is `inert`, so real buttons inside it are only a picture. Pass no-op handlers.
- Keep it silent: no `sfx` in the demo. The sheet's own buttons already click.

## 6. Wire it into the page

- In the page's top-level component, the one that **doesn't** remount for each new board: `const help = useHowTo('<mode>')`, then render `<AnimatePresence>{help.open && <ModeHowTo onClose={help.close} />}</AnimatePresence>`.
- Put `action={<HowToBtn onClick={help.show} />}` on the page's `PageTitle`.
- Cut the `PageTitle` subtitle down to the goal in one line. The sheet does the explaining now, and this gets the board higher on phones.
- Behaviour comes from `useHowTo`, so don't change it per puzzle: the sheet opens by itself only on a first visit to a puzzle the player hasn't played (`autoOpen`), closing it records that (`markHowTo`), and it never opens by itself in the middle of a board (principle 6).

## 7. Check it with your own eyes

Run `npm run dev` and open the puzzle in a phone-sized browser (Playwright is installed). Screenshot each step mid-demo and at its end, in light and dark, and once with reduced motion. Watch for:

- the hand landing on the wrong spot
- Pi or other pieces covering a target
- text running over
- the sheet changing height
- console errors

Fix what you find. Send me a short video of all the steps playing.

## 8. Docs and finish

- `README.md`: mention the How to play in the puzzle's Modes row, add your lib file to the Code map, and add its checks to the Tests section.
- `ROADMAP.md`: tick the puzzle off in the How to play item.
- Run `npm run typecheck`, `npm run test:coverage` and `npm run build`. All must pass with no existing test edited.
- Then tell me in a few lines: the steps, what the tests check, any pieces you moved, and anything you had to decide yourself.
