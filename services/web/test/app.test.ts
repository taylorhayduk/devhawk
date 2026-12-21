import type { BrowserContextOptions, Page, Route } from "playwright-core";
import { expect, test } from "vitest";
import { newPage, page } from "./stack.js";

const SCENES = {
  "85001": "clear-day", "89501": "clear-night",
  "98101": "cloudy-day", "97201": "cloudy-night",
  "94105": "fog-day", "04401": "fog-night",
  "02134": "rain-day", "70112": "rain-night",
  "05401": "snow-day", "99501": "snow-night",
  "33139": "thunderstorm-day", "78701": "thunderstorm-night",
};

const box = (p: Page) => p.getByLabel("US zipcode");
const basics = (p: Page) => p.getByRole("region", { name: "Current weather" });
const pixels = (p: Page) => p.locator("canvas").evaluate((c) => (c as HTMLCanvasElement).toDataURL());
const options = (p: Page) =>
  p.locator("datalist option").evaluateAll((all) => all.map((o) => [o.getAttribute("value"), o.getAttribute("label")]));

async function search(p: Page, zipcode: string) {
  await box(p).fill(zipcode);
  await box(p).press("Enter");
}

/** Opens every scene side by side, and returns each canvas's pixels twice, a second apart. */
async function everyScene(opts: BrowserContextOptions) {
  return Promise.all(
    Object.entries(SCENES).map(async ([zipcode, scene]) => {
      const p = await newPage({ viewport: { width: 480, height: 320 }, ...opts });
      p.setDefaultTimeout(30_000);
      await p.goto("/");
      await search(p, zipcode);
      await p.locator(`canvas[data-scene="${scene}"]`).waitFor();
      await basics(p).waitFor();
      await p.waitForTimeout(200); // let the new scene draw
      const first = await pixels(p);
      await p.waitForTimeout(1_000);
      return { scene, first, second: await pixels(p) };
    }),
  );
}

