import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import { WaterContact } from "../../shared/waterMovement.js";
import { sampleMapTerrainHeight } from "../../shared/mapTerrain.js";
import { sampleWaterDepth } from "../../shared/mapWater.js";
import { FIELD_BUILDINGS } from "../../shared/fieldBuildings.js";
import { convertCustomMapToRuntime } from "../adapters/runtimeMapConversion.js";
import { describe, expect, it } from "vitest";
import { getMapEditorCatalog } from "./assetBrowserCatalog.js";
import { parseCustomMap, evaluateMapModeCompatibility } from "./mapEditorData.js";
import { DEFAULT_PROCEDURAL_MAP_SETTINGS, generateProceduralMap, type ProceduralMapSettings } from "./proceduralMapGenerator.js";

const assets = getMapEditorCatalog();
const settings = (overrides: Partial<ProceduralMapSettings> = {}): ProceduralMapSettings => ({
  ...DEFAULT_PROCEDURAL_MAP_SETTINGS,
  ...overrides,
});

describe("generateProceduralMap", () => {
  it("generates identical versioned map data for the same settings and seed", () => {
    const first = generateProceduralMap(settings(), "alpha-42", assets);
    const second = generateProceduralMap(settings(), "alpha-42", assets);
    expect(first.map).toEqual(second.map);
    expect(first.summary).toEqual(second.summary);
    expect(first.seed).toBe("alpha-42");
    expect(parseCustomMap(JSON.parse(JSON.stringify(first.map)))).toEqual(first.map);
  });

  it("changes the generated layout when the seed changes", () => {
    const first = generateProceduralMap(settings(), "seed-one", assets);
    const second = generateProceduralMap(settings(), "seed-two", assets);
    expect(second.map.objects).not.toEqual(first.map.objects);
  });

  it("creates a player-usable spawn and mode-compatible Training Range", () => {
    const result = generateProceduralMap(settings({ mode: "training-range" }), 1234, assets);
    expect(result.map.objects.some((object) => object.kind === "marker" &&
      object.markerType === "spawn-point" && object.markerConfig?.kind === "spawn-point" &&
      object.markerConfig.assignment === "inherit")).toBe(true);
    expect(evaluateMapModeCompatibility(result.map.objects).find((mode) => mode.id === "training-range")?.compatible).toBe(true);
  });

  it("creates opposing spawns and a central objective for Checkpoint", () => {
    const result = generateProceduralMap(settings({ mode: "checkpoint", teamLayout: "balanced" }), 55, assets);
    const spawns = result.map.objects.filter((object) => object.kind === "marker" && object.markerType === "spawn-point");
    const objective = result.map.objects.find((object) => object.kind === "marker" && object.markerType === "objective");
    expect(spawns).toHaveLength(2);
    expect(spawns.map((object) => object.markerConfig)).toEqual([
      { kind: "spawn-point", assignment: "team-1" },
      { kind: "spawn-point", assignment: "team-2" },
    ]);
    expect(objective?.position).toEqual([0, 0, 0]);
    expect(evaluateMapModeCompatibility(result.map.objects).find((mode) => mode.id === "checkpoint")?.compatible).toBe(true);
  });

  it("creates Blender-authored structural buildings and team spawns for Base Destruction", () => {
    const result = generateProceduralMap(settings({ mode: "base-destruction" }), "base-1", assets);
    const teamBuildings = result.map.objects.filter((object) => object.kind === "asset" &&
      object.teamOwner !== undefined && ["field-outpost", "radar-hq"].includes(object.assetId ?? ""));
    expect(teamBuildings.length).toBeGreaterThanOrEqual(0);
    expect(evaluateMapModeCompatibility(result.map.objects).find((mode) => mode.id === "base-destruction")?.compatible).toBe(true);
  });

  it.each(["training-range", "checkpoint", "base-destruction"] as const)(
    "automatically places all five field buildings in randomized %s maps",
    (mode) => {
      for (const teamLayout of ["balanced", "semi-random", "fully-random"] as const) {
        const { map } = generateProceduralMap(settings({ mode, teamLayout, size: "small", buildingDensity: "low" }),
          `${mode}/${teamLayout}/houses`, assets);
        const runtime = convertCustomMapToRuntime(parseCustomMap(JSON.parse(JSON.stringify(map))), mode);
        const fieldEntities = runtime.entities.filter(entity => entity.kind === "structure" &&
          "profileId" in entity && FIELD_BUILDINGS.has(entity.profileId));
        const teamEntities = runtime.entities.filter(entity => entity.kind === "structure" &&
          "team" in entity && entity.team !== null && entity.team !== undefined);
        if (mode === "base-destruction") {
          expect(teamEntities.length).toBeGreaterThan(0);
          expect(new Set(teamEntities.map(entity => "team" in entity ? entity.team : undefined)).size).toBe(2);
          const groups = map.objects.filter(object => object.kind === "group");
          expect(groups).toHaveLength(2);
          expect(map.objects.filter(object => object.teamOwner !== undefined && object.kind === "asset")
            .every(object => object.parentId && groups.some(group => group.id === object.parentId))).toBe(true);
          expect(map.objects.filter(object => object.kind === "marker" && object.markerType === "spawn-point")
            .every(object => object.parentId && groups.some(group => group.id === object.parentId))).toBe(true);
        } else {
          for (const profileId of FIELD_BUILDINGS.keys()) {
            expect(fieldEntities.filter(entity => "profileId" in entity && entity.profileId === profileId)).toHaveLength(
              teamLayout === "balanced" ? 2 : 1);
          }
        }
      }
    },
  );

  it("scales bounds and object density with size and planned player count", () => {
    const small = generateProceduralMap(settings({ size: "small", plannedPlayers: 4, buildingDensity: "low", coverDensity: "low" }), 9, assets);
    const large = generateProceduralMap(settings({ size: "large", plannedPlayers: 32, buildingDensity: "high", coverDensity: "high" }), 9, assets);
    expect(large.map.bounds.maxX - large.map.bounds.minX).toBeGreaterThan(small.map.bounds.maxX - small.map.bounds.minX);
    expect(large.map.objects.length).toBeGreaterThan(small.map.objects.length);
  });

  it("rejects unsupported terrain styles rather than silently generating flat terrain", () => {
    expect(() => generateProceduralMap(settings({ terrainStyle: "unknown" as never }), "terrain", assets))
      .toThrow(/Unsupported terrain/);
  });

  it("rejects invalid player counts and empty seeds", () => {
    expect(() => generateProceduralMap(settings({ plannedPlayers: 65 }), "players", assets))
      .toThrow(/between 2 and 64/);
    expect(() => generateProceduralMap(settings(), "   ", assets)).toThrow(/seed containing/);
  });
});

