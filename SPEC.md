# Weather by zipcode

## Goal
Anyone opening the demo can type a US zipcode and see that place's current weather as a full-screen animated scene, with the temperature and a few basics on top. It works when each kind of weather is recognizable from the animation alone.

## In scope
- The weather page replaces the chat page at `/`. The chat UI, its mode badge and its browser tests go.
- A bundled list of US zipcodes from GeoNames, with each one's place and location.
- Typeahead: from the third digit, the zipcode box suggests known zipcodes with their places.
- One API route that turns a zipcode into its place, current weather and scene, using the list and Open-Meteo.
- A 2D canvas scene for each of: clear, cloudy, fog, rain, snow, thunderstorm. Each has a day and a night look. Wind speed sets the drift, and heavier rain or snow draws more of it.
- Basics: place name, temperature, feels-like, condition, humidity, wind.
- An Open-Meteo emulator with a fixed zipcode for each scene, day and night.

## Out of scope
Forecasts, non-US postcodes, US territories, geolocation, unit switching, saved or recent searches, auto-refresh, sound.

## Changed after the build
- Removed the chat API and Postgres.
- Added for the public site: a 5-minute weather cache and a per-visitor request limit.
- When Open-Meteo refuses the server, the page asks it directly.
- Added the Project Review and Contact pages.

## Acceptance criteria
- [ ] Given a known zipcode, when I submit it, then I see its place name, temperature (°F), feels-like, condition, humidity (%) and wind (mph). The readings match what Open-Meteo returned.
- [ ] Given each emulated zipcode, when its weather loads, then the scene shown matches its weather code and day or night.
- [ ] Given a scene is showing, when two screenshots are taken a second apart, then they differ.
- [ ] Given my system asks for reduced motion, when a scene shows, then it is a still picture of the same weather.
- [ ] Given a zipcode that isn't five digits, when it reaches the API, then it returns 400 and Open-Meteo isn't called.
- [ ] Given a zipcode with no match, when I submit it, then I see "No place found for 00000".
- [ ] Given a phone-sized screen (390px), when weather is showing, then all the basics are readable without scrolling.
- [ ] Given I have typed at least three digits, when known zipcodes start with them, then up to 8 are suggested with their places, and choosing one fills the box.

## Edge cases
- Leading zeros (02134) are kept.
- Any error (bad zipcode, no match, Open-Meteo failing or taking over 5 seconds, API unreachable): its message shows, and the zipcode and any previous weather stay. A new submit clears the old error.
- While loading, the previous scene stays, a "Loading" status shows, and the form stays usable.
- Two quick searches: the last one submitted wins. The earlier one changes nothing, whether it succeeds or fails later.
- Suggestions fail or arrive late: no error shows, old suggestions never replace newer ones, and searching still works.
- A weather code we don't know shows the cloudy scene.

## Contract

**Flow:** page -> `GET /api/weather` -> zipcode list gives place and location -> Open-Meteo forecast -> one `Weather` object -> page draws it. The API decides what the weather *is*; the page only decides how it *looks*.

### Routes
`GET /api/weather?zipcode=02134`

| Status | When | Body |
|---|---|---|
| 200 | Found | `Weather` |
| 400 | Not exactly five digits, missing, or repeated. Open-Meteo isn't called. | `{ "error": "Enter a five-digit US zipcode" }` |
| 404 | Not in the zipcode list. Open-Meteo isn't called. | `{ "error": "No place found for 00000" }` |
| 502 | Open-Meteo fails, returns an unexpected shape, or takes over 5 seconds | `{ "error": "Weather is unavailable right now. Try again." }` |

`GET /api/zipcodes?prefix=0213` returns an array of up to 8 objects like `{ "zipcode": "02134", "place": "Allston, Massachusetts" }`, in zipcode order, or `[]`. The prefix must be 3 to 5 digits, else 400.

### Zipcode list
- `services/api/data/zipcodes.tsv`: `zipcode, city, state name, latitude, longitude`, sorted by zipcode. 40,976 rows, about 1.5 MB, committed. Made once from https://download.geonames.org/export/zip/US.zip, dropping rows with no state (military) the Marshall Islands, and Wake Island (96898, listed under Hawaii).
- `lib/zipcodes.ts` reads it once at startup and exports `findZipcode(zipcode)` and `suggestZipcodes(prefix)`. It finds the file relative to itself so it works from `src` and `dist`.
- The box is a plain `<input>` with a `<datalist>`: the browser handles keyboard, touch and screen readers. Each option's `value` is only the zipcode and its `label` is the place. Each keystroke cancels the previous suggestion request. Below three digits the options are cleared and no request is sent.

