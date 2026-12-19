import { validateMapWaterBodies } from "../../shared/mapWater.js";
import { waterPreset } from "./waterEditor.js";
import { AUTHORED_BUILDING_ASSET_IDS } from "../../shared/authoredAssetIds.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import { FIELD_LADDER_ASSET_ID } from "../../shared/mapLadders.js";
import { MAP_FILE_FORMAT_VERSION, defaultMarkerConfig, evaluateMapModeCompatibility, type CustomMapData, type MapObjectData, type MapModeId } from "./mapEditorData.js";
import type { AssetCatalogEntry } from "./assetBrowserCatalog.js";

export type ProceduralMapSize = "small" | "medium" | "large";
export type ProceduralDensity = "low" | "medium" | "high";
export type ProceduralTeamLayout = "balanced" | "semi-random" | "fully-random";
export type ProceduralTerrainStyle = "flat" | "lake";

export type ProceduralMapSettings = {
  mode: MapModeId;
  plannedPlayers: number;
  size: ProceduralMapSize;
  buildingDensity: ProceduralDensity;
  coverDensity: ProceduralDensity;
  teamLayout: ProceduralTeamLayout;
  terrainStyle: ProceduralTerrainStyle;
};

export type ProceduralMapResult = {
  map: CustomMapData;
  seed: string;
  settings: ProceduralMapSettings;
  summary: { buildings: number; props: number; markers: number };
};

const SIZE_METRES: Record<ProceduralMapSize, number> = { small: 180, medium: 280, large: 420 };
const DENSITY_FACTOR: Record<ProceduralDensity, number> = { low: 0.65, medium: 1, high: 1.45 };
const IDENTITY: [number, number, number] = [0, 0, 0];
const UNIT_SCALE: [number, number, number] = [1, 1, 1];

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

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

function validateSettings(settings: ProceduralMapSettings): void {
  if (!["training-range", "checkpoint", "base-destruction"].includes(settings.mode)) {
    throw new Error("Choose a supported game mode.");
  }
  if (!Number.isInteger(settings.plannedPlayers) || settings.plannedPlayers < 2 || settings.plannedPlayers > 64) {
    throw new Error("Planned player count must be between 2 and 64.");
  }
  if (!(settings.size in SIZE_METRES) || !(settings.buildingDensity in DENSITY_FACTOR) ||
      !(settings.coverDensity in DENSITY_FACTOR) ||
      !["balanced", "semi-random", "fully-random"].includes(settings.teamLayout)) {
    throw new Error("Map generation settings contain an unsupported option.");
  }
  if (settings.terrainStyle !== "flat" && settings.terrainStyle !== "lake") {
    throw new Error("Choose flat or lake terrain.");
  }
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
  const structuralAssets = buildingAssets.filter((asset) =>
    AUTHORED_BUILDING_ASSET_IDS.has(asset.id) && asset.id !== FIELD_LADDER_ASSET_ID &&
    Boolean(AUTHORED_STRUCTURE_PROFILES[asset.id]));
  const usableBuildings = settings.mode === "base-destruction" ? structuralAssets : buildingAssets;
  const propAssets = assets.filter((asset) => asset.category === "props" && Boolean(asset.url));

  if (settings.mode === "training-range") {
    spawn([0, 0, half * 0.34]);
  } else {
    spawn([-half * 0.34, 0, 0], 1);
    spawn([half * 0.34, 0, 0], 2);
  }

  if (settings.mode === "checkpoint") {
    add(makeMarker(objectId(seedHash, nextId++), "objective", [0, 0, 0]));
  }

  const buildingCount = Math.max(settings.mode === "base-destruction" ? 2 : 1,
    Math.round((side / 85) * DENSITY_FACTOR[settings.buildingDensity] * Math.max(0.7, settings.plannedPlayers / 8)));
  const coverCount = Math.round((side / 14) * DENSITY_FACTOR[settings.coverDensity] * Math.max(0.7, settings.plannedPlayers / 8));
  if (usableBuildings.length === 0 && buildingCount > 0) {
    throw new Error(settings.mode === "base-destruction"
      ? "The asset catalogue has no supported Blender-authored structural buildings for Base Destruction."
      : "The asset catalogue has no placeable building assets.");
  }

  const placeAsset = (asset: AssetCatalogEntry, position: [number, number, number], teamOwner?: 1 | 2): void => {
    add({
      id: objectId(seedHash, nextId++), kind: "asset", assetId: asset.id, name: asset.name,
      ...(teamOwner ? { teamOwner } : {}),
      position, rotation: [0, random() * Math.PI * 2, 0], scale: [...UNIT_SCALE],
    });
  };

  if (settings.mode === "base-destruction") {
    const teamBuildings = [1, 2] as const;
    for (const team of teamBuildings) {
      const asset = structuralAssets[Math.floor(random() * structuralAssets.length)];
      const x = team === 1 ? -half * 0.34 : half * 0.34;
      placeAsset(asset, [x, 0, (random() - 0.5) * 12], team);
    }
    for (let index = 2; index < buildingCount; index++) {
      const team = settings.teamLayout === "fully-random" ? (random() < 0.5 ? 1 : 2) : index % 2 === 0 ? 1 : 2;
      const asset = structuralAssets[Math.floor(random() * structuralAssets.length)];
      const x = (team === 1 ? -1 : 1) * (half * (0.2 + random() * 0.22));
      const z = (random() - 0.5) * half * 0.8;
      placeAsset(asset, [x, 0, z], team);
    }
  } else {
    for (let index = 0; index < buildingCount; index++) {
      const asset = usableBuildings[Math.floor(random() * usableBuildings.length)];
      const cluster = index % Math.max(1, Math.ceil(buildingCount / 3));
      const angle = (cluster / Math.max(1, Math.ceil(buildingCount / 3))) * Math.PI * 2 + (random() - 0.5) * 0.55;
      const radius = half * (0.16 + random() * 0.28);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const team = settings.teamLayout === "fully-random" ? (random() < 0.5 ? 1 : 2)
        : settings.teamLayout === "balanced" ? (index % 2 === 0 ? 1 : 2) : undefined;
      placeAsset(asset, [x, 0, z], team);
    }
  }

  for (let index = 0; index < coverCount && propAssets.length; index++) {
    const asset = propAssets[Math.floor(random() * propAssets.length)];
    const angle = random() * Math.PI * 2;
    const radius = half * (0.12 + random() * 0.34);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const team = settings.teamLayout === "fully-random" ? (random() < 0.5 ? 1 : 2) : undefined;
    placeAsset(asset, [x, 0, z], team);
  }

  const supplyCount = Math.max(1, Math.floor(settings.plannedPlayers / 8));
  for (let index = 0; index < supplyCount; index++) {
    const angle = (index / supplyCount) * Math.PI * 2;
    const radius = half * 0.24;
    add(makeMarker(objectId(seedHash, nextId++), index % 2 ? "medical-crate" : "ammo-crate",
      [Math.cos(angle) * radius, 0, Math.sin(angle) * radius]));
  }

  if (settings.terrainStyle === "lake") carveLake(map, half, normalizedSeed);

  const compatibility = evaluateMapModeCompatibility(map.objects).find((mode) => mode.id === settings.mode);
  if (!compatibility?.compatible) {
    throw new Error("Generated map did not satisfy " + settings.mode + " requirements: " +
      (compatibility?.missingRequirements.join(" ") ?? "mode validation failed"));
  }

  return {
    map,
    seed: normalizedSeed,
    settings: { ...settings },
    summary: {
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
  terrainStyle: "flat",
};
