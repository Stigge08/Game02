import { findWaterBodyAtPoint, type MapWaterBody } from "./mapWater.js";
import {
  MAP_TERRAIN_MATERIALS,
  sampleMapTerrainHeight,
  type MapTerrainData,
} from "./mapTerrain.js";

import type { RuntimeMapDefinition } from "./runtimeMap.js";

export function runtimeTerrainDecorationExclusions(map: RuntimeMapDefinition): MapTerrainDecorationExclusion[] {
  return map.entities.flatMap((entity) => {
    if (entity.kind === "group") return [];
    if (entity.kind === "spawn-point") return [{ x: entity.spawn.position.x, z: entity.spawn.position.z, radius: 2.2 }];
    if (entity.kind === "objective") return [{ x: entity.position[0], z: entity.position[2], radius: entity.radius + 1 }];
    const [x, , z] = entity.transform.position;
    const radius = entity.kind === "structure" ? 5.5 : entity.kind === "supply" ? 1.8 : 2.4;
    return [{ x, z, radius }];
  });
}

export type MapTerrainDecorationKind = "grass" | "tall" | "palm" | "reed" | "flower" | "rock" | "bush" | "pine" | "broadleaf";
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

const bankOffsets = [[2,0],[-2,0],[0,2],[0,-2]] as const;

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
  const counts: Record<MapTerrainDecorationKind, number> = { tall: 0, palm: 0, grass: 0, flower: 0, reed: 0, rock: 0, bush: 0, pine: 0, broadleaf: 0 };
  const minX = terrain.originX + 1;
  const maxX = terrain.originX + terrain.width - 1;
  const minZ = terrain.originZ + 1;
  const maxZ = terrain.originZ + terrain.depth - 1;

  const biome = terrain.appearance?.biome;
  const phase = (terrain.appearance?.seed ?? seed) / 2 ** 32 * Math.PI * 2;
  const grove = (x: number, z: number) => 0.5 + 0.32 * Math.sin(x / 16 + phase + Math.cos(z / 18))
    + 0.22 * Math.cos(z / 11 - phase) + 0.1 * Math.sin(x / 5 + z / 7);
  const dry = biome === "savanna" || biome === "desert" || biome === "volcanic";
  const meadow = (x: number, z: number) =>
    .5 + .27 * Math.sin(x * .37 + phase + Math.sin(z * .43)) + .23 * Math.cos(z * .62 - x * .26);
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
        const canopy = grove(px, pz);
        const patch = meadow(px, pz);
        if (kind === "grass") {
          // The canopy thins out grass while open meadows retain islands of taller growth.
          const cover = biome && canopy > .72 ? .44 : 1;
          if (random() > cover * (.47 + .65 * patch)) continue;
        }
        if (biome && kind === "bush" && (canopy < .29 || canopy > .84)) continue;
        if (biome && kind === "bush" && materialWeightAt(terrain, px, pz, "grass") < 0.32) continue;
        output.push({
          kind: biome === "tropical" && kind === "broadleaf" && patch > .29 ? "palm"
            : biome === "temperate" && kind === "broadleaf" && canopy > .68 && patch > .54
            ? "pine" : kind,
          x: px, y, z: pz,
          yaw: random() * Math.PI * 2,
          scale: (scaleMin + random() * (scaleMax - scaleMin)) *
            (kind === "grass" ? (.76 + .5 * patch) * (biome === "alpine" ? .75 : dry ? 1.15 : 1)
              : kind === "broadleaf" && biome === "jungle" ? 1.25 : 1),
          ...(kind === "pine" || kind === "broadleaf"
            ? { normalX: 0, normalY: 1, normalZ: 0 }
            : { normalX: normal.x, normalY: normal.y, normalZ: normal.z }),
        });
        counts[kind] += 1;
      }
    }
  };

  scatter("grass", 1.05, 0x6a09e667,
    (x, z, slope) => materialWeightAt(terrain, x, z, "grass") >= 0.34 && slope <= 0.72,
    dry ? .48 : .95, 32_000, .92, .76, 1.22);
  if (!dry && biome !== "arctic") {
    scatter("flower", 2.1, 0x187ace,
      (x, z, slope) => slope < .36 && meadow(x, z) > .71 && grove(x, z) < .64 &&
        materialWeightAt(terrain, x, z, "grass") > .64,
      .68, 2400, .66, .72, 1.25);
  }
  if (water.length && biome !== "arctic") {
    scatter("reed", 1.15, 0x88aa11,
      (x, z, slope) => {
        if (slope > .46 || materialWeightAt(terrain, x, z, "snow") > .2) return false;
        const y = sampleMapTerrainHeight(terrain, x, z);
        if (y === undefined) return false;
        // Probe across the bank so roots can grow just outside the water polygon.
        for (const [dx, dz] of bankOffsets) {
          const body = findWaterBodyAtPoint(water, x + dx, z + dz);
          if (!body || y < body.surfaceY - .15 || y >= body.surfaceY + .85) continue;
          const ground = sampleMapTerrainHeight(terrain, x + dx, z + dz);
          if (ground !== undefined && ground < body.surfaceY) return true;
        }
        return false;
      }, .78, 9000, .75, .68, 1.27);
  }
  scatter("rock", 10.5, 0xbb67ae85,
    (x, z, slope) => (materialWeightAt(terrain, x, z, "rock") >= 0.25 ||
      materialWeightAt(terrain, x, z, "dirt") >= 0.58) && slope <= 1.15,
    0.58, 520, 1.0, 0.72, 1.42);
  scatter("bush", biome ? 8.5 : 15.5, 0x3c6ef372,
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
  return output.concat(tallGrass(terrain, exclusions, water));
}

