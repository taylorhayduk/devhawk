---
name: spec
description: Turn an idea into a short, reviewed SPEC.md before any code is written.
argument-hint: "[what to build]"
disable-model-invocation: true
---

Write a spec for: $ARGUMENTS

1. Read the code this touches. Then ask me the questions whose answers would change what gets built, at most four, together. Pick sensible defaults for the rest and list them.
2. Fill in `SPEC.md` from [template.md](template.md). Aim for the smallest version that proves the idea, and keep it to one page.
3. Run the `plan-critic` agent on it. Fix what it gets right, and tell me what you rejected and why.
4. Show me the goal, the criteria and the task split, then stop. Write no code until I approve.
