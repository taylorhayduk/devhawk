# devhawk

## Commands
- `npm install`
- `npm run dev`: Postgres, emulators, API (:3000) and web (:5173). No keys used.
- `npm run dev:live`: the same, against real services with the keys in `.env`.
- `npm test`: needs `npm run db:up`. One file: `npx vitest run test/messages.test.ts`
- `npm run check`: typecheck and tests.

## Layout
- `src/`: Express API. `app.ts` wires routes, `routes/` one file per resource, `lib/` shared code.
- `web/`: React (Vite). Calls the API through the dev proxy.
- `db/migrations/`: numbered SQL, applied once. Add a new file; never edit an applied one.
- `emulators/services.ts`: local stand-ins for external APIs.

## Rules
- Before saying something is done, run it and show the output. Say what you didn't check.
- Anything bigger than a small fix starts with `/spec`. Don't build until the spec is approved.
- Every external service gets an emulator and reads its URL from `src/lib/config.ts`. Tests can't reach the internet.
- A bug fix starts with a test that fails because of the bug.
- Validate input at the edge with zod. Use query parameters for SQL, never string building.
- Build what the spec asks for and no more. Prefer deleting code to adding options.
- Never read or print `.env`. `npm run dev:live` spends money, so ask first.
