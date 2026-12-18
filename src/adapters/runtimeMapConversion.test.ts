import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createEmptyMap, createStructureGroupData, parseCustomMap, type MapObjectData } from "../presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "./runtimeMapConversion.js";
import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";

const spawn = (id: string, assignment: "inherit" | "team-1" | "team-2" = "team-1"): MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("editor to runtime map conversion", () => {
  it("converts spawn points, objective zones and supplies without engine types", () => {
    const map = createEmptyMap("Checkpoint conversion");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "objective", kind: "marker", name: "Central Capture Zone", markerType: "objective",
        markerConfig: { kind: "objective", radius: 8, occupancyHeight: 3 },
        position: [4, 0, 6], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "ammo", kind: "marker", name: "North Ammo Cache", markerType: "ammo-crate",
        markerConfig: { kind: "ammo-crate", variant: "upgraded" },
        position: [2, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "checkpoint");
    expect(runtime.entities.map((entity) => entity.kind)).toEqual(["spawn-point", "spawn-point", "objective", "supply"]);
    expect(runtime.entities[2]).toMatchObject({ kind: "objective", name: "Central Capture Zone" });
    expect(runtime.entities[3]).toMatchObject({
      kind: "supply", name: "North Ammo Cache", supplyType: "ammo", variant: "upgraded",
    });
  });

  it("keeps Training Range structure groups neutral regardless of editor team defaults", () => {
    const map = createEmptyMap("Neutral structure test");
    map.objects.push(
      spawn("range-spawn"),
      { id: "range-hq", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(1), teamOwner: 1,
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );

    const runtime = convertCustomMapToRuntime(map, "training-range");
    const structure = runtime.entities.find((entity) => entity.kind === "structure");
    const visual = runtime.entities.find((entity) => entity.id === "range-hq:visual");

    expect(structure).toMatchObject({ kind: "structure", team: null });
    expect(visual).toMatchObject({ kind: "asset", team: null });
  });

  it("keeps an authored HQ standing after a single brick is destroyed in Training Range", () => {
    const map = createEmptyMap("Single-hit structure test");
    map.objects.push(
      spawn("range-spawn"),
      { id: "range-hq", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(1),
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "training-range");
    const world = buildRuntimeMapWorld(runtime);
    const footing = world.bricks.find((brick) => brick.grounded && brick.kind !== "pane")!;

    const changes = world.integrity.applyDamages([{ index: footing.index, damage: footing.maxIntegrity }]);

    expect(changes.some(({ index, value }) => index === footing.index && value === 0)).toBe(true);
    expect(world.integrity.intactCount).toBeGreaterThan(world.bricks.length * 0.75);
  });

  it("converts team-owned structural groups and preserves upright yaw", () => {
    const map = createEmptyMap("Base conversion");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "building-one", kind: "structure-group", name: "Blue HQ", assetId: "radar-hq",
        structureGroup: { ...createStructureGroupData(1), attachments: [
          { id: "ammo-locker", kind: "ammo", position: [-2, 0, -1], rotation: [0, 0, 0], scale: [1, 1, 1] },
        ] }, teamOwner: 1,
        position: [3, 0, 4], rotation: [0, Math.PI / 2, 0], scale: [1, 1, 1] },
      { id: "building-two", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(2), teamOwner: 2,
        position: [-3, 0, -4], rotation: [0, Math.PI, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "base-destruction");
    const structures = runtime.entities.filter((entity) => entity.kind === "structure");
    expect(structures).toHaveLength(2);
    expect(structures[0]).toMatchObject({
      team: 1, name: "Blue HQ", visualEntityId: "building-one:visual",
      transform: { rotation: [0, Math.PI / 2, 0] },
    });
    expect(runtime.entities.find((entity) => entity.id === "building-one:visual"))
      .toMatchObject({ kind: "asset", assetId: "radar-hq", team: 1, rotationConstraint: "yaw" });
    expect(structures[0].kind === "structure" && structures[0].components.length).toBeGreaterThan(0);
    expect(runtime.entities.find((entity) => entity.id === "building-one:ammo-locker")).toMatchObject({
      kind: "supply", supplyType: "ammo", attachmentParentId: "building-one",
    });
  });

  it("converts Blender-authored building assets into visual and structural runtime entities", () => {
    const map = createEmptyMap("Blender authored structures");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "outpost-one", kind: "asset", name: "Watchtower", assetId: "field-outpost", teamOwner: 1,
        position: [12, 0, 0], rotation: [0, Math.PI / 2, 0], scale: [1, 1, 1] },
      { id: "hq-two", kind: "asset", assetId: "radar-hq", teamOwner: 2,
        position: [-12, 0, 0], rotation: [0, Math.PI, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "base-destruction");
    const outpostVisual = runtime.entities.find((entity) => entity.id === "outpost-one");
    const outpostStructure = runtime.entities.find((entity) => entity.id === "outpost-one:structure");
    expect(outpostVisual).toMatchObject({ kind: "asset", name: "Watchtower", assetId: "field-outpost" });
    expect(outpostStructure).toMatchObject({
      kind: "structure", name: "Watchtower", profileId: "field-outpost", team: 1, visualEntityId: "outpost-one",
      transform: { rotation: [0, Math.PI / 2, 0] },
    });
    expect(outpostStructure?.kind === "structure" ? outpostStructure.components.length : 0).toBeGreaterThan(0);
    expect(runtime.entities.find((entity) => entity.id === "hq-two:structure"))
      .toMatchObject({ kind: "structure", profileId: "radar-hq", team: 2 });
  });

  it("converts procedural test fixtures directly into structural runtime entities", () => {
    const map = createEmptyMap("Procedural destruction tests");
    map.objects.push(
      spawn("range-spawn"),
      { id: "test-wall", kind: "asset", assetId: "test-wall", position: [-5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "test-collapse", kind: "asset", assetId: "test-collapse-structure", position: [5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "training-range");
    const structures = runtime.entities.filter((entity) => entity.kind === "structure");
    expect(structures).toHaveLength(2);
    expect(structures[0]).toMatchObject({ id: "test-wall:structure", profileId: "test-wall", team: null });
    expect(structures[1]).toMatchObject({ id: "test-collapse:structure", profileId: "test-collapse-structure", team: null });
    expect(structures[0].kind === "structure" ? structures[0].components : []).toHaveLength(1);
    expect(structures[1].kind === "structure" ? structures[1].components.map(({ kind }) => kind) : []).toEqual(["wall", "wall", "roof"]);
    expect(runtime.entities.some((entity) => entity.kind === "asset")).toBe(false);
    const world = buildRuntimeMapWorld(runtime);
    expect(world.bricks.length).toBeGreaterThan(100);
    expect(world.bricks.some((brick) => brick.componentId === "test-collapse-roof")).toBe(true);
  });

  it("loads the checked-in Map Editor destruction test map through the real file contract", () => {
    const source = JSON.parse(readFileSync(
      new URL("../../tests/fixtures/destruction-test-map.game02map.json", import.meta.url), "utf8",
    ));
    const editorMap = parseCustomMap(source);
    expect(editorMap).toMatchObject({
      formatVersion: 6,
      id: "destruction-test-map",
      name: "Destruction Test Map",
      bounds: { mode: "manual", minX: -20, maxX: 20, minZ: -20, maxZ: 20, padding: 0 },
    });
    expect(editorMap.objects.map(({ kind, assetId, markerType }) => ({ kind, assetId, markerType }))).toEqual([
      { kind: "marker", assetId: undefined, markerType: "spawn-point" },
      { kind: "asset", assetId: "test-wall", markerType: undefined },
      { kind: "asset", assetId: "test-collapse-structure", markerType: undefined },
    ]);

    const runtime = convertCustomMapToRuntime(editorMap, "training-range");
    expect(runtime.entities.map((entity) => entity.kind)).toEqual(["spawn-point", "structure", "structure"]);
    expect(runtime.entities.find((entity) => entity.id === "test-wall:structure"))
      .toMatchObject({ kind: "structure", profileId: "test-wall", team: null });
    expect(runtime.entities.find((entity) => entity.id === "test-collapse:structure"))
      .toMatchObject({ kind: "structure", profileId: "test-collapse-structure", team: null });
    const world = buildRuntimeMapWorld(runtime);
    expect(world.bricks.some((brick) => brick.componentId === "test-wall-panel")).toBe(true);
    expect(world.bricks.some((brick) => brick.componentId === "test-collapse-roof")).toBe(true);
  });

  it("preserves organizational group hierarchy and inherited spawn ownership", () => {
    const map = createEmptyMap("Nested checkpoint");
    map.objects.push(
      { id: "team-one", kind: "group", name: "Team One", teamOwner: 1,
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { ...spawn("inherited-spawn", "inherit"), parentId: "team-one" },
      spawn("team-two-spawn", "team-2"),
      { id: "objective", kind: "marker", markerType: "objective",
        markerConfig: { kind: "objective", radius: 5, occupancyHeight: 2 },
        position: [0, 0, 5], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtime = convertCustomMapToRuntime(map, "checkpoint");
    expect(runtime.entities.find((entity) => entity.id === "team-one")).toMatchObject({
      kind: "group", name: "Team One", team: 1,
    });
    expect(runtime.entities.find((entity) => entity.id === "inherited-spawn")).toMatchObject({
      kind: "spawn-point", spawn: { assignment: "inherit", inheritedTeam: 1 },
    });
  });

  it("requires structural component data for both Base Destruction teams", () => {
    const map = createEmptyMap("Static building only");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "building-one", kind: "asset", assetId: "supply-locker", teamOwner: 1,
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "building-two", kind: "asset", assetId: "supply-locker", teamOwner: 2,
        position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    expect(() => convertCustomMapToRuntime(map, "base-destruction"))
      .toThrow(/Map is not ready for base-destruction/);
  });

  it("rejects a map whose selected mode requirements are incomplete", () => {
    const map = createEmptyMap();
    map.objects.push(spawn("spawn", "team-1"));
    expect(() => convertCustomMapToRuntime(map, "checkpoint")).toThrow(/Map is not ready for checkpoint/);
  });
});
