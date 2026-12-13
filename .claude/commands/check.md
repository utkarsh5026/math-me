---
description: Run the same checks as CI (type check, tests with coverage, build) and report what fails
allowed-tools: Bash(npm ci), Bash(npm run typecheck), Bash(npm test), Bash(npm run test:coverage), Bash(npm run build), Bash(git status:*), Bash(git diff:*), Read, Grep, Glob
---

Run the checks that `.github/workflows/ci.yml` runs on every pull request, in the same order, and report the result. This is a read-and-report command: do not change any files.

1. If `node_modules` is missing, run `npm ci` (never `npm install`, which can rewrite `package-lock.json`).
2. `npm run typecheck`
3. `npm run test:coverage`. This also enforces the coverage thresholds in `vite.config.ts`: the math modules in `src/lib/` must stay at 100% lines, functions and statements and 95% branches.
4. `npm run build`

Run every step even if an earlier one fails, so the report shows everything at once.

Then report in a few lines:

- One line per step: passed or failed.
- For each failure: the test name or file and line, the expected and actual value, and in one sentence what you think the cause is. Say "I think" when you are inferring.
- If a coverage threshold failed, name the file and which lines or branches are not covered.

Do not fix anything, skip a test, loosen a threshold or update an expected value as part of this command. If I want a fix, I will ask, or use `/fix-ci`.
