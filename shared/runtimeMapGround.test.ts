import { describe, expect, it } from "vitest";
import { GROUND_HALF_EXTENT } from "./physicsBoxes.js";
import { runtimeMapGroundColliders } from "./runtimeMapGround.js";

describe("runtime map default ground", () => {
  it("adds no duplicate floor where the built-in sandbox ground already covers the map", () => {
    expect(runtimeMapGroundColliders({ minX: -10, maxX: 10, minZ: -12, maxZ: 12 })).toEqual([]);
  });

  it("covers the full map footprint outside the built-in ground without overlapping it", () => {
    const bounds = { minX: -30, maxX: 30, minZ: -25, maxZ: 25 };
    const colliders = runtimeMapGroundColliders(bounds);
    expect(colliders).toHaveLength(4);
    for (const collider of colliders) {
      expect(collider.minX).toBeGreaterThanOrEqual(bounds.minX);
      expect(collider.maxX).toBeLessThanOrEqual(bounds.maxX);
      expect(collider.minZ).toBeGreaterThanOrEqual(bounds.minZ);
      expect(collider.maxZ).toBeLessThanOrEqual(bounds.maxZ);
      expect(collider.minY).toBeCloseTo(-0.2);
      expect(collider.maxY).toBe(0);
    }
    expect(colliders.every((collider) =>
      collider.maxX <= -GROUND_HALF_EXTENT || collider.minX >= GROUND_HALF_EXTENT ||
      collider.maxZ <= -GROUND_HALF_EXTENT || collider.minZ >= GROUND_HALF_EXTENT)).toBe(true);
  });

  it("creates one floor collider when the map lies completely outside the built-in ground", () => {
    const colliders = runtimeMapGroundColliders({ minX: 30, maxX: 50, minZ: 30, maxZ: 50 });
    expect(colliders).toHaveLength(1);
    expect(colliders[0]).toMatchObject({ minX: 30, maxX: 50, minZ: 30, maxZ: 50 });
  });
});
