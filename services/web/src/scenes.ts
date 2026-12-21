// Draws the weather. drawScene keeps no state: the same inputs draw the same picture.
// Clouds, haze, moon and hills are painted once from fixed seeds and reused, because
// building them every frame would be too slow. The reuse never changes what is drawn.
import type { Weather } from "@devhawk/api/weather";

export type SceneInput = Pick<Weather, "scene" | "isDay" | "intensity" | "windMph">;

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

/** x and y are where it starts, as a fraction of the screen. Speeds are pixels per second. */
export type Particle = { x: number; y: number; near: number; phase: number; fall: number; drift: number };

const FLASH_EVERY = 4;
const FLASH_LASTS = 1.5;
/** Reduced motion draws this moment: 0.08 seconds into a lightning flash. */
export const STILL_SECONDS = FLASH_EVERY * 6 + 0.08;

const TAU = Math.PI * 2;

// ---------- Look of each scene ----------

type Look = {
  sky: [string, string, string]; // top, middle, horizon
  hills: [string, string, string]; // far, middle, near
  trees: string;
  cloud: [light: string, shadow: string];
  snowy?: boolean;
};

const LOOKS: Record<`${Weather["scene"]}-${"day" | "night"}`, Look> = {
  "clear-day": {
    sky: ["#1c66bd", "#5fabe8", "#e4f3f7"], hills: ["#93bcd6", "#6aa58a", "#2f7350"], trees: "#1d5440",
    cloud: ["#ffffff", "#bcd6ea"],
  },
  "clear-night": {
    sky: ["#040919", "#0f1f49", "#35508a"], hills: ["#22365f", "#142342", "#091226"], trees: "#060d1c",
    cloud: ["#6c82b4", "#2a3d6b"],
  },
  "cloudy-day": {
    sky: ["#5f8ab5", "#94b5d0", "#dfe8ec"], hills: ["#9db3c2", "#6f8f86", "#3c5e52"], trees: "#2a463e",
    cloud: ["#ffffff", "#7b8da3"],
  },
  "cloudy-night": {
    sky: ["#070d1c", "#142039", "#2e3f60"], hills: ["#1f2c48", "#141e34", "#0a111f"], trees: "#060b16",
    cloud: ["#8c9cbf", "#1a2440"],
  },
  "fog-day": {
    sky: ["#a3b0b9", "#c3cccf", "#dfe3e2"], hills: ["#c0c9cc", "#9ba9ad", "#66777b"], trees: "#47585d",
    cloud: ["#f3f5f4", "#ccd4d6"],
  },
  "fog-night": {
    sky: ["#0b111b", "#1c2633", "#414e5d"], hills: ["#3b4857", "#283441", "#121a24"], trees: "#0a1018",
    cloud: ["#8494a5", "#526171"],
  },
  "rain-day": {
    sky: ["#46545f", "#6d7f8c", "#a3b2ba"], hills: ["#7c8e99", "#4f6869", "#2b4040"], trees: "#1c2e30",
    cloud: ["#a9b5bf", "#3d4853"],
  },
  "rain-night": {
    sky: ["#060a12", "#101925", "#27384a"], hills: ["#1c2938", "#111b27", "#080e16"], trees: "#05090f",
    cloud: ["#435166", "#0a101a"],
  },
  "snow-day": {
    sky: ["#7389a1", "#9db0c3", "#d2dce5"], hills: ["#bccad8", "#dbe4ec", "#f5f8fb"], trees: "#466069",
    cloud: ["#dce3ea", "#7f91a5"], snowy: true,
  },
  "snow-night": {
    sky: ["#0a1229", "#1a2849", "#41557f"], hills: ["#495d85", "#6c80a6", "#9dafce"], trees: "#152540",
    cloud: ["#5a6c93", "#131d38"], snowy: true,
  },
  "thunderstorm-day": {
    sky: ["#20262e", "#434b52", "#96947e"], hills: ["#5b625f", "#37433f", "#1b2524"], trees: "#111919",
    cloud: ["#7d848c", "#14181f"],
  },
  "thunderstorm-night": {
    sky: ["#04040c", "#110f24", "#322c55"], hills: ["#211d3b", "#141228", "#090814"], trees: "#05050c",
    cloud: ["#4b4670", "#07060e"],
  },
};

