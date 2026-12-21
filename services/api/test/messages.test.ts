import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "./setup.js";

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp({ db }).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((r) => server.close(r)));

const post = (body: unknown, path = "/api/messages") =>
  fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const list = async () => (await fetch(`${base}/api/messages`)).json();

test("saves the message with the AI's reply", async () => {
  const res = await post({ message: "hello hawk" });
  expect(res.status).toBe(201);
  const saved = await res.json();
  expect(saved).toMatchObject({ message: "hello hawk", reply: expect.stringContaining("hello hawk") });
  expect(await list()).toEqual([saved]);
});

test("rejects a blank message without saving it", async () => {
  const before = await list();
  expect((await post({ message: "  " })).status).toBe(400);
  expect(await list()).toEqual(before);
});

test("saves nothing when the AI provider fails", async () => {
  const before = await list();
  const res = await post({ message: "[fail]" });
  expect(res.status).toBe(500);
  // The provider's own error names its URL and model, so it stays in the log.
  expect(await res.json()).toEqual({ error: "Something went wrong. Try again." });
  expect(await list()).toEqual(before);
});

test("the original chat routes still work", async () => {
  expect(await (await fetch(`${base}/chat/ping`)).json()).toMatchObject({ reply: "pong" });
  expect((await post({ message: "hi" }, "/chat")).status).toBe(200);
});
