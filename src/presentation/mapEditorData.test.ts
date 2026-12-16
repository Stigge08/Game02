import { describe, expect, it } from "vitest";
import { createEmptyMap, defaultMarkerConfig, evaluateMapModeCompatibility, parseCustomMap, type GameplayMarkerType, type MapObjectData } from "./mapEditorData";

const marker = (id: string, markerType: GameplayMarkerType): MapObjectData => ({
  id, kind: "marker", markerType, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("custom map file data", () => {
  it("creates a versioned empty map", () => {
    const map = createEmptyMap("Test layout");
    expect(map.name).toBe("Test layout");
    expect(map.formatVersion).toBe(2);
    expect(map.objects).toEqual([]);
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
    expect(migrated.formatVersion).toBe(2);
    expect(migrated.objects[0].markerConfig).toEqual({ kind: "bot-spawn", team: 1, classId: "assault" });
    expect(migrated.objects[1].markerConfig).toEqual(defaultMarkerConfig("objective"));
  });

  it("round-trips configured bot, supply and objective markers", () => {
    const map = createEmptyMap();
    map.objects.push(
      { ...marker("bot", "bot-spawn"), markerConfig: { kind: "bot-spawn", team: 2, classId: "medic" } },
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
    const invalidBot = createEmptyMap();
    invalidBot.objects.push({ ...marker("bot", "bot-spawn"), markerConfig: { kind: "bot-spawn", team: 3, classId: "assault" } as never });
    expect(() => parseCustomMap(invalidBot)).toThrow(/invalid bot spawn settings/);
  });

  it("round-trips placed asset and spawn transforms", () => {
    const map = createEmptyMap();
    map.objects.push(
      { id: "asset-1", kind: "asset", assetId: "barricade", position: [1, 0, 2], rotation: [0, 1, 0], scale: [1, 1, 1] },
      marker("spawn-1", "team-1-spawn"),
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
    expect(empty.find((mode) => mode.id === "training-range")?.missingRequirements).toEqual(["Add at least one Player spawn."]);
    expect(empty.find((mode) => mode.id === "checkpoint")?.missingRequirements).toHaveLength(3);

    const modes = evaluateMapModeCompatibility([
      marker("player", "player-spawn"),
      marker("blue", "team-1-spawn"),
      marker("red", "team-2-spawn"),
      marker("point", "objective"),
    ]);
    expect(modes.find((mode) => mode.id === "training-range")?.compatible).toBe(true);
    expect(modes.find((mode) => mode.id === "checkpoint")?.compatible).toBe(true);
  });

  it("keeps Base Destruction unavailable until destructible HQ structure data exists", () => {
    const modes = evaluateMapModeCompatibility([
      marker("blue", "team-1-spawn"),
      marker("red", "team-2-spawn"),
    ]);
    const base = modes.find((mode) => mode.id === "base-destruction");
    expect(base?.compatible).toBe(false);
    expect(base?.missingRequirements).toContain(
      "Team-owned destructible HQ structures are not supported by the current map format yet.",
    );
  });

  it("allows one map to qualify for multiple modes", () => {
    const modes = evaluateMapModeCompatibility([
      marker("player", "player-spawn"),
      marker("blue", "team-1-spawn"),
      marker("red", "team-2-spawn"),
      marker("point", "objective"),
    ]);
    expect(modes.filter((mode) => mode.compatible).map((mode) => mode.id))
      .toEqual(["training-range", "checkpoint"]);
  });
});
