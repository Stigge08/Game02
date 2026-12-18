import { describe, expect, it } from "vitest";
import {
  applyMapTerrainBrush,
  applyMapTerrainMaterialBrush,
  createFlatMapTerrain,
  getMapTerrainMaterialWeights,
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
    expect(() => validateMapTerrain({ ...valid, materialWeights: [255] })).toThrow(/material weights/);
  });
});


describe("shared map terrain sculpting brushes", () => {
  const footprint = { originX: 0, originZ: 0, width: 4, depth: 4 };
  const makeTerrain = () => createFlatMapTerrain(footprint, {
    resolutionX: 5, resolutionZ: 5, elevation: 0,
  });

  it("raises and lowers samples with a smooth radial falloff and leaves outside samples untouched", () => {
    const flat = makeTerrain();
    const raised = applyMapTerrainBrush(flat, {
      centerX: 2, centerZ: 2, radius: 2, strength: 2, mode: "raise",
    });
    expect(raised.heights[2 * 5 + 2]).toBe(2);
    expect(raised.heights[2 * 5 + 3]).toBeGreaterThan(0);
    expect(raised.heights[0]).toBe(0);
    const lowered = applyMapTerrainBrush(raised, {
      centerX: 2, centerZ: 2, radius: 2, strength: 1, mode: "lower",
    });
    expect(lowered.heights[2 * 5 + 2]).toBe(1);
    expect(flat.heights.every((height) => height === 0)).toBe(true);
  });

  it("flattens toward a captured target height and smooths without changing the source", () => {
    const hill = createFlatMapTerrain(footprint, {
      resolutionX: 5, resolutionZ: 5, elevation: 0,
    });
    const withPeak = { ...hill, heights: hill.heights.map((height, index) => index === 12 ? 8 : height) };
    const flattened = applyMapTerrainBrush(withPeak, {
      centerX: 2, centerZ: 2, radius: 2, strength: 0.5, mode: "flatten", flattenHeight: 3,
    });
    expect(flattened.heights[12]).toBe(5.5);
    const smoothed = applyMapTerrainBrush(withPeak, {
      centerX: 2, centerZ: 2, radius: 2, strength: 1, mode: "smooth",
    });
    expect(smoothed.heights[12]).toBeLessThan(8);
    expect(withPeak.heights[12]).toBe(8);
  });

  it("rejects invalid brush parameters", () => {
    expect(() => applyMapTerrainBrush(makeTerrain(), {
      centerX: 0, centerZ: 0, radius: 0, strength: 1, mode: "raise",
    })).toThrow(/brush settings/);
    expect(() => applyMapTerrainBrush(makeTerrain(), {
      centerX: 0, centerZ: 0, radius: 1, strength: 1, mode: "flatten",
    })).toThrow(/brush settings/);
  });
});


describe("shared map terrain material painting", () => {
  const flat = () => createFlatMapTerrain(
    { originX: 0, originZ: 0, width: 4, depth: 4 },
    { resolutionX: 5, resolutionZ: 5, materialId: "grass" },
  );

  it("paints a radial material blend, preserves normalized weights and leaves source data unchanged", () => {
    const source = flat();
    const painted = applyMapTerrainMaterialBrush(source, {
      centerX: 2, centerZ: 2, radius: 2, strength: 0.5, materialId: "dirt",
    });
    const center = getMapTerrainMaterialWeights(painted, 12);
    expect(center[0]).toBe(127);
    expect(center[1]).toBe(128);
    expect(center.reduce((sum, weight) => sum + weight, 0)).toBe(255);
    expect(getMapTerrainMaterialWeights(painted, 0)).toEqual([255, 0, 0, 0, 0]);
    expect(source.materialWeights).toBeUndefined();
  });

  it("round-trips painted weights through terrain validation", () => {
    const painted = applyMapTerrainMaterialBrush(flat(), {
      centerX: 2, centerZ: 2, radius: 2, strength: 0.7, materialId: "rock",
    });
    const parsed = validateMapTerrain(JSON.parse(JSON.stringify(painted)));
    expect(parsed.materialWeights).toEqual(painted.materialWeights);
  });

  it("rejects malformed or non-normalized material weights", () => {
    const source = flat();
    expect(() => validateMapTerrain({ ...source, materialWeights: Array(125).fill(0) })).toThrow(/material weights/);
    const invalid = Array(125).fill(0); invalid[0] = 254;
    expect(() => validateMapTerrain({ ...source, materialWeights: invalid })).toThrow(/material weights/);
    expect(() => applyMapTerrainMaterialBrush(source, {
      centerX: 0, centerZ: 0, radius: 2, strength: 1.1, materialId: "dirt",
    })).toThrow(/brush settings/);
  });
});
