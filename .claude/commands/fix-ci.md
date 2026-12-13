---
description: Find why a CI run failed, reproduce it locally and fix the cause without weakening any test
argument-hint: "[PR number or run URL, optional]"
allowed-tools: Bash(gh run list:*), Bash(gh run view:*), Bash(gh pr checks:*), Bash(gh pr view:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(npm ci), Bash(npm run typecheck), Bash(npm test:*), Bash(npm run test:coverage), Bash(npm run build), Read, Grep, Glob, Edit
---

CI failed: $ARGUMENTS

1. Find the failing run and step. With the GitHub CLI: `gh pr checks <PR>` or `gh run list --branch <branch>`, then `gh run view <run-id> --log-failed`. If `gh` is not available, ask me for the log.
2. Reproduce it locally with the same command CI runs (`npm ci`, then `npm run typecheck`, `npm run test:coverage` or `npm run build`, see `.github/workflows/ci.yml`). Remember that CI on a pull request tests the branch merged with `main`, so a failure that does not happen locally may come from changes on `main`. Check with `git log` and sync with `main` if needed.
3. Find the cause before changing anything, and tell me in one or two sentences what it is.
4. Fix the cause:
   - If app code broke the math, fix the app code so the existing tests pass again.
   - If the rule changed on purpose, the test should change in the same pull request. Ask me before updating an expected value; do not assume.
   - If the test itself is wrong (for example a timeout too short for the CI runner), fix the test and explain why it was wrong.

Never get CI green by skipping or deleting a test, loosening an assertion, lowering a coverage threshold, or editing the workflow to drop a step. If that seems like the only way, stop and tell me.

Run the full set (`npm run typecheck`, `npm run test:coverage`, `npm run build`) before you say it is fixed, and tell me what failed, why, and what you changed. Do not push unless I ask.
