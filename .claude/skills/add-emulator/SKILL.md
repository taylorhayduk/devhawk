---
name: add-emulator
description: Add a local emulator for an external service so it runs and tests offline. Use before integrating any new third-party API.
argument-hint: "[service]"
---

Add an emulator for: $ARGUMENTS

1. Run `npx emulate list`. If the service is there, add it to `services/emulators/services.ts` with its own port and a small seed. If not, define one with `defineEmulator` (see `node_modules/emulate/README.md`), covering only the endpoints we call.
2. Add its URL to `serviceUrl` in `services/api/src/lib/config.ts`, and pass that to the real SDK's base URL option. Use the same client code in both modes.
3. Add its key to `.env.example`, empty, with a link to where you get one.
4. Write one test that succeeds and one where the service fails.
