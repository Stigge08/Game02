import { describe, expect, it } from "vitest";
import { createEmptyMap, parseCustomMap } from "./mapEditorData";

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
      { id: "spawn-1", kind: "marker", markerType: "team-1-spawn", position: [3, 0, 4], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    expect(parseCustomMap(JSON.parse(JSON.stringify(map)))).toEqual(map);
  });

  it("rejects unsupported versions and invalid transforms", () => {
    expect(() => parseCustomMap({ formatVersion: 99 })).toThrow(/Unsupported map file version/);
    const map = createEmptyMap();
    map.objects.push({ id: "bad", kind: "asset", assetId: "crate", position: [0, NaN, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    expect(() => parseCustomMap(map)).toThrow(/invalid identity or transforms/);
  });
});
