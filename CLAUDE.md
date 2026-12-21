# devhawk

## Commands
- `nvm use` (Node 22; the emulators crash on 20), then `npm install`
- `npm run dev`: Postgres, emulators, API (:3000) and web (:5173). No keys used.
- `npm run dev:live`: the same, against real services with the keys in `.env`.
- `npm test`: needs `npm run db:up`. One file: `npx vitest run services/api/test/messages.test.ts`
- `npm run check`: typecheck and tests.

## Layout
One npm workspace per service. Run everything from the root; add a dependency with `npm install <pkg> -w services/<name>`.
- `services/api/`: Express API. In `src/`, `app.ts` wires routes, `routes/` has one file per resource, `lib/` is shared code.
- `services/api/migrations/`: numbered SQL, applied once. Add a new file; never edit an applied one.
- `services/web/`: React (Vite). Calls the API through the dev proxy.
- `services/emulators/services.ts`: local stand-ins for external APIs.
- `services/api/test/` calls the API over HTTP. `services/web/test/` drives the real page in headless Chrome against the real API. Both use emulators and a throwaway database.

## Rules
- Before saying something is done, run it and show the output. Say what you didn't check.
- Anything bigger than a small fix starts with `/spec`, then `/plan-spec`. Don't build until the plan is approved.
- Every external service gets an emulator and reads its URL from `services/api/src/lib/config.ts`. Tests can't reach the internet.
- A bug fix starts with a test that fails because of the bug.
- Validate input at the edge with zod. Use query parameters for SQL, never string building.
- Build what the spec asks for and no more. Prefer deleting code to adding options.
- Never read or print `.env`. `npm run dev:live` spends money, so ask first.
