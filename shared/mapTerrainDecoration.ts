import { findWaterBodyAtPoint, type MapWaterBody } from "./mapWater.js";
import {
  MAP_TERRAIN_MATERIALS,
  sampleMapTerrainHeight,
  type MapTerrainData,
} from "./mapTerrain.js";

export type MapTerrainDecorationKind = "grass" | "rock" | "bush" | "pine" | "broadleaf";
export type MapTerrainDecorationInstance = Readonly<{
  kind: MapTerrainDecorationKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  normalX: number;
  normalY: number;
  normalZ: number;
}>;
export type MapTerrainDecorationExclusion = Readonly<{ x: number; z: number; radius: number }>;

function terrainSeed(terrain: MapTerrainData): number {
  let hash = 0x811c9dc5;
  const add = (value: number) => {
    const quantized = Math.round(value * 1000);
    hash ^= quantized;
    hash = Math.imul(hash, 0x01000193);
  };
  add(terrain.originX); add(terrain.originZ); add(terrain.width); add(terrain.depth);
  add(terrain.resolutionX); add(terrain.resolutionZ);
  for (const height of terrain.heights) add(height);
  if (terrain.materialWeights) for (const weight of terrain.materialWeights) {
    hash ^= weight;
    hash = Math.imul(hash, 0x01000193);
  }
  else hash ^= MAP_TERRAIN_MATERIALS.indexOf(terrain.materialId);
  return hash >>> 0;
}

