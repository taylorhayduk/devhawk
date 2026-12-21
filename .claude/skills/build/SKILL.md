---
name: build
description: Build an approved SPEC.md with parallel builder agents, then attack the result.
disable-model-invocation: true
---

Build the approved `SPEC.md`. If I haven't approved it, or it has no Tasks, stop and ask.

1. Write the contract yourself first: shared types, migration, route stubs. Run `npm run typecheck`.
2. Start one `builder` agent per task that needs nothing else, at most three, all in one message. Give each its task, criteria and files. Start later tasks as their needs finish. If there's only one task, build it yourself.
3. Read what they changed, join it up, and run `npm run check`.
4. Do everything in `/attack` (`.claude/skills/attack/SKILL.md`).
5. Use the feature in the browser at http://localhost:5173 with `npm run dev`.
6. Report each criterion as met or not with its evidence, then what's untested. Remind me that `/live` is next.