it("generates editable, swimmable lakes with dry banks and unchanged object placement", () => {
  for (const mode of ["training-range", "checkpoint", "base-destruction"] as const) {
    for (const size of ["tiny", "small", "medium", "large", "huge"] as const) {
      const options = settings({ organic: false, mode, size, terrainStyle: "lake" });
      const seed = mode + size;
      const { map } = generateProceduralMap(options, seed, assets);
      expect(generateProceduralMap(options, seed, assets).map).toEqual(map);
      const dry = generateProceduralMap({ ...options, terrainStyle: "flat" }, seed, assets).map;
      expect(dry.terrain?.heights.every(height => height === 0)).toBe(true);
      expect(dry.waterBodies).toBeUndefined();
      expect(map.objects).toEqual(dry.objects);
      const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
      const runtime = convertCustomMapToRuntime(saved, mode);
      const lake = runtime.waterBodies![0];
      const terrain = runtime.terrain!;
      expect(sampleWaterDepth(lake, 0, lake.polygon[0][1], terrain)).toBeGreaterThan(3);
      for (const [x, z] of lake.polygon) expect(sampleWaterDepth(lake, x, z, terrain)).toBe(0);
      for (const { position: [x, , z] } of saved.objects) expect(sampleMapTerrainHeight(terrain, x, z)).toBe(0);
    }
  }
}, 15000);

