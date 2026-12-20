import { parseTerrainAppearance, type TerrainAppearance } from "./terrainBiomes.js";
export const MAP_TERRAIN_LIMITS = Object.freeze({
  minResolution: 2,
  maxResolution: 257,
  maxSamples: 66_049,
  maxFootprintExtent: 10_000,
  maxCoordinateMagnitude: 10_000,
  maxElevationMagnitude: 500,
});

export const MAP_TERRAIN_MATERIALS = ["grass", "dirt", "rock", "sand", "snow"] as const;
export type MapTerrainMaterialId = typeof MAP_TERRAIN_MATERIALS[number];

/**
 * Engine-neutral authored heightfield. Heights are world-space metres, stored
 * as Z-major rows with X changing fastest: heights[z * resolutionX + x].
 * The footprint is independent from the map's playable X/Z bounds.
 */
export type MapTerrainData = Readonly<{
  originX: number;
  originZ: number;
  width: number;
  depth: number;
  resolutionX: number;
  resolutionZ: number;
  heights: readonly number[];
  materialId: MapTerrainMaterialId;
  /** Optional per-sample 8-bit blend weights in MAP_TERRAIN_MATERIALS order. Each sample sums to 255. */
  materialWeights?: readonly number[];
  appearance?: TerrainAppearance;
  manualPaint?: readonly number[];
}>;

export type MapTerrainFootprint = Readonly<{
  originX: number;
  originZ: number;
  width: number;
  depth: number;
}>;

export function createFlatMapTerrain(
  footprint: MapTerrainFootprint,
  options: Readonly<{
    resolutionX?: number;
    resolutionZ?: number;
    elevation?: number;
    materialId?: MapTerrainMaterialId;
  }> = {},
): MapTerrainData {
  const resolutionX = options.resolutionX ?? 33;
  const resolutionZ = options.resolutionZ ?? 33;
  const elevation = options.elevation ?? 0;
  const terrain: MapTerrainData = {
    ...footprint,
    resolutionX,
    resolutionZ,
    heights: Array.from({ length: resolutionX * resolutionZ }, () => elevation),
    materialId: options.materialId ?? "grass",
  };
  return validateMapTerrain(terrain);
}

