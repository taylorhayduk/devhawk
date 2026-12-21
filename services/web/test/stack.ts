// The whole app on spare ports: the real page in headless Chrome, the real API,
// emulated external services and a throwaway database. Import `page` and use it.
import { mkdtemp, rm } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "@devhawk/api/app";
import { db } from "@devhawk/api/test-setup";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright-core";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";

export let page: Page;
let api: Server;
let web: ViteDevServer;
let browser: Browser;
let cacheDir: string;
let pages: Page[] = [];

/** An extra page on the same app, closed after the test. */
export async function newPage(options?: BrowserContextOptions): Promise<Page> {
  const { port } = web.httpServer!.address() as AddressInfo;
  const opened = await browser.newPage({ baseURL: `http://localhost:${port}`, ...options });
  opened.setDefaultTimeout(8_000);
  pages.push(opened);
  return opened;
}

beforeAll(async () => {
  api = createApp({ db }).listen(0);
  await new Promise((r) => api.once("listening", r));
  process.env.PORT = String((api.address() as AddressInfo).port); // vite.config.ts proxies here

  cacheDir = await mkdtemp(join(tmpdir(), "devhawk-vite-"));
  web = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    cacheDir,
    logLevel: "error",
    server: { port: 0, strictPort: false, hmr: false },
  });
  await web.listen();
  browser = await chromium.launch({ channel: "chrome" }); // the installed Chrome, no download
});

beforeEach(async () => {
  page = await newPage();
});
afterEach(async () => {
  await Promise.all(pages.map((p) => p.close()));
  pages = [];
});

afterAll(async () => {
  await browser?.close();
  await web?.close();
  api?.closeAllConnections();
  await new Promise((r) => (api ? api.close(r) : r(undefined)));
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});