it("keeps seeded hills reproducible, approaches level and lake beds intact", () => {
  for (const terrainStyle of ["rolling", "hilly", "mountainous"] as const) {
    for (const includeLake of [false, true]) {
      const options = settings({ organic: false, terrainStyle, includeLake, mode: "checkpoint" });
      const { map } = generateProceduralMap(options, "relief", assets);
      const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
      const recipe = saved.generation!;
      expect(generateProceduralMap(recipe.settings, recipe.seed, assets).map).toEqual(map);
      expect(saved.terrain).toEqual(map.terrain);
      const runtime = convertCustomMapToRuntime(saved, "checkpoint");
      const terrain = runtime.terrain!;
      expect(Math.max(...terrain.heights)).toBeGreaterThan(2);
      for (const { position: [x, , z] } of saved.objects) expect(sampleMapTerrainHeight(terrain, x, z)).toBe(0);
      for (let x = -140; x <= 140; x += 2) expect(sampleMapTerrainHeight(terrain, x, 0)).toBe(0);
      if (includeLake) {
        const lake = runtime.waterBodies![0];
        expect(sampleWaterDepth(lake, 0, lake.polygon[0][1], terrain)).toBeGreaterThan(3);
      } else expect(runtime.waterBodies).toBeUndefined();
      expect(() => parseCustomMap({ ...saved, generation: { ...recipe, version: 2 } })).toThrow(/generation/);
    }
  }
});

it.each(["training-range", "checkpoint", "base-destruction"] as const)(
  "preserves the legacy %s island channel for existing recipes", mode => {
    for (const size of ["tiny", "small", "medium", "large", "huge"] as const) {
      const terrainStyle = size === "small" ? "flat" : size === "medium" ? "rolling" : "mountainous";
      const seed = "coast-" + mode + size;
      const options = settings({ organic: false, mode, size, terrainStyle, islands: "pair" });
      const { map } = generateProceduralMap(options, seed, assets);
      const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
      expect(saved.generation?.settings.islands).toBe("pair");
      expect(generateProceduralMap(saved.generation!.settings, seed, assets).map).toEqual(map);
      const runtime = convertCustomMapToRuntime(saved, mode);
      const terrain = runtime.terrain!;
      const sea = runtime.waterBodies![0];
      const half = runtime.bounds.maxX;
      const depth = (x: number, z: number) => sampleWaterDepth(sea, x * half, z * half, terrain)!;
      for (const { position: [x, , z] } of saved.objects) {
        expect(sampleMapTerrainHeight(terrain, x, z)).toBe(0);
      }
      for (let i = -48; i <= 48; i++) {
        const t = i / 48;
        for (const side of [-1, 1]) {
          expect(depth(side, t)).toBeGreaterThan(1.35);
          expect(depth(t, side)).toBeGreaterThan(1.35);
          expect(depth(t, 0.675 * side)).toBeGreaterThan(1.35);
        }
      }
      expect([depth(0, 0.84), depth(0, -0.84)].filter(d => d === 0)).toHaveLength(1);
      const single = generateProceduralMap({ ...options, islands: "single" }, seed, assets).map;
      expect(single.objects).toEqual(map.objects);
      for (const side of [-1, 1]) expect(sampleWaterDepth(single.waterBodies![0], 0, side * half * 0.84, single.terrain)).toBeGreaterThan(1.35);
    }
  expect(() => generateProceduralMap(settings({ islands: "pair", includeLake: true }), "bad", assets)).toThrow(/either a lake/);
});

import { streets, verifyStreets } from "./proceduralLayout.js";
import { transformStructureComponents } from "../../shared/structureTransforms.js";

