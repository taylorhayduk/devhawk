import { z } from "zod";
import { serviceUrl } from "./config.js";
import type { Zipcode } from "./zipcodes.js";

export type Scene = "clear" | "cloudy" | "fog" | "rain" | "snow" | "thunderstorm";

export type Weather = {
  zipcode: string;
  /** "Allston, Massachusetts" */
  place: string;
  temperatureF: number;
  feelsLikeF: number;
  condition: string;
  humidityPct: number;
  windMph: number;
  scene: Scene;
  isDay: boolean;
  /** Light, moderate, heavy. */
  intensity: 1 | 2 | 3;
};

// WMO weather codes, as listed at https://open-meteo.com/en/docs
const codes: Record<number, [Scene, condition: string, Weather["intensity"]]> = {
  0: ["clear", "Clear sky", 2],
  1: ["clear", "Mostly clear", 2],
  2: ["cloudy", "Partly cloudy", 2],
  3: ["cloudy", "Overcast", 2],
  45: ["fog", "Fog", 2],
  48: ["fog", "Freezing fog", 2],
  51: ["rain", "Light drizzle", 1],
  53: ["rain", "Drizzle", 2],
  55: ["rain", "Heavy drizzle", 3],
  56: ["rain", "Light freezing drizzle", 1],
  57: ["rain", "Heavy freezing drizzle", 3],
  61: ["rain", "Light rain", 1],
  63: ["rain", "Rain", 2],
  65: ["rain", "Heavy rain", 3],
  66: ["rain", "Light freezing rain", 1],
  67: ["rain", "Heavy freezing rain", 3],
  71: ["snow", "Light snow", 1],
  73: ["snow", "Snow", 2],
  75: ["snow", "Heavy snow", 3],
  77: ["snow", "Snow grains", 2],
  80: ["rain", "Light rain showers", 1],
  81: ["rain", "Rain showers", 2],
  82: ["rain", "Heavy rain showers", 3],
  85: ["snow", "Light snow showers", 1],
  86: ["snow", "Heavy snow showers", 3],
  95: ["thunderstorm", "Thunderstorm", 2],
  96: ["thunderstorm", "Thunderstorm with light hail", 2],
  99: ["thunderstorm", "Thunderstorm with heavy hail", 3],
};

const Forecast = z.object({
  current: z.object({
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    relative_humidity_2m: z.number(),
    is_day: z.literal([0, 1]),
    weather_code: z.number(),
    wind_speed_10m: z.number(),
  }),
});

/** Throws if Open-Meteo fails, answers with an unexpected shape, or takes over 5 seconds. */
export async function currentWeather({ zipcode, place, latitude, longitude }: Zipcode): Promise<Weather> {
  const url = new URL("/v1/forecast", serviceUrl("openmeteo") ?? "https://api.open-meteo.com");
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: Object.keys(Forecast.shape.current.shape).join(","),
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
  }).toString();

  // The signal also ends a stalled body, so the limit covers res.json().
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}: ${await res.text()}`);
  const { current } = Forecast.parse(await res.json());

  const [scene, condition, intensity] = codes[current.weather_code] ?? ["cloudy", "Unknown conditions", 2];
  return {
    zipcode,
    place,
    temperatureF: current.temperature_2m,
    feelsLikeF: current.apparent_temperature,
    condition,
    humidityPct: current.relative_humidity_2m,
    windMph: current.wind_speed_10m,
    scene,
    isDay: current.is_day === 1,
    intensity,
  };
}
