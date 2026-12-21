---
name: live
description: Try the finished feature against real services with real keys.
disable-model-invocation: true
---

My running this is permission to spend a little money on real services, for this check only.

1. Run `npm run check` first. If it fails, stop: don't debug with paid calls.
2. Start `npm run dev:live` in the background. If port 3000, 4014 or 5173 is taken, ask me to stop what's there. Never read `.env`; if a key is missing, tell me its name.
3. Check that http://localhost:5173/health says `"mode":"live"`, then `/chat/ping`.
4. Walk through the main criterion in `SPEC.md` in the browser, then one edge case. Keep it under ten AI calls. No `SPEC.md`: send one message.
5. Stop the server you started. Report what matched the emulators and what didn't. For each difference, change the emulator's rules so a test covers it, then fix the code.