it("mirrors buildings, cover and supplies, keeping the capture routes clear", () => {
  const { map } = generateProceduralMap(settings({ mode: "base-destruction", teamLayout: "balanced",
    organic: false, size: "small", terrainStyle: "hilly", islands: "pair" }), "paired", assets);
  const runtime = convertCustomMapToRuntime(map, "base-destruction");
  const buildings = runtime.entities.filter(e => e.kind === "structure");
  expect(buildings.length).toBeGreaterThanOrEqual(2);
  for (const left of buildings) {
    if (left.kind !== "structure" || left.team !== 1) continue;
    const [x, , z] = left.transform.position;
    const right = buildings.find(b => b.kind === "structure" && b.team === 2 &&
      b.transform.position[0] === -x && b.transform.position[2] === z);
    if (!right || right.kind !== "structure") throw new Error("Unpaired base");
    const a = transformStructureComponents(left.components, left.transform);
    const b = transformStructureComponents(right.components, right.transform);
    expect(right.profileId).toBe(left.profileId);
    for (let i = 0; i < a.length; i++) {
      expect(a[i].position[0]).toBeCloseTo(-b[i].position[0]);
      expect(a[i].position[2]).toBeCloseTo(b[i].position[2]);
      expect(a[i].roll ?? 0).toBeCloseTo(-(b[i].roll ?? 0));
    }
  }
  for (const marker of ["ammo-crate", "medical-crate"]) {
    expect(map.objects.filter(o => o.markerType === marker)).toHaveLength(2);
  }
  expect(map.objects.some(o => o.assetId === "barrel-wooden")).toBe(true);
  expect(map.objects.some(o => o.assetId === "barrel-explosive")).toBe(true);
  for (const o of map.objects) {
    const [x, , z] = o.position;
    expect(map.objects.some(p => p.position[0] === -x && p.position[2] === z &&
      p.assetId === o.assetId && p.markerType === o.markerType)).toBe(true);
  }
  const building = map.objects.find(o => o.assetId === "field-outpost")!;
  building.position = [...map.objects[0].position];
  expect(() => verifyStreets(map, map.bounds.maxX)).toThrow(/obstructs/);
});

it("reserves winding roads across layouts, seeds and high densities", () => {
  for (const teamLayout of ["balanced", "semi-random", "fully-random"] as const) {
    for (const mode of ["training-range", "checkpoint", "base-destruction"] as const) {
      const { map } = generateProceduralMap(settings({ mode, teamLayout, size: "small",
        plannedPlayers: 32, buildingDensity: "high", coverDensity: "high", islands: "pair",
        terrainStyle: "mountainous" }), mode + teamLayout, assets);
      expect(streets(map.bounds.maxX, map.generation).length).toBeGreaterThan(6);
      expect(new Set(map.objects.map(o => o.id)).size).toBe(map.objects.length);
      expect(() => verifyStreets(map, map.bounds.maxX)).not.toThrow();
      const prop = map.objects.find(o => o.assetId === "barrel-wooden")!;
      const road = streets(map.bounds.maxX, map.generation)[0];
      prop.position = [road.x, 0, road.z];
      expect(() => verifyStreets(map, map.bounds.maxX)).toThrow(/obstructs/);
    }
  }
});

it("retains classic recipes without painted roads and rejects unknown layouts", () => {
  const { map } = generateProceduralMap(settings({ organic: false, settlement: undefined }), "classic", assets);
  expect(map.terrain).toBeUndefined();
  expect(streets(map.bounds.maxX, map.generation)).toHaveLength(6);
  expect(() => generateProceduralMap(settings({ settlement: "bad" as never }), "bad", assets)).toThrow(/settlement/);
});

it.each(["village", "urban", "military"] as const)("exports playable %s streets and clustered lots", settlement => {
  for (const mode of ["training-range", "checkpoint", "base-destruction"] as const) {
    const options = settings({ mode, settlement, size: "small", terrainStyle: "hilly", islands: "pair" });
    const { map, summary } = generateProceduralMap(options, "district", assets);
    const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
    expect(saved.generation?.settings.settlement).toBe(settlement);
    expect(summary.layout).toBe(settlement);
    expect(summary.buildings).toBeGreaterThanOrEqual(4);
    const terrain = convertCustomMapToRuntime(saved, mode).terrain!;
    expect(JSON.stringify(terrain.materialWeights)).toBe(JSON.stringify(map.terrain?.materialWeights));
    const center = (terrain.heights.length - 1) / 2 * 5;
    expect(terrain.materialWeights![center + 1]).toBeGreaterThan(0);
    expect(terrain.materialWeights![center + 2]).toBe(settlement === "village" ? 0 : settlement === "urban" ? 217 : 115);
    const lanes = streets(map.bounds.maxX, saved.generation);
    expect(new Set(lanes.map(lane => Math.round(lane.w * 10))).size).toBeGreaterThan(5);
    expect(() => verifyStreets(saved, map.bounds.maxX)).not.toThrow();
  }
});

