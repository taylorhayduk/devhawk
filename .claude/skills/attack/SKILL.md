---
name: attack
description: Send adversarial reviewers at the current changes and fix what they prove.
disable-model-invocation: true
---

Review the uncommitted changes, or `$ARGUMENTS` if given.

1. Start `breaker` and `spec-reviewer` together in one message. Pass them the list of changed files and the full `git diff`, but not your opinion of the code.
2. Check each finding yourself. Drop any you can't reproduce, and say which.
3. For each real one: keep or write the failing test, fix the cause, and see it pass.
4. Run `npm run check`. If the fixes were large, do one more round, then stop.
5. Report what broke, what you fixed, what you dismissed and why, and what's still open.
