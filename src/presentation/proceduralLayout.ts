import { geography } from "./proceduralGeography.js";
import { biomePainter, type PaintSettings } from "./biomePainting.js";
import { findWaterBodyAtPoint } from "../../shared/mapWater.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import { BARREL_RADIUS } from "../../shared/barrels.js";
import { FIELD_BUILDINGS } from "../../shared/fieldBuildings.js";
import { brickBounds } from "../../shared/fracture.js";
import { createFlatMapTerrain, MAP_TERRAIN_MATERIALS, sampleMapTerrainHeight } from "../../shared/mapTerrain.js";
import type { AssetCatalogEntry } from "./assetBrowserCatalog.js";
import type { ProceduralMapSettings } from "./generationSettings.js";
import type { CustomMapData, MapObjectData } from "./mapEditorData.js";

type Box = { x: number; z: number; w: number; d: number };
type Site = Box & { asset?: AssetCatalogEntry; yaw: number; mirror?: boolean; team?: 1 | 2;
  marker?: "ammo-crate" | "medical-crate" };
const overlaps = (a: Box, b: Box, gap = 0) =>
  Math.abs(a.x - b.x) < a.w + b.w + gap && Math.abs(a.z - b.z) < a.d + b.d + gap;

// Every generated building uses a cardinal rotation.
function footprint(id: string, yaw: number) {
  const profile = AUTHORED_STRUCTURE_PROFILES[id];
  if (!profile) {
    if (id !== "barrel-wooden" && id !== "barrel-explosive") throw new Error("Missing footprint for " + id);
    return { w: BARREL_RADIUS, d: BARREL_RADIUS };
  }
  let w = 0, d = 0;
  for (const part of profile.components) {
    const { minX, maxX, minZ, maxZ } = brickBounds(part);
    w = Math.max(w, -minX, maxX);
    d = Math.max(d, -minZ, maxZ);
  }
  return Math.abs(Math.sin(yaw)) > 0.5 ? { w: d, d: w } : { w, d };
}

// Grade from the rotated walls, leaving a level apron on every side.
// Markers and small props retain their circular clearances.
export function foundationPad(object: MapObjectData) {
  if (object.kind === "group") return undefined;
  if (object.kind === "marker") {
    const margin = object.markerType === "spawn-point" || object.markerType === "objective" ? 9 : 4;
    return { w: 0, d: 0, margin };
  }
  const { w, d } = footprint(object.assetId!, object.rotation[1]);
  return AUTHORED_STRUCTURE_PROFILES[object.assetId!] ? { w, d, margin: 2 }
    : { w: 0, d: 0, margin: Math.hypot(w, d) + 1 };
}

export function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

type Recipe = CustomMapData["generation"];

export function settlementStyle(recipe: Recipe) {
  const style = recipe?.settings.settlement;
  if (!recipe || !style) return "classic";
  return style === "auto" ? (["village", "urban", "military"] as const)[hashSeed(recipe.seed) % 3] : style;
}

// Bend only the inner part of the flanks so spawn screens and supply stops
// always retain their original clearance. Both halves share the same bends.
function laneZ(half: number, recipe: Recipe, lane: number, x: number): number {
  const style = settlementStyle(recipe);
  const base = lane * half * 0.24;
  if (!lane || style === "classic" || style === "urban") return base;
  const t = Math.abs(x) / (half * 0.32);
  if (t >= 1) return base;
  const phase = hashSeed(recipe!.seed + lane) / 2 ** 32 * Math.PI * 2;
  const bend = style === "village" ? 0.075 : 0.035;
  return base + lane * half * bend * Math.sin(Math.PI * t) ** 2 * (0.7 + 0.3 * Math.sin(8 * t + phase));
}

export const BRIDGE_ASSET = "field-bridge";
export const riverCenter = (half: number) => -0.625 * half;
export const bridgeOffset = (half: number) => 0.43 * half;

