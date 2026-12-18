import { describe, expect, it } from "vitest";
import {
  createFlatMapTerrain,
  MAP_TERRAIN_LIMITS,
  mapTerrainHeightsForRapier,
  sampleMapTerrainHeight,
  validateMapTerrain,
} from "./mapTerrain.js";

describe("shared map terrain", () => {
  it("creates a bounded flat terrain grid with explicit footprint and material", () => {
    const terrain = createFlatMapTerrain(
      { originX: -20, originZ: -10, width: 40, depth: 20 },
      { resolutionX: 3, resolutionZ: 2, elevation: 4.5, materialId: "dirt" },
    );
    expect(terrain).toEqual({
      originX: -20, originZ: -10, width: 40, depth: 20,
      resolutionX: 3, resolutionZ: 2,
      heights: [4.5, 4.5, 4.5, 4.5, 4.5, 4.5],
      materialId: "dirt",
    });
  });

  it("bilinearly samples grid vertices, edges and points between samples", () => {
    const terrain = validateMapTerrain({
      originX: 0, originZ: 0, width: 2, depth: 2,
      resolutionX: 2, resolutionZ: 2,
      heights: [0, 2, 4, 6], materialId: "grass",
    });
    expect(sampleMapTerrainHeight(terrain, 0, 0)).toBe(0);
    expect(sampleMapTerrainHeight(terrain, 2, 0)).toBe(2);
    expect(sampleMapTerrainHeight(terrain, 0, 2)).toBe(4);
    expect(sampleMapTerrainHeight(terrain, 2, 2)).toBe(6);
    expect(sampleMapTerrainHeight(terrain, 1, 1)).toBe(3);
    expect(sampleMapTerrainHeight(terrain, 0.5, 1.5)).toBe(3.5);
  });

  it("returns undefined outside the footprint instead of clamping to an edge", () => {
    const terrain = createFlatMapTerrain({ originX: -5, originZ: -5, width: 10, depth: 10 });
    expect(sampleMapTerrainHeight(terrain, -5.001, 0)).toBeUndefined();
    expect(sampleMapTerrainHeight(terrain, 0, 5.001)).toBeUndefined();
    expect(sampleMapTerrainHeight(terrain, Number.NaN, 0)).toBeUndefined();
  });

  it("converts Z-major editor samples into Rapier's column-major order", () => {
    const terrain = validateMapTerrain({
      originX: 0, originZ: 0, width: 2, depth: 3,
      resolutionX: 3, resolutionZ: 2,
      heights: [0, 1, 2, 10, 11, 12], materialId: "rock",
    });
    expect([...mapTerrainHeightsForRapier(terrain)]).toEqual([0, 10, 1, 11, 2, 12]);
  });

  it("rejects malformed, oversized and non-finite terrain before use", () => {
    const valid = createFlatMapTerrain({ originX: 0, originZ: 0, width: 10, depth: 10 });
    expect(() => validateMapTerrain({ ...valid, heights: [0] })).toThrow(/height samples/);
    expect(() => validateMapTerrain({ ...valid, heights: [Number.NaN, ...valid.heights.slice(1)] })).toThrow(/height samples/);
    expect(() => validateMapTerrain({ ...valid, resolutionX: MAP_TERRAIN_LIMITS.maxResolution + 1 })).toThrow(/resolution/);
    expect(() => validateMapTerrain({ ...valid, materialId: "lava" })).toThrow(/material/);
    expect(() => validateMapTerrain({ ...valid, width: 0 })).toThrow(/footprint/);
    expect(() => validateMapTerrain({ ...valid, heights: [501, ...valid.heights.slice(1)] })).toThrow(/height samples/);
  });
});
