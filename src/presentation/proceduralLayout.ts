import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import { BARREL_RADIUS } from "../../shared/barrels.js";
import { sampleMapTerrainHeight } from "../../shared/mapTerrain.js";
import type { AssetCatalogEntry } from "./assetBrowserCatalog.js";
import type { ProceduralMapSettings } from "./generationSettings.js";
import type { CustomMapData, MapObjectData } from "./mapEditorData.js";

type Box = { x: number; z: number; w: number; d: number };
type Site = Box & { asset?: AssetCatalogEntry; yaw: number; mirror?: boolean; team?: 1 | 2;
  marker?: "ammo-crate" | "medical-crate" };
const overlaps = (a: Box, b: Box, gap = 0) =>
  Math.abs(a.x - b.x) < a.w + b.w + gap && Math.abs(a.z - b.z) < a.d + b.d + gap;

// Bound rotated components using their half diagonal, including sloping roofs.
// Every generated building uses a cardinal rotation.
function footprint(id: string, yaw: number) {
  const profile = AUTHORED_STRUCTURE_PROFILES[id];
  if (!profile) {
    if (id !== "barrel-wooden" && id !== "barrel-explosive") throw new Error("Missing footprint for " + id);
    return { w: BARREL_RADIUS, d: BARREL_RADIUS };
  }
  let w = 0, d = 0;
  for (const part of profile.components) {
    const radius = Math.hypot(...part.size) / 2;
    w = Math.max(w, Math.abs(part.position[0]) + radius);
    d = Math.max(d, Math.abs(part.position[2]) + radius);
  }
  return Math.abs(Math.sin(yaw)) > 0.5 ? { w: d, d: w } : { w, d };
}

export function padRadius(object: MapObjectData): number {
  if (object.kind === "marker") return object.markerType === "spawn-point" || object.markerType === "objective" ? 9 : 4;
  const { w, d } = footprint(object.assetId!, object.rotation[1]);
  return Math.hypot(w, d) + 1;
}

// A central avenue and two parallel flanks connect via the spawn streets and
// the central cross street. All lanes are reserved before any object is placed.
export function streets(half: number): Box[] {
  const roads: Box[] = [];
  for (const side of [-1, 0, 1]) {
    roads.push({ x: 0, z: side * half * 0.24, w: half * 0.46, d: 2.5 });
    roads.push({ x: side * half * 0.43, z: 0, w: 2.5, d: half * 0.37 });
  }
  return roads;
}

