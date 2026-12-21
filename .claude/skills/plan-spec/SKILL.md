---
name: plan-spec
description: Read SPEC.md, plan how to build it, and have the plan attacked before any code is written.
disable-model-invocation: true
---

Plan the build for `SPEC.md`. I may have written or edited it myself, so read it fresh.

1. Read the code it touches. If something in it is unclear enough to change what gets built, ask me now.
2. Fill in its Contract and Tasks sections (format in `.claude/skills/spec/template.md`). Every criterion belongs to a task and names the test that will prove it: `services/api/test/` for API behaviour, `services/web/test/` for what a user sees. A new external service gets an `/add-emulator` task first.
3. Start the `plan-critic` agent, and show me the contract and tasks while it works. Then fix what it gets right, and tell me what you rejected and why.
4. Stop. Write no code until I approve.