### Shared type
In `services/api/src/lib/weather.ts`. The page imports it type-only as `@devhawk/api/weather`.

```ts
export type Scene = "clear" | "cloudy" | "fog" | "rain" | "snow" | "thunderstorm";
export type Weather = {
  zipcode: string;        // "02134", always a string
  place: string;          // "Allston, Massachusetts"
  temperatureF: number;   // as Open-Meteo returned it; the page rounds to whole numbers
  feelsLikeF: number;
  condition: string;      // "Light rain"
  humidityPct: number;
  windMph: number;
  scene: Scene;
  isDay: boolean;
  intensity: 1 | 2 | 3;   // light, moderate, heavy
};
```

### Weather codes
| Codes | Scene |
|---|---|
| 0, 1 | clear |
| 2, 3 | cloudy |
| 45, 48 | fog |
| 51-57, 61-67, 80-82 | rain |
| 71-77, 85, 86 | snow |
| 95, 96, 99 | thunderstorm |
| anything else | cloudy, with condition "Unknown conditions" |

Intensity: 1 for 51, 56, 61, 66, 71, 80, 85; 3 for 55, 57, 65, 67, 75, 82, 86, 99; otherwise 2.

### Open-Meteo
- `GET /v1/forecast?latitude&longitude&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph`
- `serviceUrl("openmeteo")` gives the emulator's URL (port 4015). When it is undefined (live), `lib/weather.ts` uses `https://api.open-meteo.com`.
- Plain `fetch`, with `AbortSignal.timeout(5000)`. The response is parsed with zod.

### Emulator zipcodes
All are real and also work live. `openmeteo.ts` holds their 16 latitude/longitude pairs, copied from `zipcodes.tsv`, and compares them as numbers. It doesn't import from the API. Any other location gets Seattle's weather. `00000` isn't in the list.

| Scene | Day | Night |
|---|---|---|
| clear | 85001 Phoenix | 89501 Reno |
| cloudy | 98101 Seattle | 97201 Portland |
| fog | 94105 San Francisco | 04401 Bangor |
| rain | 02134 Allston (light) | 70112 New Orleans (heavy) |
| snow | 05401 Burlington (light) | 99501 Anchorage (heavy) |
| thunderstorm | 33139 Miami Beach | 78701 Austin |

Special: 37201 returns an unknown code, 60601 a 500 after 1 second, 48201 stalls 6 seconds, 30303 answers after 1 second. The 12 scene zipcodes share one wind speed, so scenes can't differ by wind alone. Without the Fahrenheit and mph parameters it returns Celsius and km/h, as the real one does. Delays end on the emulator's `signal`; otherwise resetting it mid-request throws.

### Drawing
`drawScene(ctx, width, height, weather, seconds)` in `services/web/src/scenes.ts` keeps no state: the same inputs draw the same picture. Animation calls it every frame with the clock; reduced motion calls it once with a fixed time. Drops and flakes come from `particles(weather)`: the count rises with intensity, the sideways speed with wind. Lightning flashes at most once every 3 seconds.

| Scene | Must show |
|---|---|
| clear | day: sun with slowly moving rays; night: moon and twinkling stars |
| cloudy | several distinct drifting clouds |
| fog | horizontal haze bands that hide the horizon |
| rain | slanted streaks under grey cloud |
| snow | round, slow, swaying flakes |
| thunderstorm | dark cloud, rain and a visible lightning bolt |

Night uses a dark sky in every scene. Every scene keeps some motion at 0 mph. `STILL_SECONDS`, exported from `scenes.ts`, is the fixed time for reduced motion, and the bolt is visible at that time.

`WeatherCanvas.tsx` owns the canvas, resizing, the animation loop and its cleanup. The canvas carries `data-scene="rain-day"` for tests. Text sits on a translucent dark panel so it reads over every scene.

For tests, `web/test/stack.ts` gains `newPage(options?)`: an extra page with the same baseURL, closed after the test.

### Files
```
services/emulators/  openmeteo.ts (new)  services.ts  start.ts
services/api/data/   zipcodes.tsv (new)
services/api/src/    lib/weather.ts, routes/weather.ts (new)  lib/zipcodes.ts, routes/zipcodes.ts (new)  lib/config.ts  app.ts
services/api/test/   weather.test.ts (new)  zipcodes.test.ts (new)  setup.ts
services/web/src/    App.tsx (rewritten)  WeatherCanvas.tsx (new)  scenes.ts (new)  style.css
services/web/test/   app.test.ts (rewritten)  scenes.test.ts (new)  stack.ts (adds newPage)
```