// Each site contains overlapping rings. Check each tuft against terrain and authored clearances.
export function tallGrass(terrain: MapTerrainData, exclusions: readonly MapTerrainDecorationExclusion[],
  water: readonly MapWaterBody[] = []): MapTerrainDecorationInstance[] {
  const biome = terrain.appearance?.biome ?? "temperate";
  const density = { desert:0, arctic:0, volcanic:0, alpine:.18, temperate:.47, jungle:.68, tropical:.56, savanna:.77 }[biome];
  const plants: MapTerrainDecorationInstance[] = [];
  if (!density) return plants;
  const random = randomGenerator(terrainSeed(terrain) ^ 0x7d143a);
  const step = Math.max(6, Math.sqrt(terrain.width * terrain.depth / 700));
  for (let u = 0; u < terrain.width; u += step) for (let v = 0; v < terrain.depth; v += step) {
    if (random() > density) continue;
    const cx = terrain.originX + u + step * random(), cz = terrain.originZ + v + step * random();
    const phase = random()*Math.PI*2;
    for (let i=0; i<31; i++) {
      const angle = phase + i*2.39996, radius = .398*Math.sqrt(i);
      const x = cx + radius*Math.cos(angle), z = cz + radius*Math.sin(angle);
      if (x < terrain.originX+1 || z < terrain.originZ+1 || x > terrain.originX+terrain.width-1 ||
          z > terrain.originZ+terrain.depth-1 || materialWeightAt(terrain,x,z,"grass") < .61) continue;
      const y = sampleMapTerrainHeight(terrain,x,z);
      if (y === undefined || y < (findWaterBodyAtPoint(water,x,z)?.surfaceY ?? -Infinity)+.12 ||
          isExcluded(x,z,exclusions,1) || terrainNormal(terrain,x,z).y < .976) continue;
      plants.push({kind:"tall",x,y,z,yaw:angle,scale:.98+.05*Math.sin(angle),normalX:0,normalY:1,normalZ:0});
    }
  }
  return plants;
}

export function grassConcealment(map?: RuntimeMapDefinition) {
  const cells = new Map<string, MapTerrainDecorationInstance[]>();
  if (map?.terrain) for (const tuft of tallGrass(map.terrain,runtimeTerrainDecorationExclusions(map),map.waterBodies)) {
    const key = Math.floor(tuft.x)+","+Math.floor(tuft.z);
    const cell = cells.get(key) ?? [];
    cell.push(tuft);
    cells.set(key,cell);
  }
  return (target: {x:number;y:number;z:number;crouching:boolean}, distance:number, eyeY:number) => {
    if (!target.crouching || distance < 4 || eyeY-target.y > distance*.35+1.4) return false;
    let count = 0;
    for (let x=Math.floor(target.x)-1;x<=Math.floor(target.x)+1;x++) {
      for (let z=Math.floor(target.z)-1;z<=Math.floor(target.z)+1;z++) {
        const cell = cells.get(x+","+z);
        if (!cell) continue;
        for (const p of cell) if (Math.abs(p.y-target.y)<.28 &&
          (p.x-target.x)**2+(p.z-target.z)**2 < 1 && ++count >= 5) return true;
      }
    }
    return false;
  };
}