export function streets(half: number, recipe?: Recipe): Box[] {
  if (recipe?.settings.organic) return geography(half, recipe, hashSeed(recipe.seed)).roads;
  const style = settlementStyle(recipe);
  const roads: Box[] = [];
  for (const side of [-1, 0, 1]) {
    roads.push({ x: side * half * 0.43, z: 0, w: 2.5, d: half * 0.37 });
    if (side && style === "urban") {
      roads.push({ x: side * half * 0.2, z: 0, w: 2.5, d: half * 0.36 });
    }
    if (side && style === "military") {
      // Service roads join the rear of each compound to the spawn street.
      roads.push({ x: side * half * 0.315, z: -half * 0.36, w: half * 0.115, d: 2.5 });
      roads.push({ x: side * half * 0.2, z: -half * 0.3, w: 2.5, d: half * 0.06 });
    }
    const segments = side && (style === "village" || style === "military") ? 48 : 1;
    const step = half * 0.92 / segments;
    for (let i = 0; i < segments; i++) {
      const x = (i + 0.5 - segments / 2) * step;
      const a = laneZ(half, recipe, side, x - step / 2);
      const b = laneZ(half, recipe, side, x + step / 2);
      roads.push({ x, z: (a + b) / 2, w: step / 2, d: 2.5 + Math.abs(a - b) / 2 });
    }
  }
  if (recipe?.settings.river) {
    for (const side of [-1, 0, 1]) {
      roads.push({ x: side * bridgeOffset(half), z: -0.6 * half, w: 2.5, d: 0.24 * half });
    }
    roads.push({ x: 0, z: -0.84 * half, w: bridgeOffset(half) + 2.5, d: 2.5 });
  }
  return roads;
}

// Rasterize once into standard editable terrain weights, including on flat maps.
export function paintRoads(map: CustomMapData, half: number, override?: PaintSettings): void {
  const style = settlementStyle(map.generation);
  const naturalOnly = !map.generation?.settings.organic && style === "classic" && !map.generation?.settings.river;
  const options = override ?? map.generation?.settings.paint;
  if (options?.painting === "off" || (naturalOnly && !map.terrain && !options)) return;
  const terrain = map.terrain ?? createFlatMapTerrain(
    { originX: -half, originZ: -half, width: 2 * half, depth: 2 * half },
    { resolutionX: 97, resolutionZ: 97 });
  const roads = naturalOnly ? [] : streets(half, map.generation);
  const phase = hashSeed(map.generation?.seed ?? "") / 2 ** 32 * Math.PI * 2;
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  const submerged = terrain.heights.map((height, i) => {
    const body = findWaterBodyAtPoint(map.waterBodies ?? [], terrain.originX + i % terrain.resolutionX * terrain.width / (terrain.resolutionX - 1),
      terrain.originZ + Math.floor(i / terrain.resolutionX) * terrain.depth / (terrain.resolutionZ - 1));
    return !!body && height < body.surfaceY;
  });
  const step = terrain.width / (terrain.resolutionX - 1);
  const stepZ = terrain.depth / (terrain.resolutionZ - 1);
  const painter = options && biomePainter(options, hashSeed(map.generation?.seed ?? map.id), terrain, submerged, step);
  const lots = painter ? map.objects.flatMap(object => {
    if (!object.assetId || object.assetId === BRIDGE_ASSET || !AUTHORED_STRUCTURE_PROFILES[object.assetId]) return [];
    return [{ x: object.position[0], z: object.position[2], ...footprint(object.assetId, object.rotation[1]) }];
  }) : [];
  const shoulder = Math.max(1.2, step * 0.7);
  // Rasterize only the bounds of each sampled curve segment, including
  // its soft shoulder. Avoid a full network scan at every terrain vertex.
  const distances = new Float64Array(terrain.heights.length).fill(Infinity);
  for (const road of roads) {
    const col = (road.x - terrain.originX) / step;
    const row = (road.z - terrain.originZ) / stepZ;
    const dw = (road.w + shoulder) / step, dd = (road.d + shoulder) / stepZ;
    for (let j = Math.max(0, Math.ceil(row-dd)); j <= Math.min(row+dd, terrain.resolutionZ-1); j++) {
      for (let k = Math.max(0, Math.ceil(col-dw)); k <= Math.min(col+dw, terrain.resolutionX-1); k++) {
        const i = j * terrain.resolutionX + k;
        const dx = (k-col)*step, dz = (j-row)*stepZ;
        const distance = map.generation?.settings.organic ? Math.hypot(dx,dz)-road.w
          : Math.max(Math.abs(dx)-road.w, Math.abs(dz)-road.d);
        distances[i] = Math.min(distances[i], distance);
      }
    }
  }
  const weights: number[] = [];
  for (let i = 0; i < terrain.heights.length; i++) {
    const x = terrain.originX + i % terrain.resolutionX * step;
    const z = terrain.originZ + Math.floor(i / terrain.resolutionX) * stepZ;
    const coverage = Math.round(255 * clamp(0.5 - distances[i] / (2 * shoulder)));
    const n = terrain.resolutionX;
    let slope = 0, shore = 0;
    for (const delta of [-n, n, -1, 1]) {
      const j = i + delta;
      if (j < 0 || j >= terrain.heights.length || (Math.abs(delta) === 1 && Math.floor(i / n) !== Math.floor(j / n))) continue;
      slope = Math.max(slope, Math.abs(terrain.heights[i] - terrain.heights[j]) / (Math.abs(delta) === 1 ? step : stepZ));
      if (submerged[i] !== submerged[j]) shore = 1;
    }
    // Allocate from the remaining weight so rounding never changes the total.
    const paving = Math.round(coverage * (style === "urban" ? 0.85 : style === "military" ? 0.45 : 0));
    if (painter) {
      let wear = 0;
      for (const lot of lots) {
        const edge = Math.max(Math.abs(x - lot.x) - lot.w, Math.abs(z - lot.z) - lot.d);
        wear = Math.max(wear, clamp(1 - edge / Math.max(3, step)));
      }
      const blend = painter.paint(i, x, z, slope, coverage, paving, wear);
      for (const material of MAP_TERRAIN_MATERIALS) weights.push(blend[material]);
      continue;
    }
    const sand = Math.round((255 - coverage) * (shore ? 0.92 : submerged[i] ? 0.6 : 0));
    const stone = Math.round((255 - coverage - sand) * clamp((slope - 0.14) / 0.32));
    const soil = 255 - coverage - sand - stone;
    const patch = Math.sin(Math.abs(x) / 13 + phase) * Math.cos(z / 17 - phase);
    const dirt = Math.round(soil * clamp(0.12 + patch * 0.42 + slope * 0.5));
    const blend = { grass: soil - dirt, dirt: coverage - paving + dirt, rock: paving + stone, sand, snow: 0 };
    for (const material of MAP_TERRAIN_MATERIALS) weights.push(blend[material]);
  }
  map.terrain = { ...terrain, materialWeights: weights, ...(painter && { appearance: painter.appearance }) };
}