/** Validates and clones untrusted map terrain before it reaches rendering or physics. */
export function validateMapTerrain(value: unknown): MapTerrainData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Map terrain must be an object.");
  }
  const candidate = value as Record<string, unknown>;
  const { originX, originZ, width, depth, resolutionX, resolutionZ, heights, materialId, materialWeights } = candidate;
  if (![originX, originZ, width, depth].every((part) => typeof part === "number" && Number.isFinite(part)) ||
      (originX as number) < -MAP_TERRAIN_LIMITS.maxCoordinateMagnitude ||
      (originZ as number) < -MAP_TERRAIN_LIMITS.maxCoordinateMagnitude ||
      (originX as number) + (width as number) > MAP_TERRAIN_LIMITS.maxCoordinateMagnitude ||
      (originZ as number) + (depth as number) > MAP_TERRAIN_LIMITS.maxCoordinateMagnitude ||
      (originX as number) > MAP_TERRAIN_LIMITS.maxCoordinateMagnitude ||
      (originZ as number) > MAP_TERRAIN_LIMITS.maxCoordinateMagnitude ||
      (width as number) <= 0 || (depth as number) <= 0 ||
      (width as number) > MAP_TERRAIN_LIMITS.maxFootprintExtent ||
      (depth as number) > MAP_TERRAIN_LIMITS.maxFootprintExtent) {
    throw new Error("Map terrain footprint is invalid or exceeds the supported world limits.");
  }
  if (!Number.isInteger(resolutionX) || !Number.isInteger(resolutionZ) ||
      (resolutionX as number) < MAP_TERRAIN_LIMITS.minResolution ||
      (resolutionZ as number) < MAP_TERRAIN_LIMITS.minResolution ||
      (resolutionX as number) > MAP_TERRAIN_LIMITS.maxResolution ||
      (resolutionZ as number) > MAP_TERRAIN_LIMITS.maxResolution ||
      (resolutionX as number) * (resolutionZ as number) > MAP_TERRAIN_LIMITS.maxSamples) {
    throw new Error("Map terrain resolution is invalid or exceeds the supported sample limit.");
  }
  if (!Array.isArray(heights) || heights.length !== (resolutionX as number) * (resolutionZ as number) ||
      heights.some((height) => typeof height !== "number" || !Number.isFinite(height) ||
        Math.abs(height) > MAP_TERRAIN_LIMITS.maxElevationMagnitude)) {
    throw new Error("Map terrain height samples are invalid or exceed the supported elevation range.");
  }
  if (!MAP_TERRAIN_MATERIALS.includes(materialId as MapTerrainMaterialId)) {
    throw new Error("Map terrain material is unsupported.");
  }
  const mask = candidate.manualPaint;
  if (mask !== undefined && (!Array.isArray(mask) || mask.length !== heights.length ||
      mask.some(v => v !== 0 && v !== 1))) throw new Error("Invalid manual paint mask.");
  if (materialWeights !== undefined && (!Array.isArray(materialWeights) ||
      materialWeights.length !== (resolutionX as number) * (resolutionZ as number) * MAP_TERRAIN_MATERIALS.length ||
      materialWeights.some((weight) => !Number.isInteger(weight) || weight < 0 || weight > 255) ||
      Array.from({ length: (resolutionX as number) * (resolutionZ as number) }, (_, index) =>
        MAP_TERRAIN_MATERIALS.reduce((sum, _material, channel) => sum + (materialWeights[index * MAP_TERRAIN_MATERIALS.length + channel] as number), 0)
      ).some((sum) => sum !== 255))) {
    throw new Error("Map terrain material weights are invalid.");
  }
  return {
    originX: originX as number,
    originZ: originZ as number,
    width: width as number,
    depth: depth as number,
    resolutionX: resolutionX as number,
    resolutionZ: resolutionZ as number,
    heights: [...heights] as number[],
    materialId: materialId as MapTerrainMaterialId,
    ...(mask && { manualPaint: [...mask] }),
    ...(candidate.appearance === undefined ? {} : { appearance: parseTerrainAppearance(candidate.appearance, heights.length) }),
    ...(materialWeights !== undefined ? { materialWeights: [...materialWeights] as number[] } : {}),
  };
}

/**
 * Samples the regular grid with bilinear interpolation. Returns undefined
 * outside the terrain footprint so callers cannot accidentally clamp actors
 * onto an unrelated edge.
 */
export function sampleMapTerrainHeight(
  terrain: MapTerrainData,
  x: number,
  z: number,
): number | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(z) ||
      x < terrain.originX || x > terrain.originX + terrain.width ||
      z < terrain.originZ || z > terrain.originZ + terrain.depth) return undefined;

  const gridX = ((x - terrain.originX) / terrain.width) * (terrain.resolutionX - 1);
  const gridZ = ((z - terrain.originZ) / terrain.depth) * (terrain.resolutionZ - 1);
  const x0 = Math.min(Math.floor(gridX), terrain.resolutionX - 2);
  const z0 = Math.min(Math.floor(gridZ), terrain.resolutionZ - 2);
  const tx = gridX - x0;
  const tz = gridZ - z0;
  const at = (sampleX: number, sampleZ: number): number =>
    terrain.heights[sampleZ * terrain.resolutionX + sampleX];
  const near = at(x0, z0) * (1 - tx) + at(x0 + 1, z0) * tx;
  const far = at(x0, z0 + 1) * (1 - tx) + at(x0 + 1, z0 + 1) * tx;
  return near * (1 - tz) + far * tz;
}

