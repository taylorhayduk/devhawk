// Gives each test file its own emulators and database, so files (and parallel
// agents) never collide. Nothing here can reach a real service or spend a key.
import { randomBytes } from "node:crypto";
import { createServer, type AddressInfo } from "node:net";
import { createEmulator } from "emulate";
import pg from "pg";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { migrate } from "../src/db/migrate.js";
import { createPool, type Db } from "../src/db/pool.js";
import { databaseUrl } from "../src/lib/config.js";
import { services } from "../emulators/services.js";

process.env.MODE = "emulated";
for (const name of Object.keys(process.env)) if (name.endsWith("_API_KEY")) delete process.env[name];

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { hostname, origin } = new URL(input instanceof Request ? input.url : input);
  if (!LOCAL.has(hostname)) throw new Error(`Test tried to reach ${origin}. Add an emulator for it.`);
  return realFetch(input, init);
};

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer().on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

async function admin(sql: string) {
  const client = new pg.Client({ connectionString: databaseUrl() });
  await client.connect();
  await client.query(sql).finally(() => client.end());
}

export let db: Db;
const dbName = `devhawk_test_${randomBytes(6).toString("hex")}`;
const running: Awaited<ReturnType<typeof createEmulator>>[] = [];

beforeAll(async () => {
  for (const [name, options] of Object.entries(services)) {
    const emulator = await createEmulator({ ...options, port: await freePort() });
    process.env[`EMULATOR_${name.toUpperCase()}_URL`] = emulator.url;
    running.push(emulator);
  }
  await admin(`CREATE DATABASE ${dbName}`);
  const url = new URL(databaseUrl());
  url.pathname = dbName;
  db = createPool(url.toString());
  await migrate(db);
});

beforeEach(() => running.forEach((e) => e.reset()));

afterAll(async () => {
  await Promise.all(running.map((e) => e.close()));
  await db?.end();
  await admin(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
});
