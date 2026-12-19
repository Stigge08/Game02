import { describe, expect, it } from "vitest";
import {
  findWaterBodyAtPoint, sampleWaterDepth, sampleWaterSurfaceHeight,
  validateMapWaterBodies, waterBodyContainsPoint,
} from "./mapWater.js";
import { createFlatMapTerrain } from "./mapTerrain.js";

const lake = {
  id: "lake-1", kind: "lake" as const, surfaceY: 3,
  polygon: [[-10, -10], [10, -10], [10, 10], [-10, 10]],
  waves: [
    { direction: [1, 0] as const, amplitude: 0.3, wavelength: 12, speed: 1.2 },
    { direction: [0.4, 0.9] as const, amplitude: 0.1, wavelength: 5, speed: 2 },
  ],
};

describe("map water data and sampling", () => {
  it("validates and normalizes wave directions", () => {
    const [body] = validateMapWaterBodies([lake]);
    expect(Math.hypot(...body.waves[1].direction)).toBeCloseTo(1);
  });

  it("rejects self-intersecting polygons and duplicate IDs", () => {
    expect(() => validateMapWaterBodies([{ ...lake, polygon: [[0, 0], [4, 4], [0, 4], [4, 0]] }])).toThrow(/self-intersect/);
    expect(() => validateMapWaterBodies([lake, lake])).toThrow(/unique/);
  });

  it("detects points inside, outside and on the polygon boundary", () => {
    const [body] = validateMapWaterBodies([lake]);
    expect(waterBodyContainsPoint(body, 0, 0)).toBe(true);
    expect(waterBodyContainsPoint(body, 10, 0)).toBe(true);
    expect(waterBodyContainsPoint(body, 11, 0)).toBe(false);
  });

  it("finds the first containing body deterministically", () => {
    const bodies = validateMapWaterBodies([lake, { ...lake, id: "lake-2" }]);
    expect(findWaterBodyAtPoint(bodies, 0, 0)?.id).toBe("lake-1");
  });

  it("samples repeatable bounded wave displacement", () => {
    const [body] = validateMapWaterBodies([lake]);
    expect(sampleWaterSurfaceHeight(body, 2, 4, 3)).toBe(sampleWaterSurfaceHeight(body, 2, 4, 3));
    expect(Math.abs(sampleWaterSurfaceHeight(body, 2, 4, 3) - body.surfaceY)).toBeLessThanOrEqual(0.4);
  });

  it("samples depth from authored terrain", () => {
    const [body] = validateMapWaterBodies([lake]);
    const terrain = createFlatMapTerrain({ originX: -10, originZ: -10, width: 20, depth: 20 }, { elevation: 1 });
    expect(sampleWaterDepth(body, 0, 0, terrain)).toBe(2);
    expect(sampleWaterDepth(body, 20, 0, terrain)).toBeUndefined();
  });
});