// ---------- Seeded randomness ----------

function random(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const next = random(7);
const LATTICE = Float32Array.from({ length: 65536 }, next);

/** Smooth noise from 0 to 1 that repeats every `period` in x. */
function noise(x: number, y: number, period: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
  const r0 = (yi & 255) << 8, r1 = ((yi + 1) & 255) << 8;
  const a = LATTICE[r0 + (x0 & 255)]!, b = LATTICE[r0 + (x1 & 255)]!;
  const c = LATTICE[r1 + (x0 & 255)]!, d = LATTICE[r1 + (x1 & 255)]!;
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, period: number, octaves: number) {
  let sum = 0, amount = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amount * noise(x, y + i * 37, period);
    x *= 2; y *= 2; period *= 2; amount /= 2;
  }
  return sum / (1 - amount * 2);
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const wrap = (v: number, size: number) => ((v % size) + size) % size;
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const rgba = (hex: string, alpha: number) => `rgba(${rgb(hex).join()},${alpha})`;
const mix = (a: string, b: string, t: number) => {
  const [p, q] = [rgb(a), rgb(b)];
  return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * t).toString(16).padStart(2, "0")).join("")}`;
};

// ---------- Painted once, then reused ----------

const sprites = new Map<string, HTMLCanvasElement>();

function sprite(key: string, width: number, height: number, paint: (ctx: Ctx) => void) {
  let canvas = sprites.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext("2d")!);
    sprites.set(key, canvas);
  }
  return canvas;
}

/** Colours each pixel from `at`, which returns how lit it is and how solid, both 0 to 1. */
function shade(ctx: Ctx, [light, shadow]: [string, string], at: (x: number, y: number) => [number, number]) {
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  const l = rgb(light), s = rgb(shadow);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const [lit, alpha] = at(x, y);
      for (let c = 0; c < 3; c++) image.data[i + c] = s[c]! + (l[c]! - s[c]!) * lit;
      image.data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

const CLOUD_W = 640, CLOUD_H = 320, CLOUD_SHAPES = 4;

/** A puffy cloud with a flat base, lit from the upper left. */
function cloudSprite(shape: number, colours: [string, string]) {
  return sprite(`cloud ${shape} ${colours}`, CLOUD_W, CLOUD_H, (ctx) => {
    const rand = random(shape * 97 + 11);
    const puffs = Array.from({ length: 9 }, (_, i) => {
      const across = (i + 0.5) / 9;
      const middle = 1 - Math.abs(across - 0.5) * 2;
      const r = 0.13 + middle * 0.13 + rand() * 0.09;
      return { x: 0.32 + across * 1.36, y: 0.7 - r * 0.55 - middle * rand() * 0.2, r };
    });
    const density = new Float32Array(CLOUD_W * CLOUD_H);
    for (let py = 0, i = 0; py < CLOUD_H; py++) {
      for (let px = 0; px < CLOUD_W; px++, i++) {
        const x = px / CLOUD_H, y = py / CLOUD_H;
        const rough = fbm(x * 5 + shape * 13, y * 5, 256, 5) - 0.5;
        let body = -1;
        for (const p of puffs) {
          const dx = (x - p.x) / p.r, dy = (y - p.y) / p.r;
          body = Math.max(body, 1 - Math.sqrt(dx * dx + dy * dy));
        }
        const edge = smooth(0, 0.12, x) * smooth(2, 1.88, x) * smooth(0, 0.1, y);
        density[i] = clamp((body + rough * 1.25 + 0.12) * smooth(0.86, 0.66, y + rough * 0.12) * edge);
      }
    }
    shade(ctx, colours, (px, py) => {
      const i = py * CLOUD_W + px;
      const d = density[i]!;
      if (d === 0) return [1, 0];
      let blocked = 0;
      for (let step = 1; step <= 10; step++) {
        const sx = px - step * 4, sy = py - step * 8;
        if (sx >= 0 && sy >= 0) blocked += density[sy * CLOUD_W + sx]!;
      }
      const lit = Math.exp(-blocked * 0.42) * 0.8 + 0.2 * smooth(0.85, 0.3, py / CLOUD_H);
      return [clamp(lit), smooth(0.02, 0.34, d)];
    });
  });
}

/** A ceiling of heavy cloud that repeats sideways, ragged along its lower edge. */
function ceilingSprite(colours: [string, string]) {
  const w = 1024, h = 320;
  return sprite(`ceiling ${colours}`, w, h, (ctx) => {
    const field = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const u = (x / w) * 8, v = (y / h) * 4;
        const bend = fbm(u, v + 50, 8, 3) - 0.5;
        // Folding the noise around its middle gives rounded, billowing undersides.
        field[i] = 1 - Math.abs(fbm(u + bend * 1.4, v + bend * 1.4, 8, 5) * 2 - 1) * 1.9;
      }
    }
    shade(ctx, colours, (x, y) => {
      const here = field[y * w + x]!;
      const above = field[Math.max(0, y - 14) * w + ((x - 8 + w) % w)]!;
      const v = y / h;
      const lit = clamp(0.38 + (here - above) * 0.75 + (here - 0.5) * 0.3 + (v - 0.5) * 0.25);
      // The last factor reaches zero at the bottom, so the picture never ends in a straight edge.
      return [lit, smooth(1, 0.55, v + (0.6 - here) * 0.38) * smooth(1, 0.7, v)];
    });
  });
}

/** A long soft band of haze that repeats sideways. */
function hazeSprite(colours: [string, string]) {
  const w = 1024, h = 192;
  return sprite(`haze ${colours}`, w, h, (ctx) =>
    shade(ctx, colours, (x, y) => {
      const v = y / h;
      const n = fbm((x / w) * 6, v * 5, 6, 4);
      const wisps = smooth(0.25, 0.75, n);
      return [clamp(0.2 + wisps * 0.9 - v * 0.3), Math.sin(v * Math.PI) ** 1.5 * (0.35 + 0.65 * wisps)];
    }),
  );
}

/** A soft round glow, or a snowflake when `core` is large. */
function dotSprite(colour: string, core: number) {
  return sprite(`dot ${colour} ${core}`, 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, rgba(colour, 1));
    for (let i = 0; i <= 8; i++) g.addColorStop(core + ((1 - core) * i) / 8, rgba(colour, (1 - i / 8) ** 2.4));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

function raysSprite() {
  const size = 1024, mid = size / 2;
  return sprite("rays", size, size, (ctx) => {
    const rand = random(5);
    const cone = ctx.createConicGradient(0, mid, mid);
    const count = 14;
    cone.addColorStop(0, "rgba(255,246,214,0)");
    for (let i = 0; i < count; i++) {
      const at = (i + 0.5) / count, half = (0.2 + rand() * 0.24) / count;
      cone.addColorStop(at - half, "rgba(255,246,214,0)");
      cone.addColorStop(at, `rgba(255,246,214,${0.55 + rand() * 0.45})`);
      cone.addColorStop(at + half, "rgba(255,246,214,0)");
    }
    cone.addColorStop(1, "rgba(255,246,214,0)");
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "destination-in";
    const fade = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
    for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 1.8})`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  });
}

