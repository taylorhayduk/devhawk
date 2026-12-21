import { expect, test } from "vitest";
import { particles, type SceneInput } from "../src/scenes.js";

const weather = (over: Partial<SceneInput>): SceneInput => ({ scene: "rain", isDay: true, intensity: 2, windMph: 8, ...over });
const drifts = (over: Partial<SceneInput>) => particles(weather(over)).map((p) => p.drift);

test.each(["rain", "snow"] as const)("heavier %s has more particles", (scene) => {
  const [light, moderate, heavy] = ([1, 2, 3] as const).map((intensity) => particles(weather({ scene, intensity })).length);
  expect(light).toBeGreaterThan(0);
  expect(moderate).toBeGreaterThan(light!);
  expect(heavy).toBeGreaterThan(moderate!);
});

test.each(["rain", "snow", "thunderstorm"] as const)("more wind means more drift in %s, and some is left at 0 mph", (scene) => {
  const calm = drifts({ scene, windMph: 0 });
  const windy = drifts({ scene, windMph: 25 });
  expect(calm.length).toBeGreaterThan(0);
  expect(Math.min(...calm)).toBeGreaterThan(0);
  // Particles are seeded, so the same index is the same drop.
  windy.forEach((drift, i) => expect(drift).toBeGreaterThan(calm[i]!));
});
