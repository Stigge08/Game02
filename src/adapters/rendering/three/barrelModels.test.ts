import { describe, expect, it } from "vitest";
import { Box3, Mesh } from "three";
import { BARREL_HEIGHT, BARREL_RADIUS } from "../../../../shared/barrels.js";
import { createBarrelMesh } from "./barrelModels";

describe("procedural barrel models", () => {
  it("centres each barrel on its physics body and stays within the collider", () => {
    for (const kind of ["wooden", "explosive"] as const) {
      const barrel = createBarrelMesh(kind);
      expect(barrel).toBeInstanceOf(Mesh);
      expect(barrel.userData.barrelKind).toBe(kind);
      barrel.geometry.computeBoundingBox();
      const bounds = barrel.geometry.boundingBox as Box3;
      expect(bounds.min.y).toBeCloseTo(-BARREL_HEIGHT / 2);
      expect(bounds.max.y).toBeCloseTo(BARREL_HEIGHT / 2);
      expect(bounds.max.x).toBeLessThanOrEqual(BARREL_RADIUS + 1e-6);
    }
  });
});