export function planSites(settings: ProceduralMapSettings, half: number, random: () => number,
  buildings: readonly AssetCatalogEntry[], props: readonly AssetCatalogEntry[],
  buildingCount: number, coverCount: number, recipe: Recipe): Site[] {
  const style = settlementStyle(recipe);
  const balanced = settings.teamLayout === "balanced";
  const training = settings.mode === "training-range";
  const base = settings.mode === "base-destruction";
  const sx = half * 0.43, sz = half * 0.12;
  const organic = recipe?.settings.organic ? geography(half, recipe, hashSeed(recipe.seed)) : undefined;
  const routes = streets(half, recipe);
  const blocked: Box[] = [...routes, { x: 0, z: 0, w: 6, d: 6 }];
  if (training) blocked.push({ x: 0, z: 0.34 * half, w: 6, d: 6 });
  else for (const sign of [-1, 1]) blocked.push({ x: sign * sx, z: sz, w: 6, d: 6 });
  const result: Site[] = [];
  const place = (site: Site, pair = balanced) => {
    const batch = [site];
    if (pair) batch.push({ ...site, x: -site.x, yaw: -site.yaw || 0, mirror: true,
      team: site.team === 1 ? 2 : site.team === 2 ? 1 : undefined });
    const gap = site.asset && AUTHORED_STRUCTURE_PROFILES[site.asset.id] ? 2 : 0.65;
    const fieldBuilding = site.asset && FIELD_BUILDINGS.has(site.asset.id);
    for (const candidate of batch) {
      if (organic && organic.bridges.some(b => overlaps(candidate, { ...b, w: 4, d: 13 }))) return false;
      if (organic && organic.wet) {
        for (const dx of [-candidate.w, 0, candidate.w]) for (const dz of [-candidate.d, 0, candidate.d]) {
          if ((sampleMapTerrainHeight(organic.terrain, candidate.x + dx, candidate.z + dz) ?? -1) < 0) return false;
        }
      }
      if (Math.abs(candidate.x) + candidate.w > half * (fieldBuilding ? 0.62 : 0.53) ||
          Math.abs(candidate.z) + candidate.d > half * (candidate.marker ? 0.96 : fieldBuilding ? 0.42 : 0.45) ||
          blocked.some(b => overlaps(candidate, b)) || result.some(b => overlaps(candidate, b, gap))) return false;
    }
    if (pair && overlaps(batch[0], batch[1], gap)) return false;
    result.push(...batch);
    return true;
  };
  const structure = (asset: AssetCatalogEntry, x: number, z: number, yaw: number): Site => ({
    ...footprint(asset.id, yaw), asset, x, z, yaw,
    team: base && FIELD_BUILDINGS.has(asset.id) ? (x < 0 ? 1 : 2) : undefined,
  });

  // Resupply off the travel lanes, outside the capture circle. Both teams
  // have a medical and an ammunition stop even in low-density games.
  for (const [marker, z] of [["ammo-crate", -sz], ["medical-crate", -0.24 * half - 5]] as const) {
    const across = !organic && settings.river && marker === "ammo-crate";
    if (!place({ marker, x: across ? -half * 0.28 : -sx + 7, z: across ? -half * 0.91 : z, yaw: 0, w: 1.5, d: 1.5 }, true)) {
      let placed = false;
      if (organic) for (let i = 0; i < 160 && !placed; i++) {
        const road = routes[Math.floor(random() * routes.length)];
        if (Math.abs(road.z) > half * 0.39) continue;
        placed = place({ marker, x: -Math.abs(road.x), z: road.z + (i % 2 ? 6 : -6), yaw: 0, w: 1.5, d: 1.5 }, true);
      }
      if (!placed) throw new Error("No safe location for " + marker);
    }
  }
  const outpost = base ? (buildings.find(b => b.id === "relay-outpost") ?? buildings.find(b => b.id === "field-outpost")) : undefined;
  if (!training && outpost) {
    // Screen the direct spawn-to-spawn sightline, leaving two exits.
    let placed = place(structure(outpost, -sx + 11, sz, 0), true);
    if (organic) for (let i = 0; i < 96 && !placed; i++) {
      const angle = i * 2.4;
      const radius = 11 + i / 12;
      placed = place(structure(outpost, -sx + radius * Math.cos(angle), sz + radius * Math.sin(angle), 0), true);
    }
    if (!placed) throw new Error("Spawn screen has insufficient clearance.");
  }

  // Give the largest prefabs first choice of the lots. The remaining density
  // budget goes to ordinary buildings, so each field prefab appears once per side at most.
  const fieldBuildings = buildings.filter(asset => FIELD_BUILDINGS.has(asset.id))
    .map(asset => ({ asset, ...footprint(asset.id, 0) }))
    .sort((a, b) => b.w * b.d - a.w * a.d)
    .slice(0, base ? Math.max(0, (settings.teamBuildingCount ?? 2) - 1) : 999);
  const ordinaryBuildings = buildings.filter(asset => !FIELD_BUILDINGS.has(asset.id));
  for (const { asset } of fieldBuildings) {
    let placed = false;
    for (let attempt = 0; attempt < 500 && !placed; attempt++) {
      const side = balanced || random() < 0.5 ? -1 : 1;
      const road = organic && attempt < 160 ? routes[Math.floor(random() * routes.length)] : undefined;
      const x = road ? side * Math.abs(road.x) : side * half * (0.08 + random() * 0.54);
      const z = road ? road.z + (attempt % 2 ? 1 : -1) * (8 + random()*7) : half * (random() * 0.84 - 0.42);
      const yaw = Math.floor(random() * 4) * Math.PI / 2;
      placed = place(structure(asset, x, z, yaw), base || balanced);
    }
    // A narrow frontage between two curves can be missed by random attempts.
    if (!placed && organic) {
      for (let x = 4; x < half * 0.62 && !placed; x++) {
        for (let z = -Math.floor(half * 0.42); z <= half * 0.42 && !placed; z++) {
          placed = place(structure(asset, -x, z, 0), base || balanced) ||
            place(structure(asset, -x, z, Math.PI / 2), base || balanced);
        }
      }
    }
    if (!placed) throw new Error("No clear building lot for " + asset.name + ". Increase map size.");
  }

  // Street-facing blocks, with consecutive lots clustered along a frontage.
  const extra = buildingCount > 0 ? (style === "urban" ? 8 : style === "military" ? 6 : style === "village" ? 4 : 0) : 0;
  const goal = Math.min(24, Math.max(0, buildingCount) + extra);
  const rows = [-0.36, -0.12, 0.12, 0.36];
  const start = Math.floor(random() * rows.length);
  for (let block = 0; ordinaryBuildings.length > 0 && block < 48 && result.length - 4 < goal; block++) {
    const row = rows[(start + block) % rows.length];
    const side = balanced || (settings.teamLayout === "semi-random" ? block % 2 === 0 : random() < 0.5) ? -1 : 1;
    let x = half * (0.09 + random() * 0.15);
    let z = half * row + (random() - 0.5) * 2;
    if (style === "urban") {
      x = half * (block % 3 ? 0.31 : 0.1);
      z = half * row;
    } else if (style === "military" && block < 24) {
      x = half * (0.26 + random() * 0.08);
      z = half * (block % 2 ? -0.12 : 0.36);
    }
    if (organic) {
      const frontage = routes[Math.floor(random() * routes.length)];
      x = Math.abs(frontage.x);
      z = frontage.z + (block % 2 ? -1 : 1) * (7 + random() * 6);
    }
    const yaw = row < 0 ? Math.PI : 0;
    for (let lot = 0; lot < 3 && result.length - 4 < goal; lot++) {
      const asset = ordinaryBuildings[Math.floor(random() * ordinaryBuildings.length)];
      // Village lots fan out around a common anchor. Compounds turn their
      // second wing inward, while urban buildings follow a straight frontage.
      const village = style === "village";
      const turn = village ? Math.floor(random() * 4) * Math.PI / 2 :
        style === "military" && lot === 1 ? side * Math.PI / 2 : yaw;
      const chosen = outpost && ((village && random() < 0.8) || (style === "military" && lot > 0)) ? outpost : asset;
      const site = structure(chosen, side * x, z + (village ? (random() - 0.5) * half * 0.1 : 0), turn);
      place(site);
      if (style === "military" && lot === 0) x -= 2 * site.w + 3;
      else x += 2 * site.w + (style === "urban" ? 2.2 : 3 + random() * 3);
    }
  }
  if (base && (![1, 2].every(team => result.some(s => s.team === team)))) {
    throw new Error("No clear building lots for both bases. Increase map size.");
  }

  // Stagger cover along the edges of the three lanes. Start near the
  // objective, then fill alternate approaches. Keep explosives away from spawns.
  const wood = props.find(p => p.id === "barrel-wooden");
  const explosive = props.find(p => p.id === "barrel-explosive");
  const limit = Math.min(coverCount, 160);
  const initial = result.length;
  const clusters = result.filter(site => site.asset && (!balanced || site.x < 0));
  // Every generated building cluster gets nearby storage and hazard cover before
  // the remaining barrel budget is distributed along the lanes.
  const placeBarrelPackage = (anchor: Site): void => {
    if (!wood && !explosive) return;
    const side = anchor.x < 0 ? -1 : 1;
    const placements: Site[] = [];
    if (explosive) placements.push({ ...footprint(explosive.id, 0), asset: explosive, yaw: 0,
      x: anchor.x + side * (anchor.w + 1.4), z: anchor.z + anchor.d + 1.2 });
    if (wood) {
      placements.push({ ...footprint(wood.id, 0), asset: wood, yaw: 0,
        x: anchor.x - side * (anchor.w + 1.1), z: anchor.z + anchor.d + 1.2 });
      placements.push({ ...footprint(wood.id, 0), asset: wood, yaw: 0,
        x: anchor.x - side * (anchor.w + 1.1), z: anchor.z + anchor.d + 2.7 });
    }
    for (const placement of placements) {
      if (result.length - initial >= limit) return;
      place(placement, balanced);
    }
  };
  for (const anchor of clusters.slice(0, Math.min(4, clusters.length))) placeBarrelPackage(anchor);
  for (let i = 0; i < limit * 12 && result.length - initial < limit; i++) {
    const sign = balanced || i % 2 === 0 ? -1 : 1;
    let x = sign * (i < 2 ? 8 + random() * 2 : 6 + random() * (sx - 10));
    const lane = [0, -1, 1][i % 3];
    let z = laneZ(half, recipe, lane, x) + (i % 2 ? -1 : 1) * (3.6 + random() * 1.4);
    if (organic) {
      const edge = routes[Math.floor(random() * routes.length)];
      x = sign * Math.abs(edge.x);
      z = edge.z + (i % 2 ? 1 : -1) * (edge.d + 1 + random() * 2);
    }
    const nearBuilding = style !== "classic" && i % 3 === 2 && clusters.length > 0;
    if (nearBuilding) {
      const anchor = clusters[Math.floor(random() * clusters.length)];
      x = anchor.x + (random() * 2 - 1) * anchor.w;
      z = anchor.z + (random() < 0.5 ? -1 : 1) * (anchor.d + 1.5 + random() * 2);
    }
    const hazardous = !nearBuilding && i > 3 && i % 5 === 0 && Math.abs(x) < sx - 16;
    const asset = hazardous ? explosive ?? wood : wood;
    if (!asset) continue;
    const site = { ...footprint(asset.id, 0), x, z, asset, yaw: 0 };
    if (place(site) && asset === wood && result.length - initial < limit) {
      if (style === "classic") place({ ...site, x: x + sign * 1.6 });
      else if (random() < 0.6) place({ ...site, x: x + sign * (1.6 + random()), z: z + random() - 0.5 });
    }
  }
  return result;
}

