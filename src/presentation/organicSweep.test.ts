import { expect, it } from "vitest";
import type { MapTerrainData } from "../../shared/mapTerrain.js";
import { getMapEditorCatalog } from "./assetBrowserCatalog.js";
import { DEFAULT_PROCEDURAL_MAP_SETTINGS, generateProceduralMap } from "./proceduralMapGenerator.js";
import { BRIDGE_ASSET, streets } from "./proceduralLayout.js";
import { parseCustomMap } from "./mapEditorData.js";
import { convertCustomMapToRuntime } from "../adapters/runtimeMapConversion.js";

const assets = getMapEditorCatalog();
function countLandmasses(terrain: MapTerrainData, sea: number) {
  const dry = terrain.heights.map(y => y > sea);
  const width = terrain.resolutionX;
  let count = 0;
  for (let i = 0; i < dry.length; i++) {
    if (!dry[i]) continue;
    const queue = [i];
    dry[i] = false;
    for (let j = 0; j < queue.length; j++) {
      const current = queue[j];
      for (const next of [current-width, current+width, current-1, current+1]) {
        if (!dry[next] || Math.abs(current % width - next % width) > 1) continue;
        dry[next] = false;
        queue.push(next);
      }
    }
    if (queue.length >= 8) count++;
  }
  return count;
}

it("varies landmasses, road lengths and required crossings across sizes and modes", () => {
  const counts = new Set<number>(), crossings = new Set<number>(), lengths = new Set<number>();
  for (let i = 0; i < 60; i++) {
    const size = (["tiny","small","medium","large","huge"] as const)[i % 5];
    const mode = (["training-range","checkpoint","base-destruction"] as const)[i % 3];
    const options = { ...DEFAULT_PROCEDURAL_MAP_SETTINGS, mode, size, terrainStyle: "mountainous" as const,
      ...(i % 2 ? { river: true } : { islands: "pair" as const }) };
    const { map } = generateProceduralMap(options, "survey" + i, assets);
    const bridges = map.objects.filter(o => o.assetId === BRIDGE_ASSET);
    if (options.river) {
      expect(bridges.length).toBeGreaterThan(0);
      crossings.add(bridges.length);
    } else {
      counts.add(countLandmasses(map.terrain!, map.waterBodies![0].surfaceY));
    }
    lengths.add(streets(map.bounds.maxX, map.generation).length);
  }
  expect(counts.size).toBeGreaterThan(2);
  expect(crossings.size).toBeGreaterThan(1);
  expect(lengths.size).toBeGreaterThan(30);
}, 60000);

it("replays the same coast and routes after export without modifying the saved map", () => {
  const options = { ...DEFAULT_PROCEDURAL_MAP_SETTINGS, islands: "pair" as const, terrainStyle: "hilly" as const };
  const map = generateProceduralMap(options, "tidal", assets).map;
  const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
  const recipe = saved.generation!;
  expect(generateProceduralMap(recipe.settings, recipe.seed, assets).map).toEqual(saved);
  expect(streets(saved.bounds.maxX, recipe)).toEqual(streets(map.bounds.maxX, map.generation));
  expect(convertCustomMapToRuntime(saved, options.mode).terrain).toEqual(map.terrain);
});
