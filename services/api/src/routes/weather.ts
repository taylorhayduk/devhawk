import { Router } from "express";
import { z } from "zod";
import { currentWeather } from "../lib/weather.js";
import { findZipcode } from "../lib/zipcodes.js";

// A repeated parameter arrives as an array, which z.string() rejects.
const Query = z.object({ zipcode: z.string().regex(/^\d{5}$/) });

export const weatherRouter = Router();

// GET /api/weather?zipcode=02134  ->  Weather
weatherRouter.get("/", async (req, res) => {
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
  try {
    res.json(await currentWeather(found));
  } catch (err) {
    console.error(`Weather for ${zipcode} failed:`, err);
    res.status(502).json({ error: "Weather is unavailable right now. Try again." });
  }
});