/** Rapier's 3D heightfield expects column-major samples (Z varies fastest). */
export function mapTerrainHeightsForRapier(terrain: MapTerrainData): Float32Array {
  const ordered = new Float32Array(terrain.heights.length);
  for (let x = 0; x < terrain.resolutionX; x++) {
    for (let z = 0; z < terrain.resolutionZ; z++) {
      ordered[x * terrain.resolutionZ + z] = terrain.heights[z * terrain.resolutionX + x];
    }
  }
  return ordered;
}


export type MapTerrainBrushMode = "raise" | "lower" | "smooth" | "flatten";
export type MapTerrainBrushOptions = Readonly<{
  centerX: number;
  centerZ: number;
  radius: number;
  strength: number;
  mode: MapTerrainBrushMode;
  flattenHeight?: number;
}>;

/**
 * Applies one deterministic radial brush stamp. Raise/lower strength is metres
 * per stamp; smooth/flatten strength is a 0..1 blend factor.
 */
export function applyMapTerrainBrush(
  terrain: MapTerrainData,
  options: MapTerrainBrushOptions,
): MapTerrainData {
  const { centerX, centerZ, radius, strength, mode, flattenHeight } = options;
  if (![centerX, centerZ, radius, strength].every(Number.isFinite) ||
      radius <= 0 || strength <= 0 ||
      (mode !== "raise" && mode !== "lower" && mode !== "smooth" && mode !== "flatten") ||
      (mode === "flatten" && (typeof flattenHeight !== "number" || !Number.isFinite(flattenHeight)))) {
    throw new Error("Terrain brush settings are invalid.");
  }
  const next = [...terrain.heights];
  const source = terrain.heights;
  const spacingX = terrain.width / (terrain.resolutionX - 1);
  const spacingZ = terrain.depth / (terrain.resolutionZ - 1);
  const minX = Math.max(0, Math.floor((centerX - radius - terrain.originX) / spacingX));
  const maxX = Math.min(terrain.resolutionX - 1, Math.ceil((centerX + radius - terrain.originX) / spacingX));
  const minZ = Math.max(0, Math.floor((centerZ - radius - terrain.originZ) / spacingZ));
  const maxZ = Math.min(terrain.resolutionZ - 1, Math.ceil((centerZ + radius - terrain.originZ) / spacingZ));
  const blend = Math.min(strength, 1);
  for (let z = minZ; z <= maxZ; z++) {
    const worldZ = terrain.originZ + z * spacingZ;
    for (let x = minX; x <= maxX; x++) {
      const worldX = terrain.originX + x * spacingX;
      const distance = Math.hypot(worldX - centerX, worldZ - centerZ);
      if (distance > radius) continue;
      const t = 1 - distance / radius;
      const influence = t * t * (3 - 2 * t);
      const index = z * terrain.resolutionX + x;
      const current = source[index];
      if (mode === "raise") next[index] = Math.min(MAP_TERRAIN_LIMITS.maxElevationMagnitude, current + strength * influence);
      else if (mode === "lower") next[index] = Math.max(-MAP_TERRAIN_LIMITS.maxElevationMagnitude, current - strength * influence);
      else if (mode === "flatten") next[index] = current + ((flattenHeight as number) - current) * blend * influence;
      else {
        let total = 0, count = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nx >= terrain.resolutionX || nz < 0 || nz >= terrain.resolutionZ) continue;
          total += source[nz * terrain.resolutionX + nx];
          count++;
        }
        next[index] = current + (total / count - current) * blend * influence;
      }
    }
  }
  return { ...terrain, heights: next };
}


/** Returns normalized 0..255 material weights for one vertex, using the base material when unpainted. */
export function getMapTerrainMaterialWeights(terrain: MapTerrainData, sampleIndex: number): readonly number[] {
  if (!Number.isInteger(sampleIndex) || sampleIndex < 0 || sampleIndex >= terrain.resolutionX * terrain.resolutionZ) {
    throw new RangeError("Terrain material sample index is out of range.");
  }
  if (terrain.materialWeights) {
    const start = sampleIndex * MAP_TERRAIN_MATERIALS.length;
    return terrain.materialWeights.slice(start, start + MAP_TERRAIN_MATERIALS.length);
  }
  return MAP_TERRAIN_MATERIALS.map((material) => material === terrain.materialId ? 255 : 0);
}

