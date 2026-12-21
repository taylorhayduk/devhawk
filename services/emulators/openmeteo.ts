// Stands in for https://api.open-meteo.com. Each location below always has the same weather,
// so every scene can be seen and tested. Any other location gets Seattle's.
import { setTimeout as sleep } from "node:timers/promises";
import { defineEmulator } from "emulate";

type Place = {
  latitude: number; // both copied from services/api/data/zipcodes.tsv
  longitude: number;
  tempF: number;
  feelsF: number;
  humidity: number;
  isDay: 0 | 1;
  code: number;
  windMph: number;
  delayMs?: number;
  fails?: true;
  /** Refuses servers, like a shared address that is out of requests. Browsers send an Origin and get through. */
  refusesServers?: true;
};

const WIND = 8.3; // shared by the scene zipcodes, so scenes can't differ by wind alone

const seattle: Place = { latitude: 47.6114, longitude: -122.3305, tempF: 48.6, feelsF: 44.9, humidity: 78, isDay: 1, code: 3, windMph: WIND }; // 98101 cloudy

const places: Place[] = [
  seattle,
  { latitude: 33.4484, longitude: -112.074, tempF: 88.4, feelsF: 85.7, humidity: 14, isDay: 1, code: 0, windMph: WIND }, // 85001 Phoenix, clear
  { latitude: 39.5268, longitude: -119.8113, tempF: 41.2, feelsF: 35.8, humidity: 33, isDay: 0, code: 0, windMph: WIND }, // 89501 Reno, clear
  { latitude: 45.5078, longitude: -122.6897, tempF: 45.3, feelsF: 41.1, humidity: 82, isDay: 0, code: 2, windMph: WIND }, // 97201 Portland, partly cloudy
  { latitude: 37.7864, longitude: -122.3892, tempF: 55.8, feelsF: 53.6, humidity: 96, isDay: 1, code: 45, windMph: WIND }, // 94105 San Francisco, fog
  { latitude: 44.8242, longitude: -68.7918, tempF: 30.7, feelsF: 23.4, humidity: 98, isDay: 0, code: 48, windMph: WIND }, // 04401 Bangor, freezing fog
  { latitude: 42.3535, longitude: -71.1329, tempF: 52.1, feelsF: 49.3, humidity: 88, isDay: 1, code: 61, windMph: WIND }, // 02134 Allston, light rain
  { latitude: 29.9605, longitude: -90.0753, tempF: 71.9, feelsF: 74.6, humidity: 94, isDay: 0, code: 65, windMph: WIND }, // 70112 New Orleans, heavy rain
  { latitude: 44.484, longitude: -73.2199, tempF: 28.5, feelsF: 20.2, humidity: 85, isDay: 1, code: 71, windMph: WIND }, // 05401 Burlington, light snow
  { latitude: 61.2116, longitude: -149.8761, tempF: 14.4, feelsF: 3.9, humidity: 90, isDay: 0, code: 75, windMph: WIND }, // 99501 Anchorage, heavy snow
  { latitude: 25.7873, longitude: -80.1564, tempF: 82.7, feelsF: 90.8, humidity: 83, isDay: 1, code: 95, windMph: WIND }, // 33139 Miami Beach, thunderstorm
  { latitude: 30.2713, longitude: -97.7426, tempF: 68.2, feelsF: 69.5, humidity: 91, isDay: 0, code: 99, windMph: WIND }, // 78701 Austin, thunderstorm with hail
  { latitude: 36.1657, longitude: -86.7781, tempF: 59.4, feelsF: 57.2, humidity: 64, isDay: 1, code: 42, windMph: 6.7 }, // 37201 Nashville, a code that doesn't exist
  { latitude: 41.8858, longitude: -87.6181, tempF: 36.9, feelsF: 26.3, humidity: 70, isDay: 1, code: 3, windMph: 17.4, delayMs: 1000, fails: true }, // 60601 Chicago
  { latitude: 42.3474, longitude: -83.0604, tempF: 34.8, feelsF: 27.1, humidity: 74, isDay: 1, code: 3, windMph: 10.6, delayMs: 6000 }, // 48201 Detroit
  { latitude: 33.7525, longitude: -84.3888, tempF: 63.5, feelsF: 62.4, humidity: 57, isDay: 1, code: 2, windMph: 5.1, delayMs: 1000 }, // 30303 Atlanta
  { latitude: 39.7491, longitude: -104.9946, tempF: 22.6, feelsF: 14.8, humidity: 61, isDay: 1, code: 73, windMph: 9.2, refusesServers: true }, // 80202 Denver, snow
];

const round = (n: number) => Math.round(n * 10) / 10;

export const openmeteo = defineEmulator({
  name: "openmeteo",
  state: () => ({}),
  setup({ app, signal }) {
    app.get("/v1/forecast", async (c) => {
      const bad = (reason: string) => c.json({ reason, error: true }, 400);

      const latitude = parseFloat(c.req.query("latitude") ?? "");
      const longitude = parseFloat(c.req.query("longitude") ?? "");
      if (Number.isNaN(latitude) || Number.isNaN(longitude)) return bad("latitude and longitude are required");

      // Like the real one, Celsius and km/h unless asked otherwise.
      const tempUnit = c.req.query("temperature_unit") ?? "celsius";
      const windUnit = c.req.query("wind_speed_unit") ?? "kmh";
      if (!["celsius", "fahrenheit"].includes(tempUnit)) return bad(`Unknown temperature_unit ${tempUnit}`);
      if (!["kmh", "mph"].includes(windUnit)) return bad(`Unknown wind_speed_unit ${windUnit}`);
      const temp = (f: number) => (tempUnit === "fahrenheit" ? f : round(((f - 32) * 5) / 9));
      const degrees = tempUnit === "fahrenheit" ? "°F" : "°C";

      const place = places.find((p) => p.latitude === latitude && p.longitude === longitude) ?? seattle;
      const variables: Record<string, [value: number, unit: string]> = {
        temperature_2m: [temp(place.tempF), degrees],
        apparent_temperature: [temp(place.feelsF), degrees],
        relative_humidity_2m: [place.humidity, "%"],
        is_day: [place.isDay, ""],
        weather_code: [place.code, "wmo code"],
        wind_speed_10m: windUnit === "mph" ? [place.windMph, "mp/h"] : [round(place.windMph * 1.609344), "km/h"],
      };
      const asked = c.req.query("current")?.split(",") ?? [];
      const unknown = asked.find((name) => !Object.hasOwn(variables, name));
      if (unknown !== undefined) return bad(`Unknown current variable ${unknown}`);

      // Ending on the signal lets reset() and close() finish while a request is waiting.
      if (place.delayMs) await sleep(place.delayMs, undefined, { signal }).catch(() => {});
      if (place.refusesServers && !c.req.header("origin"))
        return c.json({ reason: "Daily API request limit exceeded. Please try again tomorrow.", error: true }, 429);
      if (place.fails) return c.json({ reason: "Emulated outage", error: true }, 500);

      return c.json({
        latitude,
        longitude,
        generationtime_ms: 0.17,
        utc_offset_seconds: 0,
        timezone: "GMT",
        timezone_abbreviation: "GMT",
        elevation: 10,
        ...(asked.length && {
          current_units: { time: "iso8601", interval: "seconds", ...pick(asked, (name) => variables[name][1]) },
          current: { time: "2026-12-21T20:45", interval: 900, ...pick(asked, (name) => variables[name][0]) },
        }),
      });
    });
  },
});

const pick = <T>(names: string[], get: (name: string) => T) => Object.fromEntries(names.map((name) => [name, get(name)]));