test("starts with the zipcode box over a clear day, and credits its sources", async () => {
  await page.goto("/");
  await box(page).waitFor();
  expect(await page.locator("canvas").getAttribute("data-scene")).toBe("clear-day");
  expect(await basics(page).count()).toBe(0);
  expect(await page.getByRole("link", { name: "Open-Meteo" }).getAttribute("href")).toBe("https://open-meteo.com/");
  expect(await page.getByRole("link", { name: "GeoNames" }).getAttribute("href")).toBe("https://www.geonames.org/");
  const credits = (await page.locator("footer").boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(credits.width).toBeLessThan(width / 2);
  expect(credits.y + credits.height).toBeGreaterThan(height - 30);
});

test("shows the place and its current weather", async () => {
  await page.goto("/");
  await search(page, "02134");
  const lines = (await basics(page).innerText()).split("\n").filter((line) => line.trim());
  expect(lines).toEqual([
    "Allston, Massachusetts", "52°F", "Light rain", "Feels like", "49°F", "Humidity", "88%", "Wind", "8 mph",
  ]);
});

test("suggests known zipcodes from the third digit", async () => {
  await page.goto("/");
  await box(page).pressSequentially("021");
  await expect.poll(() => options(page)).toHaveLength(8);
  for (const [value, label] of await options(page)) {
    expect(value).toMatch(/^021\d\d$/);
    expect(label).toMatch(/, Massachusetts$/);
  }
  await box(page).pressSequentially("34");
  await expect.poll(() => options(page)).toEqual([["02134", "Allston, Massachusetts"]]);
  for (let i = 0; i < 3; i++) await box(page).press("Backspace");
  await expect.poll(() => options(page)).toEqual([]);
});

test("a late suggestion doesn't replace newer ones", async () => {
  let answered = false;
  await page.route("**/api/zipcodes?prefix=021", async (route) => {
    await new Promise((r) => setTimeout(r, 1_000));
    await route.fulfill({ json: [{ zipcode: "02101", place: "Late, Massachusetts" }] }).catch(() => {});
    answered = true;
  });
  await page.goto("/");
  await box(page).pressSequentially("0213");
  await expect.poll(async () => (await options(page)).map(([value]) => value)).toContain("02134");
  await expect.poll(() => answered, { timeout: 3_000 }).toBe(true);
  await page.waitForTimeout(200);
  expect((await options(page)).map(([value]) => value)).not.toContain("02101");
});

test.each([
  ["can't be reached", (route: Route) => route.abort()],
  ["return an error", (route: Route) => route.fulfill({ status: 500, json: { error: "Broken" } })],
])("searching works when suggestions %s", async (_name, handler) => {
  await page.route("**/api/zipcodes*", handler);
  await page.goto("/");
  await search(page, "85001");
  await page.getByText("Phoenix, Arizona").waitFor();
  expect(await page.getByRole("alert").count()).toBe(0);
});

test("every kind of weather has its own moving scene", { timeout: 60_000 }, async () => {
  for (const { scene, first, second } of await everyScene({})) expect(first === second, `${scene} is still`).toBe(false);
});

test("reduced motion shows a still picture of each scene", { timeout: 60_000 }, async () => {
  const shots = await everyScene({ reducedMotion: "reduce" });
  for (const { scene, first, second } of shots) expect(first === second, `${scene} is still`).toBe(true);
  expect(new Set(shots.map((s) => s.first)).size).toBe(12);
});

test("an unknown zipcode or an outage shows an error and keeps the weather", async () => {
  await page.goto("/");
  await search(page, "85001");
  await page.getByText("Phoenix, Arizona").waitFor();

  await search(page, "00000");
  await page.getByRole("alert").filter({ hasText: "No place found for 00000" }).waitFor();
  expect(await box(page).inputValue()).toBe("00000");
  expect(await basics(page).innerText()).toContain("Phoenix");

  await search(page, "60601");
  await page.getByRole("alert").filter({ hasText: "Weather is unavailable right now" }).waitFor();
  expect(await box(page).inputValue()).toBe("60601");
  expect(await basics(page).innerText()).toContain("Phoenix");

  await search(page, "02134");
  await page.getByText("Allston, Massachusetts").waitFor();
  expect(await page.getByRole("alert").count()).toBe(0);

  await page.route("**/api/weather*", (route) => route.fulfill({ status: 500, json: {} })); // no message to show
  await search(page, "85001");
  await page.getByRole("alert").filter({ hasText: "Weather is unavailable right now" }).waitFor();

  await page.unroute("**/api/weather*");
  await search(page, "02134");
  await expect.poll(() => page.getByRole("alert").count()).toBe(0);

  await page.route("**/api/weather*", (route) => route.abort()); // the API itself is unreachable
  await search(page, "85001");
  await page.getByRole("alert").filter({ hasText: "Weather is unavailable right now" }).waitFor();
  expect(await basics(page).innerText()).toContain("Allston");
});

test("asks Open-Meteo from the browser when it refuses the server", async () => {
  await page.goto("/");
  await search(page, "80202");
  await page.locator('canvas[data-scene="snow-day"]').waitFor();
  const text = await basics(page).innerText();
  for (const part of ["Denver, Colorado", "23°F", "Snow", "15°F", "61%", "9 mph"]) expect(text).toContain(part);
  expect(await page.getByRole("alert").count()).toBe(0);

  await page.route("**/v1/forecast*", (route) => route.fulfill({ status: 429, json: { error: true } })); // refuses the visitor too
  await search(page, "80202");
  await page.getByRole("alert").filter({ hasText: "Weather is unavailable right now" }).waitFor();
  expect(await basics(page).innerText()).toContain("Denver");
});

test.each([["30303", "succeeds"], ["60601", "fails"]])("the last search wins when an earlier one (%s) %s later", async (slow) => {
  await page.goto("/");
  await search(page, slow);
  await page.getByRole("status").waitFor();
  await search(page, "85001");
  await page.getByText("Phoenix, Arizona").waitFor();
  await page.waitForTimeout(1_500); // the slow one was due after 1 second
  expect(await basics(page).innerText()).toContain("Phoenix");
  expect(await page.getByRole("alert").count()).toBe(0);
  expect(await page.getByRole("status").count()).toBe(0);
});

test("while loading, the form stays usable and the previous weather stays", async () => {
  await page.goto("/");
  await search(page, "02134");
  await basics(page).waitFor();
  await search(page, "30303");
  await page.getByRole("status").filter({ hasText: "Loading" }).waitFor();
  expect(await box(page).isEnabled()).toBe(true);
  expect(await page.getByRole("button").isEnabled()).toBe(true);
  expect(await basics(page).innerText()).toContain("Allston");
  expect(await page.locator("canvas").getAttribute("data-scene")).toBe("rain-day");
  await page.getByText("Atlanta, Georgia").waitFor();
  expect(await page.getByRole("status").count()).toBe(0);
});

test("everything fits on a phone without scrolling", async () => {
  const phone = await newPage({ viewport: { width: 390, height: 664 } });
  await phone.goto("/");
  await search(phone, "02134");
  const parts = basics(phone).locator("h1, p, dt, dd");
  await parts.first().waitFor();
  expect(await parts.count()).toBe(9);
  for (const part of await parts.all()) {
    const { x, y, width, height } = (await part.boundingBox())!;
    expect(x >= 0 && y >= 0 && x + width <= 390 && y + height <= 664).toBe(true);
  }
  expect(await phone.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([390, 664]);
});

test("clouds fade out, with no straight edge across the sky", async () => {
  const p = await newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await p.goto("/");
  await search(p, "05401");
  await p.locator('canvas[data-scene="snow-day"]').waitFor();
  await p.waitForTimeout(500);
  // The biggest jump in average brightness from one row to the next, where the clouds end.
  const jump = await p.locator("canvas").evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    const rows = Array.from({ length: c.height }, (_, y) => {
      let sum = 0;
      for (let x = 0; x < c.width; x++) sum += data[(y * c.width + x) * 4]!;
      return sum / c.width;
    });
    const sky = rows.slice(Math.round(c.height * 0.3), Math.round(c.height * 0.6));
    return Math.max(...sky.slice(1).map((v, i) => Math.abs(v - sky[i]!)));
  });
  expect(jump).toBeLessThan(1.2); // a plain gradient steps by 1; the old edge was 1.48
});

