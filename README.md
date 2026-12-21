# Weather by zipcode

Type a US zipcode and see its current weather as a live animated scene: rain, snow, fog, clouds, thunderstorms or clear sky, by day or night.

**[Open the app](https://devhawk-weather.onrender.com)** · [Project review](https://devhawk-weather.onrender.com/review/): how it works, the decisions behind it, and what went wrong

It runs on a free host that sleeps when idle, so the first visit can be slow.

![A thunderstorm over Miami Beach](services/web/public/review/hero.jpg)

## Run it

You need Node 22.15 or later, and Google Chrome for the page tests.

```bash
nvm use
npm install
npm run dev
```

Open http://localhost:5173. This uses made-up weather, so it works offline. For real weather, run `npm run dev:live`. Neither needs a key.

| Command | What it does |
|---|---|
| `npm run check` | Typecheck and tests, which GitHub also runs on every push |
| `npm run test:watch` | Tests on save |

## How it fits together

| Directory | What |
|---|---|
| `services/web` | React page. Draws the scenes on a canvas, with no animation library |
| `services/api` | Express API. Finds the zipcode, gets the weather and picks the scene |
| `services/emulators` | A local stand-in for Open-Meteo, used in development and tests |

| Route | What |
|---|---|
| `GET /api/weather?zipcode=02134` | The place, its current weather and which scene to draw |
| `GET /api/zipcodes?prefix=0213` | Up to 8 zipcodes starting with 3 to 5 digits, with their places |
| `GET /health` | `{ ok, mode }` |

Open-Meteo limits requests by address, and free hosts often share theirs. If it refuses our server, the API tells the page where to ask, and the page gets the weather directly.

With `npm run dev`, a few zipcodes misbehave on purpose: 60601 fails, 48201 stalls, and 80202 refuses the server. The rest are in `services/emulators/openmeteo.ts`.

## Deploy it

`PUBLIC_SITE=1` serves the built page and the API from one server. It keeps each zipcode's weather for 5 minutes and allows each visitor 60 API requests a minute. `render.yaml` holds the Render settings. To try it locally:

```bash
npm run build
PUBLIC_SITE=1 MODE=live PORT=3999 node services/api/dist/index.js
```

## How it was built

With Claude Code, from a written spec ([SPEC.md](SPEC.md)). The steps are in `.claude/skills`: write the spec, plan it, build it with tests, then try to break it. The [project review](https://devhawk-weather.onrender.com/review/) covers who did what.

Weather by [Open-Meteo](https://open-meteo.com/), zipcodes by [GeoNames](https://www.geonames.org/) (CC BY 4.0).