/** A ball lit from the right, with darker seas and a few craters. */
function moonSprite() {
  const size = 320, r = size / 2 - 2;
  return sprite("moon", size, size, (ctx) => {
    const rand = random(21);
    const craters = Array.from({ length: 16 }, () => ({
      x: rand() * 1.6 - 0.8, y: rand() * 1.6 - 0.8, r: 0.04 + rand() ** 2 * 0.15,
    }));
    shade(ctx, ["#fffbea", "#1c2a50"], (px, py) => {
      const x = (px - size / 2) / r, y = (py - size / 2) / r;
      const d = Math.hypot(x, y);
      if (d > 1.01) return [0, 0];
      const z = Math.sqrt(Math.max(0, 1 - d * d));
      let albedo = 1 - 0.36 * smooth(0.48, 0.66, fbm(x * 1.6 + 9, y * 1.6 + 4, 256, 4));
      for (const c of craters) {
        const e = Math.hypot(x - c.x, y - c.y) / c.r;
        if (e < 1.25) albedo += e < 0.9 ? -0.09 : 0.07 * (1 - Math.abs(e - 1.05) / 0.2);
      }
      const sunlit = smooth(-0.12, 0.45, x * 0.72 - y * 0.3 + z * 0.42);
      return [clamp(albedo * sunlit * 0.98 + 0.03), smooth(1.01, 0.985, d)];
    });
  });
}

