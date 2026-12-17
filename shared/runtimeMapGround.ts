import type { Aabb } from "./arena.js";
import { GROUND_HALF_EXTENT } from "./physicsBoxes.js";

export const RUNTIME_MAP_GROUND_TOP_Y = 0;
export const RUNTIME_MAP_GROUND_THICKNESS = 0.2;

/**
 * Returns the parts of a runtime map's flat ground that extend beyond the
 * default sandbox floor. The returned rectangles never overlap the built-in
 * floor, avoiding duplicate coplanar Rapier surfaces.
 */
export function runtimeMapGroundColliders(
  bounds: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>,
): Aabb[] {
  const overlapMinX = Math.max(bounds.minX, -GROUND_HALF_EXTENT);
  const overlapMaxX = Math.min(bounds.maxX, GROUND_HALF_EXTENT);
  const overlapMinZ = Math.max(bounds.minZ, -GROUND_HALF_EXTENT);
  const overlapMaxZ = Math.min(bounds.maxZ, GROUND_HALF_EXTENT);
  const hasOverlap = overlapMinX < overlapMaxX && overlapMinZ < overlapMaxZ;

  const make = (minX: number, maxX: number, minZ: number, maxZ: number): Aabb => ({
    minX, maxX,
    minY: RUNTIME_MAP_GROUND_TOP_Y - RUNTIME_MAP_GROUND_THICKNESS,
    maxY: RUNTIME_MAP_GROUND_TOP_Y,
    minZ, maxZ,
  });
  const result: Aabb[] = [];

  if (!hasOverlap) return [make(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ)];

  const add = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    if (maxX > minX && maxZ > minZ) result.push(make(minX, maxX, minZ, maxZ));
  };

  // Two full-width strips, then the left/right strips beside the built-in floor.
  add(bounds.minX, bounds.maxX, bounds.minZ, overlapMinZ);
  add(bounds.minX, bounds.maxX, overlapMaxZ, bounds.maxZ);
  add(bounds.minX, overlapMinX, overlapMinZ, overlapMaxZ);
  add(overlapMaxX, bounds.maxX, overlapMinZ, overlapMaxZ);
  return result;
}
