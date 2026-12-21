import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../src/app.js";
import "./setup.js";

const UNAVAILABLE = { error: "Weather is unavailable right now. Try again." };
const realFetch = globalThis.fetch;

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((r) => server.close(r)));

// The API runs in this process, so this sees its calls to Open-Meteo. The test's own go through get().
beforeEach(() => {
  vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  vi.restoreAllMocks();
});

const get = (query: string) => realFetch(`${base}/api/weather${query}`);

/** For answers the emulator doesn't give. */
const openMeteoAnswers = (current: object) =>
  vi.mocked(fetch).mockImplementation(async () => Response.json({ current }));

test("returns the place and current weather, in °F and mph, keeping a leading zero", async () => {
  const res = await get("?zipcode=02134");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    zipcode: "02134",
    place: "Allston, Massachusetts",
    temperatureF: 52.1,
    feelsLikeF: 49.3,
    condition: "Light rain",
    humidityPct: 88,
    windMph: 8.3,
    scene: "rain",
    isDay: true,
    intensity: 1,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each([
  ["85001", "Phoenix, Arizona", "clear", true],
  ["89501", "Reno, Nevada", "clear", false],
  ["98101", "Seattle, Washington", "cloudy", true],
  ["97201", "Portland, Oregon", "cloudy", false],
  ["94105", "San Francisco, California", "fog", true],
  ["04401", "Bangor, Maine", "fog", false],
  ["02134", "Allston, Massachusetts", "rain", true],
  ["70112", "New Orleans, Louisiana", "rain", false],
  ["05401", "Burlington, Vermont", "snow", true],
  ["99501", "Anchorage, Alaska", "snow", false],
  ["33139", "Miami Beach, Florida", "thunderstorm", true],
  ["78701", "Austin, Texas", "thunderstorm", false],
])("%s %s shows %s, day: %s", async (zipcode, place, scene, isDay) => {
  const res = await get(`?zipcode=${zipcode}`);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ zipcode, place, scene, isDay });
});

test("every weather code has its scene, intensity and a readable condition", async () => {
  const expected = {
    clear: { 0: 2, 1: 2 },
    cloudy: { 2: 2, 3: 2 },
    fog: { 45: 2, 48: 2 },
    rain: { 51: 1, 53: 2, 55: 3, 56: 1, 57: 3, 61: 1, 63: 2, 65: 3, 66: 1, 67: 3, 80: 1, 81: 2, 82: 3 },
    snow: { 71: 1, 73: 2, 75: 3, 77: 2, 85: 1, 86: 3 },
    thunderstorm: { 95: 2, 96: 2, 99: 3 },
  };
  for (const [scene, codes] of Object.entries(expected)) {
    for (const [code, intensity] of Object.entries(codes)) {
      openMeteoAnswers({
        temperature_2m: 50, apparent_temperature: 50, relative_humidity_2m: 50,
        is_day: 1, weather_code: Number(code), wind_speed_10m: 5,
      });
      const weather = await (await get("?zipcode=02134")).json();
      expect(weather, `code ${code}`).toMatchObject({ scene, intensity });
      expect(weather.condition, `code ${code}`).toMatch(/^[A-Z][a-z ]+$/);
      expect(weather.condition, `code ${code}`).not.toBe("Unknown conditions");
    }
  }
});

test("an unknown weather code is cloudy", async () => {
  const res = await get("?zipcode=37201");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    place: "Nashville, Tennessee",
    scene: "cloudy",
    condition: "Unknown conditions",
    intensity: 2,
  });
});

test.each([
  ["too short", "?zipcode=1234"],
  ["too long", "?zipcode=123456"],
  ["not digits", "?zipcode=abcde"],
  ["ZIP+4", "?zipcode=02134-1000"],
  ["empty", "?zipcode="],
  ["missing", ""],
  ["repeated", "?zipcode=02134&zipcode=85001"],
])("rejects a zipcode that is %s, without calling Open-Meteo", async (_why, query) => {
  const res = await get(query);
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "Enter a five-digit US zipcode" });
  expect(fetch).not.toHaveBeenCalled();
});

test("names a zipcode that isn't in the list, without calling Open-Meteo", async () => {
  const res = await get("?zipcode=00000");
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: "No place found for 00000" });
  expect(fetch).not.toHaveBeenCalled();
});

test("502 when Open-Meteo fails, with the cause only in the log", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await get("?zipcode=60601");
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual(UNAVAILABLE);
  expect(log).toHaveBeenCalledTimes(1);
  expect(String(log.mock.calls[0].at(-1))).toContain("500");
});

test("when Open-Meteo refuses the server, says where the page can ask instead", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await get("?zipcode=80202");
  expect(res.status).toBe(502);
  const body = await res.json();
  expect(body).toMatchObject({ ...UNAVAILABLE, zipcode: "80202", place: "Denver, Colorado" });
  expect(body.forecastUrl).toBe(String(vi.mocked(fetch).mock.calls[0][0]));
});

test("502 when Open-Meteo returns an unexpected shape", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  openMeteoAnswers({ temperature_2m: "warm" });
  const res = await get("?zipcode=02134");
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual(UNAVAILABLE);
});

test("502 within 5.5 seconds when Open-Meteo stalls", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const started = performance.now();
  const res = await get("?zipcode=48201"); // answers normally after 6 seconds
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual(UNAVAILABLE);
  expect(performance.now() - started).toBeLessThan(5500);
});