// ---------- Hills and trees ----------

function hillY(layer: number, x: number, w: number, h: number) {
  const unit = Math.sqrt(w * h);
  const base = [0.735, 0.8, 0.9][layer]!, rise = [0.11, 0.075, 0.06][layer]!;
  const u = (x / unit) * [3.2, 2.1, 1.5][layer]! + layer * 17 + 3;
  return h * base - unit * rise * (fbm(u, layer * 9 + 2, 256, layer === 0 ? 5 : 2) - 0.5) * 2;
}

function pine(ctx: Ctx, x: number, base: number, height: number, look: Look, seed: number) {
  const rand = random(seed);
  const tiers = 8;
  const boughs = Array.from({ length: tiers }, (_, i) => ({
    y: base - height * (0.96 - (i + 1) * 0.107),
    half: height * (0.035 + 0.2 * ((i + 1) / tiers) ** 0.9) * (0.85 + rand() * 0.3),
  }));
  ctx.fillStyle = look.trees;
  ctx.fillRect(x - height * 0.014, base - height * 0.2, height * 0.028, height * 0.22);
  ctx.beginPath();
  ctx.moveTo(x, base - height);
  for (const b of boughs) {
    ctx.lineTo(x + b.half, b.y + height * 0.02);
    ctx.lineTo(x + b.half * 0.5, b.y - height * 0.012);
  }
  for (const b of [...boughs].reverse()) {
    ctx.lineTo(x - b.half * 0.5, b.y - height * 0.012);
    ctx.lineTo(x - b.half, b.y + height * 0.02);
  }
  ctx.fill();
  if (!look.snowy) return;
  ctx.fillStyle = look.hills[2];
  ctx.beginPath();
  let top = base - height;
  for (const b of boughs) {
    // Snow lies along the left and right of each bough, leaving dark green below it.
    ctx.moveTo(x, top);
    ctx.lineTo(x + b.half * 0.95, b.y + height * 0.012);
    ctx.quadraticCurveTo(x + b.half * 0.4, b.y - height * 0.03, x, b.y - height * 0.045);
    ctx.quadraticCurveTo(x - b.half * 0.4, b.y - height * 0.03, x - b.half * 0.95, b.y + height * 0.012);
    top = b.y - height * 0.03;
  }
  ctx.fill();
}

function paintHill(ctx: Ctx, layer: number, w: number, h: number, look: Look) {
  const unit = Math.sqrt(w * h);
  const rand = random(layer * 31 + 4);
  const colour = look.hills[layer]!;
  const trees = { ...look, trees: layer === 2 ? look.trees : mix(look.trees, colour, 0.45) };
  if (layer > 0) {
    const gap = unit * (layer === 1 ? 0.014 : 0.03);
    for (let x = -gap; x < w + gap; x += gap * (0.6 + rand())) {
      const seed = rand() * 1e6;
      const grove = noise(x / (unit * 0.13) + 40, layer * 5, 256);
      // The nearest trees are tall at the sides and leave the middle open.
      const side = Math.abs(x / w - 0.5) * 2;
      const size = layer === 1 ? 0.022 + rand() * 0.028 : 0.03 + rand() * 0.04 + smooth(0.55, 1, side) * (0.09 + rand() * 0.12);
      if (grove < (layer === 1 ? 0.42 : 0.5 - side * 0.35)) continue;
      pine(ctx, x, hillY(layer, x, w, h) + unit * 0.008, unit * size, trees, seed);
    }
  }
  const fill = ctx.createLinearGradient(0, h * [0.62, 0.74, 0.84][layer]!, 0, h * [0.85, 0.95, 1][layer]!);
  fill.addColorStop(0, colour);
  // Each hill pales towards the valley, which separates it from the one in front.
  fill.addColorStop(1, layer === 2 ? mix(colour, look.trees, look.snowy ? 0.18 : 0.55) : mix(colour, look.sky[2], 0.4));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 4; x += 4) ctx.lineTo(x, hillY(layer, x, w, h));
  ctx.lineTo(w + 4, h);
  ctx.fill();
}