/** Check the final sampled ground along every reserved street, including
 * both edges. A blocked or flooded lane invalidates the entire layout. */
export function verifyStreets(map: CustomMapData, half: number): void {
  const roads = streets(half, map.generation);
  const occupied: Box[] = [];
  const obstacles: Box[] = [];
  const plan = map.generation?.settings.organic ? geography(half, map.generation, hashSeed(map.generation.seed)) : undefined;
  const river = !plan && map.generation?.settings.river;
  const bridges = map.objects.filter(object => object.assetId === BRIDGE_ASSET);
  if (plan && (bridges.length !== plan.bridges.length || plan.bridges.some(({x,z}) =>
    !bridges.some(b => b.position[0] === x && b.position[2] === z && b.position[1] === 0 &&
      b.rotation.every(v => v === 0) && b.scale.every(v => v === 1)) ||
    !map.terrain || (sampleMapTerrainHeight(map.terrain,x,z) ?? 0) > -3.8 ||
    [-12,12].some(dz => Math.abs(sampleMapTerrainHeight(map.terrain!,x,z+dz) ?? Infinity) > 0.01)))) {
    throw new Error("Missing bridge or damaged bank at a required crossing.");
  }
  if (river && (bridges.length !== 2 || ![-1, 1].every(side => bridges.some(bridge =>
    bridge.position[0] === side * bridgeOffset(half) && bridge.position[1] === 0 &&
    bridge.position[2] === riverCenter(half) && bridge.rotation.every(v => v === 0) &&
    bridge.scale.every(v => v === 1))))) throw new Error("Missing or displaced river bridge.");
  for (const object of map.objects) {
    if (object.kind === "group") continue;
    const [x, , z] = object.position;
    if ((river || plan) && object.assetId === BRIDGE_ASSET) continue;
    const spawn = object.markerType === "spawn-point";
    const objective = object.markerType === "objective";
    const radius = spawn || objective ? 6 : 1.5;
    const box = { x, z, ...(object.assetId ? footprint(object.assetId, object.rotation[1]) : { w: radius, d: radius }) };
    if (occupied.some(other => overlaps(box, other)) ||
        Math.abs(x) + box.w >= half || Math.abs(z) + box.d >= half ||
        (!spawn && !objective && !(plan && object.kind === "marker") && roads.some(road => overlaps(road, box)))) {
      throw new Error("Generated placement obstructs another site or street: " + object.id);
    }
    // Check the whole lot and a walkable apron around every building,
    // including the interior between the original corner samples.
    const apron = object.assetId && AUTHORED_STRUCTURE_PROFILES[object.assetId] ? 1 : 0;
    const w = box.w + apron, d = box.d + apron;
    for (let ix = 0; ix <= Math.ceil(2 * w); ix++) {
      for (let iz = 0; iz <= Math.ceil(2 * d); iz++) {
        const px = x - w + Math.min(ix, 2 * w), pz = z - d + Math.min(iz, 2 * d);
        const water = findWaterBodyAtPoint(map.waterBodies ?? [], px, pz);
        if (water && water.surfaceY >= 0) throw new Error("Flooded site at " + object.id);
        if (object.position[1] !== 0 || (map.terrain && sampleMapTerrainHeight(map.terrain, px, pz) !== 0)) {
          throw new Error("Uneven foundation at " + object.id);
        }
      }
    }
    occupied.push(box);
    if (object.assetId) obstacles.push(box);
  }
  for (const road of roads) {
    const horizontal = road.w > road.d;
    const length = Math.max(road.w, road.d);
    const width = Math.min(road.w, road.d);
    for (const offset of [-width, 0, width]) {
      for (let i = 0; i <= Math.ceil(length * 2); i++) {
        const along = Math.min(length, i - length);
        const x = road.x + (horizontal ? along : offset);
        const z = road.z + (horizontal ? offset : along);
        const height = map.terrain && sampleMapTerrainHeight(map.terrain, x, z);
        if (plan?.bridges.some(b => Math.abs(x-b.x) <= 3 && Math.abs(z-b.z) < 12)) continue;
        if (river && Math.abs(z - riverCenter(half)) < 12) {
          if (Math.abs(Math.abs(x) - bridgeOffset(half)) <= 2.5 + 1e-6) continue;
          if (Math.abs(x) <= 2.5 && height !== undefined && height >= -2.25) continue;
        }
        const water = findWaterBodyAtPoint(map.waterBodies ?? [], x, z);
        if (water && water.surfaceY >= 0) throw new Error("Flooded street. Try another seed.");
        if (map.terrain && height !== 0) {
          throw new Error("Generated street lost its level approach at " + [x,z,height].join(", "));
        }
      }
    }
  }
  verifyAccess(map, half, obstacles);
}

