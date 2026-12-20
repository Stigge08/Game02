import { geography } from "./proceduralGeography.js";
import { evaluateMapPlayability } from "../adapters/runtimeMapConversion.js";
import { BRIDGE_ASSET, bridgeOffset, riverCenter, hashSeed, foundationPad, planSites, streets, verifyStreets, paintRoads, settlementStyle } from "./proceduralLayout.js";
import { validateMapWaterBodies } from "../../shared/mapWater.js";
import { waterPreset } from "./waterEditor.js";
import { AUTHORED_BUILDING_ASSET_IDS } from "../../shared/authoredAssetIds.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import { FIELD_LADDER_ASSET_ID } from "../../shared/mapLadders.js";
import { MAP_FILE_FORMAT_VERSION, defaultMarkerConfig, type CustomMapData, type MapObjectData } from "./mapEditorData.js";
import type { AssetCatalogEntry } from "./assetBrowserCatalog.js";

import { SIZE_METRES, DENSITY_FACTOR, validateSettings, type ProceduralMapSettings } from "./generationSettings.js";
export type { ProceduralMapSettings, ProceduralDensity, ProceduralMapSize, ProceduralTeamLayout, ProceduralTerrainStyle } from "./generationSettings.js";

export type ProceduralMapResult = {
  map: CustomMapData;
  seed: string;
  settings: ProceduralMapSettings;
  summary: { layout: string; buildings: number; props: number; markers: number };
};

const IDENTITY: [number, number, number] = [0, 0, 0];
const UNIT_SCALE: [number, number, number] = [1, 1, 1];

