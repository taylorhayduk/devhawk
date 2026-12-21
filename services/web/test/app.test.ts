import { expect, test } from "vitest";
import { page } from "./stack.js";

test("sends a message, shows the reply, and still has it after a reload", async () => {
  await page.goto("/");
  await page.getByText("emulated", { exact: true }).waitFor();

  await page.getByLabel("Message").fill("hello hawk");
  await page.getByRole("button", { name: "Send" }).click();
  const saved = page.getByRole("listitem").filter({ hasText: "hello hawk" });
  await saved.waitFor();

  await page.reload();
  await saved.waitFor();
  expect(await page.getByRole("listitem").count()).toBe(1);
});

test("shows an error and keeps the draft when the AI provider fails", async () => {
  await page.goto("/");
  await page.getByLabel("Message").fill("[fail] please");
  await page.getByRole("button", { name: "Send" }).click();

  await page.getByRole("alert").waitFor();
  expect(await page.getByLabel("Message").inputValue()).toBe("[fail] please");
});