const LAND_TOP = 0.5;
let land: { key: string; back: HTMLCanvasElement; front: HTMLCanvasElement } | undefined;

/** The hills behind and in front of the weather. Only the latest size is kept. */
function landscape(name: string, w: number, h: number, scale: number, look: Look) {
  const key = [name, w, h, scale].join();
  if (land?.key === key) return land;
  const paint = (layers: number[]) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * (1 - LAND_TOP) * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(0, -h * LAND_TOP);
    for (const layer of layers) paintHill(ctx, layer, w, h, look);
    return canvas;
  };
  return (land = { key, back: paint([0, 1]), front: paint([2]) });
}

// ---------- Weather ----------

/** Raindrops or snowflakes, always in the same places. More with intensity, faster sideways with wind. */
export function particles({ scene, intensity, windMph }: SceneInput): Particle[] {
  const snow = scene === "snow";
  if (!snow && scene !== "rain" && scene !== "thunderstorm") return [];
  const count = (snow ? [110, 240, 480] : [130, 300, 620])[intensity - 1]!;
  const rand = random(snow ? 1234 : 99);
  return Array.from({ length: count }, () => {
    const [x, y, near, phase] = [rand(), rand(), rand(), rand()];
    return snow
      ? { x, y, near, phase, fall: 35 + near * 75, drift: (6 + windMph * 4) * (0.5 + near * 0.8) }
      : { x, y, near, phase, fall: 950 + near * 750, drift: (130 + windMph * 20) * (0.7 + near * 0.55) };
  });
}

/** A repeating strip of `image` that moves sideways. */
function strip(ctx: Ctx, image: HTMLCanvasElement, offset: number, y: number, tile: number, height: number, w: number) {
  for (let x = wrap(offset, tile) - tile; x < w; x += tile) ctx.drawImage(image, x, y, tile + 0.5, height);
}

