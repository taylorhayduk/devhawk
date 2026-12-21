import { serviceUrl } from "./config.js";
import { forecastQuery, toWeather, type Weather } from "./weather.js";
import type { Zipcode } from "./zipcodes.js";

/** Open-Meteo limits requests by address, and a free host shares its address with other apps. */
export class RefusedError extends Error {
  constructor(readonly forecastUrl: string, reason: string) {
    super(`Open-Meteo refused this server: ${reason}`);
  }
}

/** Throws if Open-Meteo refuses or fails, answers with an unexpected shape, or takes over 5 seconds. */
export async function currentWeather({ zipcode, place, latitude, longitude }: Zipcode): Promise<Weather> {
  const url = new URL("/v1/forecast", serviceUrl("openmeteo") ?? "https://api.open-meteo.com");
  url.search = forecastQuery(latitude, longitude);

  // The signal also ends a stalled body, so the limit covers res.json().
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (res.status === 429) throw new RefusedError(url.href, await res.text());
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}: ${await res.text()}`);
  return toWeather(zipcode, place, await res.json());
}
