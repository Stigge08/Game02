import { describe, expect, it } from "vitest";
import { createEmptyMap, evaluateMapModeCompatibility, parseCustomMap, type MapObjectData } from "./mapEditorData";

const marker = (id: string, markerType: Extract<MapObjectData, { kind: "marker" }>["markerType"]): MapObjectData => ({
  id, kind: "marker", markerType, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("custom map file data", () => {
  it("creates a versioned empty map", () => {
    const map = createEmptyMap("Test layout");
    expect(map.name).toBe("Test layout");
    expect(map.formatVersion).toBe(1);
    expect(map.objects).toEqual([]);
    expect(map.id).toBeTruthy();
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