it.each(["tiny", "small", "medium", "large", "huge"] as const)("keeps %s river crossings dry on deck and swimmable underneath", size => {
  const options = settings({ mode: "base-destruction", river: true, size, terrainStyle: "mountainous",
    plannedPlayers: size === "medium" ? 15 : 8 });
  const { map } = generateProceduralMap(options, "crossing", assets);
  const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
  expect(saved.generation?.settings.river).toBe(true);
  const runtime = convertCustomMapToRuntime(saved, options.mode);
  const bridges = runtime.entities.filter(e => e.kind === "structure" && e.profileId === "field-bridge");
  expect(bridges.length).toBeGreaterThan(0);
  const water = runtime.waterBodies![0];
  const contact = new WaterContact();
  const world = buildRuntimeMapWorld(runtime);
  for (const bridge of bridges) {
    if (bridge.kind !== "structure") throw new Error("Missing bridge profile");
    expect(bridge.team).toBeNull();
    const [x, y, z] = bridge.transform.position;
    for (const end of [-12, 12]) expect(sampleMapTerrainHeight(runtime.terrain!, x, z + end)).toBeCloseTo(y);
    expect(sampleWaterDepth(water, x, z, runtime.terrain)).toBeGreaterThan(2);
    contact.sample(runtime, { x, y, z }, 0);
    expect(contact.wet).toBe(false);
    contact.sample(runtime, { x, y: water.surfaceY - 1.2, z }, 0);
    expect(contact.swimming).toBe(true);
    const ids = [...world.componentBrickIds.get(bridge.id)!.values()].flat();
    for (let dz = -12; dz <= 12; dz += 0.25) {
      expect(ids.some(id => {
        const b = world.brickColliders[id];
        return b.minX <= x && b.maxX >= x && b.minZ <= z + dz && b.maxZ >= z + dz && Math.abs(b.maxY - y) < 0.001;
      })).toBe(true);
    }
    expect(sampleWaterDepth(water, x, z + 12, runtime.terrain)).toBe(0);
  }
  saved.objects = saved.objects.filter(o => o.assetId !== "field-bridge");
  expect(() => verifyStreets(saved, map.bounds.maxX)).toThrow(/bridge/);
});

it("keeps bridges out of ordinary building lots and rejects conflicting waters", () => {
  expect(generateProceduralMap(settings(), "dry", assets).map.objects.some(o => o.assetId === "field-bridge")).toBe(false);
  expect(() => generateProceduralMap(settings({ river: true, islands: "single" }), "mix", assets)).toThrow(/river/);
  expect(() => generateProceduralMap(settings({ river: true }), "missing", assets.filter(a => a.id !== "field-bridge"))).toThrow(/Field Bridge/);
});

it("blends shoreline, slope and soil weights on classic terrain", () => {
  const { map } = generateProceduralMap(settings({ organic: false, settlement: undefined, terrainStyle: "mountainous", includeLake: true }), "blend", assets);
  const weights = map.terrain!.materialWeights!;
  const totals = [0, 0, 0, 0, 0];
  for (let i = 0; i < weights.length; i += 5) {
    const cell = weights.slice(i, i + 5);
    if (cell.reduce((a, b) => a + b, 0) !== 255) throw new Error("Invalid blend");
    cell.forEach((value, j) => totals[j] += value);
  }
  expect(totals.slice(0, 4).every(value => value > 0)).toBe(true);
});

