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

import { WaterContact, WATER_MOVEMENT } from "./waterMovement.js";
import { isPoseMessage } from "./protocol.js";

it("wades, floats, dives, surfaces and clears contact on dry maps", () => {
  const contact = new WaterContact();
  const feet = { x: 0, y: 0, z: 0 };
  const map = { waterBodies: validateMapWaterBodies([{ ...lake, waves: [] }]) };
  const dt = 1 / 30;
  let speed = 0;
  function advance(input: -1 | 0 | 1) {
    for (let frame = 0; frame < 90; frame++) {
      contact.sample(map, feet, frame * dt);
      speed = contact.velocity(feet.y, speed, input, dt);
      expect(speed).toBeGreaterThanOrEqual(-WATER_MOVEMENT.dive);
      expect(speed).toBeLessThanOrEqual(WATER_MOVEMENT.rise);
      feet.y += speed * dt;
    }
  }
  advance(0);
  expect(contact.swimming).toBe(true);
  expect(feet.y).toBeCloseTo(3 - WATER_MOVEMENT.floatDraft, 2);
  advance(-1);
  expect(feet.y).toBeCloseTo(WATER_MOVEMENT.bottomGap, 2);
  expect(contact.submerged(feet.y + 1.72)).toBe(true);
  advance(1);
  expect(contact.submerged(feet.y + 1.72)).toBe(false);
  contact.sample({ ...map, terrain: createFlatMapTerrain(
    { originX: -10, originZ: -10, width: 20, depth: 20 }, { elevation: 2.4 }) }, { ...feet, y: 2.4 }, 0);
  expect(contact.wet).toBe(true);
  expect(contact.swimming).toBe(false);
  contact.sample(map, { ...feet, x: 11 }, 0);
  expect(contact.wet).toBe(false);
  contact.sample(undefined, feet, 0);
  expect(contact.swimming).toBe(false);
  expect(isPoseMessage({ ...feet, yaw: 0, pitch: 0, swimInput: 42 })).toBe(false);
  expect(() => validateMapWaterBodies([{ ...lake, appearance: "other" }])).toThrow(/appearance/);
});