function glow(ctx: Ctx, colour: string, x: number, y: number, r: number, alpha: number) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(dotSprite(colour, 0), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

/** High on the right, clear of the panel in the middle. */
function skyBody(w: number, h: number) {
  return w > h ? { x: w * 0.82, y: h * 0.23 } : { x: w * 0.78, y: h * 0.13 };
}

function drawSun(ctx: Ctx, w: number, h: number, unit: number, t: number) {
  const { x, y } = skyBody(w, h);
  const r = unit * 0.052;
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, "#ffd98a", x, y, unit * 0.62, 0.42);
  for (const [turn, reach, alpha] of [[t * 0.05, 0.6, 0.62], [-t * 0.034 + 1, 0.42, 0.6]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.globalAlpha = alpha + 0.1 * Math.sin(t * 0.9 + reach * 9);
    ctx.drawImage(raysSprite(), -unit * reach, -unit * reach, unit * reach * 2, unit * reach * 2);
    ctx.restore();
  }
  ctx.globalCompositeOperation = "source-over";
  glow(ctx, "#fff3c4", x, y, r * 2.6, 0.95);
  const disc = ctx.createRadialGradient(x, y, 0, x, y, r);
  disc.addColorStop(0, "#fffef4");
  disc.addColorStop(0.7, "#fff3bd");
  disc.addColorStop(1, "#ffe07a");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function drawStars(ctx: Ctx, w: number, h: number, unit: number, t: number, count: number) {
  const rand = random(314);
  const scale = Math.max(0.75, unit / 1000);
  ctx.fillStyle = "#eaf1ff";
  for (let i = 0; i < count; i++) {
    const x = rand() * w, y = rand() ** 1.25 * h * 0.74;
    const size = 0.55 + rand() ** 6 * 1.9, phase = rand() * TAU, speed = 1.1 + rand() * 2.2;
    ctx.globalAlpha = (0.62 + 0.38 * Math.sin(t * speed + phase)) * (1 - (y / h) * 0.75);
    ctx.beginPath();
    ctx.arc(x, y, size * scale, 0, TAU);
    ctx.fill();
    if (size > 1.5) glow(ctx, "#bcd0ff", x, y, size * scale * 7, ctx.globalAlpha * 0.5);
  }
  ctx.globalAlpha = 1;
}

function drawMoon(ctx: Ctx, w: number, h: number, unit: number, t: number) {
  const { x, y } = skyBody(w, h);
  const r = unit * 0.062;
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, "#6f8fd8", x, y, r * 8, 0.42 + 0.03 * Math.sin(t * 0.7));
  glow(ctx, "#cfdcff", x, y, r * 2.6, 0.5);
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(moonSprite(), x - r, y - r, r * 2, r * 2);
}

type Cloud = [x: number, y: number, size: number, alpha: number];
/** Far to near. x is a fraction of the loop they drift around, y of the height, size of the unit. */
const CLOUDS: Cloud[] = [
  [0.1, 0.47, 0.26, 0.75], [0.42, 0.5, 0.3, 0.7], [0.72, 0.46, 0.28, 0.75], [0.93, 0.52, 0.24, 0.7],
  [0.02, 0.27, 0.44, 0.92], [0.34, 0.2, 0.48, 0.95], [0.66, 0.31, 0.42, 0.92],
  [0.2, 0.08, 0.66, 1], [0.76, 0.1, 0.74, 1],
];
const WISPS: Cloud[] = [[0.12, 0.56, 0.24, 0.6], [0.45, 0.6, 0.2, 0.5], [0.7, 0.57, 0.26, 0.55]];

function drawClouds(ctx: Ctx, list: Cloud[], w: number, h: number, unit: number, travel: number, look: Look) {
  list.forEach(([cx, cy, size, alpha], i) => {
    const cw = unit * size, loop = w + unit * 0.8;
    const x = wrap(cx * loop + travel * (0.5 + size), loop) - unit * 0.78;
    ctx.globalAlpha = alpha;
    ctx.drawImage(cloudSprite(i % CLOUD_SHAPES, look.cloud), x, cy * h - cw * 0.2, cw, cw / 2);
  });
  ctx.globalAlpha = 1;
}

function drawCeiling(ctx: Ctx, w: number, h: number, unit: number, travel: number, look: Look, depth: number) {
  const image = ceilingSprite(look.cloud);
  ctx.globalAlpha = 0.65;
  strip(ctx, image, travel * 0.55 + unit * 0.7, h * 0.06, unit * 1.3, h * depth, w);
  ctx.globalAlpha = 1;
  strip(ctx, image, travel, -h * 0.06, unit * 1.9, h * depth, w);
}

function drawHaze(ctx: Ctx, w: number, h: number, unit: number, travel: number, look: Look, bands: number[][]) {
  const image = hazeSprite(look.cloud);
  bands.forEach(([y, height, alpha, speed], i) => {
    ctx.globalAlpha = alpha!;
    strip(ctx, image, travel * speed! + i * unit * 0.37, (y! - height! / 2) * h, unit * (1.5 + (i % 3) * 0.3), height! * h, w);
  });
  ctx.globalAlpha = 1;
}

/** Small screens show fewer, so the weather looks equally heavy. */
function onScreen(weather: SceneInput, w: number, h: number) {
  const all = particles(weather);
  return all.slice(0, Math.ceil(all.length * Math.min(1, Math.sqrt((w * h) / 1_000_000))));
}

function drawRain(ctx: Ctx, weather: SceneInput, w: number, h: number, unit: number, t: number) {
  const scale = Math.max(0.7, unit / 1000);
  const drops = onScreen(weather, w, h);
  ctx.lineCap = "round";
  ctx.strokeStyle = weather.isDay ? "#e6f0f7" : "#a9c1dc";
  for (const [from, width, alpha] of [[0, 0.9, 0.3], [0.45, 1.3, 0.42], [0.82, 2, 0.55]] as const) {
    ctx.beginPath();
    for (const p of drops) {
      if (p.near < from || (from === 0 && p.near >= 0.45) || (from === 0.45 && p.near >= 0.82)) continue;
      const length = (0.016 + p.near * 0.02) * scale;
      const dx = p.drift * length, dy = p.fall * length;
      const x = wrap(p.x * (w + dx) + p.drift * scale * t, w + dx), y = wrap(p.y * (h + dy) + p.fall * scale * t, h + dy);
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = width * scale;
    ctx.globalAlpha = alpha;
    ctx.stroke();
  }
  // Rings where drops land on the nearest hill.
  ctx.lineWidth = scale;
  drops.slice(0, drops.length / 5).forEach((p, i) => {
    const age = t * 1.8 + p.phase, turn = Math.floor(age), grow = age - turn;
    const spot = random(i * 7919 + turn);
    const y = h * (0.915 + spot() * 0.085), r = (2 + 9 * grow) * scale;
    ctx.globalAlpha = (1 - grow) * 0.5;
    ctx.beginPath();
    ctx.ellipse(spot() * w, y, r, r * 0.3, 0, 0, TAU);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

function drawSnow(ctx: Ctx, weather: SceneInput, w: number, h: number, unit: number, t: number) {
  const scale = Math.max(0.75, unit / 1000);
  const colour = weather.isDay ? "#ffffff" : "#e8f0ff";
  const crisp = dotSprite(colour, 0.55), blurred = dotSprite(colour, 0.1);
  for (const p of onScreen(weather, w, h)) {
    const close = p.near > 0.93;
    const r = (close ? 9 + p.phase * 7 : 1.4 + p.near ** 2 * 4.2) * scale;
    const sway = Math.sin(t * (0.7 + p.phase * 0.7) + p.phase * TAU) * (8 + p.near * 16) * scale;
    const x = wrap(p.x * (w + 80) + p.drift * scale * t + sway, w + 80) - 40;
    const y = wrap(p.y * (h + 40) + p.fall * scale * t, h + 40) - 20;
    ctx.globalAlpha = close ? 0.5 : 0.55 + p.near * 0.45;
    ctx.drawImage(close ? blurred : crisp, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

type Point = [number, number];

/** A jagged line, made by repeatedly pushing the middle of each segment sideways. */
function jagged(from: Point, to: Point, rand: () => number, spread: number, rounds: number): Point[] {
  if (rounds === 0) return [from, to];
  const mid: Point = [(from[0] + to[0]) / 2 + (rand() - 0.5) * spread, (from[1] + to[1]) / 2 + (rand() - 0.5) * spread * 0.4];
  return [...jagged(from, mid, rand, spread / 1.9, rounds - 1), ...jagged(mid, to, rand, spread / 1.9, rounds - 1).slice(1)];
}

/** How bright the flash is: a fast start, then one smooth fade. It never flickers. */
function flash(t: number) {
  const age = wrap(t, FLASH_EVERY);
  return age > FLASH_LASTS ? 0 : smooth(0, 0.05, age) * (1 - age / FLASH_LASTS) ** 1.6;
}

/** Strikes near one edge and then the other, so the panel never hides it. */
function boltAt(w: number, t: number) {
  const strike = Math.floor(t / FLASH_EVERY);
  return { strike, x: w * (wrap(strike, 2) === 0 ? 0.83 : 0.16) };
}

function drawBolt(ctx: Ctx, w: number, h: number, unit: number, t: number) {
  const bright = flash(t);
  if (bright === 0) return;
  const { strike, x } = boltAt(w, t);
  const rand = random(strike * 101 + 3);
  const main = jagged([x, h * 0.14], [x + (rand() - 0.5) * w * 0.08, h * 0.8], rand, unit * 0.13, 6);
  const paths = [{ points: main, size: 1 }];
  for (const at of [0.22, 0.38, 0.55]) {
    const start = main[Math.floor(main.length * at)]!;
    const side = rand() < 0.5 ? -1 : 1;
    const end: Point = [start[0] + side * unit * (0.05 + rand() * 0.07), start[1] + unit * (0.1 + rand() * 0.1)];
    paths.push({ points: jagged(start, end, rand, unit * 0.05, 4), size: 0.45 });
  }
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = ctx.lineCap = "round";
  for (const { points, size } of paths) {
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    for (const [width, alpha, colour] of [
      [0.034, 0.07, "#7f7bff"], [0.018, 0.14, "#8f8dff"], [0.008, 0.4, "#b9baff"], [0.0038, 1, "#ffffff"],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.globalAlpha = alpha * Math.min(1, bright * 1.4);
      ctx.lineWidth = unit * width * size;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

export function drawScene(ctx: Ctx, width: number, height: number, weather: SceneInput, seconds: number) {
  const { scene, isDay, windMph } = weather;
  const w = width, h = height, t = seconds;
  const unit = Math.sqrt(w * h);
  const name = `${scene}-${isDay ? "day" : "night"}` as const;
  const look = LOOKS[name];
  const travel = t * (12 + windMph * 1.6) * Math.max(0.6, unit / 1000);
  const { back, front } = landscape(name, w, h, ctx.getTransform().a, look);
  const drawLand = (image: HTMLCanvasElement) => ctx.drawImage(image, 0, h * LAND_TOP, w, h * (1 - LAND_TOP));

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.8);
  look.sky.forEach((colour, i) => sky.addColorStop(i / 2, colour));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  switch (scene) {
    case "clear":
      if (isDay) drawSun(ctx, w, h, unit, t);
      else {
        drawStars(ctx, w, h, unit, t, Math.round(Math.min(420, 60 + unit * 0.2)));
        drawMoon(ctx, w, h, unit, t);
      }
      drawClouds(ctx, WISPS, w, h, unit, travel * 0.6, look);
      drawLand(back);
      drawLand(front);
      break;
    case "cloudy":
      if (!isDay) drawStars(ctx, w, h, unit, t, 50);
      drawClouds(ctx, CLOUDS, w, h, unit, travel, look);
      drawLand(back);
      drawLand(front);
      break;
    case "fog":
      drawHaze(ctx, w, h, unit, travel, look, [[0.2, 0.3, 0.5, 0.5], [0.42, 0.3, 0.7, -0.6]]);
      drawLand(back);
      drawHaze(ctx, w, h, unit, travel, look, [[0.6, 0.22, 0.95, 1], [0.7, 0.2, 1, -0.9], [0.78, 0.18, 0.95, 1.3]]);
      drawLand(front);
      drawHaze(ctx, w, h, unit, travel, look, [[0.84, 0.16, 0.85, -1.5], [0.95, 0.2, 0.9, 1.9]]);
      break;
    case "rain":
      drawCeiling(ctx, w, h, unit, travel, look, 0.5);
      drawLand(back);
      drawLand(front);
      drawRain(ctx, weather, w, h, unit, t);
      break;
    case "snow":
      drawCeiling(ctx, w, h, unit, travel, look, 0.42);
      drawLand(back);
      drawLand(front);
      drawSnow(ctx, weather, w, h, unit, t);
      break;
    case "thunderstorm": {
      const bright = flash(t), { x } = boltAt(w, t);
      drawCeiling(ctx, w, h, unit, travel, look, 0.58);
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, "#a9a6ff", x, h * 0.2, unit * 0.75, bright * 0.75);
      ctx.globalCompositeOperation = "source-over";
      drawLand(back);
      drawBolt(ctx, w, h, unit, t);
      drawLand(front);
      drawRain(ctx, weather, w, h, unit, t);
      break;
    }
  }
}