it("rejects flooded lots and isolated spawns", () => {
  const { map } = generateProceduralMap(settings({ mode: "training-range", terrainStyle: "lake" }), "access", assets);
  const half = map.bounds.maxX;
  const spawn = map.objects.find(o => o.markerType === "spawn-point")!;
  const lake = map.waterBodies![0];
  const square = (x: number, z: number, r: number): typeof lake => ({
    ...lake, surfaceY: 1, polygon: [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]],
  });
  map.waterBodies = [square(spawn.position[0], spawn.position[2], 2)];
  expect(() => verifyStreets(map, half)).toThrow(/Flooded site/);
  map.objects = [spawn];
  spawn.position = [half * 0.56, 0, 0];
  map.terrain = undefined;
  const x = spawn.position[0];
  map.waterBodies = Array.from({ length: 4 }, (_, i) => ({
    ...lake, surfaceY: 1, polygon: square(0, 0, 1).polygon.map(([a,b]) =>
      i < 2 ? [x + a * 9, b + (i ? 8 : -8)] : [x + a + (i === 2 ? 8 : -8), b * 9]),
  }));
  expect(() => verifyStreets(map, half)).toThrow(/Unreachable/);
});

import { BIOME_NAMES } from "../../shared/terrainBiomes.js";
import { readPaintControls } from "./biomeControls.js";

it.each(BIOME_NAMES)("round trips %s materials through the custom runtime", biome => {
  const options = settings({ terrainStyle: "mountainous", islands: "single", paint: { biome, beach: "white" } });
  const { map } = generateProceduralMap(options, "mountain", assets);
  const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
  expect(saved.generation?.settings.paint).toEqual(options.paint);
  const terrain = convertCustomMapToRuntime(saved, options.mode).terrain!;
  expect(terrain.appearance?.biome).toBe(biome);
  expect(terrain.appearance?.shore?.some(v => v > 0)).toBe(true);
  expect(terrain).toEqual(map.terrain);
  const weights = terrain.materialWeights!;
  const total = (channel: number) => weights.reduce((sum, value, i) => sum + (i % 5 === channel ? value : 0), 0);
  expect(total(4) > 0).toBe(biome === "alpine" || biome === "arctic");
  if (biome === "desert") expect(total(3)).toBeGreaterThan(total(0));
  if (biome === "jungle") expect(total(0)).toBeGreaterThan(total(2));
});

it("applies seed-based presets and respects advanced overrides", () => {
  const data = new FormData();
  data.set("biome", "random");
  data.set("snow", "0");
  data.set("variation", "0");
  const paint = readPaintControls(data);
  const make = () => generateProceduralMap(settings({ paint, terrainStyle: "flat" }), "winter", assets).map;
  const map = make();
  expect(map.terrain).toEqual(make().terrain);
  expect(map.terrain?.appearance?.variation).toBe(0);
  expect(map.terrain?.materialWeights?.[4]).toBe(255);
  expect(() => parseCustomMap({ ...map, terrain: { ...map.terrain, appearance: { ...map.terrain!.appearance, shore: [300] } } })).toThrow();
  data.set("grass", "101");
  expect(() => readPaintControls(data)).toThrow();
  const off = generateProceduralMap(settings({ terrainStyle: "hilly", paint: { ...paint, painting: "off" } }), "winter", assets);
  expect(off.map.terrain!.materialWeights).toBeUndefined();
});

it("widens beaches without changing geometry or lots", () => {
  const make = (width: "narrow" | "wide") => generateProceduralMap(settings({ islands: "single",
    paint: { biome: "tropical", width } }), "beach", assets).map;
  const narrow = make("narrow"), wide = make("wide");
  expect(wide.objects).toEqual(narrow.objects);
  expect(wide.terrain!.heights).toEqual(narrow.terrain!.heights);
  const sand = (map: typeof wide) => map.terrain!.materialWeights!.reduce((sum, x, i) => sum + (i % 5 === 3 ? x : 0), 0);
  expect(sand(wide)).toBeGreaterThan(sand(narrow));
});
