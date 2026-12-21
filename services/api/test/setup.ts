// Gives each test file its own emulators, so files (and parallel
// agents) never collide. Nothing here can reach a real service or spend a key.
import { createServer, type AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { services, startEmulator, type RunningEmulator } from "@devhawk/emulators";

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

const running: RunningEmulator[] = [];

beforeAll(async () => {
  for (const [name, options] of Object.entries(services)) {
    const emulator = await startEmulator(options, await freePort());
    process.env[`EMULATOR_${name.toUpperCase()}_URL`] = emulator.url;
    running.push(emulator);
  }
});

beforeEach(async () => {
  await Promise.all(running.map((e) => e.reset()));
});

afterAll(async () => {
  await Promise.all(running.map((e) => e.close()));
});