## Tasks
Criteria are numbered in the order listed above; E1 is leading zeros, E2 errors, E3 two quick searches, E4 unknown codes, E5 loading, E6 failed or late suggestions. The contract step (types, stub routes wired into `app.ts`, the `./weather` export in `services/api/package.json`, and `services/api/data/zipcodes.tsv`) comes first. In each task the tests are written first and seen to fail.

| # | Task | Files it owns | Criteria | Needs |
|---|------|---------------|----------|-------|
| 1 | Open-Meteo emulator (`/add-emulator`) | `services/emulators/*`, `api/src/lib/config.ts`, `api/test/setup.ts`, `README.md` (new routes and emulator; the badge line goes) | supports all | |
| 2 | Scenes | `web/src/scenes.ts`, `web/src/WeatherCanvas.tsx`, `web/test/scenes.test.ts` | intensity and wind | |
| 3 | Zipcode lookup and suggestions | `api/src/lib/zipcodes.ts`, `api/src/routes/zipcodes.ts`, `api/test/zipcodes.test.ts` | 8, E1 | |
| 4 | Weather route | `api/src/lib/weather.ts`, `api/src/routes/weather.ts`, `api/test/weather.test.ts` | 1, 2, 5, 6, E1, E2, E4 | 1, 3 |
| 5 | Page | `web/src/App.tsx`, `web/src/style.css`, `web/index.html`, `web/test/app.test.ts`, `web/test/stack.ts` | 1, 2, 3, 4, 6, 7, 8, E2, E3, E5, E6 | 2, 4 |

### Tests, written first
| Test | Proves |
|---|---|
| **`api/test/zipcodes.test.ts`** | |
| `0213` includes 02134 Allston, Massachusetts; every result starts with the prefix, in order, 8 at most | 8, E1 |
| a prefix nothing starts with returns `[]`; `02`, `021345`, `abc`, missing and repeated prefixes return 400 | 8 |
| the list has 40,976 unique five-digit zipcodes, including 10451 Bronx, and none from US territories | in scope |
| **`api/test/weather.test.ts`** | |
| returns the place and current weather for 02134, in °F and mph | 1, E1 |
| maps each emulated zipcode to its scene, day or night (12 cases) | 2 |
| an unknown weather code is cloudy | E4 |
| rejects `1234`, `123456`, `abcde`, `02134-1000`, empty, missing and repeated zipcodes with 400, without calling Open-Meteo (spy on `fetch`) | 5 |
| 404 names the zipcode when it isn't in the list, without calling Open-Meteo | 6 |
| 502 when Open-Meteo fails | E2 |
| 502 within 5.5 seconds when Open-Meteo stalls (48201) | E2 |
| **`web/test/scenes.test.ts`** | |
| heavier rain and snow have more particles; more wind means more drift; at 0 mph drift is above zero | in scope: intensity, wind |
| **`web/test/app.test.ts`** | |
| starts with the zipcode box over a clear day sky, and credits Open-Meteo and GeoNames with links | assumptions |
| shows all six basics for 02134 | 1 |
| typing `021` offers no more than 8 options, each with a five-digit `value` and a place as its `label`; typing on to `02134` offers Allston; deleting back to `02` leaves none | 8 |
| when suggestions fail, no error shows and the search works; a late answer for `021` doesn't replace those for `0213` | E6 |
| each of the 12 zipcodes shows its scene, and the canvas's own pixels (`toDataURL()`) a second apart differ (12 pages in parallel) | 2, 3 |
| with reduced motion, the canvas's own pixels a second apart match, and the 12 canvases all differ from each other | 4, 2 |
| after a successful search, 00000 shows "No place found for 00000" and the weather stays | 6, E2 |
| an outage shows an error, and keeps the zipcode and previous weather | E2 |
| 30303 then 85001 ends on Phoenix, and stays there after Atlanta's answer is due | E3 |
| 60601 then 85001 ends on Phoenix with no error, after Chicago's failure is due | E3 |
| while 30303 loads, "Loading" shows and the form is usable | E5 |
| at 390x664 every basic is inside the screen and nothing scrolls | 7 |

No test can prove a scene is *recognizable*. `/build` ends with screenshots of all 12 for you to judge. Choosing from the browser's own suggestion popup is also checked by hand there.

## Assumptions
- Before the first search, the page shows the zipcode box over a calm clear sky.
- Weather is for the zipcode's own location in the GeoNames list, which is approximate for some.
- Suggestions match the start of a zipcode only, not place names. Choosing one fills the box; submitting is still a separate step.
- No API key: this is a non-commercial demo. The page credits Open-Meteo and GeoNames with links, as their licenses require.
- No new dependencies and no database changes.
