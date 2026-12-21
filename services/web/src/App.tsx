import { toWeather, type Refused, type Weather } from "@devhawk/api/weather";
import { useRef, useState, type FormEvent } from "react";
import type { SceneInput } from "./scenes";
import { WeatherCanvas } from "./WeatherCanvas";

type Suggestion = { zipcode: string; place: string };

const CALM: SceneInput = { scene: "clear", isDay: true, intensity: 1, windMph: 3 };
const UNAVAILABLE = "Weather is unavailable right now. Try again.";

/** The visitor's own address has its own allowance, so this works when our server's is used up. */
async function askDirectly({ zipcode, place, forecastUrl }: Refused, signal: AbortSignal): Promise<Weather> {
  const res = await fetch(forecastUrl, { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) });
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`);
  return toWeather(zipcode, place, await res.json());
}

export function App() {
  const [zipcode, setZipcode] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [weather, setWeather] = useState<Weather>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Each new request cancels the one before it, so a late answer can't replace a newer one.
  const search = useRef<AbortController>(undefined);
  const suggest = useRef<AbortController>(undefined);

  async function type(value: string) {
    setZipcode(value);
    suggest.current?.abort();
    const prefix = value.trim();
    if (!/^\d{3,5}$/.test(prefix)) return setSuggestions([]);
    const { signal } = (suggest.current = new AbortController());
    try {
      const res = await fetch(`/api/zipcodes?prefix=${prefix}`, { signal });
      const found = res.ok ? await res.json() : [];
      if (!signal.aborted) setSuggestions(found);
    } catch {
      // Suggestions are a convenience: searching works without them.
      if (!signal.aborted) setSuggestions([]);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    search.current?.abort();
    const { signal } = (search.current = new AbortController());
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/weather?zipcode=${encodeURIComponent(zipcode.trim())}`, { signal });
      const body = await res.json();
      if (signal.aborted) return;
      if (res.ok) setWeather(body);
      else if (body.forecastUrl) {
        const direct = await askDirectly(body, signal);
        if (!signal.aborted) setWeather(direct);
      } else setError(body.error ?? UNAVAILABLE);
    } catch {
      if (!signal.aborted) setError(UNAVAILABLE);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  return (
    <>
      <WeatherCanvas weather={weather ?? CALM} />
      <main>
        <form onSubmit={submit}>
          <input
            aria-label="US zipcode"
            placeholder="US zipcode"
            inputMode="numeric"
            autoComplete="off"
            list="zipcodes"
            value={zipcode}
            onChange={(e) => type(e.target.value)}
          />
          <datalist id="zipcodes">
            {suggestions.map((s) => (
              <option key={s.zipcode} value={s.zipcode} label={s.place} />
            ))}
          </datalist>
          <button>Show weather</button>
        </form>
        {loading && <p role="status">Loading…</p>}
        {error && <p role="alert">{error}</p>}
        {weather && (
          <section aria-label="Current weather">
            <h1>{weather.place}</h1>
            <p className="temperature">{Math.round(weather.temperatureF)}°F</p>
            <p>{weather.condition}</p>
            <dl>
              <div><dt>Feels like</dt><dd>{Math.round(weather.feelsLikeF)}°F</dd></div>
              <div><dt>Humidity</dt><dd>{Math.round(weather.humidityPct)}%</dd></div>
              <div><dt>Wind</dt><dd>{Math.round(weather.windMph)} mph</dd></div>
            </dl>
          </section>
        )}
      </main>
      <footer>
        Weather by <a href="https://open-meteo.com/">Open-Meteo</a>, zipcodes by{" "}
        <a href="https://www.geonames.org/">GeoNames</a>
      </footer>
    </>
  );
}
