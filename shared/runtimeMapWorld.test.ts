import { describe, expect, it } from "vitest";
import { createStructureGroupData, createEmptyMap, type MapObjectData } from "../src/presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../src/adapters/runtimeMapConversion.js";
import { buildRuntimeMapWorld } from "./runtimeMapWorld.js";

const spawn = (id: string, assignment: "team-1" | "team-2"): MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("runtime map world construction", () => {
  it("builds isolated team-owned bricks and yaw-oriented colliders from structure transforms", () => {
    const map = createEmptyMap("Rotated runtime base");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "building-one", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(1), teamOwner: 1,
        position: [10, 0, 20], rotation: [0, Math.PI / 2, 0], scale: [1, 1, 1] },
      { id: "building-two", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(2), teamOwner: 2,
        position: [-10, 0, -20], rotation: [0, Math.PI, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "base-destruction");
    const world = buildRuntimeMapWorld(runtime);
    expect(world.bricks.length).toBeGreaterThan(0);
    expect(world.teamBrickIds[1].length).toBeGreaterThan(0);
    expect(world.teamBrickIds[2].length).toBeGreaterThan(0);
    expect(world.teamBrickIds[1].every((index) => world.teamByBrick[index] === 1)).toBe(true);
    expect(world.teamBrickIds[2].every((index) => world.teamByBrick[index] === 2)).toBe(true);
    const firstTeamBrick = world.bricks[world.teamBrickIds[1][0]];
    expect(firstTeamBrick.yaw).toBeCloseTo(Math.PI / 2);
    expect(world.brickColliders[firstTeamBrick.index].oriented?.qy).toBeCloseTo(Math.sin(Math.PI / 4));
    expect(world.spawnPoints).toHaveLength(2);
    expect(world.componentBrickIds.get("building-one")?.size).toBeGreaterThan(0);
    expect([...world.componentBrickIds.get("building-one")!.values()].every((indexes) => indexes.length > 0)).toBe(true);
  });

  it("keeps room integrity state independent", () => {
    const map = createEmptyMap("Independent runtime rooms");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "building-one", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(1), teamOwner: 1,
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "building-two", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(2), teamOwner: 2,
        position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "base-destruction");
    const a = buildRuntimeMapWorld(runtime);
    const b = buildRuntimeMapWorld(runtime);
    const index = a.teamBrickIds[1][0];
    a.integrity.applyDamages([{ index, damage: 10_000 }]);
    expect(a.integrity.isIntact(index)).toBe(false);
    expect(b.integrity.isIntact(index)).toBe(true);
  });

  it("derives scaled wooden and explosive barrel collision bodies from authored asset transforms", () => {
    const map = createEmptyMap("Barrel collision");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      { id: "wood", kind: "asset", assetId: "barrel-wooden", name: "Wood barrel",
        position: [2, 0, 3], rotation: [0, Math.PI / 2, 0], scale: [2, 1.5, 1] },
      { id: "explosive", kind: "asset", assetId: "barrel-explosive", name: "Explosive barrel",
        position: [-2, 1, -3], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const world = buildRuntimeMapWorld(convertCustomMapToRuntime(map, "training-range"));
    expect(world.barrels).toEqual([
      { id: "wood", kind: "wooden", position: [2, 0.75, 3], radius: 0.8, height: 1.5 },
      { id: "explosive", kind: "explosive", position: [-2, 1.5, -3], radius: 0.4, height: 1 },
    ]);
  });

  it("rejects malformed runtime map input before creating physics data", () => {
    const map = createEmptyMap("Bad map");
    map.objects.push(spawn("only-spawn", "team-1"));
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(() => buildRuntimeMapWorld({ ...runtime, bounds: { minX: 2, maxX: 1, minZ: -1, maxZ: 1 } }))
      .toThrow("Runtime map bounds are invalid.");
  });
});
