---
name: spec
description: Turn an idea into a short SPEC.md before any code is written.
argument-hint: "[what to build]"
disable-model-invocation: true
---

Write a spec for: $ARGUMENTS

1. Read the code this touches. Then ask me the questions whose answers would change what gets built, at most two, together. Pick sensible defaults for the rest and list them.
2. Fill in `SPEC.md` from [template.md](template.md), down to Edge cases, plus Assumptions. Aim for the smallest version that proves the idea, and keep it to half a page. Leave out sections that would be empty.
3. Show me the goal and criteria, then stop. I'll edit it or run `/plan-spec`.