/** Paints a material into per-vertex blend weights. Strength is a 0..1 blend amount. */
export function applyMapTerrainMaterialBrush(
  terrain: MapTerrainData,
  options: Readonly<{ centerX: number; centerZ: number; radius: number; strength: number; materialId: MapTerrainMaterialId }>,
): MapTerrainData {
  const { centerX, centerZ, radius, strength, materialId } = options;
  if (![centerX, centerZ, radius, strength].every(Number.isFinite) || radius <= 0 ||
      strength <= 0 || strength > 1 || !MAP_TERRAIN_MATERIALS.includes(materialId)) {
    throw new Error("Terrain material brush settings are invalid.");
  }
  const channel = MAP_TERRAIN_MATERIALS.indexOf(materialId);
  const channelCount = MAP_TERRAIN_MATERIALS.length;
  const manualPaint = [...(terrain.manualPaint ?? new Array<number>(terrain.heights.length).fill(0))];
  const weights = terrain.materialWeights ? [...terrain.materialWeights] : Array.from(
    { length: terrain.resolutionX * terrain.resolutionZ * channelCount },
    (_, index) => index % channelCount === MAP_TERRAIN_MATERIALS.indexOf(terrain.materialId) ? 255 : 0,
  );
  const spacingX = terrain.width / (terrain.resolutionX - 1);
  const spacingZ = terrain.depth / (terrain.resolutionZ - 1);
  const minX = Math.max(0, Math.floor((centerX - radius - terrain.originX) / spacingX));
  const maxX = Math.min(terrain.resolutionX - 1, Math.ceil((centerX + radius - terrain.originX) / spacingX));
  const minZ = Math.max(0, Math.floor((centerZ - radius - terrain.originZ) / spacingZ));
  const maxZ = Math.min(terrain.resolutionZ - 1, Math.ceil((centerZ + radius - terrain.originZ) / spacingZ));
  for (let z = minZ; z <= maxZ; z += 1) {
    const worldZ = terrain.originZ + z * spacingZ;
    for (let x = minX; x <= maxX; x += 1) {
      const worldX = terrain.originX + x * spacingX;
      const distance = Math.hypot(worldX - centerX, worldZ - centerZ);
      if (distance > radius) continue;
      const t = 1 - distance / radius;
      const influence = t * t * (3 - 2 * t) * strength;
      if (influence <= 0) continue;
      manualPaint[z * terrain.resolutionX + x] = 1;
      const offset = (z * terrain.resolutionX + x) * channelCount;
      const previous = weights.slice(offset, offset + channelCount);
      const oldTarget = previous[channel];
      const nextTarget = Math.min(255, Math.round(oldTarget + (255 - oldTarget) * influence));
      const remainingBefore = 255 - oldTarget;
      const remainingAfter = 255 - nextTarget;
      let distributed = 0;
      for (let other = 0; other < channelCount; other += 1) {
        if (other === channel) continue;
        const value = remainingBefore > 0 ? Math.floor(previous[other] * remainingAfter / remainingBefore) : 0;
        weights[offset + other] = value;
        distributed += value;
      }
      weights[offset + channel] = nextTarget;
      const remainder = 255 - nextTarget - distributed;
      if (remainder > 0) {
        let best = channel === 0 ? 1 : 0;
        for (let other = 0; other < channelCount; other += 1) {
          if (other !== channel && previous[other] > previous[best]) best = other;
        }
        weights[offset + best] += remainder;
      }
    }
  }
  return { ...terrain, manualPaint, materialWeights: weights };
}
