# devhawk

Express, React and Postgres in TypeScript, with LangChain (Gemini by default, Claude with `LLM_PROVIDER=anthropic`). Every external service has a local emulator.

## Run it

You need Docker running and Node 20.19 or later.

```bash
npm install
npm run dev
```

Open http://localhost:5173. That one command starts Postgres, applies migrations, and runs the emulators, API and web page. It uses no keys and costs nothing.

To use the real AI, copy `.env.example` to `.env`, add a key, and run `npm run dev:live`. The badge on the page shows which mode you're in.

| Command | What it does |
|---|---|
| `npm run check` | Typecheck and tests |
| `npm run test:watch` | Tests on save |
| `npm run db:reset` | Delete the local database and start again |

## Build with Claude Code

1. `/spec <idea>` asks questions, writes `SPEC.md`, and has `plan-critic` attack it. You approve it.
2. `/build` runs `builder` agents in parallel, each on its own files.
3. `/attack` sends `breaker` (tries to break it) and `spec-reviewer` (checks it against the spec). `/build` ends with this; run it alone any time.
4. `/add-emulator <service>` adds a stand-in for a new API.

When Claude finishes a turn that changed code, a hook runs `npm run check` and hands back any failure.

## API

| Route | What |
|---|---|
| `GET /health` | `{ ok, mode }`, and checks the database |
| `GET /chat/ping` | Quick AI check: `{ "reply": "pong", "ms": 540 }` |
| `POST /chat` | `{ "message": "hi" }` -> `{ "reply": "..." }` |
| `GET`, `POST /api/messages` | Example slice: asks the AI and saves the answer |

In emulated mode, put `[fail]` in a message to see a provider outage.