export function planSites(settings: ProceduralMapSettings, half: number, random: () => number,
  buildings: readonly AssetCatalogEntry[], props: readonly AssetCatalogEntry[],
  buildingCount: number, coverCount: number): Site[] {
  const balanced = settings.teamLayout === "balanced";
  const training = settings.mode === "training-range";
  const base = settings.mode === "base-destruction";
  const sx = half * 0.43, sz = half * 0.12;
  const blocked: Box[] = [...streets(half), { x: 0, z: 0, w: 6, d: 6 }];
  if (training) blocked.push({ x: 0, z: 0.34 * half, w: 6, d: 6 });
  else for (const sign of [-1, 1]) blocked.push({ x: sign * sx, z: sz, w: 6, d: 6 });
  const result: Site[] = [];
  const place = (site: Site, pair = balanced) => {
    const batch = [site];
    if (pair) batch.push({ ...site, x: -site.x, yaw: -site.yaw || 0, mirror: true,
      team: site.team === 1 ? 2 : site.team === 2 ? 1 : undefined });
    const gap = site.asset && AUTHORED_STRUCTURE_PROFILES[site.asset.id] ? 2 : 0.65;
    for (const candidate of batch) {
      if (Math.abs(candidate.x) + candidate.w > half * 0.53 ||
          Math.abs(candidate.z) + candidate.d > half * 0.45 ||
          blocked.some(b => overlaps(candidate, b)) || result.some(b => overlaps(candidate, b, gap))) return false;
    }
    if (pair && overlaps(batch[0], batch[1], gap)) return false;
    result.push(...batch);
    return true;
  };
  const structure = (asset: AssetCatalogEntry, x: number, z: number, yaw: number): Site => ({
    ...footprint(asset.id, yaw), asset, x, z, yaw, team: base ? (x < 0 ? 1 : 2) : undefined,
  });

  // Resupply off the travel lanes, outside the capture circle. Both teams
  // have a medical and an ammunition stop even in low-density games.
  for (const [marker, z] of [["ammo-crate", -sz], ["medical-crate", -0.24 * half - 5]] as const) {
    if (!place({ marker, x: -sx + 7, z, yaw: 0, w: 1.5, d: 1.5 }, true)) {
      throw new Error("No safe location for " + marker);
    }
  }
  const outpost = buildings.find(b => b.id === "field-outpost");
  if (!training && outpost) {
    // Screen the direct spawn-to-spawn sightline, leaving two exits.
    if (!place(structure(outpost, -sx + 11, sz, 0), true)) throw new Error("Spawn screen has insufficient clearance.");
  }

  // Street-facing blocks, with consecutive lots clustered along a frontage.
  const goal = Math.min(24, Math.max(4, buildingCount));
  const rows = [-0.36, -0.12, 0.12, 0.36];
  const start = Math.floor(random() * rows.length);
  for (let block = 0; block < 48 && result.length - 4 < goal; block++) {
    const row = rows[(start + block) % rows.length];
    const side = balanced || (settings.teamLayout === "semi-random" ? block % 2 === 0 : random() < 0.5) ? -1 : 1;
    let x = half * (0.09 + random() * 0.15);
    const z = half * row + (random() - 0.5) * 2;
    const yaw = row < 0 ? Math.PI : 0;
    for (let lot = 0; lot < 3 && result.length - 4 < goal; lot++) {
      const asset = buildings[Math.floor(random() * buildings.length)];
      const site = structure(asset, side * x, z, yaw);
      place(site);
      x += 2 * site.w + 3 + random() * 3;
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
  for (let i = 0; i < limit * 12 && result.length - initial < limit; i++) {
    const sign = balanced || i % 2 === 0 ? -1 : 1;
    const x = sign * (i < 2 ? 8 + random() * 2 : 6 + random() * (sx - 10));
    const lane = [0, -1, 1][i % 3];
    const z = lane * half * 0.24 + (i % 2 ? -1 : 1) * (3.6 + random() * 1.4);
    const hazardous = i > 3 && i % 5 === 0 && Math.abs(x) < sx - 16;
    const asset = hazardous ? explosive ?? wood : wood;
    if (!asset) continue;
    const site = { ...footprint(asset.id, 0), x, z, asset, yaw: 0 };
    if (place(site) && asset === wood && result.length - initial < limit) {
      place({ ...site, x: x + sign * 1.6 });
    }
  }
  return result;
}

/** Check the final sampled ground along every reserved street, including
 * both edges. A blocked or flooded lane invalidates the entire layout. */
export function verifyStreets(map: CustomMapData, half: number): void {
  const roads = streets(half);
  const occupied: Box[] = [];
  for (const object of map.objects) {
    const [x, , z] = object.position;
    const spawn = object.markerType === "spawn-point";
    const objective = object.markerType === "objective";
    const radius = spawn || objective ? 6 : 1.5;
    const box = { x, z, ...(object.assetId ? footprint(object.assetId, object.rotation[1]) : { w: radius, d: radius }) };
    if (occupied.some(other => overlaps(box, other)) ||
        Math.abs(x) + box.w >= half || Math.abs(z) + box.d >= half ||
        (!spawn && !objective && roads.some(road => overlaps(road, box)))) {
      throw new Error("Generated placement obstructs another site or street: " + object.id);
    }
    if (map.terrain) {
      for (const dx of [-box.w, 0, box.w]) for (const dz of [-box.d, 0, box.d]) {
        if (sampleMapTerrainHeight(map.terrain, x + dx, z + dz) !== 0) {
          throw new Error("Uneven foundation at " + object.id);
        }
      }
    }
    occupied.push(box);
  }
  for (const road of roads) {
    const horizontal = road.w > road.d;
    const length = Math.max(road.w, road.d);
    for (const offset of [-2, 0, 2]) {
      for (let i = 0; i <= Math.ceil(length * 2); i++) {
        const along = Math.min(length, i - length);
        const x = road.x + (horizontal ? along : offset);
        const z = road.z + (horizontal ? offset : along);
        if (map.terrain && sampleMapTerrainHeight(map.terrain, x, z) !== 0) {
          throw new Error("Generated street lost its level approach. Try another seed.");
        }
      }
    }
  }
}
