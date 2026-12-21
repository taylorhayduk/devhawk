import { readFileSync } from "node:fs";

export type Zipcode = { zipcode: string; place: string; latitude: number; longitude: number };

// Read once at startup. The file is sorted by zipcode, and a Map keeps that order.
const zipcodes = new Map<string, Zipcode>();
const file = new URL("../../data/zipcodes.tsv", import.meta.url);
for (const line of readFileSync(file, "utf8").trimEnd().split("\n")) {
  const [zipcode, city, state, latitude, longitude] = line.split("\t");
  zipcodes.set(zipcode, {
    zipcode,
    place: `${city}, ${state}`,
    latitude: Number(latitude),
    longitude: Number(longitude),
  });
}

export function findZipcode(zipcode: string): Zipcode | undefined {
  return zipcodes.get(zipcode);
}

/** Up to 8 zipcodes starting with the prefix, in order. */
export function suggestZipcodes(prefix: string): Zipcode[] {
  const found: Zipcode[] = [];
  for (const entry of zipcodes.values()) {
    if (entry.zipcode.startsWith(prefix)) found.push(entry);
    if (found.length === 8) break;
  }
  return found;
}
