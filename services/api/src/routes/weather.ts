import { Router } from "express";
import { z } from "zod";
import { currentWeather, RefusedError } from "../lib/openmeteo.js";
import type { Refused, Weather } from "../lib/weather.js";
import { findZipcode } from "../lib/zipcodes.js";

// A repeated parameter arrives as an array, which z.string() rejects.
const Query = z.object({ zipcode: z.string().regex(/^\d{5}$/) });

/** `cacheMs` reuses a zipcode's answer for that long; 0 asks Open-Meteo every time. */
export function weatherRouter({ cacheMs = 0 } = {}) {
  const router = Router();
  const cache = new Map<string, { weather: Weather; until: number }>();

  // GET /api/weather?zipcode=02134  ->  Weather
  router.get("/", async (req, res) => {
    const query = Query.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: "Enter a five-digit US zipcode" });
      return;
    }
    const { zipcode } = query.data;
    const found = findZipcode(zipcode);
    if (!found) {
      res.status(404).json({ error: `No place found for ${zipcode}` });
      return;
    }
    const cached = cache.get(zipcode);
    if (cached && cached.until > Date.now()) {
      res.json(cached.weather);
      return;
    }
    try {
      const weather = await currentWeather(found);
      // Failures aren't cached, so the next search tries again.
      if (cacheMs > 0) cache.set(zipcode, { weather, until: Date.now() + cacheMs });
      res.json(weather);
    } catch (err) {
      console.error(`Weather for ${zipcode} failed:`, err);
      const error = "Weather is unavailable right now. Try again.";
      if (err instanceof RefusedError) {
        const refused: Refused = { error, zipcode, place: found.place, forecastUrl: err.forecastUrl };
        res.status(502).json(refused);
      } else res.status(502).json({ error });
    }
  });

  return router;
}