function createRandom(seed: string): () => number {
  let state = hashSeed(seed) || 0x6d2b79f5;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Reserve a flank beyond the central placement area. The water polygon extends
 * onto dry ground so the sampled basin defines the visible shoreline. */
function carveLake(map: CustomMapData, half: number, seed: string): void {
  const random = createRandom("lake/" + seed);
  const centerZ = half * (random() < 0.5 ? -0.75 : 0.75);
  const rx = half * (0.27 + random() * 0.08);
  const rz = half * (0.15 + random() * 0.035);
  const depth = 3.8 + random() * 1.4;
  const phase = random() * 2 * Math.PI;
  const resolution = 97;
  const spacing = 2 * half / (resolution - 1);
  const heights = Array.from({ length: resolution ** 2 }, (_, index) => {
    // Mirror across the team axis so both sides have the same approach.
    const u = Math.abs((index % resolution) * spacing - half) / rx;
    const v = (Math.floor(index / resolution) * spacing - half - centerZ) / rz;
    const rim = 1 + 0.09 * Math.cos(5 * u + phase) * Math.sin(4 * v + phase);
    const t = Math.max(0, Math.min(1, (rim - Math.hypot(u, v)) / 0.83));
    return -Math.round(depth * t * t * (3 - 2 * t) * 100) / 100 || 0;
  });
  map.terrain = { originX: -half, originZ: -half, width: half * 2, depth: half * 2,
    resolutionX: resolution, resolutionZ: resolution, heights, materialId: "grass" };
  map.waterBodies = validateMapWaterBodies([{
    id: map.id + "-lake", name: "Lake 1", kind: "lake", surfaceY: -0.55,
    polygon: Array.from({ length: 16 }, (_, i) => {
      const angle = i * Math.PI / 8;
      return [1.27 * rx * Math.cos(angle), centerZ + 1.27 * rz * Math.sin(angle)];
    }),
    waves: waterPreset("moderate", random() * Math.PI * 2),
  }]);
}

/** Build hills around level foundations. Two distance sweeps limit the grade
 * away from pads, keeping the cross-map approaches connected at ground level. */
function addRelief(map: CustomMapData, half: number, seed: string,
  style: "rolling" | "hilly" | "mountainous"): void {
  const random = createRandom("relief/" + seed);
  const phase = Array.from({ length: 4 }, () => random() * Math.PI * 2);
  const n = map.terrain?.resolutionX ?? 97;
  const mid = (n - 1) / 2;
  const step = half / mid;
  const peak = { rolling: 0.045, hilly: 0.105, mountainous: 0.21 }[style] * half;
  const grade = { rolling: 0.16, hilly: 0.29, mountainous: 0.45 }[style];
  const roads = streets(half, map.generation);
  const lakeZ = map.waterBodies?.[0]?.polygon[0][1];
  const heights = Array.from({ length: n * n }, (_, i) => {
    const x = Math.abs(i % n - mid) / mid;
    const z = (Math.floor(i / n) - mid) / mid;
    if (Math.min(x, Math.abs(z)) * half <= 4 + step) return 0;
    if (roads.some(road => Math.abs(x * half - road.x) <= road.w + step + 1e-6 &&
        Math.abs(z * half - road.z) <= road.d + step + 1e-6)) return 0;
    if (lakeZ !== undefined && Math.abs(z * half - lakeZ) < half * 0.22) return 0;
    const ridge = Math.sin(6 * x + phase[0]) * Math.cos(7 * z + phase[1]);
    const detail = Math.sin(15 * x + phase[2]) * Math.cos(13 * z + phase[3]);
    return peak * (0.5 + 0.34 * ridge + 0.16 * detail);
  });
  for (const object of map.objects) {
    const [x, , z] = object.position;
    const pad = foundationPad(object);
    if (!pad) continue;
    // Include all vertices used to interpolate the edges of the apron.
    const radius = pad.margin + step * Math.SQRT2;
    const row = (z + half) / step;
    const col = (Math.abs(x) + half) / step;
    const reach = Math.ceil((radius + Math.max(pad.w, pad.d)) / step);
    for (let j = Math.max(0, Math.floor(row) - reach); j <= Math.min(n - 1, row + reach); j++) {
      for (let k = Math.max(0, Math.floor(col) - reach); k <= Math.min(n - 1, col + reach); k++) {
        const dx = Math.max(0, Math.abs(k - col) * step - pad.w);
        const dz = Math.max(0, Math.abs(j - row) * step - pad.d);
        if (Math.hypot(dx, dz) <= radius) {
          heights[j * n + k] = heights[j * n + n - 1 - k] = 0;
        }
      }
    }
  }
  for (const direction of [1, -1]) {
    for (let k = 0; k < heights.length; k++) {
      const i = direction === 1 ? k : heights.length - 1 - k;
      const row = Math.floor(i / n);
      if (row === Math.floor((i - direction) / n)) heights[i] = Math.min(heights[i], heights[i - direction] + grade * step);
      const above = heights[i - direction * n];
      if (above !== undefined) heights[i] = Math.min(heights[i], above + grade * step);
    }
  }
  const bed = map.terrain?.heights;
  map.terrain = { originX: -half, originZ: -half, width: half * 2, depth: half * 2,
    resolutionX: n, resolutionZ: n, materialId: "grass",
    heights: heights.map((height, i) => (bed?.[i] ?? 0) + Math.round(height * 100) / 100) };
}

/** The water covers the entire playable footprint. Positive distances are
 * inland. Keep the islet on the team centreline, across a deep channel. */
function carveIslands(map: CustomMapData, half: number, seed: string, layout: "single" | "pair"): void {
  const random = createRandom("coast/" + seed);
  const phase = random() * Math.PI * 2;
  const isletZ = (random() < 0.5 ? -1 : 1) * 0.84;
  const isletWidth = 0.14 + random() * 0.04;
  const n = map.terrain?.resolutionX ?? 97;
  const mid = (n - 1) / 2;
  const relief = map.terrain?.heights;
  const heights = Array.from({ length: n * n }, (_, i) => {
    const x = Math.abs(i % n - mid) / mid;
    const z = (Math.floor(i / n) - mid) / mid;
    // A rounded rectangle leaves room for the outermost base structures.
    const radius = ((x / 0.72) ** 4 + (z / 0.59) ** 4) ** 0.25;
    const bays = 0.025 * Math.sin(17 * x + phase) * Math.cos(13 * z - phase)
      + 0.014 * Math.cos(26 * x - 9 * z + phase);
    const main = (1 + bays - radius) * 0.59;
    const small = layout === "pair"
      ? (1 - Math.hypot(x / isletWidth, (z - isletZ) / 0.092)) * 0.092
      : -Infinity;
    const inland = Math.max(main, small) * half;
    const elevation = inland < 0 ? Math.max(-6, inland * 0.49)
      : small > main ? Math.max(0, inland - 2) * 0.13
      : Math.min(relief?.[i] ?? 0, inland * 0.32);
    return Math.round(elevation * 100) / 100 || 0;
  });
  map.terrain = { originX: -half, originZ: -half, width: 2 * half, depth: 2 * half,
    resolutionX: n, resolutionZ: n, heights, materialId: "grass" };
  map.waterBodies = validateMapWaterBodies([{
    id: map.id + "-coast", name: "Coastal water", kind: "lake", surfaceY: -0.5,
    appearance: "lagoon", polygon: [[-half, -half], [half, -half], [half, half], [-half, half]],
    waves: waterPreset("moderate", random() * 2 * Math.PI),
  }]);
}

/** The mean water plane sits below the deck, leaving headroom for swimmers.
 * Snap the banks under each bridge to the heightfield so deck ends meet dry land. */
function carveRiver(map: CustomMapData, half: number, seed: string): void {
  const phase = createRandom("river/" + seed)() * 2 * Math.PI;
  const n = map.terrain?.resolutionX ?? 97;
  const step = 2 * half / (n - 1);
  const center = riverCenter(half);
  const flatBank = Math.floor(12 / step) * step;
  const heights = Array.from({ length: n * n }, (_, i) => {
    const x = Math.abs((i % n - (n - 1) / 2) * step);
    const z = (Math.floor(i / n) - (n - 1) / 2) * step;
    const offset = z - center;
    const relief = map.terrain?.heights[i] ?? 0;
    const clearance = Math.min(x, Math.abs(x - bridgeOffset(half)));
    const bend = Math.max(0, Math.min(1, (clearance - step - 3) / (half * 0.13)));
    const axis = bend * half * 0.042 * Math.sin(14 * x / half + phase);
    const width = flatBank + bend * (0.09 * half - flatBank);
    const distance = Math.abs(offset - axis);
    if (distance >= width - 1e-6) {
      // Only cut into the original relief. Never raise a road or foundation.
      return Math.min(relief, Math.max(0, distance - width - step) * 0.35);
    }
    const ford = Math.max(0, Math.min(1, (x - 3 - step) / 7));
    const depth = 2.2 + 2.2 * ford;
    return -Math.round(100 * depth * Math.min(1, (1 - distance / width) * 1.4)) / 100;
  });
  map.terrain = { originX: -half, originZ: -half, width: 2 * half, depth: 2 * half,
    resolutionX: n, resolutionZ: n, heights, materialId: "grass" };
  map.waterBodies = validateMapWaterBodies([{
    id: map.id + "-river", name: "River", kind: "lake", surfaceY: -1.8,
    polygon: [[-half, -0.8 * half], [half, -0.8 * half], [half, -0.45 * half], [-half, -0.45 * half]],
    waves: waterPreset("calm", 0),
  }]);
}

function gradeNetwork(map: CustomMapData, half: number, plan: ReturnType<typeof geography>) {
  const { terrain, bridges, roads } = plan;
  const heights = [...terrain.heights];
  const n = terrain.resolutionX, step = terrain.width / (n - 1);
  // Reserve interpolation support around each road and apron. The signed
  // distance to the pad also limits how steeply adjacent ground can rise.
  function grade(x: number, z: number, w: number, d: number) {
    const col = (x + half) / step, row = (z + half) / step;
    const dx = (w + 1) / step + 2, dz = (d + 1) / step + 2;
    for (let j = Math.max(0, Math.ceil(row-dz)); j <= Math.min(n-1,row+dz); j++) {
      for (let k = Math.max(0, Math.ceil(col-dx)); k <= Math.min(n-1,col+dx); k++) {
        if (Math.abs(k-col)*step <= w+step+1e-6 && Math.abs(j-row)*step <= d+step+1e-6) heights[j*n+k] = 0;
      }
    }
  }
  for (const road of roads) grade(road.x,road.z,road.w,road.d);
  for (const object of map.objects) {
    const pad = foundationPad(object);
    if (pad) grade(object.position[0], object.position[2], pad.w+pad.margin, pad.d+pad.margin);
  }
  for (const dir of [1,-1]) {
    for (let k = 0; k < heights.length; k++) {
      const i = dir === 1 ? k : heights.length - 1 - k;
      if (heights[i] <= 0) continue;
      for (const delta of [dir, dir*n]) {
        if (Math.abs(delta) === 1 && Math.floor(i/n) !== Math.floor((i-delta)/n)) continue;
        const h = heights[i-delta];
        if (h !== undefined) heights[i] = Math.min(heights[i], Math.max(0,h) + step * 0.39);
      }
    }
  }
  // Deck ends are 12 m from the origin. Restore the excavated bed beneath
  // the span after grading its two approaches.
  for (const b of bridges) {
    heights.forEach((_, i) => {
      if (Math.abs(i%n*step-half-b.x) <= 3+step && Math.abs(Math.floor(i/n)*step-half-b.z) < 12)
        heights[i] = terrain.heights[i];
    });
  }
  map.terrain = { ...terrain, heights: heights.map(h => Math.round(h*100)/100 || 0) };
  if (plan.wet) {
    // Separate lake and pond catchments are editable independently. Islands
    // and connected channels share a plane so there are no overlapping waves.
    const basins = plan.lakeSide ? [plan.lakeSide, -plan.lakeSide] : [0];
    map.waterBodies = validateMapWaterBodies(basins.map((sign, i) => {
      const minZ = sign === 1 ? half * 0.34 : -half;
      const maxZ = sign === -1 ? -half * 0.34 : half;
      return {
        id: map.id + "-watershed-" + i, name: i ? "Ponds" : plan.lakeSide ? "Lake" : "Watershed",
        kind: i ? "pond" : "lake", surfaceY: -1.8,
        appearance: map.generation?.settings.islands ? "lagoon" : "alpine",
        polygon: [[-half,minZ],[half,minZ],[half,maxZ],[-half,maxZ]], waves: waterPreset("calm"),
      };
    }));
  }
}

function objectId(seedHash: string, index: number): string {
  return "generated-" + seedHash + "-" + index.toString().padStart(4, "0");
}

function makeMarker(id: string, type: "spawn-point" | "ammo-crate" | "medical-crate" | "objective",
  position: [number, number, number], assignment?: "team-1" | "team-2"): MapObjectData {
  const markerConfig = type === "spawn-point" && assignment
    ? { kind: "spawn-point" as const, assignment }
    : defaultMarkerConfig(type);
  return {
    id, kind: "marker", markerType: type, ...(markerConfig ? { markerConfig } : {}),
    position, rotation: [...IDENTITY], scale: [...UNIT_SCALE],
  };
}

/**
 * Builds a reproducible, ordinary Map Editor document. The supplied catalogue is
 * explicit so this pure function can be tested without loading Three.js or GLBs.
 */
export function generateProceduralMap(
  settings: ProceduralMapSettings,
  seed: string | number,
  assets: readonly AssetCatalogEntry[],
): ProceduralMapResult {
  validateSettings(settings);
  const normalizedSeed = String(seed).trim();
  if (!normalizedSeed || normalizedSeed.length > 80) throw new Error("Enter a seed containing 1–80 characters.");

  const random = createRandom(normalizedSeed);
  const seedHash = hashSeed(normalizedSeed).toString(36);
  const side = SIZE_METRES[settings.size] + Math.max(0, settings.plannedPlayers - 8) * 2.5;
  const half = side / 2;
  const bounds = { mode: "manual" as const, minX: -half, maxX: half, minZ: -half, maxZ: half, padding: 0 };
  const map: CustomMapData = {
    formatVersion: MAP_FILE_FORMAT_VERSION,
    generation: { version: 1, seed: normalizedSeed, settings: { ...settings } },
    id: "procedural-" + seedHash,
    name: "Generated " + settings.mode.replaceAll("-", " "),
    objects: [],
    bounds,
  };
  let nextId = 0;
  const add = (object: MapObjectData): MapObjectData => {
    map.objects.push(object);
    return object;
  };

  const spawn = (position: [number, number, number], team?: 1 | 2): void => {
    add(makeMarker(objectId(seedHash, nextId++), "spawn-point", position,
      team === 1 ? "team-1" : team === 2 ? "team-2" : undefined));
  };

  const buildingAssets = assets.filter((asset) => asset.category === "buildings" && Boolean(asset.url || asset.structureProfileId));
  const usableBuildings = buildingAssets.filter((asset) =>
    AUTHORED_BUILDING_ASSET_IDS.has(asset.id) && asset.id !== FIELD_LADDER_ASSET_ID && asset.id !== BRIDGE_ASSET &&
    Boolean(AUTHORED_STRUCTURE_PROFILES[asset.id]));
  const propAssets = assets.filter((asset) => asset.id === "barrel-wooden" || asset.id === "barrel-explosive");

  if (settings.mode === "training-range") {
    spawn([0, 0, half * 0.34]);
  } else {
    spawn([-half * 0.43, 0, half * 0.12], 1);
    spawn([half * 0.43, 0, half * 0.12], 2);
  }

  if (settings.mode === "checkpoint") {
    add(makeMarker(objectId(seedHash, nextId++), "objective", [0, 0, 0]));
  }

  const buildingCount = Math.round((side / 85) * DENSITY_FACTOR[settings.buildingDensity] * Math.max(0.7, settings.plannedPlayers / 8));
  const coverCount = Math.round((side / 14) * DENSITY_FACTOR[settings.coverDensity] * Math.max(0.7, settings.plannedPlayers / 8));
  if (usableBuildings.length === 0 && (buildingCount > 0 || settings.mode === "base-destruction")) {
    throw new Error(settings.mode === "base-destruction"
      ? "The asset catalogue has no supported Blender-authored structural buildings for Base Destruction."
      : "The asset catalogue has no placeable building assets.");
  }

  const sites = planSites(settings, half, random, usableBuildings, propAssets, buildingCount, coverCount, map.generation);
  const teamGroups = settings.mode === "base-destruction" ? new Map<1 | 2, string>([
    [1, objectId(seedHash, nextId++)], [2, objectId(seedHash, nextId++)],
  ]) : undefined;
  if (teamGroups) for (const [team, id] of teamGroups) add({
    id, kind: "group", name: `Team ${team} Buildings`, teamOwner: team,
    position: [0, 0, 0], rotation: [...IDENTITY], scale: [...UNIT_SCALE],
  });
  for (const { marker, asset, x, z, yaw, team, mirror } of sites) {
    const id = objectId(seedHash, nextId++);
    if (marker) add(makeMarker(id, marker, [x, 0, z]));
    else if (asset) add({
      id, kind: "asset", assetId: asset.id, name: asset.name,
      ...(team ? { teamOwner: team, ...(teamGroups ? { parentId: teamGroups.get(team) } : {}) } : {}),
      position: [x, 0, z], rotation: [0, yaw, 0], scale: mirror && AUTHORED_STRUCTURE_PROFILES[asset.id] ? [-1, 1, 1] : [...UNIT_SCALE],
    });
  }
  if (settings.mode === "base-destruction") {
    for (const team of [1, 2] as const) {
      const baseSites = sites.filter(site => site.team === team && site.asset);
      if (!baseSites.length) throw new Error(`Generated Base Destruction team ${team} has no base building.`);
      const anchor = baseSites[0]!;
      const spawn = map.objects.find(object => object.kind === "marker" &&
        object.markerType === "spawn-point" && object.markerConfig?.kind === "spawn-point" &&
        object.markerConfig.assignment === `team-${team}`);
      if (spawn) {
        spawn.parentId = teamGroups?.get(team);
        if (settings.organic) continue;
        const outward = team === 1 ? -1 : 1;
        const candidates = [
          [anchor.x + outward * (anchor.w + 12), anchor.z],
          [anchor.x + outward * (anchor.w + 12), anchor.z - 12],
          [anchor.x + outward * (anchor.w + 12), anchor.z + 12],
        ];
        const [rawX, rawZ] = candidates.find(([candidateX, candidateZ]) =>
          Math.abs(candidateX) + 9 < half && Math.abs(candidateZ) + 9 < half &&
          !sites.some(site => Math.abs(candidateX - site.x) < site.w + 9 && Math.abs(candidateZ - site.z) < site.d + 9)) ?? candidates[0]!;
        const x = Math.max(-half + 10, Math.min(half - 10, rawX));
        spawn.position = [x, 0, rawZ] as [number, number, number];
      }
    }
  }

  if (settings.organic && map.generation) {
    const plan = geography(half, map.generation, hashSeed(normalizedSeed));
    if (plan.bridges.length && !buildingAssets.some(asset => asset.id === BRIDGE_ASSET && asset.url)) {
      throw new Error("Generated crossings need the Field Bridge asset.");
    }
    for (const stop of plan.stops) {
      add(makeMarker(objectId(seedHash, nextId++), "ammo-crate", [stop.x,0,stop.z]));
    }
    gradeNetwork(map, half, plan);
    plan.bridges.forEach(({x,z}, i) => add({ id: objectId(seedHash, nextId++), kind: "asset", assetId: BRIDGE_ASSET,
      name: "Bridge " + (i + 1), position: [x,0,z], rotation: [...IDENTITY], scale: [...UNIT_SCALE] }));
  } else {
    const style = settings.terrainStyle;
    if (style === "lake" || settings.includeLake) carveLake(map, half, normalizedSeed);
    if (style !== "flat" && style !== "lake") addRelief(map, half, normalizedSeed, style);

    if (settings.islands) carveIslands(map, half, normalizedSeed, settings.islands);

    if (settings.river) {
      if (!buildingAssets.some(asset => asset.id === BRIDGE_ASSET && asset.url)) {
        throw new Error("River generation needs the Field Bridge asset.");
      }
      carveRiver(map, half, normalizedSeed);
      for (const sign of [-1, 1]) {
        add({ id: objectId(seedHash, nextId++), kind: "asset", assetId: BRIDGE_ASSET,
          name: sign < 0 ? "West bridge" : "East bridge",
          position: [sign * bridgeOffset(half), 0, riverCenter(half)], rotation: [...IDENTITY], scale: [...UNIT_SCALE] });
      }
    }
  }
  paintRoads(map, half);
  verifyStreets(map, half);
  const compatibility = evaluateMapPlayability(map).find((mode) => mode.id === settings.mode);
  if (!compatibility?.compatible) {
    throw new Error("Generated map did not satisfy " + settings.mode + " requirements: " +
      (compatibility?.missingRequirements.join(" ") ?? "mode validation failed"));
  }

  return {
    map,
    seed: normalizedSeed,
    settings: { ...settings },
    summary: {
      layout: settlementStyle(map.generation),
      buildings: map.objects.filter((object) => object.kind === "asset" && usableBuildings.some((asset) => asset.id === object.assetId)).length,
      props: map.objects.filter((object) => object.kind === "asset" && propAssets.some((asset) => asset.id === object.assetId)).length,
      markers: map.objects.filter((object) => object.kind === "marker").length,
    },
  };
}

export const DEFAULT_PROCEDURAL_MAP_SETTINGS: ProceduralMapSettings = {
  mode: "training-range",
  plannedPlayers: 8,
  size: "medium",
  buildingDensity: "medium",
  coverDensity: "medium",
  teamLayout: "balanced",
  organic: true,
  settlement: "auto",
  terrainStyle: "flat",
};