// Flood the main settlement on a metre grid. The river crossings and the
// remote resupply road have separate deck and approach checks above.
function verifyAccess(map: CustomMapData, half: number, obstacles: Box[]): void {
  const radius = Math.ceil(half * (map.generation?.settings.organic ? 0.93 : 0.7));
  const width = 2 * radius + 1;
  const index = (x: number, z: number) => (z + radius) * width + x + radius;
  const levels = new Float32Array(width * width).fill(NaN);
  const seen = new Uint8Array(levels.length);
  const queue = new Int32Array(levels.length);
  const organic = map.generation?.settings.organic;
  const maxZ = Math.floor(half * (organic ? 0.91 : 0.49));
  const decks = map.objects.filter(o => o.assetId === BRIDGE_ASSET);
  for (let z = -maxZ; z <= maxZ; z++) {
    for (let x = 1 - radius; x < radius; x++) {
      const height = map.terrain ? sampleMapTerrainHeight(map.terrain, x, z) : 0;
      if (height === undefined) continue;
      const water = findWaterBodyAtPoint(map.waterBodies ?? [], x, z);
      if (organic && decks.some(b => Math.abs(b.position[0]-x) <= 2 && Math.abs(b.position[2]-z) <= 12)) levels[index(x,z)] = 0;
      else if (!water || height > water.surfaceY) levels[index(x, z)] = height;
    }
  }
  for (const box of obstacles) {
    for (let z = Math.ceil(box.z - box.d - 0.4); z <= box.z + box.d + 0.4; z++) {
      for (let x = Math.ceil(box.x - box.w - 0.4); x <= box.x + box.w + 0.4; x++) {
        levels[index(x, z)] = NaN;
      }
    }
  }
  const center = index(0, 0);
  queue[0] = center;
  seen[center] = 1;
  const offsets = [-1, 1, -width, width];
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const current = queue[head];
    for (const offset of offsets) {
      const next = current + offset;
      if (!seen[next] && Math.abs(levels[next] - levels[current]) <= 0.55) {
        seen[next] = 1;
        queue[tail++] = next;
      }
    }
  }
  if (organic) for (const deck of decks) {
    if (!seen[index(Math.round(deck.position[0]), Math.round(deck.position[2]))]) throw new Error("Unreachable bridge.");
  }
  for (const object of map.objects) {
    const [x, , z] = object.position;
    if ((organic && object.kind === "marker") || object.markerType === "spawn-point" || object.markerType === "objective") {
      if (!seen[index(Math.round(x), Math.round(z))]) throw new Error("Unreachable " + object.markerType + ": " + object.id);
    } else if (object.assetId && object.assetId !== BRIDGE_ASSET && AUTHORED_STRUCTURE_PROFILES[object.assetId]) {
      const { w, d } = footprint(object.assetId, object.rotation[1]);
      if (![1, -1].some(sign => seen[index(Math.round(x + sign * (w + 1)), Math.round(z))] ||
          seen[index(Math.round(x), Math.round(z + sign * (d + 1)))])) {
        throw new Error("No accessible approach to " + object.id);
      }
    }
  }
}
