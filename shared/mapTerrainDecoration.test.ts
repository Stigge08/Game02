import { describe, expect, it } from "vitest";
import { createFlatMapTerrain, type MapTerrainData } from "./mapTerrain.js";
import { generateMapTerrainDecorations, grassConcealment } from "./mapTerrainDecoration.js";

function paintedTerrain(materialId: MapTerrainData["materialId"]): MapTerrainData {
  const flat = createFlatMapTerrain({ originX: -40, originZ: -40, width: 80, depth: 80 },
    { resolutionX: 33, resolutionZ: 33, materialId });
  return flat;
}

describe("deterministic terrain decoration layout", () => {
  it("uses the same dense tropical cover for rendering and crouched bot concealment", () => {
    const terrain = { ...paintedTerrain("grass"),
      appearance: { biome:"tropical", seed:42, variation:50, beach:"auto" } as const };
    const plants = generateMapTerrainDecorations(terrain);
    expect(plants.some(p=>p.kind==="palm")).toBe(true);
    const hidden = grassConcealment({formatVersion:1,id:"test",name:"Test",mode:"training-range",
      terrain,entities:[],bounds:{minX:-40,maxX:40,minZ:-40,maxZ:40}});
    const patch = plants.find(p=>p.kind==="tall" && hidden({...p,crouching:true},10,1.6));
    expect(patch).toBeDefined();
    const target = {...patch!,crouching:true};
    expect(hidden(target,3,1.6)).toBe(false);
    expect(hidden(target,10,8)).toBe(false);
    expect(hidden({...target,crouching:false},10,1.6)).toBe(false);
    expect(grassConcealment()(target,10,1.6)).toBe(false);
  });
  it("repeats the same placement layout for identical terrain data", () => {
    const terrain = paintedTerrain("grass");
    expect(generateMapTerrainDecorations(terrain)).toEqual(generateMapTerrainDecorations(terrain));
  });

  it("changes placement when terrain content changes", () => {
    const grass = paintedTerrain("grass");
    const dirt = paintedTerrain("dirt");
    expect(generateMapTerrainDecorations(grass)).not.toEqual(generateMapTerrainDecorations(dirt));
  });

  it("scatters vegetation on grass but not on sand or snow", () => {
    const grass = generateMapTerrainDecorations(paintedTerrain("grass"));
    const sand = generateMapTerrainDecorations(paintedTerrain("sand"));
    const snow = generateMapTerrainDecorations(paintedTerrain("snow"));
    expect(grass.some((item) => item.kind === "grass")).toBe(true);
    expect(grass.some((item) => item.kind === "bush")).toBe(true);
    expect(sand.some((item) => item.kind === "grass" || item.kind === "bush")).toBe(false);
    expect(snow.some((item) => item.kind === "grass" || item.kind === "bush")).toBe(false);
  });

  it("keeps all instances inside the terrain and away from authored exclusions", () => {
    const terrain = paintedTerrain("grass");
    const exclusions = [{ x: 0, z: 0, radius: 12 }];
    const instances = generateMapTerrainDecorations(terrain, exclusions);
    expect(instances.length).toBeGreaterThan(0);
    for (const item of instances) {
      expect(item.x).toBeGreaterThan(terrain.originX);
      expect(item.x).toBeLessThan(terrain.originX + terrain.width);
      expect(item.z).toBeGreaterThan(terrain.originZ);
      expect(item.z).toBeLessThan(terrain.originZ + terrain.depth);
      expect(Math.hypot(item.x, item.z)).toBeGreaterThanOrEqual(12 + (item.kind === "bush" ? 1.6 : item.kind === "rock" ? 1 : 0.55));
    }
  });

  it("rejects decoration on steep slopes", () => {
    const flat = createFlatMapTerrain({ originX: -40, originZ: -40, width: 80, depth: 80 },
      { resolutionX: 33, resolutionZ: 33, materialId: "grass" });
    const steep = { ...flat, heights: flat.heights.map((_height, index) => (index % 33) * 5) };
    expect(generateMapTerrainDecorations(steep)).toEqual([]);
  });

  it("uses rocks on rock terrain without scattering grass or bushes", () => {
    const instances = generateMapTerrainDecorations(paintedTerrain("rock"));
    expect(instances.some((item) => item.kind === "rock")).toBe(true);
    expect(instances.some((item) => item.kind === "grass" || item.kind === "bush")).toBe(false);
  });
});

it("creates repeatable biome forests with dry ground, clearings and no desert trees", () => {
  const appearance = { biome: "alpine", variation: 50, beach: "auto", seed: 70 } as const;
  const land = { ...paintedTerrain("grass"), appearance };
  const trees = generateMapTerrainDecorations(land).filter(i => i.kind === "pine");
  expect(trees.length).toBeGreaterThan(0);
  expect(trees).toEqual(generateMapTerrainDecorations(land).filter(i => i.kind === "pine"));
  expect(generateMapTerrainDecorations({ ...land, appearance: { ...appearance, biome: "jungle" } })
    .some(i => i.kind === "broadleaf")).toBe(true);
  expect(generateMapTerrainDecorations({ ...land, appearance: { ...appearance, biome: "desert" } })
    .some(i => i.kind === "broadleaf" || i.kind === "pine")).toBe(false);
  expect(generateMapTerrainDecorations(land, [], [{ id: "lake", kind: "lake", surfaceY: 2, waves: [],
    polygon: [[-40,-40],[40,-40],[40,40],[-40,40]] }])).toHaveLength(0);
});

it("places reeds on low banks and wildflowers in grass, respecting water and clearances", () => {
  const lake = { id: "lake", kind: "lake", surfaceY: .1, waves: [],
    polygon: [[-40,-40],[0,-40],[0,40],[-40,40]] } as const;
  const items = generateMapTerrainDecorations(paintedTerrain("grass"), [{x: 0, z: 0, radius: 5}], [lake]);
  const reeds = items.filter(item => item.kind === "reed");
  expect(reeds.length).toBeGreaterThan(0);
  expect(reeds.every(i => i.x > 0 && i.x <= 2 && Math.hypot(i.x, i.z) > 5)).toBe(true);
  expect(items.some(i => i.kind === "flower" && i.x > 2)).toBe(true);
  expect(generateMapTerrainDecorations(paintedTerrain("grass"), [], [{...lake, surfaceY: -.2}])
    .some(i => i.kind === "reed")).toBe(false);
});
