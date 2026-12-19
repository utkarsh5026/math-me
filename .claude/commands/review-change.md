---
description: Review the current branch or uncommitted changes against CLAUDE.md and the math tests before opening a pull request
argument-hint: "[base branch, default main]"
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git fetch:*), Bash(npm run typecheck), Bash(npm run test:coverage), Bash(npm run build), Read, Grep, Glob
---

Review the changes on this branch against the base branch, plus any uncommitted changes. Base branch: $ARGUMENTS (if that is empty, use `main`; compare with `origin/main` if the local one is behind). This is a review: report, do not edit files.

1. Read `CLAUDE.md`. Look at `git diff` against the base and `git status`.
2. Run `npm run typecheck`, `npm run test:coverage` and `npm run build`.
3. Check the diff for these, and report only real problems with file and line:
   - **Math behaviour changed without saying so**: any edit to generators, ranges, tricks, the Make 24 solver or checker, the staircase, the Leitner gaps, XP, levels, badges or streaks. If a test file was edited to match, is the change intended and explained? An expected value changed with no matching reason is a red flag.
   - **Tests weakened**: deleted or skipped tests (`it.skip`, `.only`, `.todo`), loosened assertions, lower coverage thresholds in `vite.config.ts`, longer timeouts without a reason.
   - **Correct math**: whole, non-negative answers unless the mode says otherwise, exact checks (no `eval`, no float equality for correctness).
   - **CLAUDE.md principles**: no confirm steps or modals mid-run, rewards tied to skill, shared juice reused (`sfx`, `buzz`, `Celebrate`, `Mascot`), light and dark theme tokens, keyboard and touch.
   - **How to play**: every puzzle page has one (`useHowTo`, `HowToBtn`, a `<mode>Howto.ts` whose test replays each demo against the real rules), built as `.claude/commands/add-howto.md` says. A new puzzle without one isn't ready.
   - **Layout**: new game logic in `src/lib/` with tests, pages kept thin, `README.md` updated when a mode or mechanic changed, and a What's new card in `src/lib/news.ts` for a new game or a change players will notice.
4. Report: first a one-line verdict (ready, or what blocks it), then the problems in order of importance, then anything you were unsure about, marked as a guess. Skip style nitpicks.
