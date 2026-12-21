import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { findZipcode } from "../src/lib/zipcodes.js";
import { db } from "./setup.js";

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp({ db }).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((r) => server.close(r)));

const get = (query: string) => fetch(`${base}/api/zipcodes${query}`);

test("suggests up to 8 zipcodes with their places, in order, keeping leading zeros", async () => {
  const res = await get("?prefix=0213");
  expect(res.status).toBe(200);
  const suggestions: { zipcode: string; place: string }[] = await res.json();
  // Exact match, so coordinates can't leak into the response.
  expect(suggestions).toContainEqual({ zipcode: "02134", place: "Allston, Massachusetts" });

  // 021 has far more than 8 matches, so this one reaches the limit.
  const many: { zipcode: string }[] = await (await get("?prefix=021")).json();
  expect(many).toHaveLength(8);

  for (const [prefix, list] of [["0213", suggestions], ["021", many]] as const) {
    const zipcodes = list.map((s) => s.zipcode);
    expect(zipcodes.length).toBeLessThanOrEqual(8);
    expect(zipcodes.every((z) => z.startsWith(prefix))).toBe(true);
    expect(zipcodes).toEqual([...zipcodes].sort());
  }
});

test("a full zipcode suggests only itself", async () => {
  expect(await (await get("?prefix=02134")).json()).toEqual([
    { zipcode: "02134", place: "Allston, Massachusetts" },
  ]);
});

test("a prefix nothing starts with suggests nothing", async () => {
  const res = await get("?prefix=000");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual([]);
});

test.each([
  ["too short", "?prefix=02"],
  ["too long", "?prefix=021345"],
  ["not digits", "?prefix=abc"],
  ["empty", "?prefix="],
  ["missing", ""],
  ["repeated", "?prefix=021&prefix=022"],
])("rejects a prefix that is %s", async (_why, query) => {
  const res = await get(query);
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: expect.any(String) });
});

test("the list has 40,976 unique five-digit zipcodes, and none from US territories", () => {
  const rows = readFileSync(new URL("../data/zipcodes.tsv", import.meta.url), "utf8").trimEnd().split("\n");
  const zipcodes = rows.map((row) => row.split("\t")[0]);
  expect(zipcodes).toHaveLength(40_976);
  expect(new Set(zipcodes).size).toBe(40_976);
  expect(zipcodes.filter((z) => !/^\d{5}$/.test(z))).toEqual([]);
  // Puerto Rico and the Virgin Islands, American Samoa, Wake Island, then Guam and the other Pacific islands.
  expect(zipcodes.filter((z) => /^(00[6-9]|96799|96898|969)/.test(z))).toEqual([]);
  // Every row is found, with usable coordinates.
  const broken = zipcodes.filter((z) => {
    const found = findZipcode(z);
    return found?.zipcode !== z || !Number.isFinite(found.latitude) || !Number.isFinite(found.longitude);
  });
  expect(broken).toEqual([]);
});

test("finds a zipcode's place and location, or nothing", () => {
  expect(findZipcode("02134")).toEqual({
    zipcode: "02134",
    place: "Allston, Massachusetts",
    latitude: expect.closeTo(42.36, 1),
    longitude: expect.closeTo(-71.13, 1),
  });
  expect(findZipcode("10451")?.place).toBe("Bronx, New York");
  expect(findZipcode("00000")).toBeUndefined();
});
