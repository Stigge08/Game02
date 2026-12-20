import { describe, expect, it } from "vitest";
import { createEmptyMap, createStructureGroupData, evaluateMapModeCompatibility, fieldLadderPlacementWarning, parseCustomMap, type MapObjectData } from "../presentation/mapEditorData.js";
import { convertCustomMapToRuntime, evaluateMapPlayability } from "./runtimeMapConversion.js";
import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import { FIELD_LADDER_ASSET_ID } from "../../shared/mapLadders.js";

const spawn = (id: string, assignment: "inherit" | "team-1" | "team-2" = "team-1"): MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("editor to runtime map conversion", () => {
  it("preserves authored terrain and entity elevations in the runtime definition", () => {
    const map = createEmptyMap("Terrain draft");
    map.objects.push(spawn("player"));
    map.terrain = {
      originX: -25, originZ: -25, width: 50, depth: 50,
      resolutionX: 2, resolutionZ: 2, heights: [0, 0, 0, 0], materialId: "grass",
    };
    map.terrain = { ...map.terrain!, heights: [2, 2, 2, 2] };
    map.objects[0].position = [0, 2, 0];
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(runtime.terrain).toEqual(map.terrain);
    expect(runtime.entities.find((entity) => entity.kind === "spawn-point"))
      .toMatchObject({ kind: "spawn-point", spawn: { position: { x: 0, y: 2, z: 0 } } });
    expect(evaluateMapPlayability(map).find((mode) => mode.id === "training-range"))
      .toMatchObject({ compatible: true, missingRequirements: [] });
  });

  it("preserves validated water bodies in the runtime map definition", () => {
    const map = createEmptyMap("Water draft");
    map.objects.push(spawn("player"));
    map.waterBodies = [{
      id: "lake-1", kind: "lake", surfaceY: 2,
      polygon: [[-8, -8], [8, -8], [8, 8], [-8, 8]],
      waves: [{ direction: [1, 0], amplitude: 0.25, wavelength: 12, speed: 1 }],
    }];
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(runtime.waterBodies).toEqual(map.waterBodies);
    expect(evaluateMapPlayability(map).find((mode) => mode.id === "training-range"))
      .toMatchObject({ compatible: true, missingRequirements: [] });
  });

  it("reports runtime blockers even when the map has the required markers", () => {
    const map = createEmptyMap("Offset draft");
    map.objects.push(spawn("player"));
    map.bounds = { ...map.bounds, mode: "manual", minX: 10_001, maxX: 10_051 };
    const [range] = evaluateMapPlayability(map);
    expect(range).toMatchObject({
      id: "training-range", compatible: false, missingRequirements: [expect.stringContaining("Use Playable Bounds")],
    });

    map.bounds.minX = -25;
    map.bounds.maxX = 25;
    expect(evaluateMapPlayability(map)).toEqual([
      expect.objectContaining({ id: "training-range", compatible: true, missingRequirements: [] }),
      expect.objectContaining({ id: "checkpoint", compatible: false, missingRequirements: expect.arrayContaining(["Checkpoint requires exactly one capture objective."]) }),
      expect.objectContaining({ id: "base-destruction", compatible: false, missingRequirements: expect.arrayContaining(["Assign at least one Blender-authored structural building to Team 1."]) }),
    ]);
  });

  it("shows a file error for every mode when the draft cannot be imported", () => {
    const map = createEmptyMap("Large draft");
    map.objects.push({ ...spawn("player"), name: "é".repeat(550_000) });
    expect(evaluateMapPlayability(map).map(({ compatible, missingRequirements }) => [compatible, missingRequirements[0]]))
      .toEqual(Array.from({ length: 3 }, () => [false, expect.stringContaining("Map file exceeds the configured size limit")]));
  });

  it("warns about a missing landing without disabling the ladder or counting it as a base", () => {
    const map = createEmptyMap("Standalone Field Ladder");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "ladder", kind: "asset", assetId: FIELD_LADDER_ASSET_ID, teamOwner: 1,
        position: [1, 0, 3], rotation: [0, Math.PI / 3, 0], scale: [1, 1, 1] },
    );
    const conversion = convertCustomMapToRuntime(map, "training-range");
    expect(conversion.entities.find(({ id }) => id === "ladder:structure"))
      .toMatchObject({ kind: "structure", visualEntityId: "ladder", team: null });
    const world = buildRuntimeMapWorld(conversion);
    expect(world.componentBrickIds.get("ladder:structure")?.get("rail-left")?.length).toBeGreaterThan(0);
    expect(world.ladders).toEqual([expect.objectContaining({ id: "ladder:structure", landingSupports: [] })]);
    expect(fieldLadderPlacementWarning(map.objects[2], map.objects, map.bounds)).toContain("No usable landing");
    expect(evaluateMapModeCompatibility(map.objects).find(({ id }) => id === "base-destruction")?.missingRequirements)
      .toContain("Assign at least one Blender-authored structural building to Team 1.");
    expect(() => convertCustomMapToRuntime(map, "base-destruction")).toThrow("Assign at least one Blender-authored structural building to Team 1.");
  });

  it("recognizes the Base03 canopy landing in both the editor and the imported world", () => {
    const map = createEmptyMap("Canopy ladder");
    const ladder: MapObjectData = { id: "ladder", kind: "asset", assetId: FIELD_LADDER_ASSET_ID,
      position: [18.5, 0, 16.5], rotation: [0, Math.PI / 2, 0], scale: [1, 1, 1] };
    map.objects.push(spawn("spawn"), ladder, { id: "outpost", kind: "asset", assetId: "field-outpost",
      position: [16, 0, 16], rotation: [0, 0, 0], scale: [1, 1, 1] });
    const world = buildRuntimeMapWorld(convertCustomMapToRuntime(map, "training-range"));
    expect(world.ladders[0].landingSupports?.length).toBeGreaterThan(0);
    expect(world.ladders[0].landingSupports?.every((index) => world.bricks[index].componentId === "side-canopy")).toBe(true);
    expect(fieldLadderPlacementWarning(ladder, map.objects, map.bounds)).toBe("");
  });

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

  it("does not count an explicitly neutral structure group toward a team's required building", () => {
    const map = createEmptyMap("Neutral structure group");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "building-one", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(1), teamOwner: 1,
        position: [3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "neutral", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(2), teamOwner: null,
        position: [-3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    expect(() => convertCustomMapToRuntime(map, "base-destruction"))
      .toThrow("Assign at least one Blender-authored structural building to Team 2.");
  });

  it("rejects a map whose selected mode requirements are incomplete", () => {
    const map = createEmptyMap();
    map.objects.push(spawn("spawn", "team-1"));
    expect(() => convertCustomMapToRuntime(map, "checkpoint")).toThrow(/Map is not ready for checkpoint/);
  });
});

it("round-trips optional map atmosphere and rejects unknown presets", () => {
  const draft = createEmptyMap("Clear weather");
  draft.objects.push(spawn("player", "inherit"));
  expect(convertCustomMapToRuntime(draft, "training-range").atmosphere).toBeUndefined();
  draft.atmosphere = "clear";
  const runtime = convertCustomMapToRuntime(parseCustomMap(JSON.parse(JSON.stringify(draft))), "training-range");
  expect(runtime.atmosphere).toBe("clear");
  expect(() => parseCustomMap({ ...draft, atmosphere: "constructor" })).toThrow(/atmosphere/);
});