function randomGenerator(seed: number): () => number {
  let state = seed || 0x6d2b79f5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

export function materialWeightAt(terrain: MapTerrainData, x: number, z: number, materialId: MapTerrainData["materialId"]): number {
  const channel = MAP_TERRAIN_MATERIALS.indexOf(materialId);
  if (!terrain.materialWeights) return terrain.materialId === materialId ? 1 : 0;
  const gx = Math.max(0, Math.min(terrain.resolutionX - 1, (x - terrain.originX) / terrain.width * (terrain.resolutionX - 1)));
  const gz = Math.max(0, Math.min(terrain.resolutionZ - 1, (z - terrain.originZ) / terrain.depth * (terrain.resolutionZ - 1)));
  const x0 = Math.min(Math.floor(gx), terrain.resolutionX - 2);
  const z0 = Math.min(Math.floor(gz), terrain.resolutionZ - 2);
  const tx = gx - x0, tz = gz - z0;
  const at = (sx: number, sz: number) => terrain.materialWeights![(sz * terrain.resolutionX + sx) * MAP_TERRAIN_MATERIALS.length + channel]! / 255;
  const near = at(x0, z0) * (1 - tx) + at(x0 + 1, z0) * tx;
  const far = at(x0, z0 + 1) * (1 - tx) + at(x0 + 1, z0 + 1) * tx;
  return near * (1 - tz) + far * tz;
}

function terrainNormal(terrain: MapTerrainData, x: number, z: number): Readonly<{ x: number; y: number; z: number }> {
  const dx = Math.max(0.25, terrain.width / (terrain.resolutionX - 1) * 0.5);
  const dz = Math.max(0.25, terrain.depth / (terrain.resolutionZ - 1) * 0.5);
  const leftX = Math.max(terrain.originX, x - dx);
  const rightX = Math.min(terrain.originX + terrain.width, x + dx);
  const nearZ = Math.max(terrain.originZ, z - dz);
  const farZ = Math.min(terrain.originZ + terrain.depth, z + dz);
  const left = sampleMapTerrainHeight(terrain, leftX, z) ?? 0;
  const right = sampleMapTerrainHeight(terrain, rightX, z) ?? left;
  const near = sampleMapTerrainHeight(terrain, x, nearZ) ?? 0;
  const far = sampleMapTerrainHeight(terrain, x, farZ) ?? near;
  const nx = -(right - left) / Math.max(0.001, rightX - leftX);
  const nz = -(far - near) / Math.max(0.001, farZ - nearZ);
  const length = Math.hypot(nx, 1, nz);
  return { x: nx / length, y: 1 / length, z: nz / length };
}

function isExcluded(x: number, z: number, exclusions: readonly MapTerrainDecorationExclusion[], radius: number): boolean {
  return exclusions.some((item) => {
    const reach = item.radius + radius;
    return (x - item.x) ** 2 + (z - item.z) ** 2 < reach * reach;
  });
}

/**
 * Produces a deterministic, render-only foliage layout. The seed is derived
 * from the saved terrain data, so editor previews and runtime maps agree
 * without adding generated instances to the map-file format.
 */
export function generateMapTerrainDecorations(
  terrain: MapTerrainData,
  exclusions: readonly MapTerrainDecorationExclusion[] = [],
  water: readonly MapWaterBody[] = [],
): readonly MapTerrainDecorationInstance[] {
  const seed = terrainSeed(terrain);
  const output: MapTerrainDecorationInstance[] = [];
  const counts: Record<MapTerrainDecorationKind, number> = { grass: 0, rock: 0, bush: 0, pine: 0, broadleaf: 0 };
  const minX = terrain.originX + 1;
  const maxX = terrain.originX + terrain.width - 1;
  const minZ = terrain.originZ + 1;
  const maxZ = terrain.originZ + terrain.depth - 1;

  const biome = terrain.appearance?.biome;
  const phase = (terrain.appearance?.seed ?? seed) / 2 ** 32 * Math.PI * 2;
  const grove = (x: number, z: number) => 0.5 + 0.32 * Math.sin(x / 16 + phase + Math.cos(z / 18))
    + 0.22 * Math.cos(z / 11 - phase) + 0.1 * Math.sin(x / 5 + z / 7);
  const scatter = (
    kind: MapTerrainDecorationKind,
    cellSize: number,
    salt: number,
    eligible: (x: number, z: number, slope: number) => boolean,
    probability: number,
    maxCount: number,
    exclusionRadius: number,
    scaleMin: number,
    scaleMax: number,
  ) => {
    const random = randomGenerator((seed ^ salt) >>> 0);
    const spacing = Math.max(cellSize, Math.sqrt(terrain.width * terrain.depth / maxCount) * 1.2);
    const offsetX = random() * spacing;
    const offsetZ = random() * spacing;
    for (let z = minZ + offsetZ; z <= maxZ && counts[kind] < maxCount; z += spacing) {
      for (let x = minX + offsetX; x <= maxX && counts[kind] < maxCount; x += spacing) {
        const px = Math.min(maxX, Math.max(minX, x + (random() - 0.5) * spacing * 0.55));
        const pz = Math.min(maxZ, Math.max(minZ, z + (random() - 0.5) * spacing * 0.55));
        if (random() > probability || isExcluded(px, pz, exclusions, exclusionRadius)) continue;
        const normal = terrainNormal(terrain, px, pz);
        const slope = Math.sqrt(Math.max(0, 1 / (normal.y * normal.y) - 1));
        if (!eligible(px, pz, slope)) continue;
        const y = sampleMapTerrainHeight(terrain, px, pz);
        if (y === undefined) continue;
        const body = findWaterBodyAtPoint(water, px, pz);
        if (body && y < body.surfaceY + 0.12) continue;
        if (biome && kind !== "rock" && grove(px, pz) < 0.18) continue;
        if (biome && kind === "bush" && materialWeightAt(terrain, px, pz, "grass") < 0.32) continue;
        output.push({
          kind, x: px, y, z: pz,
          yaw: random() * Math.PI * 2,
          scale: scaleMin + random() * (scaleMax - scaleMin),
          ...(kind === "pine" || kind === "broadleaf"
            ? { normalX: 0, normalY: 1, normalZ: 0 }
            : { normalX: normal.x, normalY: normal.y, normalZ: normal.z }),
        });
        counts[kind] += 1;
      }
    }
  };

  scatter("grass", 4.2, 0x6a09e667,
    (x, z, slope) => materialWeightAt(terrain, x, z, "grass") >= 0.34 && slope <= 0.72,
    0.88, 3_800, 0.55, 0.72, 1.28);
  scatter("rock", 10.5, 0xbb67ae85,
    (x, z, slope) => (materialWeightAt(terrain, x, z, "rock") >= 0.25 ||
      materialWeightAt(terrain, x, z, "dirt") >= 0.58) && slope <= 1.15,
    0.58, 520, 1.0, 0.72, 1.42);
  scatter("bush", 15.5, 0x3c6ef372,
    (x, z, slope) => (materialWeightAt(terrain, x, z, "grass") >= 0.38 ||
      materialWeightAt(terrain, x, z, "dirt") >= 0.45) && slope <= 0.48,
    0.68, 260, 1.6, 0.72, 1.3);

  if (biome) {
    const density = { jungle: 0.98, tropical: 0.82, temperate: 0.68, alpine: 0.72,
      savanna: 0.26, desert: 0, volcanic: 0.13, arctic: 0 }[biome];
    if (density) scatter(biome === "alpine" ? "pine" : "broadleaf", 5.4, 0x832dd2,
      (x, z, slope) => slope < 0.42 && grove(x, z) > 0.68 - density * 0.36 &&
        materialWeightAt(terrain, x, z, "grass") > 0.48 &&
        materialWeightAt(terrain, x, z, "snow") < 0.18,
      density, 1100, 3.2, 0.73, 1.36);
  }
  return output;
}
