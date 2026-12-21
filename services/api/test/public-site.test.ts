// The shareable site: PUBLIC_SITE=1 in src/index.ts. No database, the built page,
// cached weather and a per-visitor limit.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { createApp, type AppOptions } from "../src/app.js";
import "./setup.js"; // emulators, and no real keys or services

const realFetch = globalThis.fetch;
const servers: Server[] = [];
let web: string;

beforeAll(async () => {
  web = await mkdtemp(join(tmpdir(), "devhawk-web-"));
  await writeFile(join(web, "index.html"), "<!doctype html><title>Weather</title>");
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
  await rm(web, { recursive: true, force: true });
});

async function start(options: AppOptions) {
  const server = createApp(options).listen(0);
  servers.push(server);
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  return (path: string, init?: RequestInit) => realFetch(base + path, init);
}

test("serves the built page, and is healthy without a database", async () => {
  const get = await start({ web });
  expect(await (await get("/")).text()).toContain("<title>Weather</title>");
  expect(await (await get("/health")).json()).toEqual({ ok: true, mode: "emulated" });
});

test("reuses a zipcode's weather inside the cache time, and asks again after it", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const get = await start({ weatherCacheMs: 60_000 });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const first = await (await get("/api/weather?zipcode=02134")).json();
    expect(await (await get("/api/weather?zipcode=02134")).json()).toEqual(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 61_000);
    await get("/api/weather?zipcode=02134");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

test("doesn't cache a failure", async () => {
  const get = await start({ weatherCacheMs: 60_000 });
  vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("down"));
  expect((await get("/api/weather?zipcode=02134")).status).toBe(502);
  expect((await get("/api/weather?zipcode=02134")).status).toBe(200);
});

test("limits each visitor's API requests per minute, but not the page", async () => {
  const get = await start({ web, requestsPerMinute: 3 });
  for (let i = 0; i < 3; i++) expect((await get("/api/zipcodes?prefix=021")).status).toBe(200);
  const blocked = await get("/api/weather?zipcode=02134");
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(await blocked.json()).toEqual({ error: "Too many searches. Wait a minute and try again." });
  expect((await get("/")).status).toBe(200);
  // Another visitor, as the host's proxy reports them, still gets through.
  expect((await get("/api/zipcodes?prefix=021", { headers: { "x-forwarded-for": "203.0.113.9" } })).status).toBe(200);
});

test("counts a visitor behind Cloudflare once, however the request was routed", async () => {
  const get = await start({ requestsPerMinute: 3 });
  const from = async (visitor: string, proxy: number) =>
    (await get("/api/zipcodes?prefix=021", {
      headers: { "cf-connecting-ip": visitor, "x-forwarded-for": `${visitor}, 10.0.0.${proxy}` },
    })).status;
  for (let i = 1; i <= 3; i++) expect(await from("203.0.113.9", i)).toBe(200);
  expect(await from("203.0.113.9", 4)).toBe(429);
  expect(await from("203.0.113.10", 5)).toBe(200);
});
