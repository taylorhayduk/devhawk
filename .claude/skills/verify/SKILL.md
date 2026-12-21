---
name: verify
description: Run the real app and drive it like a user to check a change works. Use before committing a change to the page, API or emulators.
---

Run a second, emulated copy, so a `npm run dev:live` that is already open keeps running. Use Node 22 (`nvm use`), and have Postgres up (`npm run db:up`).

1. Emulators (4014, 4015): `MODE=emulated npx tsx start.ts` in `services/emulators`.
2. API: `MODE=emulated PORT=3100 npx tsx src/index.ts` in `services/api`. Without `--env-file`, it uses no keys.
3. Web: the `vite` command refuses to start while another copy runs. Start it from a script with `createServer({ root: "services/web", cacheDir: <temp folder>, server: { port: 5199, hmr: false } })` and `PORT=3100`, as `services/web/test/stack.ts` does.
4. Drive http://localhost:5199 with `playwright-core` and `channel: "chrome"`. `services/emulators/openmeteo.ts` lists a zipcode for each scene, plus 60601 (outage), 48201 (stall) and 30303 (slow).
5. Take screenshots and look at them: layout bugs have passed the tests before. Lightning shows for the first 1.5 of every 4 seconds of `performance.now()`.
6. Stop only the processes you started.

Headless Chrome can't choose from the `<datalist>` popup. Ask the user to check that by hand.
