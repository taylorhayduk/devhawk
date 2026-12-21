import { Router } from "express";
import { z } from "zod";
import { suggestZipcodes } from "../lib/zipcodes.js";

// A repeated parameter arrives as an array, which z.string() rejects.
const Query = z.object({ prefix: z.string().regex(/^\d{3,5}$/) });

export const zipcodesRouter = Router();

// GET /api/zipcodes?prefix=0213  ->  [{ zipcode: "02134", place: "Allston, Massachusetts" }, ...]
zipcodesRouter.get("/", (req, res) => {
  const query = Query.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Enter 3 to 5 digits of a US zipcode" });
    return;
  }
  res.json(suggestZipcodes(query.data.prefix).map(({ zipcode, place }) => ({ zipcode, place })));
});
