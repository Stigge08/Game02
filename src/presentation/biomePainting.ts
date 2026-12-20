import { BEACHES, BIOMES, BIOME_NAMES, type Biome, type TerrainAppearance } from "../../shared/terrainBiomes.js";
import type { MapTerrainData } from "../../shared/mapTerrain.js";

export const PAINT_CONTROLS = {
  grass: "Grass coverage", rock: "Rock exposure", snow: "Snowline", moisture: "Ground moisture",
  climate: "Climate variation", variation: "Material variation",
};
export const PAINT_OPTIONS = {
  biome: [...BIOME_NAMES, "random"],
  beach: ["auto", ...Object.keys(BEACHES)],
  width: ["narrow", "normal", "wide"],
  painting: ["on", "off"],
};
export type PaintSettings = Partial<Record<keyof typeof PAINT_CONTROLS, number>> & {
  biome: Biome | "random";
  beach?: TerrainAppearance["beach"];
  width?: "narrow" | "normal" | "wide";
  painting?: "on" | "off";
};

export function parsePaint(value: unknown): PaintSettings {
  if (!value || typeof value !== "object" || !("biome" in value)) throw new Error("Choose a biome.");
  const clean: Record<string, unknown> = {};
  for (const [key, option] of Object.entries(value)) {
    const choices = PAINT_OPTIONS[key as keyof typeof PAINT_OPTIONS];
    if (Object.hasOwn(PAINT_OPTIONS, key) ? typeof option !== "string" || !choices.includes(option) :
        !Object.hasOwn(PAINT_CONTROLS, key) || typeof option !== "number" || !Number.isInteger(option) || option < 0 || option > 100) {
      throw new Error("Invalid biome setting: " + key);
    }
    clean[key] = option;
  }
  return clean as PaintSettings;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
function smooth(v: number) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}

// Two chamfer passes approximate shoreline distance in metres, including diagonals.
function waterDistance(wet: boolean[], n: number, step: number) {
  const distances = wet.map(v => v ? 0 : Infinity);
  for (const direction of [1, -1]) {
    for (let k = 0; k < wet.length; k++) {
      const i = direction > 0 ? k : wet.length - 1 - k;
      const previous = i - direction * n;
      if (Math.floor(i / n) === Math.floor((i - direction) / n)) {
        distances[i] = Math.min(distances[i], distances[i - direction] + step);
      }
      if (previous < 0 || previous >= wet.length) continue;
      distances[i] = Math.min(distances[i], distances[previous] + step,
        i % n ? distances[previous - 1] + step * Math.SQRT2 : Infinity,
        i % n < n - 1 ? distances[previous + 1] + step * Math.SQRT2 : Infinity);
    }
  }
  return distances;
}

export function biomePainter(options: PaintSettings, seed: number, terrain: MapTerrainData, wet: boolean[], step: number) {
  const biome = options.biome === "random" ? BIOME_NAMES[seed % BIOME_NAMES.length] : options.biome;
  const preset = BIOMES[biome];
  const appearance: TerrainAppearance = { biome, seed, beach: options.beach ?? "auto", variation: options.variation ?? 65 };
  const shore = new Array<number>(wet.length);
  if (appearance.beach !== "auto") appearance.shore = shore;
  const n = terrain.resolutionX, h = terrain.heights;
  const peak = h.reduce((a, b) => Math.max(a, b), 0.01);
  const distance = waterDistance(wet, n, step);
  const width = Math.max(step * 1.15, 5) * ({ narrow: 0.65, normal: 1, wide: 2.4 }[options.width ?? "normal"]);
  const climate = (options.climate ?? 65) / 100;
  const snowline = (options.snow ?? preset.snow) / 100;
  const phase = seed / 2 ** 32 * Math.PI * 2;
  function paint(i: number, x: number, z: number, slope: number, road: number, paving: number, wear: number) {
    const altitude = clamp(h[i] / peak);
    const north = h[i - n] ?? h[i], south = h[i + n] ?? h[i];
    const aspect = (north - south) / (2 * step);
    const hollow = (north + south - 2 * h[i]) / step;
    const patch = climate * (Math.sin(x / 17 + phase + Math.sin(z / 23)) * Math.cos(z / 13 - phase)
      + 0.48 * Math.cos(x / 6 + z / 9 + phase) + 0.22 * Math.sin(z / 4 - x / 5));
    const coast = smooth(1.6 - distance[i] / width + patch * 0.46);
    const moisture = clamp((options.moisture ?? preset.moisture) / 100 + coast * 0.32 + hollow * 0.3 + aspect * 0.28 + patch * 0.23);
    const cliff = smooth((slope - 0.23 + patch * 0.09) / 0.32);
    const exposure = (options.rock ?? preset.rock) / 100;
    const rock = clamp(exposure * (1.55 * cliff + 0.24 * altitude + Math.max(0, -patch - 0.32) * 0.65));
    const snow = snowline === 1 ? 0 : (snowline === 0 ? 1 :
      smooth((altitude - snowline + 0.12 + patch * 0.11 + aspect * 0.16) / 0.24)) * (1 - cliff * 0.87);
    const grass = clamp((options.grass ?? preset.grass) / 100 * (0.62 + moisture * 0.69 + patch * 0.48 - altitude * 0.16));
    const dune = biome === "desert" ? clamp(0.94 - moisture + patch * 0.32) : biome === "volcanic" ? 0.38 : 0;
    let left = 255 - road;
    const take = (fraction: number) => {
      const amount = Math.round(left * clamp(fraction));
      left -= amount;
      return amount;
    };
    // Reserve compacted earth at walls and mix damp sediment into the waterline.
    const disturbed = take(wear * 0.54);
    const sediment = take(smooth(1 - distance[i] / (step * 1.6)) * 0.27);
    const shoreline = take(coast * (1 - cliff * 0.64));
    const cap = take(snow);
    const stone = take(rock);
    const sand = take(dune);
    const meadow = take(grass);
    const gravel = appearance.beach === "pebbles" ? Math.round(shoreline * 0.55) : 0;
    shore[i] = Math.round(255 * (shoreline - gravel) / Math.max(1, shoreline - gravel + sand));
    return { grass: meadow, dirt: left + road - paving + disturbed + sediment, rock: stone + paving + gravel,
      sand: shoreline - gravel + sand, snow: cap };
  }
  return { appearance, paint };
}
