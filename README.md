# devhawk

Express, React and Postgres in TypeScript, with LangChain (Gemini by default, Claude with `LLM_PROVIDER=anthropic`). Every external service has a local emulator.

## Run it

You need Docker running, Node 22.15 or later, and Google Chrome for the browser tests.

```bash
nvm use
npm install
npm run dev
```

Open http://localhost:5173. That one command starts Postgres, applies migrations, and runs the emulators, API and web page. It uses no keys and costs nothing.

To use the real AI, copy `.env.example` to `.env`, add a key, and run `npm run dev:live`.

| Command | What it does |
|---|---|
| `npm run check` | Typecheck and tests |
| `npm run test:watch` | Tests on save |
| `npm run db:reset` | Delete the local database and start again |

## Share it

`PUBLIC_SITE=1` runs the weather app on its own, for a public link. It serves the built page and the weather API, with no database and no AI routes, so no key can be spent. It caches each zipcode's weather for 5 minutes and allows each visitor 60 API requests a minute.

```bash
npm run build
PUBLIC_SITE=1 MODE=live PORT=3999 node services/api/dist/index.js
```

`render.yaml` deploys the same thing to Render as one web service.

The project review, linked from the page, is `services/web/public/review/index.html`.

## Layout

Each service is its own npm workspace, with its own dependencies and config.

| Directory | What | Local address |
|---|---|---|
| `services/api` | Express API, migrations, API tests | http://localhost:3000 |
| `services/web` | React page (Vite), proxies to the API, browser tests | http://localhost:5173 |
| `services/emulators` | Stand-ins for external APIs | http://localhost:4014 (AI), http://localhost:4015 (Open-Meteo) |

Postgres runs in Docker on port 54339.

To add a service:

1. Create `services/<name>/` with a `package.json` (`dev` and `typecheck` scripts) and a `tsconfig.json` that extends `../../tsconfig.base.json`, then run `npm install`.
2. Add it to `dev:services` in the root `package.json`.
3. If it has tests, give it a `vitest.config.ts`. `npm run check` then covers it.

## Build with Claude Code

| Step | Run | What happens | Minutes |
|---|---|---|---|
| 1. Write the spec | `/spec <idea>` | Asks up to two questions and writes `SPEC.md`. Or write it yourself. | 0-4 |
| 2. Read and plan it | `/plan-spec` | Adds the contract, tasks and tests; `plan-critic` attacks it. You approve. | 4-8 |
| 3. Build and test | `/build` | `builder` agents write tests, then code. Everything runs against emulators. | 8-18 |
| 4. Review | `/attack` | `breaker` tries to break it, `spec-reviewer` checks it against the spec. `/build` ends with this; run it again after changes. | 18-24 |
| 5. Test live | `/live` | Tries it with real services and your keys. Spends a little money. | 24-30 |

`/add-emulator <service>` adds a stand-in for a new external API.

Tests run your real API and web page on spare ports, so they can run while `npm run dev` is up. Only external services are faked. The web tests use your installed Google Chrome.

For something tiny, skip steps 1 and 2 and ask for it directly, then run `/attack`.

When Claude finishes a turn that changed code, a hook runs `npm run check` and hands back any failure.

## API

| Route | What |
|---|---|
| `GET /health` | `{ ok, mode }`, and checks the database |
| `GET /chat/ping` | Quick AI check: `{ "reply": "pong", "ms": 540 }` |
| `POST /chat` | `{ "message": "hi" }` -> `{ "reply": "..." }` |
| `GET /api/weather?zipcode=02134` | The place, its current weather and which scene to draw |
| `GET /api/zipcodes?prefix=0213` | Up to 8 zipcodes starting with 3 to 5 digits, with their places |
| `GET`, `POST /api/messages` | Example slice: asks the AI and saves the answer |

In emulated mode, put `[fail]` in a message to see a provider outage. Weather is fixed for each zipcode listed in `services/emulators/openmeteo.ts`: 60601 fails, 48201 stalls, and any other location gets Seattle's weather. Open-Meteo needs no key.
