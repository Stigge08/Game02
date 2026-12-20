import { readFileSync } from "node:fs";
import { parseCustomMap, type CustomMapData } from "../../src/presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";

export const STAGES = [5, 10, 20, 30, 40, 50] as const;
export type Stage = { bots: number; buildings: number };

export function stages(maxBots: number, maxBuildings: number, counts: readonly number[] = STAGES): Stage[] {
  const result: Stage[] = [];
  for (const count of [...counts, Math.max(maxBots, maxBuildings)].sort((a, b) => a - b)) {
    const next = { bots: Math.min(count, maxBots), buildings: Math.min(count, maxBuildings) };
    if (!result.some(s => s.bots === next.bots && s.buildings === next.buildings)) result.push(next);
  }
  return result;
}

export function benchmarkMap(buildings: number, seed: number): CustomMapData {
  // Derive a transient test fixture from the existing Map Editor export.
  // Never publish a generated benchmark map to the official map catalog.
  const source = parseCustomMap(JSON.parse(readFileSync(
    new URL("../../tests/fixtures/destruction-test-map.game02map.json", import.meta.url), "utf8")));
  const assets = ["courtyard-house", "orchard-farmhouse", "relay-outpost", "garrison-barracks", "signal-hq"];
  const spawn = source.objects.find(object => object.markerType === "spawn-point")!;
  const map: CustomMapData = {
    ...source, id: `benchmark-${seed}-${buildings}`, name: `Benchmark ${buildings} buildings`,
    bounds: { mode: "manual", minX: -190, maxX: 190, minZ: -190, maxZ: 190, padding: 0 },
    objects: [{ ...spawn, position: [0, 0, 22] }],
  };
  for (let i = 0; i < buildings; i++) {
    // A clear central lane for opposing bots; closest lots are populated first.
    const side = i % 2 === 0 ? -1 : 1;
    const slot = Math.floor(i / 2);
    const row = Math.floor(slot / 4);
    const column = slot % 4;
    const z = row === 0 ? 0 : (row % 2 ? 1 : -1) * Math.ceil(row / 2) * 42;
    const assetId = assets[(i + ((seed % assets.length) + assets.length) % assets.length) % assets.length];
    map.objects.push({
      id: `building-${i}`, kind: "asset", assetId, name: assetId,
      position: [side * (27 + column * 37), 0, z],
      rotation: [0, (i + seed) % 4 * Math.PI / 2, 0], scale: [1, 1, 1],
    });
  }
  const parsed = parseCustomMap(map);
  convertCustomMapToRuntime(parsed, "training-range");
  return parsed;
}

export function botSpawn(index: number) {
  // Alternate teams on either side of the centre, with distinct positions.
  const slot = Math.floor(index / 2);
  return { x: (slot % 5 - 2) * 2.5, y: 0, z: (index % 2 === 0 ? 1 : -1) * (8 + Math.floor(slot / 5) * 3) };
}

export function percentile(values: readonly number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}

export type Workload = Stage & { destruction: boolean; rigs: boolean };

export function diagnosticStages(maxBots: number, maxBuildings: number): Workload[] {
  const cases: Workload[] = [];
  function add(stage: Stage, destruction = false, rigs = true) {
    if (!cases.some(c => c.bots === stage.bots && c.buildings === stage.buildings &&
      c.destruction === destruction && c.rigs === rigs)) cases.push({ ...stage, destruction, rigs });
  }
  for (const stage of [...stages(5, maxBuildings), ...stages(maxBots, 5)]) add(stage);
  const peak = { bots: maxBots, buildings: maxBuildings };
  for (const destruction of [false, true]) {
    for (const rigs of [true, false]) add(peak, destruction, rigs);
  }
  return cases;
}


type Schedule = { maxBots: number; maxBuildings: number; diagnostic: boolean; full: boolean;
  rigs: boolean; destruction: boolean; seconds?: number };

export function benchmarkSchedule(options: Schedule) {
  const { maxBots, maxBuildings, diagnostic, full, rigs, destruction, seconds } = options;
  const workloads = diagnostic ? diagnosticStages(maxBots, maxBuildings)
    : stages(maxBots, maxBuildings, full ? STAGES : [10, 30, 50])
        .map(stage => ({ ...stage, rigs, destruction }));
  return {
    smokeSeconds: Math.min(5, seconds ?? 5),
    workloads: workloads.map(stage => ({
      ...stage,
      seconds: seconds ?? (diagnostic || full || Math.max(stage.bots, stage.buildings) > 30 ? 30 : 20),
    })),
  };
}
