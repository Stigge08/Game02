import { describe, expect, it } from "vitest";
import { ASSET_CATALOG } from "./assetBrowserCatalog";
import { createEmptyMap, createStructureGroupData, defaultMarkerConfig, evaluateMapModeCompatibility, parseCustomMap, requiresYawOnlyRotation, resolveMapObjectTeam, type GameplayMarkerType, type MapObjectData } from "./mapEditorData";

const marker = (id: string, markerType: GameplayMarkerType, markerConfig?: MapObjectData["markerConfig"]): MapObjectData => ({
  id, kind: "marker", markerType, ...(markerConfig ? { markerConfig } : {}), position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});
const spawn = (id: string, assignment: "inherit" | "team-1" | "team-2" | "bot" = "inherit"): MapObjectData =>
  marker(id, "spawn-point", assignment === "bot"
    ? { kind: "spawn-point", assignment: "bot", botTeam: 1, classId: "assault" }
    : { kind: "spawn-point", assignment });

describe("custom map file data", () => {
  it("creates a versioned empty map", () => {
    const map = createEmptyMap("Test layout");
    expect(map.name).toBe("Test layout");
    expect(map.formatVersion).toBe(7);
    expect(map.objects).toEqual([]);
    expect(map.bounds).toEqual({ mode: "auto", minX: -25, maxX: 25, minZ: -25, maxZ: 25, padding: 20 });
    expect(map.id).toBeTruthy();
  });

  it("migrates version 1 maps and supplies default marker configuration", () => {
    const legacy = {
      formatVersion: 1, id: "legacy", name: "Legacy map",
      objects: [
        { id: "bot", kind: "marker", markerType: "bot-spawn", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        { id: "objective", kind: "marker", markerType: "objective", position: [2, 0, 2], rotation: [0, 0, 0], scale: [1, 1, 1] },
      ],
    };
    const migrated = parseCustomMap(legacy);
    expect(migrated.formatVersion).toBe(7);
    expect(migrated.objects[0].markerType).toBe("spawn-point");
    expect(migrated.objects[0].markerConfig).toEqual({ kind: "spawn-point", assignment: "bot", botTeam: 1, classId: "assault" });
    expect(migrated.objects[1].markerConfig).toEqual(defaultMarkerConfig("objective"));
  });

  it("migrates version 2 team spawn markers to unified spawn points", () => {
    const legacy = { formatVersion: 2, id: "v2", name: "Version two", objects: [{ id: "team", kind: "marker", markerType: "team-1-spawn", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }] };
    const migrated = parseCustomMap(legacy);
    expect(migrated.formatVersion).toBe(7);
    expect(migrated.objects[0].markerType).toBe("spawn-point");
    expect(migrated.objects[0].markerConfig).toMatchObject({ kind: "spawn-point", assignment: "team-1" });
  });


  it("preserves legacy bot spawn team and class when migrating", () => {
    const legacy = {
      formatVersion: 4, id: "legacy-bot", name: "Legacy bot spawn",
      objects: [{ id: "bot", kind: "marker", markerType: "bot-spawn",
        markerConfig: { kind: "bot-spawn", team: 2, classId: "medic" },
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }],
    };
    const migrated = parseCustomMap(legacy);
    expect(migrated.objects[0].markerType).toBe("spawn-point");
    expect(migrated.objects[0].markerConfig).toEqual({ kind: "spawn-point", assignment: "bot", botTeam: 2, classId: "medic" });
  });

  it("migrates version 5 maps and supplies automatic playable bounds", () => {
    const legacy = { formatVersion: 5, id: "v5", name: "Version five", objects: [{ id: "team", kind: "marker", markerType: "team-1-spawn", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }] };
    const migrated = parseCustomMap(legacy);
    expect(migrated.formatVersion).toBe(7);
    expect(migrated.bounds).toEqual({ mode: "auto", minX: -25, maxX: 25, minZ: -25, maxZ: 25, padding: 20 });
    expect(migrated.objects[0].markerType).toBe("spawn-point");
    expect(migrated.objects[0].markerConfig).toMatchObject({ kind: "spawn-point", assignment: "team-1" });
  });


  it("preserves custom object names independently from the catalogue asset id", () => {
    const map = createEmptyMap();
    map.objects.push({
      id: "named-barrel", kind: "asset", assetId: "barrel-explosive",
      name: "Fuel Depot Barrel",
      position: [1, 0, 2], rotation: [0, 0, 0], scale: [1, 1, 1],
    });
    const parsed = parseCustomMap(JSON.parse(JSON.stringify(map)));
    expect(parsed.objects[0]).toMatchObject({
      kind: "asset", assetId: "barrel-explosive", name: "Fuel Depot Barrel",
    });
  });

  it("migrates legacy Player and Team 2 spawn markers into the unified options", () => {
    const legacy = {
      formatVersion: 5, id: "legacy-spawns", name: "Legacy spawns",
      objects: [
        { id: "player", kind: "marker", markerType: "player-spawn", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        { id: "team-two", kind: "marker", markerType: "team-2-spawn", position: [2, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      ],
    };
    const migrated = parseCustomMap(legacy);
    expect(migrated.objects.map((object) => object.markerType)).toEqual(["spawn-point", "spawn-point"]);
    expect(migrated.objects.map((object) => object.markerConfig)).toEqual([
      { kind: "spawn-point", assignment: "inherit" },
      { kind: "spawn-point", assignment: "team-2" },
    ]);
  });

  it("preserves valid manual bounds", () => {
    const source = { formatVersion: 6, id: "manual", name: "Manual", objects: [], bounds: { mode: "manual", minX: -40, maxX: 60, minZ: -30, maxZ: 50, padding: 12 } };
    expect(parseCustomMap(source).bounds).toEqual(source.bounds);
  });

  it("rejects invalid playable bounds", () => {
    const source = { formatVersion: 6, id: "bad-bounds", name: "Bad bounds", objects: [], bounds: { mode: "manual", minX: 10, maxX: -10, minZ: -10, maxZ: 10, padding: -1 } };
    expect(() => parseCustomMap(source)).toThrow("Map bounds contain invalid dimensions or padding.");
  });

  it("migrates version 3 maps to the nested-group format", () => {
    const legacy = { formatVersion: 3, id: "v3", name: "Version three", objects: [{ id: "team", kind: "marker", markerType: "team-1-spawn", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }] };
    const migrated = parseCustomMap(legacy);
    expect(migrated.formatVersion).toBe(7);
    expect(migrated.objects[0].markerType).toBe("spawn-point");
    expect(migrated.objects[0].markerConfig).toMatchObject({ kind: "spawn-point", assignment: "team-1" });
  });

  it("preserves standalone HQ team ownership when migrating version 3 maps", () => {
    const legacy = {
      formatVersion: 3, id: "v3-hq", name: "Legacy HQ",
      objects: [{
        id: "hq", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(2),
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
      }],
    };
    const migrated = parseCustomMap(legacy);
    expect(migrated.formatVersion).toBe(7);
    expect(migrated.objects[0].teamOwner).toBe(2);
    expect(resolveMapObjectTeam(migrated.objects, "hq")).toBe(2);
  });

  it("round-trips a team-owned HQ with optional attached supply lockers", () => {
    const map = createEmptyMap();
    map.objects.push({
      id: "hq-blue", kind: "structure-group", assetId: "radar-hq", teamOwner: 1,
      structureGroup: {
        ...createStructureGroupData(1),
        attachments: [
          { id: "ammo-locker", kind: "ammo", position: [-2.3, 0, -1.4], rotation: [0, 0, 0], scale: [1, 1, 1] },
          { id: "medical-locker", kind: "medical", position: [-1.2, 0, -1.4], rotation: [0, 0, 0], scale: [1, 1, 1] },
        ],
      },
      position: [4, 0, 8], rotation: [0, 0.5, 0], scale: [1, 1, 1],
    });
    expect(parseCustomMap(JSON.parse(JSON.stringify(map)))).toEqual(map);
  });

  it("rejects malformed HQ components, attachments and duplicate attachment ids", () => {
    const base = {
      id: "hq", kind: "structure-group", assetId: "radar-hq",
      structureGroup: createStructureGroupData(1),
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    };
    const invalidComponent = structuredClone(base);
    invalidComponent.structureGroup.components[0].maxIntegrity = 0;
    expect(() => parseCustomMap({ formatVersion: 3, id: "m", name: "Map", objects: [invalidComponent] }))
      .toThrow(/invalid HQ structural component/);
    const duplicateAttachment = structuredClone(base);
    duplicateAttachment.structureGroup.attachments = [
      { id: "same", kind: "ammo", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "same", kind: "medical", position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ];
    expect(() => parseCustomMap({ formatVersion: 3, id: "m", name: "Map", objects: [duplicateAttachment] }))
      .toThrow(/duplicate HQ attachment ids/);
  });

  it("round-trips configured bot, supply and objective markers", () => {
    const map = createEmptyMap();
    map.objects.push(
      { ...spawn("bot", "bot"), markerConfig: { kind: "spawn-point", assignment: "bot", botTeam: 2, classId: "medic" } },
      { ...marker("ammo", "ammo-crate"), markerConfig: { kind: "ammo-crate", variant: "upgraded" } },
      { ...marker("medical", "medical-crate"), markerConfig: { kind: "medical-crate", variant: "standard" } },
      { ...marker("objective", "objective"), markerConfig: { kind: "objective", radius: 6.5, occupancyHeight: 3 } },
    );
    expect(parseCustomMap(JSON.parse(JSON.stringify(map)))).toEqual(map);
  });

  it("rejects invalid gameplay marker settings", () => {
    const map = createEmptyMap();
    map.objects.push({ ...marker("objective", "objective"), markerConfig: { kind: "objective", radius: 0, occupancyHeight: 2 } });
    expect(() => parseCustomMap(map)).toThrow(/invalid objective zone dimensions/);
    const invalidSpawn = createEmptyMap();
    invalidSpawn.objects.push({ ...spawn("invalid", "bot"), markerConfig: { kind: "spawn-point", assignment: "bot", botTeam: 3, classId: "assault" } as never });
    expect(() => parseCustomMap(invalidSpawn)).toThrow(/invalid bot-only spawn settings/);
  });


  it("uses one spawn point with inherited, team and bot-only assignments", () => {
    const inherited = spawn("inherited");
    const botOnly = spawn("bot-only", "bot");
    const teamOneGroup: MapObjectData = {
      id: "team-one", kind: "group", name: "Team 1", teamOwner: 1,
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    };
    const teamTwoGroup: MapObjectData = {
      id: "team-two", kind: "group", name: "Team 2", teamOwner: 2,
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    };
    const inheritedOne = { ...inherited, id: "inherited-one", parentId: "team-one" };
    const inheritedTwo = { ...inherited, id: "inherited-two", parentId: "team-two" };
    const modes = evaluateMapModeCompatibility([
      teamOneGroup, teamTwoGroup, inheritedOne, inheritedTwo, botOnly,
      marker("objective", "objective"),
    ]);
    expect(modes.find((mode) => mode.id === "checkpoint")?.compatible).toBe(true);
    expect(modes.find((mode) => mode.id === "base-destruction")?.missingRequirements)
      .toContain("Assign at least one Blender-authored structural building to Team 1.");
    expect(parseCustomMap({ ...createEmptyMap(), objects: [teamOneGroup, inheritedOne, botOnly] }).objects)
      .toEqual([teamOneGroup, inheritedOne, botOnly]);
  });

  it("marks Base Destruction ready only for team-owned Blender structural assets", () => {
    const complete = createEmptyMap("Authored base");
    complete.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "outpost", kind: "asset", assetId: "field-outpost", teamOwner: 1,
        position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "hq", kind: "asset", assetId: "radar-hq", teamOwner: 2,
        position: [-10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    expect(evaluateMapModeCompatibility(complete.objects).find((mode) => mode.id === "base-destruction")?.compatible).toBe(true);

    const decorative = createEmptyMap("Decorative base");
    decorative.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "one", kind: "asset", assetId: "barricade", teamOwner: 1,
        position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "two", kind: "asset", assetId: "barricade", teamOwner: 2,
        position: [-10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    expect(evaluateMapModeCompatibility(decorative.objects).find((mode) => mode.id === "base-destruction")?.compatible).toBe(false);
  });

  it("does not treat a bot-only spawn as a team spawn", () => {
    const modes = evaluateMapModeCompatibility([
      spawn("bot-one", "bot"),
      marker("objective", "objective"),
    ]);
    expect(modes.find((mode) => mode.id === "checkpoint")?.missingRequirements)
      .toContain("Add a Team 1 spawn point (or place one inside a Team 1 group).");
    expect(modes.find((mode) => mode.id === "training-range")?.compatible).toBe(false);
  });

  it("keeps buildings and groups containing buildings upright when loading legacy rotations", () => {
    const building = ASSET_CATALOG.find((asset) => asset.category === "buildings");
    const prop = ASSET_CATALOG.find((asset) => asset.category === "props");
    expect(building).toBeDefined();
    expect(prop).toBeDefined();
    const source = {
      formatVersion: 6, id: "yaw-only", name: "Yaw only",
      objects: [
        { id: "team", kind: "group", name: "Team", position: [0, 0, 0], rotation: [0.4, 0.2, -0.3], scale: [1, 1, 1] },
        { id: "building", kind: "asset", assetId: building!.id, parentId: "team", position: [1, 0, 0], rotation: [0.5, 1.2, -0.6], scale: [1, 1, 1] },
        { id: "prop", kind: "asset", assetId: prop!.id, position: [2, 0, 0], rotation: [0.3, 0.7, -0.2], scale: [1, 1, 1] },
      ],
    };
    const parsed = parseCustomMap(source);
    expect(parsed.objects[0].rotation).toEqual([0, 0.2, 0]);
    expect(parsed.objects[1].rotation).toEqual([0, 1.2, 0]);
    expect(parsed.objects[2].rotation).toEqual([0.3, 0.7, -0.2]);
    expect(requiresYawOnlyRotation(parsed.objects, "team")).toBe(true);
    expect(requiresYawOnlyRotation(parsed.objects, "building")).toBe(true);
    expect(requiresYawOnlyRotation(parsed.objects, "prop")).toBe(false);
  });

  it("round-trips placed asset and spawn transforms", () => {
    const map = createEmptyMap();
    map.objects.push(
      { id: "asset-1", kind: "asset", assetId: "barricade", position: [1, 0, 2], rotation: [0, 1, 0], scale: [1, 1, 1] },
      spawn("spawn-1", "team-1"),
    );
    expect(parseCustomMap(JSON.parse(JSON.stringify(map)))).toEqual(map);
  });

  it("rejects unsupported versions and invalid transforms", () => {
    expect(() => parseCustomMap({ formatVersion: 99 })).toThrow(/Unsupported map file version/);
    const map = createEmptyMap();
    map.objects.push({ id: "bad", kind: "asset", assetId: "crate", position: [0, NaN, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    expect(() => parseCustomMap(map)).toThrow(/invalid identity or transforms/);
  });

  it("derives Training Range and Checkpoint availability from required markers", () => {
    const empty = evaluateMapModeCompatibility([]);
    expect(empty.find((mode) => mode.id === "training-range")?.missingRequirements).toEqual(["Add at least one player-usable spawn point."]);
    expect(empty.find((mode) => mode.id === "checkpoint")?.missingRequirements).toHaveLength(3);

    const modes = evaluateMapModeCompatibility([
      spawn("player"),
      spawn("blue", "team-1"),
      spawn("red", "team-2"),
      marker("point", "objective"),
    ]);
    expect(modes.find((mode) => mode.id === "training-range")?.compatible).toBe(true);
    expect(modes.find((mode) => mode.id === "checkpoint")?.compatible).toBe(true);
  });

  it("requires at least one team-owned building per side for Base Destruction", () => {
    const spawns = [spawn("blue", "team-1"), spawn("red", "team-2")];
    const missing = evaluateMapModeCompatibility(spawns).find((mode) => mode.id === "base-destruction");
    expect(missing?.compatible).toBe(false);
    expect(missing?.missingRequirements).toContain("Assign at least one Blender-authored structural building to Team 1.");
    expect(missing?.missingRequirements).toContain("Assign at least one Blender-authored structural building to Team 2.");

    const genericBuilding = ASSET_CATALOG.find((asset) => asset.category === "buildings" && asset.id !== "radar-hq");
    expect(genericBuilding).toBeDefined();
    const teamOneOnly = evaluateMapModeCompatibility([
      ...spawns,
      { id: "building-blue", kind: "asset", assetId: genericBuilding!.id, teamOwner: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ]).find((mode) => mode.id === "base-destruction");
    expect(teamOneOnly?.compatible).toBe(false);
    expect(teamOneOnly?.missingRequirements).toEqual(["Assign at least one Blender-authored structural building to Team 2."]);

    const ready = evaluateMapModeCompatibility([
      ...spawns,
      { id: "building-blue", kind: "asset", assetId: genericBuilding!.id, teamOwner: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "building-red", kind: "asset", assetId: genericBuilding!.id, teamOwner: 2, position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ]).find((mode) => mode.id === "base-destruction");
    expect(ready?.compatible).toBe(true);
    expect(ready?.missingRequirements).toEqual([]);
  });

  it("accepts team ownership inherited by a building from its parent group", () => {
    const building = ASSET_CATALOG.find((asset) => asset.category === "buildings" && asset.id !== "radar-hq");
    expect(building).toBeDefined();
    const objects: MapObjectData[] = [
      { id: "team", kind: "group", name: "Team 1", teamOwner: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "building", kind: "asset", assetId: building!.id, parentId: "team", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ];
    expect(resolveMapObjectTeam(objects, "building")).toBe(1);
  });


  it("round-trips nested groups and resolves inherited team ownership", () => {
    const map = createEmptyMap();
    map.objects.push(
      { id: "team-1", kind: "group", name: "Team 1", teamOwner: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "outpost-1", kind: "group", name: "Outpost_1", parentId: "team-1", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "outpost-2", kind: "group", name: "Outpost_2", parentId: "team-1", position: [8, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "locker", kind: "asset", assetId: "supply-locker", parentId: "outpost-1", position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const parsed = parseCustomMap(JSON.parse(JSON.stringify(map)));
    expect(parsed).toEqual(map);
    expect(resolveMapObjectTeam(parsed.objects, "outpost-1")).toBe(1);
    expect(resolveMapObjectTeam(parsed.objects, "locker")).toBe(1);
    expect(resolveMapObjectTeam(parsed.objects, "outpost-2")).toBe(1);
  });

  it("allows nested groups to override inherited ownership or remain unassigned", () => {
    const objects: MapObjectData[] = [
      { id: "team-1", kind: "group", name: "Team 1", teamOwner: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "neutral", kind: "group", name: "Neutral", parentId: "team-1", teamOwner: null, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "team-2", kind: "group", name: "Team 2", parentId: "neutral", teamOwner: 2, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ];
    expect(resolveMapObjectTeam(objects, "neutral")).toBeNull();
    expect(resolveMapObjectTeam(objects, "team-2")).toBe(2);
  });

  it("rejects missing parents, non-group parents and cyclic group hierarchies", () => {
    const base = { formatVersion: 4, id: "map", name: "Map" };
    const group = { id: "group", kind: "group", name: "Group", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
    const child = { id: "child", kind: "group", name: "Child", parentId: "missing", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
    expect(() => parseCustomMap({ ...base, objects: [group, child] })).toThrow(/invalid parent group/);
    const asset = { id: "asset", kind: "asset", assetId: "crate", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
    expect(() => parseCustomMap({ ...base, objects: [asset, { ...child, parentId: "asset" }] })).toThrow(/invalid parent group/);
    const a = { ...group, id: "a", parentId: "b" };
    const b = { ...group, id: "b", parentId: "a" };
    expect(() => parseCustomMap({ ...base, objects: [a, b] })).toThrow(/cycle/);
  });

  it("qualifies destructible HQs through inherited Team group ownership", () => {
    const modes = evaluateMapModeCompatibility([
      spawn("blue-spawn", "team-1"),
      spawn("red-spawn", "team-2"),
      { id: "team-1", kind: "group", name: "Team 1", teamOwner: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "team-2", kind: "group", name: "Team 2", teamOwner: 2, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "hq-1", kind: "structure-group", assetId: "radar-hq", parentId: "team-1", structureGroup: createStructureGroupData(1), position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "hq-2", kind: "structure-group", assetId: "radar-hq", parentId: "team-2", structureGroup: createStructureGroupData(2), position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ]);
    expect(modes.find((mode) => mode.id === "base-destruction")?.compatible).toBe(true);
  });

  it("allows one map to qualify for multiple modes", () => {
    const modes = evaluateMapModeCompatibility([
      spawn("player"),
      spawn("blue", "team-1"),
      spawn("red", "team-2"),
      marker("point", "objective"),
    ]);
    expect(modes.filter((mode) => mode.compatible).map((mode) => mode.id))
      .toEqual(["training-range", "checkpoint"]);
  });
});


describe("custom map terrain format", () => {
  it("round-trips an optional authored heightfield while migrating version 6 maps", () => {
    const source = {
      formatVersion: 6, id: "v6-terrain", name: "Version six",
      objects: [], bounds: { mode: "manual", minX: -10, maxX: 10, minZ: -8, maxZ: 8, padding: 2 },
    };
    const migrated = parseCustomMap(source);
    expect(migrated.formatVersion).toBe(7);
    expect(migrated.terrain).toBeUndefined();

    const withTerrain = {
      ...migrated,
      terrain: {
        originX: -10, originZ: -8, width: 20, depth: 16,
        resolutionX: 3, resolutionZ: 2,
        heights: [0, 1, 2, 3, 4, 5], materialId: "grass",
      },
    };
    expect(parseCustomMap(JSON.parse(JSON.stringify(withTerrain)))).toEqual(withTerrain);
  });

  it("round-trips optional authored water bodies without changing legacy dry maps", () => {
    const legacy = parseCustomMap({ formatVersion: 6, id: "dry", name: "Dry", objects: [] });
    expect(legacy.waterBodies).toBeUndefined();
    const withWater = {
      ...createEmptyMap("Water map"),
      waterBodies: [{
        id: "lake-1", kind: "lake", surfaceY: 2,
        polygon: [[-8, -8], [8, -8], [8, 8], [-8, 8]],
        waves: [{ direction: [1, 0], amplitude: 0.25, wavelength: 12, speed: 1 }],
      }],
    };
    expect(parseCustomMap(JSON.parse(JSON.stringify(withWater)))).toEqual(withWater);
  });

  it("rejects malformed authored terrain instead of silently dropping it", () => {
    const map = createEmptyMap();
    expect(() => parseCustomMap({
      ...map,
      terrain: {
        originX: 0, originZ: 0, width: 10, depth: 10,
        resolutionX: 2, resolutionZ: 2, heights: [0, 0, Number.NaN, 0], materialId: "grass",
      },
    })).toThrow("Map terrain height samples are invalid");
  });
});