test("nothing scrolls sideways on a 320px screen", async () => {
  const p = await newPage({ viewport: { width: 320, height: 568 } });
  await p.goto("/");
  await search(p, "33139");
  await basics(p).waitFor();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("the header leads to every page from every page", async () => {
  await page.goto("/");
  for (const [link, heading] of [["Project Review", "Project Review"], ["Contact", "Contact"], ["Weather", null]] as const) {
    await page.getByRole("banner").getByRole("link", { name: "Taylor Hayduk" }).waitFor();
    await expect.poll(() => page.locator("site-header img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(100);
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: link }).click();
    if (heading) await page.getByRole("heading", { name: heading, level: 1 }).waitFor();
    else await box(page).waitFor();
    expect(await page.locator('site-header [aria-current="page"]').innerText()).toBe(link);
  }
});

test.each([320, 375, 430])("the header fits a %spx phone on every page, even in a wide font", async (width) => {
  const p = await newPage({ viewport: { width, height: 568 } });
  for (const path of ["/", "/review/index.html", "/contact/index.html"]) {
    await p.goto(path);
    await p.getByRole("link", { name: "Taylor Hayduk" }).waitFor();
    // System fonts differ in width between devices, so check with one of the widest.
    await p.locator("site-header header").evaluate((h) => (h.style.fontFamily = "Verdana, 'DejaVu Sans'"));
    const nav = (await p.locator("site-header nav").boundingBox())!;
    expect(nav.x + nav.width, path).toBeLessThanOrEqual(width);
    expect(await p.evaluate(() => document.documentElement.scrollWidth), path).toBe(width);
  }
});

test("the contact page has email, LinkedIn and the code", async () => {
  await page.goto("/contact/index.html");
  const links = await page.locator("main a").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  expect(links).toEqual(["mailto:taylorhayduk@gmail.com", "https://linkedin.com/in/taylorhayduk", "https://github.com/taylorhayduk/devhawk"]);
});
